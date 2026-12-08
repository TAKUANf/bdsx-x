import { CommandSymbols } from "./bds/cmdsymbolloader";
import { proc } from "./bds/symbols";
import { NativePointer, StaticPointer, VoidPointer } from "./core";
import { makefunc } from "./makefunc";
import { NativeClass } from "./nativeclass";
import { CommandParameterNativeType, CxxString, NativeType, Type as DataType, Type } from "./nativetype";
import * as colors from "colors";

/**
 * For finding the default enum parser.
 * There is no default parser symbol, but many parsers refer to the default parser.
 */
function resolveDefaultEnumParser(symbols: readonly string[]): NativePointer {
    interface Item {
        addr: NativePointer;
        count: number;
        symbol: string;
    }
    let maximum: Item | undefined;
    let missing = 0;
    const map = new Map<string, Item>();
    for (const symbol of symbols) {
        if (!(symbol in proc)) {
            ++missing;
            continue;
        }
        const addr = proc[symbol];
        const addrbin = addr.getAddressBin();
        let item = map.get(addrbin);
        if (item === undefined) {
            map.set(addrbin, (item = { count: 1, addr, symbol }));
        } else {
            ++item.count;
        }
        if (maximum === undefined || item.count > maximum.count) {
            maximum = item;
        }
    }
    let runnerUpCount = 0;
    for (const item of map.values()) {
        if (item !== maximum) {
            runnerUpCount = Math.max(runnerUpCount, item.count);
            console.error(colors.yellow(`[BDSX] Different enum parser: ${item.symbol}`));
        }
    }
    // For a partial symbol set, use a result only if resolving the missing symbols could not change the winner.
    if (maximum === undefined || (missing !== 0 && maximum.count <= runnerUpCount + missing)) {
        throw Error(`Cannot identify the default command enum parser (${symbols.length - missing}/${symbols.length} symbols found)`);
    }
    return maximum.addr;
}

const parsers = new Map<DataType<any>, VoidPointer>();
const parseRules = new Map<DataType<any>, VoidPointer>();
// BDSX manifest alias for the callback that writes a 32-bit enum value, registered by /difficulty on 1.26.66.1.
const intEnumParserSymbol = "CommandRegistry::parseEnum (32-bit value)";
const stringParserSymbol =
    "??$parse@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z";
const enumParserSymbols = [
    "??$parseEnum@W4Mode@ExecuteCommand@@U?$DefaultIdConverter@W4Mode@ExecuteCommand@@@CommandRegistry@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z",
    "??$parseEnum@W4DebuggerAction@ScriptDebugCommand@@U?$DefaultIdConverter@W4DebuggerAction@ScriptDebugCommand@@@CommandRegistry@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z",
    "??$parseEnum@W4ActionType@ResourceUriCommand@@U?$DefaultIdConverter@W4ActionType@ResourceUriCommand@@@CommandRegistry@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z",
    "??$parseEnum@W4StructureActionType@@U?$DefaultIdConverter@W4StructureActionType@@@CommandRegistry@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z",
    "??$parseEnum@W4WatchdogAction@ScriptDebugCommand@@U?$DefaultIdConverter@W4WatchdogAction@ScriptDebugCommand@@@CommandRegistry@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z",
    "??$parseEnum@W4Biomes@LocateCommandUtil@@U?$DefaultIdConverter@W4Biomes@LocateCommandUtil@@@CommandRegistry@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z",
    "??$parseEnum@W4ActorLocation@@U?$DefaultIdConverter@W4ActorLocation@@@CommandRegistry@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z",
];
let enumParser: VoidPointer | undefined;

function passNativeTypeCtorParams<T>(
    type: Type<T>,
): [
    number,
    number,
    (v: unknown) => boolean,
    ((v: unknown) => boolean) | undefined,
    (ptr: StaticPointer, offset?: number) => T,
    (ptr: StaticPointer, v: T, offset?: number) => void,
    (stackptr: StaticPointer, offset?: number) => T | null,
    (stackptr: StaticPointer, param: T extends VoidPointer ? T | null : T, offset?: number) => void,
    (ptr: StaticPointer) => void,
    (ptr: StaticPointer) => void,
    (to: StaticPointer, from: StaticPointer) => void,
    (to: StaticPointer, from: StaticPointer) => void,
] {
    if (NativeClass.isNativeClassType(type)) {
        return [
            type[NativeType.size],
            type[NativeType.align],
            v => type.isTypeOf(v),
            v => type.isTypeOfWeak(v),
            (ptr, offset) => type[NativeType.getter](ptr, offset),
            (ptr, param, offset) => type[NativeType.setter](ptr, param, offset),
            (stackptr, offset) => type[makefunc.getFromParam](stackptr, offset),
            (stackptr, param, offset) => type[makefunc.setToParam](stackptr, param, offset),
            ptr => type[NativeType.ctor](ptr),
            ptr => type[NativeType.dtor](ptr),
            (to, from) => type[NativeType.ctor_copy](to, from),
            (to, from) => type[NativeType.ctor_move](to, from),
        ];
    } else {
        return [
            type[NativeType.size],
            type[NativeType.align],
            type.isTypeOf,
            type.isTypeOfWeak,
            type[NativeType.getter],
            type[NativeType.setter],
            type[makefunc.getFromParam],
            type[makefunc.setToParam],
            type[NativeType.ctor],
            type[NativeType.dtor],
            type[NativeType.ctor_copy],
            type[NativeType.ctor_move],
        ];
    }
}

/**
 * The command parameter type with the type converter
 */
export abstract class CommandMappedValue<BaseType, NewType = BaseType> extends CommandParameterNativeType<BaseType> {
    readonly nameUtf8?: StaticPointer;

    constructor(type: Type<BaseType>, symbol: string = type.symbol, name: string = type.name) {
        super(symbol, name, ...passNativeTypeCtorParams(type));
    }

    abstract mapValue(value: BaseType): NewType;
    getParser?(): VoidPointer;
}

export namespace commandParser {
    export enum Type {
        Unknown,
        Int,
        String,
    }

    const explicitParser = <T>(type: DataType<T>): VoidPointer | null => {
        if (type instanceof CommandMappedValue && type.getParser !== undefined) {
            return type.getParser();
        }
        return parsers.get(type) ?? null;
    };

    // On Windows x64, ParamParseRule starts with the ParseFunction member pointer.
    // Its initializer runs in native startup, so read the contents when a command needs them.
    const ruleParser = <T>(type: DataType<T>): VoidPointer => {
        const rule = getParseRule(type);
        if (rule === null) throw Error(`${type.name} parser not found`);
        const parser = rule.as(StaticPointer).getNullablePointer();
        if (parser === null) throw Error(`${type.name} parse rule has no initialized parser`);
        return parser;
    };

    export function get<T>(type: DataType<T>): VoidPointer {
        return explicitParser(type) ?? ruleParser(type);
    }

    /** mParseOverride for a normal parameter with a native parse rule. */
    export function getParseOverride<T>(type: DataType<T>): VoidPointer | null {
        const parser = explicitParser(type);
        if (parser !== null) return parser;
        // Native bool parameters have a valid rule whose ParseFunction and override are both null.
        if (getParseRule(type) === null) throw Error(`${type.name} parser not found`);
        return null;
    }

    export function has<T>(type: DataType<T>): boolean {
        if (type instanceof CommandMappedValue && type.getParser !== undefined) return true;
        return parsers.has(type) || getParseRule(type) !== null;
    }

    export function load(symbols: CommandSymbols): void {
        // Resolve both sets before publishing anything, since either iterator can fail.
        const resolvedParsers = Array.from(symbols.iterateParsers());
        const resolvedRules = Array.from(symbols.iterateParseRules());
        for (const [type, addr] of resolvedParsers) {
            parsers.set(type, addr);
        }
        for (const [type, addr] of resolvedRules) {
            parseRules.set(type, addr);
        }
    }

    export function set(type: DataType<any>, parserFnPointer: VoidPointer): void {
        parsers.set(type, parserFnPointer);
    }

    export function getParseRule<T>(type: DataType<T>): VoidPointer | null {
        const rule = parseRules.get(type);
        if (rule === undefined) return null;
        if (rule.isNull()) throw Error(`${type.name} has a null parse rule`);
        return rule;
    }

    export function setParseRule(type: DataType<any>, parseRulePointer: VoidPointer): void {
        parseRules.set(type, parseRulePointer);
    }

    /**
     * @deprecated no need to use
     */
    export function setEnumParser(parserFnPointer: VoidPointer): void {
        enumParser = parserFnPointer;
    }

    export function getType(parser: VoidPointer): Type {
        const stringParser = stringParserSymbol in proc ? proc[stringParserSymbol] : getParseRule(CxxString) !== null ? ruleParser(CxxString) : null;
        if (stringParser !== null && parser.equalsptr(stringParser)) {
            return Type.String;
        }
        enumParser ??= intEnumParserSymbol in proc ? proc[intEnumParserSymbol] : resolveDefaultEnumParser(enumParserSymbols);
        if (parser.equalsptr(enumParser)) return Type.Int;
        if (stringParser === null) throw Error("Cannot classify the command enum parser without the string parser symbol");
        return Type.Unknown;
    }
}
