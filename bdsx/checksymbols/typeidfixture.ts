import * as assert from "assert";
import * as fs from "fs";
import * as path from "path";
import * as ts from "typescript";
import { Script } from "vm";

interface TypeKey {
    name: string;
    symbol: string;
}
type Counter = { getValue(): number; increase(): number };
interface Id {
    id: number;
}
interface TypeIdLookup {
    (base: TypeKey, type: TypeKey): Id;
    register(base: TypeKey, type: TypeKey, id: number): void;
    clone(base: TypeKey, from: TypeKey, to: TypeKey): void;
    load(symbols: Requests): void;
    prepareLoad(symbols: Requests): () => void;
}
interface Requests {
    addCounterSymbol(base: TypeKey): void;
    addTypeIdPtrSymbols(base: TypeKey, types: TypeKey[]): void;
    addTypeIdFnSymbols(base: TypeKey, types: TypeKey[]): void;
}

function loadMocked<T>(file: string, modules: Record<string, unknown>): T {
    const filename = path.resolve(__dirname, "../bds", file);
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
        compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.CommonJS, experimentalDecorators: true },
    });
    const exports = {};
    new Script(outputText, { filename }).runInNewContext({
        exports,
        console: { error: () => undefined },
        require(id: string) {
            if (!Object.prototype.hasOwnProperty.call(modules, id)) throw Error("Unmocked type-ID dependency: " + id);
            return modules[id];
        },
    });
    return exports as T;
}

export function checkTypeIds(): void {
    const available = new Map<string, unknown>();
    const lookedUp: string[] = [];
    const proc = new Proxy(
        {},
        {
            get(_target, key: string) {
                lookedUp.push(key);
                if (!available.has(key)) throw Error("Symbol not found: " + key);
                return available.get(key);
            },
        },
    );
    const { CommandSymbols } = loadMocked<{ CommandSymbols: new () => Requests }>("cmdsymbolloader.ts", {
        "./symbols": { proc },
        "colors": { red: (s: string) => s },
    });
    let functionCalls = 0;
    const { HasTypeId, type_id, typeid_t } = loadMocked<{ HasTypeId: new () => object; type_id: TypeIdLookup; typeid_t: new () => Id }>("typeid.ts", {
        "../nativeclass": {
            NativeClass: class {},
            AbstractClass: class {},
            NativeStruct: class {},
            nativeField: () => () => undefined,
            nativeClass: () => () => undefined,
        },
        "../nativetype": { uint16_t: {} },
        "../makefunc": {
            makefunc: {
                js: (fn: () => Id) => () => {
                    functionCalls++;
                    return fn();
                },
            },
        },
    });
    class First extends HasTypeId {
        static symbol = "VFirst@@";
    }
    class Second extends First {
        static symbol = "VSecond@@";
    }
    const builtin: TypeKey = { name: "Builtin", symbol: "H" };
    const second: TypeKey = { name: "SecondType", symbol: "M" };
    const custom: TypeKey = { name: "Custom", symbol: "VCustom@@" };
    const clone: TypeKey = { name: "Clone", symbol: "VClone@@" };
    type_id.register(First, builtin, 11);
    type_id.register(Second, builtin, 22);
    assert.strictEqual(type_id(First, builtin).id, 11);
    assert.strictEqual(type_id(Second, builtin).id, 22);

    let increments = 0;
    const counter: Counter = { getValue: () => 100 + increments, increase: () => 101 + increments++ };
    function counterKey(base: TypeKey): string {
        return `?storage@?1??_getCounter@?$typeid_t@${base.symbol}@Bedrock@@CAAEAU?$atomic@G@std@@XZ@4U45@A`;
    }
    function pointerKey(type: TypeKey): string {
        return `?id@?1???$type_id@${First.symbol}${type.symbol}@Bedrock@@YA?AV?$typeid_t@${First.symbol}@1@XZ@4V21@A`;
    }
    function functionKey(type: TypeKey): string {
        return `??$type_id@${First.symbol}${type.symbol}@Bedrock@@YA?AV?$typeid_t@${First.symbol}@0@XZ`;
    }
    function id(value: number): Id {
        return Object.assign(new typeid_t(), { id: value });
    }
    available.set(counterKey(First), { as: () => counter });
    available.set(pointerKey(builtin), { as: () => id(31) });
    const required = new CommandSymbols();
    required.addCounterSymbol(First);
    required.addTypeIdPtrSymbols(First, [builtin, second]);
    assert.throws(() => type_id.load(required), /SecondType/);
    assert.strictEqual(type_id(First, builtin).id, 11);
    assert.throws(() => type_id(First, custom), /before launch/);
    assert.strictEqual(increments, 0);

    available.set(pointerKey(second), { as: () => id(32) });
    required.addCounterSymbol(Second);
    assert.throws(() => type_id.load(required), /Second@@/);
    assert.strictEqual(type_id(First, builtin).id, 11);
    let secondIncrements = 0;
    const secondCounter: Counter = { getValue: () => 200 + secondIncrements, increase: () => 201 + secondIncrements++ };
    available.set(counterKey(Second), { as: () => secondCounter });
    const publish = type_id.prepareLoad(required);
    assert.strictEqual(type_id(First, builtin).id, 11);
    publish();
    assert.strictEqual(type_id(First, builtin).id, 31);
    assert.strictEqual(type_id(First, second).id, 32);
    assert.strictEqual(type_id(Second, builtin).id, 22);
    assert.strictEqual(increments, 0);

    // If both forms were requested, a function is sufficient and its evaluation stays lazy.
    const alternate = new CommandSymbols();
    alternate.addCounterSymbol(First);
    alternate.addTypeIdFnSymbols(First, [second]);
    alternate.addTypeIdPtrSymbols(First, [second]);
    available.delete(pointerKey(second));
    available.set(functionKey(second), () => id(46));
    type_id.load(alternate);
    assert.strictEqual(functionCalls, 0);
    type_id.clone(First, second, clone);
    assert.strictEqual(type_id(First, second).id, 46);
    assert.strictEqual(type_id(First, clone).id, 46);
    assert.strictEqual(functionCalls, 1);
    available.set(pointerKey(second), { as: () => id(47) });
    type_id.load(alternate);
    assert.strictEqual(type_id(First, second).id, 47);
    assert.strictEqual(functionCalls, 1);
    assert.strictEqual(increments, 0);
    lookedUp.length = 0;
    assert.strictEqual(type_id(First, custom).id, 100);
    assert.strictEqual(type_id(First, custom).id, 100);
    assert.strictEqual(type_id(Second, custom).id, 200);
    assert.strictEqual(type_id(Second, custom).id, 200);
    assert.strictEqual(increments, 1);
    assert.strictEqual(secondIncrements, 1);
    assert.strictEqual(lookedUp.length, 0);
}
