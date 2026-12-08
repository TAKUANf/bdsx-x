import { bin } from "../bin";
import { NativePointer, VoidPointer } from "../core";
import { makefunc } from "../makefunc";
import { nativeClass, NativeClass, nativeField } from "../nativeclass";
import { CxxString, NativeType } from "../nativetype";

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

@nativeClass()
export class HashedString extends NativeClass {
    @nativeField(VoidPointer)
    hash: VoidPointer | null;
    @nativeField(CxxString)
    str: CxxString;
    @nativeField(HashedString.ref())
    recentCompared: HashedString | null;

    [NativeType.ctor](): void {
        this.hash = null;
        this.recentCompared = null;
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
