import * as path from "path";
import * as ts from "typescript";
import { mangle } from "../mangle";

export interface CommandGroup {
    family: string;
    items: { node: ts.Node; key?: string }[];
}

function descendants<T extends ts.Node>(node: ts.Node, guard: (child: ts.Node) => child is T): T[] {
    const out: T[] = [];
    function visit(child: ts.Node): void {
        if (guard(child)) out.push(child);
        ts.forEachChild(child, visit);
    }
    visit(node);
    return out;
}

/** Read the actual built-in registrations, native type declarations and CommandSymbols templates. */
export function commandGroups(program: ts.Program, dir: string): CommandGroup[] {
    const registrations = program.getSourceFile(path.join(dir, "bds/commandparsertypes.ts"));
    if (!registrations) return [];
    const loader = program.getSourceFile(path.join(dir, "bds/cmdsymbolloader.ts"));
    if (!loader) throw Error("Cannot find the CommandSymbols implementation");
    const checker = program.getTypeChecker();
    function declaration(node: ts.Node): ts.Declaration | undefined {
        const symbol = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(node) ? node.name : node);
        return (symbol && (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol)?.valueDeclaration;
    }
    function isMangle(node: ts.Node): boolean {
        return declaration(node)?.getSourceFile() === program.getSourceFile(path.join(dir, "mangle.ts"));
    }
    function className(name: string, opts: ts.Expression | undefined): string | undefined {
        if (!opts || ts.isNumericLiteral(opts) || opts.kind === ts.SyntaxKind.NullKeyword) return mangle.clazz(name);
        if (!ts.isObjectLiteralExpression(opts)) return undefined;
        let struct = false;
        let override: string | undefined;
        for (const member of opts.properties) {
            if (!ts.isPropertyAssignment(member) || !ts.isIdentifier(member.name)) return undefined;
            if (member.name.text === "symbol") {
                if (!ts.isStringLiteralLike(member.initializer)) return undefined;
                override = member.initializer.text;
            }
            if (member.name.text === "structSymbol") {
                if (member.initializer.kind !== ts.SyntaxKind.TrueKeyword && member.initializer.kind !== ts.SyntaxKind.FalseKeyword) return undefined;
                struct = member.initializer.kind === ts.SyntaxKind.TrueKeyword;
            }
        }
        return override ?? (struct ? mangle.struct(name) : mangle.clazz(name));
    }
    function typeName(expr: ts.Expression, seen = new Set<ts.Declaration>()): string | undefined {
        if (ts.isAsExpression(expr) || ts.isParenthesizedExpression(expr) || ts.isNonNullExpression(expr)) return typeName(expr.expression, seen);
        if (ts.isNewExpression(expr)) {
            const ctor = declaration(expr.expression);
            if (
                ctor?.getSourceFile() !== program.getSourceFile(path.join(dir, "nativetype.ts")) ||
                !ts.isIdentifier(expr.expression) ||
                expr.expression.text !== "CommandParameterNativeType"
            )
                return undefined;
            const arg = expr.arguments?.[0];
            if (!arg) return undefined;
            if (ts.isStringLiteralLike(arg)) return arg.text;
            if (ts.isPropertyAccessExpression(arg) && isMangle(arg.expression)) {
                const code = mangle[arg.name.text as keyof typeof mangle];
                if (typeof code === "string") return code;
            }
            return undefined;
        }
        if (ts.isCallExpression(expr)) {
            const factory = checker.getResolvedSignature(expr)?.declaration;
            if (
                !factory ||
                !(ts.isFunctionDeclaration(factory) || ts.isMethodDeclaration(factory)) ||
                !expr.arguments[0] ||
                factory.getSourceFile() !== program.getSourceFile(path.join(dir, "bds/command.ts"))
            )
                return undefined;
            const nested = typeName(expr.arguments[0], seen);
            if (nested === undefined) return undefined;
            // These factories install the result of one mangle operation on the returned type.
            const builders = descendants(factory, ts.isCallExpression).filter(
                call => ts.isPropertyAccessExpression(call.expression) && isMangle(call.expression.expression),
            );
            if (builders.length !== 1) return undefined;
            const builder = builders[0];
            const name = (builder.expression as ts.PropertyAccessExpression).name.text;
            if (name === "constPointer" && builder.arguments.length === 1) {
                const ref = builder.arguments[0];
                const assignment = builder.parent;
                if (
                    !ts.isBinaryExpression(assignment) ||
                    assignment.operatorToken.kind !== ts.SyntaxKind.EqualsToken ||
                    !ts.isPropertyAccessExpression(assignment.left) ||
                    assignment.left.name.text !== "symbol" ||
                    !ts.isPropertyAccessExpression(ref) ||
                    ref.name.text !== "symbol"
                )
                    return undefined;
                const holder = declaration(ref.expression);
                if (
                    !holder ||
                    !ts.isVariableDeclaration(holder) ||
                    !holder.initializer ||
                    !ts.isAsExpression(holder.initializer) ||
                    declaration(holder.initializer.expression) !== factory.parameters[0]
                )
                    return undefined;
                return mangle.constPointer(nested);
            }
            if (
                name === "templateClass" &&
                builder.arguments.length === 2 &&
                ts.isStringLiteralLike(builder.arguments[0]) &&
                declaration(builder.arguments[1]) === factory.parameters[0]
            ) {
                const descriptor = builder.parent;
                if (!ts.isPropertyAssignment(descriptor) || !ts.isIdentifier(descriptor.name) || descriptor.name.text !== "value") return undefined;
                const field = descriptor.parent.parent;
                if (ts.isPropertyAssignment(field) && ts.isIdentifier(field.name) && field.name.text === "symbol")
                    return mangle.templateClass(builder.arguments[0].text, nested);
            }
            return undefined;
        }
        const decl = declaration(expr);
        if (!decl || seen.has(decl)) return undefined;
        seen.add(decl);
        if (ts.isVariableDeclaration(decl) && decl.initializer) return typeName(decl.initializer, seen);
        if (!ts.isClassDeclaration(decl) || !decl.name) return undefined;
        const name = decl.name.text;
        for (const decorator of ts.getDecorators(decl) || []) {
            const call = decorator.expression;
            if (
                ts.isCallExpression(call) &&
                ts.isIdentifier(call.expression) &&
                call.expression.text === "nativeClass" &&
                declaration(call.expression)?.getSourceFile() === program.getSourceFile(path.join(dir, "nativeclass.ts"))
            )
                return className(name, call.arguments[0]);
        }
        // Same-module initialization precedes imports of the exported type. An inherited symbol
        // remains in effect until a subclass gets its own through update(), define() or abstract().
        for (const statement of decl.getSourceFile().statements) {
            if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression)) continue;
            const call = statement.expression;
            if (!ts.isPropertyAccessExpression(call.expression)) continue;
            const method = call.expression.name.text;
            const receiver = call.expression.expression;
            if (method === "update" && isMangle(receiver) && call.arguments[0] && declaration(call.arguments[0]) === decl) return className(name, call.arguments[1]);
            if ((method === "abstract" || method === "define") && declaration(receiver) === decl) return className(name, call.arguments[1]);
        }
        const parent = decl.heritageClauses?.find(clause => clause.token === ts.SyntaxKind.ExtendsKeyword)?.types[0];
        return parent && typeName(parent.expression, seen);
    }
    const families: Record<string, string> = {
        addCounterSymbol: "counter",
        addParserSymbols: "parser",
        addParseRuleSymbols: "parse rule",
        addTypeIdPtrSymbols: "type-ID pointer",
        addTypeIdFnSymbols: "type-ID function",
    };
    const groups: CommandGroup[] = [];
    for (const call of descendants(registrations, ts.isCallExpression)) {
        const method = checker.getResolvedSignature(call)?.declaration;
        if (!method || method.getSourceFile() !== loader || !ts.isMethodDeclaration(method) || !ts.isIdentifier(method.name) || !method.name.text.startsWith("add"))
            continue;
        const family = families[method.name.text];
        const group: CommandGroup = { family: family || method.name.text, items: [] };
        groups.push(group);
        const base = family === "counter" || family === "type-ID pointer" || family === "type-ID function";
        const baseType = base && call.arguments[0] ? typeName(call.arguments[0]) : undefined;
        const arrayArg = call.arguments[base ? 1 : 0];
        const arrayDecl = arrayArg && declaration(arrayArg);
        const value = arrayDecl && ts.isVariableDeclaration(arrayDecl) ? arrayDecl.initializer : arrayArg;
        const inputs = family === "counter" ? [call.arguments[0]] : value && ts.isArrayLiteralExpression(value) ? value.elements : undefined;
        const templates = descendants(method, ts.isTemplateExpression);
        if (!family || !inputs || templates.length !== 1 || (base && baseType === undefined)) {
            group.items.push({ node: call });
            continue;
        }
        const template = templates[0];
        for (const input of inputs) {
            const type = typeName(input);
            let key: string | undefined = template.head.text;
            for (const span of template.templateSpans) {
                const ref = span.expression;
                if (!ts.isPropertyAccessExpression(ref) || ref.name.text !== "symbol") {
                    key = undefined;
                    break;
                }
                const param = declaration(ref.expression);
                const element = param && ts.isVariableDeclaration(param) && ts.isVariableDeclarationList(param.parent) ? param.parent.parent : undefined;
                const token =
                    base && param === method.parameters[0]
                        ? baseType
                        : element && ts.isForOfStatement(element) && declaration(element.expression) === method.parameters[base ? 1 : 0]
                        ? type
                        : undefined;
                if (token === undefined) {
                    key = undefined;
                    break;
                }
                key += token + span.literal.text;
            }
            group.items.push({ node: input, key });
        }
    }
    return groups;
}
