import * as assert from "assert";
import * as fs from "fs";
import * as path from "path";
import * as ts from "typescript";
import { Script } from "vm";

/** Run the original startup check and command factories with a synthetic symbol table. */
export function checkCommandAbi(): void {
    const filename = path.resolve(__dirname, "../bds/command.ts");
    const source = ts.createSourceFile(filename, fs.readFileSync(filename, "utf8"), ts.ScriptTarget.ES2017, true);
    const names = new Set(["CommandPosition", "CommandPositionFloat", "CommandVFTable", "verifyCommandVftable"]);
    const selected = source.statements.filter(node => {
        if (ts.isClassDeclaration(node) || ts.isFunctionDeclaration(node)) return !!node.name && names.has(node.name.text);
        return ts.isExpressionStatement(node) && ts.isCallExpression(node.expression) && node.expression.expression.getText(source) === "verifyCommandVftable";
    });
    assert.strictEqual(selected.length, 5, "expected the position classes, table view, validator and its startup invocation");
    const { outputText } = ts.transpileModule(selected.map(node => node.getText(source)).join("\n"), {
        compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.CommonJS, experimentalDecorators: true },
    });
    const script = new Script(outputText, { filename });
    const tableName = "??_7HelpCommand@@6B@";
    const keys = {
        destructor: "??_GHelpCommand@@UEAAPEAXI@Z",
        collectOptionalArguments: "?collectOptionalArguments@Command@@MEAA_NXZ",
        execute: "?execute@HelpCommand@@UEBAXAEBVCommandOrigin@@AEAVCommandOutput@@@Z",
    };
    type Slot = keyof typeof keys;
    class Pointer {
        constructor(readonly label: string) {}
        equalsptr(other: Pointer | null): boolean {
            return other?.label === this.label;
        }
    }
    class NativeStruct {
        static construct(): NativeStruct {
            return new this();
        }
    }
    type Exports = Pick<typeof import("../bds/command"), "CommandPosition" | "CommandPositionFloat" | "CommandVFTable">;
    function run(badSlot?: Slot, missing?: string, nullSlot = false): Exports {
        const table: Record<string, Pointer | null> = {};
        const fields: string[] = [];
        const exports = Object.create(null) as Exports;
        const symbols: Record<string, unknown> = {
            [tableName]: {
                as: (type: unknown) => {
                    assert.strictEqual(type, exports.CommandVFTable);
                    assert.deepStrictEqual(fields, Object.keys(keys));
                    return table;
                },
            },
        };
        for (const [slot, key] of Object.entries(keys)) {
            symbols[key] = new Pointer(slot);
            table[slot] = slot !== badSlot ? new Pointer(slot) : nullSlot ? null : new Pointer("other");
        }
        if (missing !== undefined) delete symbols[missing];
        script.runInNewContext({
            exports,
            NativeStruct,
            CommandParameterType: { symbol: Symbol() },
            NativeType: { ctor: Symbol() },
            nativeField: (fieldType: unknown) => (_prototype: object, key: string) => {
                if (fieldType === Pointer) fields.push(key);
            },
            nativeClass: () => () => undefined,
            float32_t: {},
            bool_t: {},
            VoidPointer: Pointer,
            proc: new Proxy(symbols, {
                get(target, key: string) {
                    if (!Object.prototype.hasOwnProperty.call(target, key)) throw Error("Symbol not found: " + key);
                    return target[key];
                },
            }),
        });
        return exports;
    }

    const { CommandPosition, CommandPositionFloat } = run();
    const coords = [1.5, true, -2.25, false, 0, true, true] as const;
    const float = CommandPositionFloat.create(...coords);
    assert(float instanceof CommandPositionFloat);
    assert(float instanceof CommandPosition);
    assert.deepStrictEqual([float.x, float.isXRelative, float.y, float.isYRelative, float.z, float.isZRelative, float.local], coords);
    assert.strictEqual(CommandPosition.create(...coords).constructor, CommandPosition);

    for (const slot of Object.keys(keys) as Slot[]) {
        assert.throws(() => run(slot), { message: "HelpCommand virtual table mismatch at " + slot });
    }
    assert.throws(() => run("execute", undefined, true), { message: "HelpCommand virtual table mismatch at execute" });
    for (const key of [tableName, ...Object.values(keys)]) {
        assert.throws(() => run(undefined, key), { message: "Symbol not found: " + key });
    }
}
