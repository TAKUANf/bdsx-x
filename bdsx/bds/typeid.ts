import { NativePointer } from "../core";
import { makefunc } from "../makefunc";
import { AbstractClass, NativeClass, nativeClass, nativeField, NativeStruct } from "../nativeclass";
import { Type, uint16_t } from "../nativetype";
import { CommandSymbols } from "./cmdsymbolloader";

@nativeClass()
export class typeid_t<T> extends NativeStruct {
    @nativeField(uint16_t)
    id: uint16_t;
}

const typeidmap = Symbol("typeidmap");
type TypeIdMap = WeakMap<Type<any>, typeid_t<any> | NativePointer>;
const maps = new WeakMap<typeof HasTypeId, TypeIdMap>();
const counters = new WeakMap<typeof HasTypeId, IdCounter>();

@nativeClass()
class IdCounter extends NativeClass {
    getValue(): number {
        return this.isoVolatileLoad16() & 0xffff;
    }

    /**
     * @return incremented value
     */
    increase(): number {
        return this.interlockedIncrement16() & 0xffff;
    }
}

/**
 * dummy class for typeid
 */
export class HasTypeId extends AbstractClass {
    static get [typeidmap](): TypeIdMap {
        let map = maps.get(this);
        if (map === undefined) maps.set(this, (map = new WeakMap()));
        return map;
    }
}

export function type_id<T, BASE extends HasTypeId>(base: typeof HasTypeId & { new (): BASE }, type: Type<T>): typeid_t<BASE> {
    const map = base[typeidmap];
    const typeid = map.get(type);
    if (typeid instanceof typeid_t) {
        return typeid;
    }

    const counter = counters.get(base);
    if (counter === undefined || counter.getValue() === 0) throw Error("Cannot make type_id before launch");
    if (typeid != null) {
        const newid = makefunc.js(typeid, typeid_t, {
            structureReturn: true,
        })();
        map.set(type, newid);
        return newid;
    } else {
        const newid = new typeid_t<BASE>(true);
        newid.id = counter.increase() - 1;
        map.set(type, newid);
        return newid;
    }
}

export namespace type_id {
    /**
     * @deprecated dummy
     */
    export function pdbimport(base: Type<any>, types: Type<any>[]): void {
        // dummy
    }
    /** Resolve all built-ins before exposing counters that allocate IDs for custom types. */
    export function prepareLoad(symbols: CommandSymbols): () => void {
        const pendingCounters = new Map<typeof HasTypeId, IdCounter>();
        for (const [basetype, addr] of symbols.iterateCounters()) {
            pendingCounters.set(basetype as typeof HasTypeId, addr.as(IdCounter));
        }
        const pendingIds = new Map<typeof HasTypeId, Map<Type<any>, typeid_t<any> | NativePointer>>();
        for (const [basetype, required] of symbols.iterateTypeIdRequests()) {
            const ids = new Map<Type<any>, typeid_t<any> | NativePointer>(symbols.iterateTypeIdFns(basetype));
            for (const [type, addr] of symbols.iterateTypeIdPtrs(basetype)) {
                ids.set(type, addr.as(typeid_t));
            }
            for (const type of required) {
                if (!ids.has(type)) throw Error(`Missing built-in type_id<${basetype.name}, ${type.name}>`);
            }
            pendingIds.set(basetype as typeof HasTypeId, ids);
        }
        return () => {
            for (const [base, ids] of pendingIds) {
                const map = base[typeidmap];
                for (const [type, id] of ids) map.set(type, id);
            }
            for (const [base, counter] of pendingCounters) counters.set(base, counter);
        };
    }
    export function load(symbols: CommandSymbols): void {
        prepareLoad(symbols)();
    }
    export function clone(base: typeof HasTypeId, oriType: Type<any>, newType: Type<any>): void {
        const map = base[typeidmap];
        let typeid = map.get(oriType);
        if (typeid == null) {
            throw Error(`type_id ${oriType.name} not found`);
        }
        if (!(typeid instanceof typeid_t)) {
            typeid = makefunc.js(typeid, typeid_t, { structureReturn: true })();
            map.set(oriType, typeid);
        }
        map.set(newType, typeid);
    }
    export function register(base: typeof HasTypeId, type: Type<any>, id: number): void {
        const map = base[typeidmap];
        const newid = new typeid_t<any>(true);
        newid.id = id;
        map.set(type, newid);
    }
}
