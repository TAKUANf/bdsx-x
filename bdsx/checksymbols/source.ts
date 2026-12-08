import * as path from "path";
import * as ts from "typescript";
import { commandGroups } from "./commands";

type Api = "proc" | "vftable" | "procHacker" | "pdbcache";
export type LookupKind = "proc" | "vftable" | "pdbcache";

export interface Lookup {
    kind: LookupKind;
    key?: string;
    probe: boolean;
    location: string;
    expression: string;
    expansion?: string;
    closed?: boolean;
}

const keyArgument = new Map<string, number>([
    ["js", 0],
    ["hooking", 0],
    ["hookingRaw", 0],
    ["hookingRawWithoutOriginal", 0],
    ["hookingRawWithOriginal", 0],
    ["hookingRawWithCallOriginal", 0],
    ["write", 0],
    ["saveAndWrite", 0],
    ["nopping", 1],
    ["patching", 1],
]);

function unwrap(expr: ts.Expression): ts.Expression {
    while (
        ts.isParenthesizedExpression(expr) ||
        ts.isAsExpression(expr) ||
        ts.isSatisfiesExpression(expr) ||
        ts.isTypeAssertionExpression(expr) ||
        ts.isNonNullExpression(expr)
    ) {
        expr = expr.expression;
    }
    return expr;
}

function constValue(symbol: ts.Symbol | undefined): ts.Expression | undefined {
    const decl = symbol?.valueDeclaration;
    if (decl && ts.isVariableDeclaration(decl) && ts.isVariableDeclarationList(decl.parent) && (decl.parent.flags & ts.NodeFlags.Const) !== 0) {
        return decl.initializer;
    }
    return undefined;
}

function access(expr: ts.Expression): expr is ts.ElementAccessExpression | ts.PropertyAccessExpression {
    return ts.isElementAccessExpression(expr) || ts.isPropertyAccessExpression(expr);
}

/** Inventory runtime-source lookups without loading any of the source modules. */
export function collectLookups(bdsxDir: string): { files: number; lookups: Lookup[]; commandRegistrations: number } {
    const project = path.dirname(bdsxDir);
    const runtimeSources = ["*.ts", "bds/**/*.ts", "event_impl/**/*.ts", "asm/**/*.ts", "externs/**/*.ts", "serverform/**/*.ts", "storage/**/*.ts", "util/**/*.ts"];
    const files = ts.sys
        .readDirectory(bdsxDir, [".ts"], undefined, runtimeSources)
        .filter(file => !file.endsWith(".d.ts") && path.resolve(file) !== path.join(bdsxDir, "checksymbols.ts"));
    const program = ts.createProgram(files, { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.CommonJS, experimentalDecorators: true, noEmit: true });
    const checker = program.getTypeChecker();
    const bindings = new Map<ts.Symbol, Api>();
    const implementations = new Set<ts.SourceFile>();
    const lookups: Lookup[] = [];
    const calls: ts.CallExpression[] = [];
    const forwardingNames = new Set<string>();
    const forwarded = new Map<ts.Node, { index: number; kind: LookupKind; array: boolean; probe: boolean; sites: Lookup[] }[]>();

    function unalias(symbol: ts.Symbol | undefined): ts.Symbol | undefined {
        return symbol && (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol;
    }

    const modules: [string, Record<string, Api>][] = [
        ["bds/symbols", { proc: "proc", proc2: "proc" }],
        ["prochacker", { procHacker: "procHacker" }],
        ["pdbcache", { pdbcache: "pdbcache" }],
        ["bds/proc", { proc: "proc", proc2: "proc", procHacker: "procHacker" }],
    ];
    for (const [name, exports] of modules) {
        const source = program.getSourceFile(path.join(bdsxDir, name + ".ts"));
        if (!source) {
            if (name === "bds/proc") continue; // optional legacy re-export
            throw Error("Missing lookup API source: " + name);
        }
        const symbol = checker.getSymbolAtLocation(source);
        if (!symbol) throw Error("Cannot read exports of " + name);
        const available = checker.getExportsOfModule(symbol);
        for (const [key, api] of Object.entries(exports)) {
            const exported = unalias(available.find(item => item.name === key));
            if (!exported) throw Error("Missing lookup API export: " + name + "." + key);
            bindings.set(exported, api);
        }
        implementations.add(source);
    }

    function staticString(expression: ts.Expression | undefined, seen = new Set<ts.Symbol>()): string | undefined {
        if (!expression) return undefined;
        const expr = unwrap(expression);
        if (ts.isStringLiteralLike(expr)) return expr.text;
        if (ts.isIdentifier(expr)) {
            const symbol = unalias(checker.getSymbolAtLocation(expr));
            if (!symbol || seen.has(symbol)) return undefined;
            seen.add(symbol);
            return staticString(constValue(symbol), seen);
        }
        if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.PlusToken) {
            const left = staticString(expr.left, new Set(seen));
            const right = staticString(expr.right, seen);
            if (left !== undefined && right !== undefined) return left + right;
        }
        if (ts.isTemplateExpression(expr)) {
            let value = expr.head.text;
            for (const span of expr.templateSpans) {
                const part = staticString(span.expression, new Set(seen));
                if (part === undefined) return undefined;
                value += part + span.literal.text;
            }
            return value;
        }
        return undefined;
    }

    function memberName(expr: ts.ElementAccessExpression | ts.PropertyAccessExpression): string | undefined {
        return ts.isPropertyAccessExpression(expr) ? expr.name.text : staticString(expr.argumentExpression);
    }

    function literalArray(expression: ts.Expression | undefined, seen = new Set<ts.Symbol>()): ts.ArrayLiteralExpression | undefined {
        if (!expression) return undefined;
        const expr = unwrap(expression);
        if (ts.isArrayLiteralExpression(expr)) return expr;
        if (!ts.isIdentifier(expr)) return undefined;
        const symbol = unalias(checker.getSymbolAtLocation(expr));
        if (!symbol || seen.has(symbol)) return undefined;
        seen.add(symbol);
        return literalArray(constValue(symbol), seen);
    }

    function requiredBinding(expr: ts.Expression, name: string): Api | undefined {
        const base = unwrap(expr);
        if (!ts.isCallExpression(base) || !ts.isIdentifier(base.expression) || base.expression.text !== "require" || base.arguments.length !== 1) return undefined;
        const specifier = staticString(base.arguments[0]);
        if (!specifier) return undefined;
        const resolved = ts.resolveModuleName(specifier, base.getSourceFile().fileName, program.getCompilerOptions(), ts.sys).resolvedModule;
        const source = resolved && program.getSourceFile(resolved.resolvedFileName);
        const module = source && checker.getSymbolAtLocation(source);
        const exported = unalias(module && checker.getExportsOfModule(module).find(item => item.name === name));
        return exported && bindings.get(exported);
    }

    const roles = new Map<ts.Expression, Api | undefined>();
    function apiOf(expression: ts.Expression): Api | undefined {
        const expr = unwrap(expression);
        if (roles.has(expr)) return roles.get(expr);
        roles.set(expr, undefined); // terminate cycles in local aliases
        let api: Api | undefined;
        if (ts.isIdentifier(expr) || ts.isPropertyAccessExpression(expr)) {
            const symbol = unalias(checker.getSymbolAtLocation(ts.isIdentifier(expr) ? expr : expr.name));
            api = symbol && bindings.get(symbol);
            if (!api && ts.isIdentifier(expr)) {
                const initializer = constValue(symbol);
                if (initializer) api = apiOf(initializer);
                const decl = symbol?.valueDeclaration;
                if (decl && ts.isBindingElement(decl) && ts.isObjectBindingPattern(decl.parent)) {
                    const variable = decl.parent.parent;
                    const key = decl.propertyName || decl.name;
                    if (ts.isVariableDeclaration(variable) && variable.initializer && ts.isIdentifier(key)) api = requiredBinding(variable.initializer, key.text);
                }
            }
        }
        if (!api && access(expr)) {
            const name = memberName(expr);
            const base = unwrap(expr.expression);
            if (name === "vftable" && apiOf(base) === "proc") api = "vftable";
            if (!api && name) {
                const alias = ts.isIdentifier(base) ? constValue(unalias(checker.getSymbolAtLocation(base))) : undefined;
                api = requiredBinding(alias || base, name);
            }
        }
        roles.set(expr, api);
        return api;
    }

    function record(node: ts.Node, kind: LookupKind, key?: string, probe = false, expansion?: string): Lookup {
        const source = node.getSourceFile();
        const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));
        const location = path.relative(project, source.fileName).split(path.sep).join("/") + ":" + (line + 1) + ":" + (character + 1);
        const lookup = { kind, key, probe, location, expansion, expression: node.getText(source).replace(/\s+/g, " ").slice(0, 130) };
        lookups.push(lookup);
        return lookup;
    }

    function escaped(expr: ts.Expression): void {
        const api = apiOf(expr);
        if (api) record(expr, api === "procHacker" ? "proc" : api);
    }

    // A missing enum-parser candidate is skipped before its address is read.
    function skipsAbsentKey(loop: ts.ForOfStatement, read: ts.Node, key: ts.Identifier, kind: LookupKind): boolean {
        if (!ts.isBlock(loop.statement) || !ts.isVariableDeclarationList(loop.initializer) || !(loop.initializer.flags & ts.NodeFlags.Const)) return false;
        let statement = read;
        while (statement.parent && statement.parent !== loop.statement) statement = statement.parent;
        const statements = loop.statement.statements;
        const guard = statements[statements.indexOf(statement as ts.Statement) - 1];
        if (!guard || !ts.isIfStatement(guard) || guard.elseStatement) return false;
        const condition = unwrap(guard.expression);
        if (!ts.isPrefixUnaryExpression(condition) || condition.operator !== ts.SyntaxKind.ExclamationToken) return false;
        const test = unwrap(condition.operand);
        if (!ts.isBinaryExpression(test) || test.operatorToken.kind !== ts.SyntaxKind.InKeyword || apiOf(test.right) !== kind) return false;
        if (!ts.isIdentifier(test.left) || checker.getSymbolAtLocation(test.left) !== checker.getSymbolAtLocation(key)) return false;
        const body = guard.thenStatement;
        const last = ts.isBlock(body) ? body.statements[body.statements.length - 1] : body;
        return !!last && ts.isContinueStatement(last) && !last.label;
    }

    function recordKey(node: ts.Node, kind: LookupKind, arg: ts.Expression | undefined, probe = false): void {
        const site = record(node, kind, staticString(arg), probe);
        if (!arg || !ts.isIdentifier(arg)) return;
        let declaration = checker.getSymbolAtLocation(arg)?.valueDeclaration;
        let array = false;
        if (declaration && ts.isVariableDeclaration(declaration) && ts.isVariableDeclarationList(declaration.parent)) {
            const loop = declaration.parent.parent;
            if (!ts.isForOfStatement(loop) || !ts.isIdentifier(loop.expression)) return;
            probe ||= skipsAbsentKey(loop, node, arg, kind);
            declaration = checker.getSymbolAtLocation(loop.expression)?.valueDeclaration;
            array = true;
        }
        if (!declaration || !ts.isParameter(declaration)) return;
        const owner = declaration.parent;
        if (!owner.name || !ts.isIdentifier(owner.name)) return;
        forwardingNames.add(owner.name.text);
        const index = owner.parameters.indexOf(declaration);
        const list = forwarded.get(owner) || [];
        const existing = list.find(item => item.index === index && item.kind === kind && item.array === array && item.probe === probe);
        if (existing) existing.sites.push(site);
        else {
            list.push({ index, kind, array, probe, sites: [site] });
            forwarded.set(owner, list);
        }
    }

    function visit(node: ts.Node): void {
        if (ts.isTypeNode(node)) return;
        if (ts.isCallExpression(node)) {
            calls.push(node);
            const callee = unwrap(node.expression);
            if (access(callee)) {
                const api = apiOf(callee.expression);
                const name = memberName(callee);
                if (api === "procHacker") {
                    if (name === "jsv") {
                        const table = staticString(node.arguments[0]);
                        const member = staticString(node.arguments[1]);
                        record(node, "vftable", table !== undefined && member !== undefined ? table + "\\" + member : undefined);
                    } else {
                        const index = name !== undefined ? keyArgument.get(name) : undefined;
                        const arg = index === undefined ? undefined : node.arguments[index];
                        recordKey(arg || node, "proc", arg);
                    }
                } else if (api === "pdbcache" && name !== "readKeys") {
                    recordKey(node, "pdbcache", name === "search" ? node.arguments[0] : undefined);
                }
            }
        } else if (ts.isElementAccessExpression(node) || ts.isPropertyAccessExpression(node)) {
            const api = apiOf(node.expression);
            const key = memberName(node);
            if (api === "proc" || api === "vftable") {
                if (api !== "proc" || key !== "vftable") {
                    if (ts.isElementAccessExpression(node)) recordKey(node, api, node.argumentExpression);
                    else record(node, api, key);
                }
            } else if (api && !(ts.isCallExpression(node.parent) && node.parent.expression === node)) {
                record(node, api === "procHacker" ? "proc" : api); // detached or computed API method
            }
        } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.InKeyword) {
            const api = apiOf(node.right);
            if (api === "proc" || api === "vftable") recordKey(node, api, node.left, true);
        } else if (ts.isVariableDeclaration(node) && node.initializer && (!ts.isIdentifier(node.name) || (node.parent.flags & ts.NodeFlags.Const) === 0)) {
            escaped(node.initializer);
        } else if (ts.isReturnStatement(node) || ts.isExportAssignment(node) || ts.isSpreadAssignment(node) || ts.isSpreadElement(node)) {
            if (node.expression) escaped(node.expression);
        } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
            escaped(node.right);
        } else if (ts.isPropertyAssignment(node)) {
            escaped(node.initializer);
        } else if (ts.isShorthandPropertyAssignment(node)) {
            escaped(node.name);
        }
        if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
            for (const arg of node.arguments || []) escaped(arg);
        }
        ts.forEachChild(node, visit);
    }
    let scanned = 0;
    for (const file of files.sort()) {
        const source = program.getSourceFile(file)!;
        if (implementations.has(source)) continue;
        const errors = program.getSyntacticDiagnostics(source);
        if (errors.length) throw Error(file + ": " + ts.flattenDiagnosticMessageText(errors[0].messageText, "\n"));
        scanned++;
        visit(source);
    }
    function referencesOnly(id: ts.Identifier, allowed: (node: ts.Identifier) => boolean): boolean {
        const sym = checker.getSymbolAtLocation(id);
        function check(node: ts.Node): boolean {
            if (ts.isIdentifier(node) && node !== id && node.text === id.text && !allowed(node)) {
                const bound = ts.isShorthandPropertyAssignment(node.parent)
                    ? checker.getShorthandAssignmentValueSymbol(node.parent)
                    : ts.isExportSpecifier(node.parent)
                    ? checker.getExportSpecifierLocalTargetSymbol(node.parent)
                    : checker.getSymbolAtLocation(node);
                if (bound === sym) return true;
            }
            return ts.forEachChild(node, check) === true;
        }
        return !check(id.getSourceFile());
    }
    function fixedPrivateArray(owner: ts.Node, index: number, call: ts.CallExpression, arg: ts.Expression): boolean {
        if (!ts.isFunctionDeclaration(owner) || !owner.name || owner.modifiers?.some(mod => mod.kind === ts.SyntaxKind.ExportKeyword)) return false;
        if (!referencesOnly(owner.name, id => id === call.expression)) return false;
        const param = owner.parameters[index].name;
        if (
            !ts.isIdentifier(param) ||
            !referencesOnly(
                param,
                id =>
                    (ts.isForOfStatement(id.parent) && id.parent.expression === id) ||
                    (ts.isPropertyAccessExpression(id.parent) &&
                        id.parent.expression === id &&
                        id.parent.name.text === "length" &&
                        (ts.isTemplateSpan(id.parent.parent) ||
                            (ts.isBinaryExpression(id.parent.parent) && id.parent.parent.operatorToken.kind < ts.SyntaxKind.FirstAssignment))),
            )
        )
            return false;
        if (ts.isArrayLiteralExpression(arg)) return true;
        if (!ts.isIdentifier(arg)) return false;
        const decl = checker.getSymbolAtLocation(arg)?.valueDeclaration;
        return (
            !!decl &&
            ts.isVariableDeclaration(decl) &&
            ts.isIdentifier(decl.name) &&
            !!decl.initializer &&
            ts.isArrayLiteralExpression(decl.initializer) &&
            !(ts.isVariableStatement(decl.parent.parent) && decl.parent.parent.modifiers?.some(mod => mod.kind === ts.SyntaxKind.ExportKeyword)) &&
            referencesOnly(decl.name, id => id === arg)
        );
    }
    // A private function with one immutable literal-array input has a finite name set.
    // Public wrappers keep their dynamic diagnostic in addition to known callers.
    for (const call of calls) {
        const callee = unwrap(call.expression);
        const name = ts.isIdentifier(callee) ? callee.text : access(callee) ? memberName(callee) : undefined;
        if (!name || !forwardingNames.has(name)) continue;
        const declaration = checker.getResolvedSignature(call)?.declaration;
        if (!declaration) continue;
        for (const item of forwarded.get(declaration) || []) {
            const arg = call.arguments[item.index];
            if (!arg) continue;
            const candidates = item.array ? literalArray(arg)?.elements || [] : [arg];
            if (
                item.array &&
                candidates.length &&
                candidates.every(candidate => staticString(candidate) !== undefined) &&
                fixedPrivateArray(declaration, item.index, call, arg)
            ) {
                for (const site of item.sites) site.closed = true;
            }
            for (const candidate of candidates) {
                const key = staticString(candidate);
                if (key !== undefined) record(candidate, item.kind, key, item.probe, item.array ? "array candidate" : "wrapper argument");
            }
        }
    }
    const commands = commandGroups(program, bdsxDir);
    for (const group of commands) {
        for (const item of group.items) record(item.node, "proc", item.key, false, "command " + group.family);
    }
    return { files: scanned, lookups, commandRegistrations: commands.length };
}
