import * as assert from "assert";
import * as fs from "fs";
import * as path from "path";
import * as ts from "typescript";
import { Script } from "vm";

class TestPointer {
    constructor(private id: string, public parser: TestPointer | null = null) {}
    isNull(): boolean {
        return this.id === "";
    }
    as(): TestPointer {
        return this;
    }
    getNullablePointer(): TestPointer | null {
        assert(!this.isNull(), "cannot read a null pointer");
        return this.parser;
    }
    getAddressBin(): string {
        return this.id;
    }
    equalsptr(other: TestPointer): boolean {
        return this.id === other.id;
    }
}

interface TestType {
    name: string;
}
const stringType = { name: "std::string" };
type Entries = Iterable<[TestType, TestPointer]>;
interface Parser {
    Type: { Int: number; String: number; Unknown: number };
    getType(pointer: TestPointer): number;
    setEnumParser(pointer: TestPointer): void;
    set(type: TestType, pointer: TestPointer): void;
    get(type: TestType): TestPointer;
    getParseOverride(type: TestType): TestPointer | null;
    has(type: TestType): boolean;
    setParseRule(type: TestType, pointer: TestPointer): void;
    getParseRule(type: TestType): TestPointer | null;
    load(symbols: { iterateParsers(): Entries; iterateParseRules(): Entries }): void;
}

// Evaluate the actual module with a fresh export object and fake symbols for each case.
// Compile once so all 3^7 layouts exercise the public getType() path inexpensively.
function parserFactory(): (symbols: Record<string, TestPointer>) => Parser {
    const filename = path.resolve(__dirname, "../commandparser.ts");
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
        compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.CommonJS },
    });
    const evaluate = new Script("(function (exports, require, console) {" + outputText + "\n})", { filename }).runInNewContext({});
    return symbols => {
        const output = {} as { commandParser: Parser };
        const modules: Record<string, unknown> = {
            "./bds/symbols": { proc: symbols },
            "./makefunc": {},
            "./nativeclass": {},
            "./core": { StaticPointer: TestPointer },
            "./nativetype": { CommandParameterNativeType: class {}, CxxString: stringType },
            "colors": { yellow: (s: string) => s },
        };
        evaluate(
            output,
            (id: string) => {
                if (!Object.prototype.hasOwnProperty.call(modules, id)) throw Error("Unmocked command parser dependency: " + id);
                return modules[id];
            },
            { error: () => undefined },
        );
        return output.commandParser;
    };
}

/** In a complete table the original parser picked the first address to attain the final maximum. */
function completeWinner(values: string[]): string {
    const counts = new Map<string, number>();
    for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
    const maximum = Math.max(...counts.values());
    const tied = [...counts.keys()].filter(value => counts.get(value) === maximum);
    return tied.reduce((first, next) => (values.lastIndexOf(first) < values.lastIndexOf(next) ? first : next));
}

/** Use different grammar symbols and type IDs, as the native registry does. */
function checkEnumBindings(): void {
    const name = path.resolve(__dirname, "../commandenum.ts");
    const exports = {} as typeof import("../commandenum");
    const ids = new Map<unknown, number>([[stringType, 24]]);
    const original = {};
    const hooked = {};
    const row = { tid: { id: 71 }, parser: original };
    const blockType = {};
    let open!: () => void;
    let registered = false;
    let classified = false;
    const modules: Record<string, unknown> = {
        "./bds/command": { CommandRegistry: {}, Command: { Block: blockType } },
        "./bds/commandorigin": { CommandOrigin: { ref: () => ({}) } },
        "./bds/typeid": {
            type_id: {
                register(_: unknown, target: unknown, id: number) {
                    ids.set(target, id);
                },
                clone(_: unknown, source: unknown, target: unknown) {
                    assert(ids.has(source));
                    ids.set(target, ids.get(source)!);
                },
            },
        },
        "./capi": { capi: { permaUtf8: (s: string) => s } },
        "./commandparser": {
            CommandMappedValue: class {
                constructor(_: unknown, symbol: string, public name = symbol) {}
            },
            commandParser: {
                Type: { Int: 1 },
                getType() {
                    if (!classified) throw Error("missing enum parser");
                    return 1;
                },
            },
        },
        "./core": {},
        "./cxxvector": { CxxVector: { make: () => ({}) } },
        "./event": {
            events: {
                serverOpen: {
                    on(callback: () => void) {
                        open = callback;
                    },
                },
            },
        },
        "./launcher": {
            bedrockServer: {
                commandRegistry: {
                    addEnumValues() {
                        registered = true;
                        return 0x300005;
                    },
                    enumLookup: { get: () => (registered ? 5 : null) },
                    enums: { get: () => row },
                    softEnumLookup: { get: () => 3 },
                },
            },
        },
        "./makefunc": { makefunc: { js: () => () => true, np: () => hooked } },
        "./nativeclass": { NativeClass: class {}, nativeClass: () => () => undefined, nativeField: () => () => undefined },
        "./nativetype": { CxxString: stringType, NativeType: { ctor: Symbol(), dtor: Symbol() } },
        "./util": {},
        colors: {},
    };
    const { outputText } = ts.transpileModule(fs.readFileSync(name, "utf8"), {
        compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.CommonJS, experimentalDecorators: true },
    });
    new Script(outputText, { filename: name }).runInNewContext({ exports, require: (id: string) => modules[id] });
    const raw = exports.CommandRawEnum.getInstance("test");
    assert.throws(() => raw.addValues(["a"]), /missing enum parser/);
    assert.strictEqual(row.parser, original);
    classified = true;
    const mapped = new exports.CommandStringEnum("test", "a");
    assert.strictEqual(row.parser, hooked);
    assert.strictEqual(ids.get(raw), 71);
    assert.strictEqual(ids.get(mapped), 71);
    assert.strictEqual(ids.get(exports.CommandSoftEnum.getInstance("names")), 24);
    open();
    assert.strictEqual(ids.get(blockType), 71);
}

export function checkParserBehavior(stringKey: string, enumKeys: string[]): void {
    checkEnumBindings();
    assert.strictEqual(new Set(enumKeys).size, 7);
    const create = parserFactory();
    const ids = ["A", "B", "C"];
    function table(values: string[], includeString = true): Record<string, TestPointer> {
        const entries: Record<string, TestPointer> = Object.create(null);
        if (includeString) entries[stringKey] = new TestPointer("string");
        for (const [i, value] of values.entries()) entries[enumKeys[i]] = new TestPointer(value);
        return entries;
    }

    for (let assignment = 0; assignment < 3 ** enumKeys.length; assignment++) {
        const values = enumKeys.map((_, i) => ids[Math.floor(assignment / 3 ** i) % 3]);
        const parser = create(table(values));
        const winner = completeWinner(values);
        for (const id of ids) assert.strictEqual(parser.getType(new TestPointer(id)), id === winner ? parser.Type.Int : parser.Type.Unknown, values.join(""));
        assert.strictEqual(parser.getType(new TestPointer("string")), parser.Type.String);
        assert.strictEqual(parser.getType(new TestPointer("other")), parser.Type.Unknown);
    }

    const incomplete = table([]);
    const verified = create({ ...incomplete, "CommandRegistry::parseEnum (32-bit value)": new TestPointer("int32") });
    assert.strictEqual(verified.getType(new TestPointer("int32")), verified.Type.Int);
    assert.strictEqual(verified.getType(new TestPointer("byte")), verified.Type.Unknown);
    assert.strictEqual(verified.getType(new TestPointer("string")), verified.Type.String);
    const parser = create(incomplete);
    assert.strictEqual(parser.getType(new TestPointer("string")), parser.Type.String);
    assert.throws(() => parser.getType(new TestPointer("A")), /Cannot identify/);
    // 3 A, 1 B, 1 C, 2 absent: a runner-up can tie the leader.
    Object.assign(incomplete, table(["A", "A", "A", "B", "C"]));
    assert.throws(() => parser.getType(new TestPointer("A")), /Cannot identify/);
    incomplete[enumKeys[5]] = new TestPointer("A");
    assert.strictEqual(parser.getType(new TestPointer("A")), parser.Type.Int);
    assert.strictEqual(parser.getType(new TestPointer("B")), parser.Type.Unknown);

    const noString = table(["A", "A", "A", "A"], false);
    const partial = create(noString);
    assert.strictEqual(partial.getType(new TestPointer("A")), partial.Type.Int);
    assert.throws(() => partial.getType(new TestPointer("other")), /string parser symbol/);
    noString[stringKey] = new TestPointer("string");
    assert.strictEqual(partial.getType(new TestPointer("string")), partial.Type.String);
    assert.strictEqual(partial.getType(new TestPointer("other")), partial.Type.Unknown);

    const native = create(table([], false));
    const nativeParser = new TestPointer("string");
    const stringRule = new TestPointer("string rule");
    native.setParseRule(stringType, new TestPointer(""));
    assert.throws(() => native.get(stringType), /null parse rule/);
    native.setParseRule(stringType, stringRule);
    assert(native.has(stringType));
    assert.throws(() => native.get(stringType), /no initialized parser/);
    assert.strictEqual(native.getParseOverride(stringType), null);
    const boolType = { name: "bool" };
    const boolRule = new TestPointer("native bool rule", null);
    native.setParseRule(boolType, boolRule);
    assert(native.has(boolType));
    assert.strictEqual(native.getParseRule(boolType), boolRule);
    assert.strictEqual(native.getParseOverride(boolType), null);
    assert.throws(() => native.get(boolType), /no initialized parser/);
    stringRule.parser = nativeParser;
    assert.strictEqual(native.get(stringType), nativeParser);
    assert.strictEqual(native.getType(nativeParser), native.Type.String);
    assert.strictEqual(native.getParseOverride(stringType), null);
    const custom = new TestPointer("custom override");
    native.set(stringType, custom);
    assert.strictEqual(native.get(stringType), custom);
    assert.strictEqual(native.getParseOverride(stringType), custom);
    assert.strictEqual(native.getType(nativeParser), native.Type.String);

    const override = create(table([]));
    override.setEnumParser(new TestPointer("override"));
    assert.strictEqual(override.getType(new TestPointer("override")), override.Type.Int);
    override.setEnumParser(new TestPointer("string"));
    assert.strictEqual(override.getType(new TestPointer("string")), override.Type.String);

    const existing = { name: "existing" },
        added = { name: "added" };
    const originalParser = new TestPointer("original parser"),
        originalRule = new TestPointer("original rule");
    const newParser = new TestPointer("new parser"),
        newRule = new TestPointer("new rule");
    const registry = create(table([]));
    registry.set(existing, originalParser);
    registry.setParseRule(existing, originalRule);
    function* entries(value: TestPointer, fail: boolean): IterableIterator<[TestType, TestPointer]> {
        yield [existing, value];
        yield [added, value];
        if (fail) throw Error("interrupted iterator");
    }
    for (const failing of ["parser", "rule"]) {
        assert.throws(
            () =>
                registry.load({
                    iterateParsers: () => entries(newParser, failing === "parser"),
                    iterateParseRules: () => entries(newRule, failing === "rule"),
                }),
            /interrupted iterator/,
        );
        assert.strictEqual(registry.get(existing), originalParser);
        assert.strictEqual(registry.getParseRule(existing), originalRule);
        assert.strictEqual(registry.has(added), false);
        assert.strictEqual(registry.getParseRule(added), null);
    }
    registry.load({ iterateParsers: () => entries(newParser, false), iterateParseRules: () => entries(newRule, false) });
    for (const type of [existing, added]) {
        assert.strictEqual(registry.get(type), newParser);
        assert.strictEqual(registry.getParseRule(type), newRule);
    }
}
