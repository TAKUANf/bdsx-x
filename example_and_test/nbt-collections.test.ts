import * as assert from "assert";
import { ByteArrayTag, CompoundTag, IntArrayTag, ListTag, NBT, Tag } from "bdsx/bds/nbt";

function testArrayTags(): void {
    // Only their vector fields are needed. The test can run before native tag vtables are available.
    const bytes = new ByteArrayTag(true);
    const ints = new IntArrayTag(true);
    bytes.data.construct();
    ints.data.construct();
    try {
        bytes.set([1, 2, 3, 4, 5, 6]);
        const slice = new Uint16Array([111, 0x1234, 222]).subarray(1, 2);
        bytes.set(slice);
        const expectedBytes = new Uint8Array(slice.buffer, slice.byteOffset, slice.byteLength);
        assert.deepStrictEqual(bytes.value(), expectedBytes);
        assert.strictEqual(bytes.size(), 2);
        assert.strictEqual(bytes.get(2), undefined);
        bytes.set([]);
        assert.deepStrictEqual(bytes.value(), new Uint8Array(0));
        bytes.set([9]);
        assert.strictEqual(bytes.get(0), 9);

        ints.set([1, 2, 3, 4]);
        ints.set(new Int32Array([100, -2147483648, 2147483647, 100]).subarray(1, 3));
        assert.deepStrictEqual(ints.value(), new Int32Array([-2147483648, 2147483647]));
        assert.strictEqual(ints.size(), 2);
        assert.strictEqual(ints.get(0.5), undefined);
        assert.strictEqual(ints.get(2), undefined);
        ints.set([]);
        assert.deepStrictEqual(ints.value(), new Int32Array(0));
        ints.set([17]);
        assert.strictEqual(ints.get(0), 17);
    } finally {
        ints.data.destruct();
        bytes.data.destruct();
    }
}

function testListOwnership(): void {
    // Track each logical native allocation separately, including the clone released after a failed write.
    class TrackedTag {
        disposed = false;
        clones: TrackedTag[] = [];
        constructor(readonly kind: Tag.Type, public text: string) {}
        getId(): Tag.Type { return this.kind; }
        allocateClone(): TrackedTag {
            assert(!this.disposed);
            const child = new TrackedTag(this.kind, this.text);
            this.clones.push(child);
            return child;
        }
        dispose(): void {
            assert(!this.disposed);
            this.disposed = true;
        }
    }
    const items: TrackedTag[] = [];
    let failWrite = false;
    const list = { type: Tag.Type.End, data: {
        size: () => items.length,
        empty: () => items.length === 0,
        get: (idx: number) => items[idx],
        set: (idx: number, value: TrackedTag) => {
            if (failWrite) throw Error("simulated vector write");
            items[idx] = value;
        },
        push: (value: TrackedTag) => items.push(value),
        back: () => items[items.length - 1] || null,
        pop: () => items.pop() !== undefined,
    } };
    const set = (idx: number, value: TrackedTag) => Reflect.apply(ListTag.prototype.set, list, [idx, value]);
    const pop = () => Reflect.apply(ListTag.prototype.pop, list, []);
    const first = new TrackedTag(Tag.Type.String, "first");
    const second = new TrackedTag(Tag.Type.Int, "second");
    set(0, first);
    set(1, second);
    first.text = "caller change";
    assert.strictEqual(items[0].text, "first");
    assert.strictEqual(list.type, Tag.Type.String);
    const original = items[0];
    set(0, original);
    assert(original.disposed);
    assert(!items[0].disposed);
    const other = items[1];
    set(1, second);
    assert(other.disposed);
    assert.strictEqual(list.type, Tag.Type.String);
    set(0, second);
    assert.strictEqual(list.type, Tag.Type.Int);
    const saved = items[0];
    failWrite = true;
    assert.throws(() => set(0, first), /simulated vector write/);
    assert(first.clones[first.clones.length - 1].disposed);
    assert.strictEqual(items[0], saved);
    assert.strictEqual(list.type, Tag.Type.Int);
    for (const idx of [-1, 0.5, 3]) assert.throws(() => set(idx, first), RangeError);
    pop().dispose();
    assert.strictEqual(pop(), saved);
    assert(!saved.disposed);
    saved.dispose();
    assert.strictEqual(list.type, Tag.Type.End);
    assert.strictEqual(pop(), null);
    assert(!first.disposed && !second.disposed);
}

function testCompoundKeys(): void {
    const snbt = '{"__proto__":{inside:"value"},constructor:"one",toString:"two"}';
    const parsed = NBT.parse(snbt);
    assert(NBT.isCompound(parsed));
    assert.strictEqual(Object.getPrototypeOf(parsed), Object.prototype);
    assert(Object.prototype.hasOwnProperty.call(parsed, "__proto__"));
    assert.deepStrictEqual(Object.keys(parsed), ["__proto__", "constructor", "toString"]);
    assert.deepStrictEqual(NBT.parse(NBT.stringify(parsed)), parsed);
    const compound = { data: new Map(Object.entries(parsed).map(([key, value]) => [key, { get: () => ({ value: () => value }) }] as const)) };
    const converted = Reflect.apply(CompoundTag.prototype.value, compound, []);
    assert.strictEqual(Object.getPrototypeOf(converted), Object.prototype);
    assert.deepStrictEqual(converted, parsed);
    const repeated = NBT.parse('{"__proto__":"old","__proto__":"new"}');
    assert.strictEqual(Object.getOwnPropertyDescriptor(repeated, "__proto__")!.value, "new");
}

export function testNbtCollections(): void {
    testArrayTags();
    testListOwnership();
    testCompoundKeys();
}

if (require.main === module) {
    testNbtCollections();
    console.log("NBT array, list ownership and compound key tests passed.");
}
