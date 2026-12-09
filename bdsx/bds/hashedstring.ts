import { bin } from "../bin";
import { NativePointer, VoidPointer } from "../core";
import { makefunc } from "../makefunc";
import { nativeClass, NativeClass, nativeField } from "../nativeclass";
import { CxxString, CxxStringView, NativeType, uint8_t } from "../nativetype";

function computeHash64(str: string): VoidPointer | null {
    if (str.length === 0) return null;
    const buf = Buffer.from(str, "utf8");
    let lo = 0x84222325;
    let hi = 0xcbf29ce4;
    for (const byte of buf) {
        // The FNV-1 prime is 2^40 + 0x1b3. The low-word product is exact in a JS number.
        const product = lo * 0x1b3;
        hi = (Math.imul(hi, 0x1b3) + (lo << 8) + Math.floor(product / 0x100000000)) >>> 0;
        lo = (product ^ byte) >>> 0;
    }
    const p = new NativePointer();
    p.setAddressBin(bin.make64(lo, hi));
    return p;
}

/**
 * HashedString of BDS 1.26.70: the name is a std::variant<std::string, std::string_view>, and names that the
 * server knows at compile time (block types, items, attributes) are views of constant text.
 *
 * | offset | field |
 * | --- | --- |
 * | 0x00 | the 64-bit hash |
 * | 0x08 | std::string, or the pointer and length of the view |
 * | 0x28 | which of the two: 0 for the string, 1 for the view |
 * | 0x30 | the HashedString it was last found equal to |
 */
@nativeClass()
export class HashedString extends NativeClass {
    @nativeField(VoidPointer)
    hash: VoidPointer | null;
    /** The std::string alternative. It holds a string only while `kind` is 0: read and write `str`. */
    @nativeField(CxxString, { noInitialize: true })
    ownedStr: CxxString;
    /** 0: the name is a std::string of its own, 1: it is a std::string_view */
    @nativeField(uint8_t, 0x28)
    kind: uint8_t;
    @nativeField(HashedString.ref(), 0x30)
    recentCompared: HashedString | null;

    get str(): string {
        if (this.kind === HashedString.KIND_STRING) return this.ownedStr;
        return CxxStringView[NativeType.getter](this as any, 0x08);
    }
    set str(value: string) {
        if (this.kind !== HashedString.KIND_STRING) {
            // A view owns nothing: the string is built in its place.
            CxxString[NativeType.ctor](this.add(0x08));
            this.kind = HashedString.KIND_STRING;
        }
        this.ownedStr = value;
    }

    [NativeType.ctor](): void {
        this.hash = null;
        CxxString[NativeType.ctor](this.add(0x08));
        this.kind = HashedString.KIND_STRING;
        this.recentCompared = null;
    }
    [NativeType.dtor](): void {
        if (this.kind === HashedString.KIND_STRING) CxxString[NativeType.dtor](this.add(0x08));
    }
    [NativeType.ctor_copy](from: HashedString): void {
        this.hash = from.hash;
        const kind = from.kind;
        if (kind === HashedString.KIND_STRING) CxxString[NativeType.ctor_copy](this.add(0x08), from.add(0x08));
        else this.copyFrom(from, 0x20, 0x08, 0x08);
        this.kind = kind;
        this.recentCompared = from.recentCompared;
    }
    [NativeType.ctor_move](from: HashedString): void {
        this.hash = from.hash;
        const kind = from.kind;
        if (kind === HashedString.KIND_STRING) CxxString[NativeType.ctor_move](this.add(0x08), from.add(0x08));
        else this.copyFrom(from, 0x20, 0x08, 0x08);
        this.kind = kind;
        this.recentCompared = from.recentCompared;
    }

    set(str: string): void {
        this.str = str;
        this.hash = computeHash64(str);
        this.recentCompared = null;
    }
    static constructWith(str: string): HashedString {
        const hStr = HashedString.construct();
        hStr.set(str);
        return hStr;
    }
}
export namespace HashedString {
    export const KIND_STRING = 0;
    export const KIND_VIEW = 1;
}

export const HashedStringToString = new NativeType<string>(
    HashedString.symbol,
    "HashedStringToString",
    HashedString[NativeType.size],
    HashedString[NativeType.align],
    v => typeof v === "string",
    undefined,
    (ptr, offset) => ptr.addAs(HashedString, offset).str,
    (ptr, value, offset) => ptr.addAs(HashedString, offset).set(value),
    undefined,
    undefined,
    HashedString[NativeType.ctor].bind(HashedString),
    HashedString[NativeType.dtor].bind(HashedString),
    HashedString[NativeType.ctor_copy].bind(HashedString),
    HashedString[NativeType.ctor_move].bind(HashedString),
);
HashedStringToString[makefunc.paramHasSpace] = true;
export type HashedStringToString = string;
