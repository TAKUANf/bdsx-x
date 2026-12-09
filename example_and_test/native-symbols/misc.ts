import { deepStrictEqual, ok, strictEqual, throws } from "assert";
import { Actor, ActorType } from "bdsx/bds/actor";
import { CommandPermissionLevel } from "bdsx/bds/command";
import { Vec3 } from "bdsx/bds/blockpos";
import { ActorCommandOrigin, CommandOriginType, ServerCommandOrigin } from "bdsx/bds/commandorigin";
import { JsonValue } from "bdsx/bds/connreq";
import { CxxOptional } from "bdsx/bds/cxxoptional";
import { ItemStack } from "bdsx/bds/inventory";
import { ServerLevel } from "bdsx/bds/level";
import { CompoundTag, NBT, Tag } from "bdsx/bds/nbt";
import { CANCEL } from "bdsx/common";
import { CommandResultType } from "bdsx/commandresult";
import { events } from "bdsx/event";
import { bedrockServer } from "bdsx/launcher";
import { msAlloc } from "bdsx/msalloc";
import { NativeClass } from "bdsx/nativeclass";
import { int32_t, NativeType } from "bdsx/nativetype";
import { CxxStringWrapper } from "bdsx/pointer";
import { section, waitTicks } from "./harness";

const X = -120;
const Z = 120;
const Y = 200;
const NEAR = `x=${X},y=${Y},z=${Z},r=12`;
let areaCount = 0;

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

/** Runs the test above a small dirt floor inside a temporary ticking area. */
async function withFloor(test: () => Promise<void>): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxmisc${areaCount++}`;
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${area}`)) await waitTicks(2);
    ok(run(`tickingarea add circle ${X} ${Y} ${Z} 1 ${area}`), "ticking area was not created");
    try {
        let placed = false;
        for (let attempt = 0; attempt < 20 && !placed; attempt++) {
            await waitTicks(10);
            placed = run(`fill ${X - 2} ${Y - 2} ${Z - 2} ${X + 2} ${Y - 2} ${Z + 2} dirt`);
        }
        ok(placed, "the floor chunk never loaded");
        await test();
    } finally {
        run(`kill @e[type=!player,${NEAR}]`);
        run(`fill ${X - 2} ${Y - 2} ${Z - 2} ${X + 2} ${Y + 8} ${Z + 2} air`);
        run(`tickingarea remove ${area}`);
    }
}

section("item and tag text", () => {
    const apples = ItemStack.constructWith("minecraft:apple", 3);
    try {
        const text = apples.toString();
        ok(text.includes("3") && text.toLowerCase().includes("apple"), `toString: ${text}`);
        const debug = apples.toDebugString();
        ok(debug.toLowerCase().includes("apple"), `toDebugString: ${debug}`);
        strictEqual(apples.isNull(), false);
        apples.setNull();
        strictEqual(apples.isNull(), true);
        strictEqual(apples.getAmount(), 0);
    } finally {
        apples.destruct();
    }

    // Tag::toString is virtual: each tag type answers through its own table.
    const compound = NBT.allocate({ name: "bdsx", count: NBT.int(7) }) as CompoundTag;
    try {
        const text = compound.toString();
        ok(text.length > 0, "CompoundTag.toString returned nothing");
        strictEqual((compound.get("name") as Tag).toString(), "bdsx");
        strictEqual((compound.get("count") as Tag).toString(), "7");
    } finally {
        compound.dispose();
    }
});

section("json value copy and optionals of class type", () => {
    const tree = { name: "bdsx", list: [1, "two", { three: 3.5 }], flag: true, none: null };
    const source = JsonValue.constructWith(tree);
    const copy = JsonValue.construct(source);
    try {
        deepStrictEqual(source.value(), tree);
        deepStrictEqual(copy.value(), tree);
        // The copy owns its own tree.
        source.setValue(7);
        strictEqual(source.value(), 7);
        deepStrictEqual(copy.value(), tree);
    } finally {
        copy.destruct();
        source.destruct();
    }

    // An optional takes a copy of the value it is given, and a second value replaces the first.
    const json = CxxOptional.make(JsonValue).construct();
    const seven = JsonValue.constructWith(7);
    const text = JsonValue.constructWith("forty-two");
    try {
        strictEqual(json.hasValue(), false);
        strictEqual(json.value(), undefined);
        json.setValue(seven);
        strictEqual(json.value()!.value(), 7);
        json.setValue(text);
        strictEqual(json.value()!.value(), "forty-two");
        text.setValue(1);
        strictEqual(json.value()!.value(), "forty-two");
        json.setValue(undefined);
        strictEqual(json.hasValue(), false);
    } finally {
        json.destruct();
        seven.destruct();
        text.destruct();
    }

    const vec = CxxOptional.make(Vec3).construct();
    try {
        vec.setValue(Vec3.create(1, 2, 3));
        deepStrictEqual(vec.value()!.toJSON(), { x: 1, y: 2, z: 3 });
        vec.setValue(Vec3.create(4, 5, 6));
        deepStrictEqual(vec.value()!.toJSON(), { x: 4, y: 5, z: 6 });
    } finally {
        vec.destruct();
    }
});

section("optional class value lifetime", () => {
    let destructorCalls = 0;
    class NumberValue extends NativeClass {
        number: number;

        [NativeType.dtor](): void {
            destructorCalls++;
            this.number = -1;
        }
        [NativeType.ctor_copy](source: this): void {
            if (source.number === 0) throw new Error("copy rejected");
            this.number = source.number;
        }
    }
    NumberValue.define({ number: int32_t });

    const value = NumberValue.construct();
    const optional = CxxOptional.make(NumberValue).construct();
    const pointer = CxxOptional.make(NumberValue.ref()).construct();
    try {
        value.number = 42;
        optional.setValue(value);
        optional.setValue(optional.value()!.as(NumberValue));
        strictEqual(optional.value()!.number, 42);
        throws(() => optional.setValue(null), TypeError);
        strictEqual(optional.value()!.number, 42);
        strictEqual(destructorCalls, 0);

        // Test a failed replacement, then a failed copy into the now-empty optional.
        value.number = 0;
        for (let i = 0; i < 2; i++) {
            throws(() => optional.setValue(value), /copy rejected/);
            strictEqual(optional.hasValue(), false);
            optional.reset();
            strictEqual(destructorCalls, 1);
        }
        value.number = 81;
        optional.setValue(value);
        strictEqual(optional.value()!.number, 81);

        pointer.setValue(value);
        ok(pointer.value()!.equalsptr(value));
        pointer.setValue(null);
        strictEqual(pointer.hasValue(), true);
        strictEqual(pointer.value(), null);
    } finally {
        pointer.destruct();
        optional.destruct();
        value.destruct();
    }
});

section("string buffer release size", () => {
    // CxxStringWrapper.reserve allocates capacity + 1 bytes, as std::string does, and has to release the old
    // buffer with the same size. A size that is one byte short frees the wrong address for a buffer of 0x1000
    // bytes, because the allocator keeps the address of the real block in front of a buffer of that size.
    const text = CxxStringWrapper.construct();
    const freed: [string, number][] = [];
    const deallocate = msAlloc.deallocate;
    try {
        text.value = "a".repeat(100);
        text.reserve(0xfff);
        strictEqual(text.capacity, 0xfff);
        strictEqual(text.valueptr.getUint8(100), 0, "reserve lost the terminator");
        const buffer = text.valueptr.toString();
        (msAlloc as any).deallocate = (ptr: { toString(): string }, bytes: number) => {
            freed.push([ptr.toString(), bytes]);
            // The buffer is released with its real size here, so a wrong size fails below and not in the heap.
            deallocate(ptr as any, 0x1000);
        };
        text.reserve(0x2000);
        deepStrictEqual(freed, [[buffer, 0x1000]]);
        strictEqual(text.capacity, 0x2000);
        strictEqual(text.length, 100);
        strictEqual(text.value, "a".repeat(100));
        strictEqual(text.valueptr.getUint8(100), 0, "reserve lost the terminator");
    } finally {
        (msAlloc as any).deallocate = deallocate;
        text.destruct();
    }
});

section("command origins", () =>
    withFloor(async () => {
        const level = bedrockServer.level as ServerLevel;
        const server = ServerCommandOrigin.constructWith("bdsx origin", level, CommandPermissionLevel.Operator, null);
        try {
            strictEqual(server.getOriginType(), CommandOriginType.Server);
            const saved = server.save();
            strictEqual(saved.OriginType.value, CommandOriginType.Server);
            strictEqual(saved.RequestId, "bdsx origin");
        } finally {
            server.destruct();
        }

        // An origin made from an entity reports the entity type and resolves back to the entity.
        let pig: Actor | null = null;
        const capture = (event: { entity: Actor }): CANCEL | void => {
            if (event.entity.getEntityTypeId() !== ActorType.Pig) return;
            pig = event.entity;
            return CANCEL;
        };
        ok(run(`summon minecraft:pig ${X} ${Y - 1} ${Z}`), "summon failed");
        events.entityHurt.on(capture);
        try {
            run(`damage @e[type=pig,${NEAR},c=1] 1`);
        } finally {
            events.entityHurt.remove(capture);
        }
        ok(pig !== null, "the hurt hook did not see the summoned pig");
        const origin = ActorCommandOrigin.constructWith(pig!);
        try {
            strictEqual(origin.getOriginType(), CommandOriginType.Entity);
            const entity = origin.getEntity();
            ok(entity !== null && entity.equalsptr(pig!), "the entity origin does not resolve to the pig");
        } finally {
            origin.destruct();
        }
    }),
);

section("farmland trample event", () =>
    withFloor(async () => {
        ok(run(`setblock ${X} ${Y - 1} ${Z} farmland`), "farmland was not placed");
        const seen: { culprit: number; x: number; y: number; z: number }[] = [];
        let cancel = true;
        const onDecay = (event: { culprit: Actor; blockPos: { x: number; y: number; z: number } }): CANCEL | void => {
            seen.push({ culprit: event.culprit.getEntityTypeId(), x: event.blockPos.x, y: event.blockPos.y, z: event.blockPos.z });
            if (cancel) return CANCEL;
        };
        events.farmlandDecay.on(onDecay);
        try {
            // A mob that falls far enough always tramples the farmland it lands on.
            ok(run(`summon minecraft:pig ${X} ${Y + 6} ${Z}`), "summon failed");
            for (let waited = 0; waited < 60 && seen.length === 0; waited++) await waitTicks(1);
            strictEqual(seen.length, 1, "the trample hook did not fire once");
            strictEqual(seen[0].culprit, ActorType.Pig);
            strictEqual([seen[0].x, seen[0].y, seen[0].z].join(" "), [X, Y - 1, Z].join(" "));
            ok(run(`testforblock ${X} ${Y - 1} ${Z} farmland`), "a cancelled trample still changed the block");

            // The first pig is removed completely before the second fall, so that only the
            // second pig's landing can reach the hook.
            run(`kill @e[type=pig,${NEAR}]`);
            await waitTicks(30);
            cancel = false;
            ok(run(`summon minecraft:pig ${X} ${Y + 6} ${Z}`), "summon failed");
            let trampled = false;
            for (let waited = 0; waited < 60 && !trampled; waited++) {
                await waitTicks(1);
                trampled = run(`testforblock ${X} ${Y - 1} ${Z} dirt`);
            }
            ok(seen.length >= 2, "the trample hook did not fire for the second fall");
            ok(trampled, "an accepted trample did not turn the farmland into dirt");
        } finally {
            events.farmlandDecay.remove(onDecay);
        }
    }),
);
