import { deepStrictEqual, ok, strictEqual } from "assert";
import { DimensionId } from "bdsx/bds/actor";
import { BlockSource } from "bdsx/bds/block";
import { BlockPos } from "bdsx/bds/blockpos";
import { CompoundTag, CompoundTagVariant, IntTag, ListTag, NBT, StringTag, Tag } from "bdsx/bds/nbt";
import { Mirror, Rotation, StructureSettings, StructureTemplate } from "bdsx/bds/structure";
import { CommandResultType } from "bdsx/commandresult";
import { StaticPointer } from "bdsx/core";
import { bedrockServer } from "bdsx/launcher";
import { NativeType } from "bdsx/nativetype";
import { section, waitTicks } from "./harness";

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

function readBlockPos(ptr: StaticPointer, offset: number): number[] {
    return [ptr.getInt32(offset), ptr.getInt32(offset + 4), ptr.getInt32(offset + 8)];
}

function xyz(pos: BlockPos): number[] {
    return [pos.x, pos.y, pos.z];
}

// StructureSettings offsets in 1.26: flags at 0x20.., lastTouchedByPlayer 0x28, size 0x30, offset 0x3c, pivot 0x48,
// mirror 0x54, rotation 0x55, animation mode 0x56, animation seconds 0x58, integrity 0x5c, seed 0x60.
section("structure settings", () => {
    const settings = StructureSettings.construct();
    const ptr = settings as any as StaticPointer;
    try {
        strictEqual(settings.getPaletteName(), "default");
        strictEqual(settings.getReloadActorEquipment(), false);
        strictEqual(settings.getIgnoreJigsawBlocks(), false);
        deepStrictEqual([ptr.getUint8(0x20), ptr.getUint8(0x22), ptr.getUint8(0x23), ptr.getUint8(0x25)], [0, 0, 0, 1]);
        strictEqual(ptr.getInt64AsFloat(0x28), -1, "no owning player");
        deepStrictEqual(readBlockPos(ptr, 0x30), [5, 5, 5], "DEFAULT_STRUCTURE_SIZE");
        deepStrictEqual(readBlockPos(ptr, 0x3c), [0, -1, 0], "DEFAULT_STRUCTURE_OFFSET");
        deepStrictEqual([ptr.getFloat32(0x48), ptr.getFloat32(0x4c), ptr.getFloat32(0x50)], [0, 0, 0], "pivot");
        deepStrictEqual([ptr.getUint8(0x54), ptr.getUint8(0x55), ptr.getUint8(0x56)], [Mirror.None, Rotation.None, 0]);
        strictEqual(ptr.getFloat32(0x5c), 100, "integrity");
        strictEqual(ptr.getUint32(0x60), 0, "integrity seed");
        strictEqual(settings.getAnimationTicks(), 0);
        strictEqual(settings.isAnimated(), false);

        settings.setStructureSize(BlockPos.create(3, 4, 5));
        settings.setStructureOffset(BlockPos.create(-1, 2, -3));
        settings.setIgnoreEntities(true);
        settings.setIgnoreBlocks(true);
        settings.setReloadActorEquipment(true);
        settings.setIgnoreJigsawBlocks(true);
        settings.setMirror(Mirror.XZ);
        settings.setRotation(Rotation.Rotate270);
        settings.setIntegritySeed(0xdeadbeef);
        deepStrictEqual(readBlockPos(ptr, 0x30), [3, 4, 5]);
        deepStrictEqual(readBlockPos(ptr, 0x3c), [-1, 2, -3]);
        deepStrictEqual([0x20, 0x21, 0x22, 0x23, 0x24, 0x25].map(offset => ptr.getUint8(offset)), [1, 1, 1, 0, 1, 1]);
        strictEqual(settings.getReloadActorEquipment(), true);
        strictEqual(settings.getIgnoreJigsawBlocks(), true);
        strictEqual(ptr.getUint8(0x54), Mirror.XZ);
        strictEqual(ptr.getUint8(0x55), Rotation.Rotate270);
        strictEqual(ptr.getUint32(0x60), 0xdeadbeef);
        // The neighbours of the written fields keep their values.
        strictEqual(ptr.getInt64AsFloat(0x28), -1);
        deepStrictEqual([ptr.getFloat32(0x48), ptr.getFloat32(0x4c), ptr.getFloat32(0x50)], [0, 0, 0]);
        strictEqual(ptr.getUint8(0x56), 0);
        strictEqual(ptr.getFloat32(0x5c), 100);
        strictEqual(settings.getPaletteName(), "default");
        settings.setIgnoreEntities(false);
        settings.setIgnoreBlocks(false);
        deepStrictEqual([ptr.getUint8(0x20), ptr.getUint8(0x22)], [0, 0]);

        // The game animates a placement when a mode is set and floor(seconds * 20) is not zero.
        ptr.setUint8(1, 0x56); // AnimationMode::Layers
        ptr.setFloat32(0.5, 0x58);
        strictEqual(settings.getAnimationTicks(), 10);
        strictEqual(settings.isAnimated(), true);
        ptr.setFloat32(1.234, 0x58);
        strictEqual(settings.getAnimationTicks(), 24);
        ptr.setFloat32(0.04, 0x58);
        strictEqual(settings.getAnimationTicks(), 0);
        strictEqual(settings.isAnimated(), false);
        ptr.setFloat32(0.5, 0x58);
        ptr.setUint8(0, 0x56); // AnimationMode::None
        strictEqual(settings.isAnimated(), false);
    } finally {
        settings.destruct();
    }

    const sized = StructureSettings.constructWith(BlockPos.create(7, 8, 9), true, false);
    const sizedPtr = sized as any as StaticPointer;
    try {
        deepStrictEqual(readBlockPos(sizedPtr, 0x30), [7, 8, 9]);
        deepStrictEqual(readBlockPos(sizedPtr, 0x3c), [0, 0, 0]);
        deepStrictEqual([sizedPtr.getUint8(0x20), sizedPtr.getUint8(0x22)], [1, 0]);
        strictEqual(sized.getPaletteName(), "default");
    } finally {
        sized.destruct();
    }
});

section("compound tag remove, has, clear and move", () => {
    const tag = NBT.allocate({ number: NBT.int(7), text: "hello", list: [NBT.int(1), NBT.int(2)], nested: { flag: NBT.byte(1) } }) as CompoundTag;
    try {
        strictEqual(tag.size(), 4);
        strictEqual(tag.has("number"), true);
        strictEqual(tag.has("nested"), true);
        strictEqual(tag.has("missing"), false);
        strictEqual(tag.has("Number"), false);
        strictEqual(tag.has(""), false);

        strictEqual(tag.delete("missing"), false);
        strictEqual(tag.size(), 4);
        strictEqual(tag.delete("text"), true);
        strictEqual(tag.has("text"), false);
        strictEqual(tag.delete("text"), false);
        // Removing a compound and a list runs their destructors through the variant.
        strictEqual(tag.delete("nested"), true);
        strictEqual(tag.delete("list"), true);
        strictEqual(tag.size(), 1);
        strictEqual(tag.get<IntTag>("number")!.data, 7);

        tag.setAllocated("second", StringTag.allocateWith("still usable"));
        strictEqual(tag.size(), 2);
        tag.clear();
        strictEqual(tag.size(), 0);
        strictEqual(tag.has("number"), false);
        strictEqual(tag.get("second"), null);
        // A cleared compound keeps a working empty map.
        tag.setAllocated("after", IntTag.allocateWith(9));
        strictEqual(tag.size(), 1);
        strictEqual(tag.get<IntTag>("after")!.data, 9);
        tag.clear();
        tag.clear();
        strictEqual(tag.size(), 0);
    } finally {
        tag.dispose();
    }

    const source = NBT.allocate({ a: NBT.int(1), b: "two", c: [NBT.int(3)] }) as CompoundTag;
    const moved = new CompoundTag(true);
    try {
        moved[NativeType.ctor_move](source);
        strictEqual(moved.size(), 3);
        strictEqual(moved.get<IntTag>("a")!.data, 1);
        strictEqual(moved.get<StringTag>("b")!.data, "two");
        deepStrictEqual(moved.get<ListTag>("c")!.value().map(Number), [3]);
        // The source is left with an empty, usable map.
        strictEqual(source.size(), 0);
        strictEqual(source.has("a"), false);
        source.setAllocated("d", IntTag.allocateWith(4));
        strictEqual(source.get<IntTag>("d")!.data, 4);
        strictEqual(moved.has("d"), false);
    } finally {
        moved.destruct();
        source.dispose();
    }
});

section("compound tag variant destructor", () => {
    const text = "a string long enough to need a heap buffer";
    const variant = CompoundTagVariant.construct();
    const ptr = variant as any as StaticPointer;
    try {
        strictEqual(ptr.getUint8(0x28), Tag.Type.End);
        const tag = StringTag.allocateWith(text);
        try {
            variant.emplace(tag);
        } finally {
            tag.dispose();
        }
        strictEqual(ptr.getUint8(0x28), Tag.Type.String, "variant index");
        const stored = variant.get();
        ok(stored instanceof StringTag);
        strictEqual((stored as StringTag).data, text);
        ok(ptr.getUint64AsFloat(0x20) >= 0x10, "the string must use a heap buffer");
    } finally {
        variant.destruct();
    }
    // StringTag's destructor ran in place: it empties its std::string (size 0, capacity 15) and does not free the tag.
    strictEqual(ptr.getUint64AsFloat(0x18), 0);
    strictEqual(ptr.getUint64AsFloat(0x20), 15);
});

// A stone floor at y=200 in chunk (7, 7), kept loaded by a temporary ticking area, gives the playerless server a
// place to build a small structure, capture it and place copies of it.
let areaCount = 0;
const FLOOR = "112 200 112 116 200 115";
const EVERYTHING = "112 200 112 127 203 127";
const SOURCE = BlockPos.create(113, 201, 113);
const SIZE = [3, 2, 2];
const PATTERN: [number, number, number, string][] = [
    [0, 0, 0, "minecraft:stone"],
    [1, 0, 0, "minecraft:dirt"],
    [2, 1, 1, "minecraft:gold_block"],
];
const NAME = "mystructure:bdsx_native_symbols";
const COPY_NAME = "mystructure:bdsx_native_symbols_copy";

function overworld(): BlockSource {
    return bedrockServer.level.getDimension(DimensionId.Overworld)!.getBlockSource();
}

function expectedAt(x: number, y: number, z: number): string {
    const entry = PATTERN.find(([px, py, pz]) => px === x && py === y && pz === z);
    return entry === undefined ? "minecraft:air" : entry[3];
}

function forEachLocal(fn: (x: number, y: number, z: number) => void): void {
    for (let x = 0; x < SIZE[0]; x++) {
        for (let y = 0; y < SIZE[1]; y++) {
            for (let z = 0; z < SIZE[2]; z++) fn(x, y, z);
        }
    }
}

function blockName(x: number, y: number, z: number): string {
    return overworld().getBlock(BlockPos.create(x, y, z)).getName();
}

function capture(template: StructureTemplate, ignoreEntities: boolean, ignoreBlocks: boolean): void {
    const settings = StructureSettings.constructWith(BlockPos.create(SIZE[0], SIZE[1], SIZE[2]), ignoreEntities, ignoreBlocks);
    try {
        template.fillFromWorld(overworld(), SOURCE, settings);
    } finally {
        settings.destruct();
    }
}

function place(template: StructureTemplate, at: BlockPos, rotation: Rotation, mirror: Mirror, ignoreBlocks: boolean = false): void {
    const settings = StructureSettings.constructWith(BlockPos.create(SIZE[0], SIZE[1], SIZE[2]), true, ignoreBlocks);
    try {
        settings.setRotation(rotation);
        settings.setMirror(mirror);
        template.placeInWorld(overworld(), bedrockServer.level.getBlockPalette(), at, settings);
    } finally {
        settings.destruct();
    }
}

async function withStructureArea(test: () => Promise<void> | void): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxstructure${areaCount++}`;
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${area}`)) await waitTicks(2);
    ok(run(`tickingarea add circle 120 200 120 1 ${area}`), "ticking area was not created");
    try {
        let placed = false;
        for (let attempt = 0; attempt < 20 && !placed; attempt++) {
            await waitTicks(10);
            placed = run(`fill ${FLOOR} stone`);
        }
        ok(placed, "the structure chunk never loaded");
        await test();
    } finally {
        run("kill @e[type=armor_stand,x=112,y=200,z=112,dx=15,dy=3,dz=15]");
        run("kill @e[type=item,x=112,y=200,z=112,dx=15,dy=3,dz=15]");
        run(`fill ${EVERYTHING} air`);
        run(`tickingarea remove ${area}`);
        run(`structure delete ${NAME}`);
        run(`structure delete ${COPY_NAME}`);
    }
}

section("structure template round trip", () =>
    withStructureArea(async () => {
        // Filling air into air changes nothing, which the command reports as a failure.
        run(`fill ${SOURCE.x} ${SOURCE.y} ${SOURCE.z} ${SOURCE.x + 2} ${SOURCE.y + 1} ${SOURCE.z + 1} air`);
        for (const [x, y, z, name] of PATTERN) {
            ok(run(`setblock ${SOURCE.x + x} ${SOURCE.y + y} ${SOURCE.z + z} ${name}`), `setblock ${name}`);
        }
        const manager = bedrockServer.structureManager;
        const template = manager.getOrCreate(NAME);
        strictEqual(template.name, NAME);
        ok(manager.getOrCreate(NAME).equalsptr(template), "getOrCreate must return the existing template");

        // fillFromWorld copies the armor stand only when the settings do not ignore entities, and no blocks when
        // they ignore blocks.
        ok(run(`summon armor_stand ${SOURCE.x + 1} ${SOURCE.y} ${SOURCE.z + 1}`), "summon failed");
        await waitTicks(2);
        ok(run(`testfor @e[type=armor_stand,x=${SOURCE.x},y=${SOURCE.y},z=${SOURCE.z},dx=2,dy=1,dz=1]`), "the armor stand is not in the volume");
        capture(template, false, false);
        deepStrictEqual(
            template.save().structure.entities.map((entity: Record<string, unknown>) => entity.identifier),
            ["minecraft:armor_stand"],
        );
        capture(template, true, true);
        strictEqual(template.tryGetBlockAtPos(BlockPos.create(0, 0, 0)), null, "a capture that ignores blocks has no blocks");
        capture(template, true, false);

        deepStrictEqual(xyz(template.getSize()), SIZE);
        deepStrictEqual(xyz(template.data.structureWorldOrigin), xyz(SOURCE));
        forEachLocal((x, y, z) => {
            strictEqual(template.tryGetBlockAtPos(BlockPos.create(x, y, z))?.getName(), expectedAt(x, y, z), `template block ${x} ${y} ${z}`);
        });
        strictEqual(template.tryGetBlockAtPos(BlockPos.create(SIZE[0], 0, 0)), null, "past the last block");

        const saved = template.save();
        strictEqual(Number(saved.format_version), 2);
        deepStrictEqual(saved.size.map(Number), SIZE);
        deepStrictEqual(saved.structure_world_origin.map(Number), xyz(SOURCE));
        deepStrictEqual(saved.structure.entities, []);
        const palette: string[] = saved.structure.palette.default.block_palette.map((entry: Record<string, unknown>) => entry.name);
        const indices: number[] = saved.structure.block_indices[0].map(Number);
        strictEqual(indices.length, SIZE[0] * SIZE[1] * SIZE[2]);
        forEachLocal((x, y, z) => {
            strictEqual(palette[indices[(x * SIZE[1] + y) * SIZE[2] + z]], expectedAt(x, y, z), `saved block ${x} ${y} ${z}`);
        });
        deepStrictEqual(template.data.save(), saved, "StructureTemplateData::save writes what StructureTemplate::save writes");

        // StructureTemplateData::load, from the native tag and from the JS value.
        const copy = manager.getOrCreate(COPY_NAME);
        const tag = template.data.allocateAndSave();
        try {
            strictEqual(copy.data.load(tag), true);
        } finally {
            tag.dispose();
        }
        deepStrictEqual(xyz(copy.getSize()), SIZE);
        forEachLocal((x, y, z) => {
            strictEqual(copy.tryGetBlockAtPos(BlockPos.create(x, y, z))?.getName(), expectedAt(x, y, z), `loaded block ${x} ${y} ${z}`);
        });
        strictEqual(copy.load(saved), true);
        deepStrictEqual(xyz(copy.getSize()), SIZE);
        deepStrictEqual(xyz(copy.data.structureWorldOrigin), xyz(SOURCE));

        // placeInWorld puts local (x, y, z) at position + transform(x, y, z) around the pivot (0, 0, 0): Rotate180 turns it
        // into (-x, y, -z) and Mirror.X into (x, y, -z).
        const plain = BlockPos.create(113, 201, 118);
        place(copy, plain, Rotation.None, Mirror.None);
        forEachLocal((x, y, z) => strictEqual(blockName(plain.x + x, plain.y + y, plain.z + z), expectedAt(x, y, z), `placed ${x} ${y} ${z}`));
        const rotated = BlockPos.create(122, 201, 114);
        place(copy, rotated, Rotation.Rotate180, Mirror.None);
        forEachLocal((x, y, z) => strictEqual(blockName(rotated.x - x, rotated.y + y, rotated.z - z), expectedAt(x, y, z), `rotated ${x} ${y} ${z}`));
        const mirrored = BlockPos.create(118, 201, 125);
        place(copy, mirrored, Rotation.None, Mirror.X);
        forEachLocal((x, y, z) => strictEqual(blockName(mirrored.x + x, mirrored.y + y, mirrored.z - z), expectedAt(x, y, z), `mirrored ${x} ${y} ${z}`));
        const skipped = BlockPos.create(124, 201, 118);
        place(copy, skipped, Rotation.None, Mirror.None, true);
        forEachLocal((x, y, z) => strictEqual(blockName(skipped.x + x, skipped.y + y, skipped.z + z), "minecraft:air", `ignoreBlocks ${x} ${y} ${z}`));
    }),
);
