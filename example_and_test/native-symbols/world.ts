import { ok, strictEqual } from "assert";
import { DimensionId } from "bdsx/bds/actor";
import { Block, ChestBlockActor } from "bdsx/bds/block";
import { BlockPos, ChunkPos } from "bdsx/bds/blockpos";
import { ItemStack } from "bdsx/bds/inventory";
import { CommandResultType } from "bdsx/commandresult";
import { VoidPointer } from "bdsx/core";
import { bedrockServer } from "bdsx/launcher";
import { section, waitTicks } from "./harness";

let areaCount = 0;
function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

/** Runs the test with the chunk at the world origin loaded through a temporary ticking area. */
async function withLoadedOrigin(test: () => void | Promise<void>): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxworld${areaCount++}`;
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${area}`)) await waitTicks(2);
    ok(run(`tickingarea add circle 0 200 0 1 ${area}`), "ticking area was not created");
    try {
        let loaded = false;
        for (let attempt = 0; attempt < 20 && !loaded; attempt++) {
            await waitTicks(10);
            loaded = run("testforblock 0 200 0 air");
        }
        ok(loaded, "the origin chunk never loaded");
        await test();
    } finally {
        run("fill 0 200 0 4 201 0 air");
        run(`tickingarea remove ${area}`);
    }
}

function samePointer(a: VoidPointer | null, b: VoidPointer | null): boolean {
    return a !== null && b !== null && a.equalsptr(b);
}

section("block source", () =>
    withLoadedOrigin(() => {
        const dimension = bedrockServer.level.getDimension(DimensionId.Overworld)!;
        const region = dimension.getBlockSource();
        strictEqual(region.getDimensionId(), DimensionId.Overworld);
        ok(samePointer(region.getDimension(), dimension), "getDimension returned another dimension");
        ok(samePointer(region.getChunkSource(), dimension.getChunkSource()), "getChunkSource differs from the dimension's");

        const pos = BlockPos.create(1, 200, 0);
        strictEqual(region.getBlock(pos).getName(), "minecraft:air");
        const gold = Block.create("minecraft:gold_block")!;
        strictEqual(region.setBlock(pos, gold), true);
        strictEqual(region.getBlock(pos).getName(), "minecraft:gold_block");
        ok(run("testforblock 1 200 0 gold_block"), "the game does not see the block set through setBlock");

        const chunk = region.getChunkAt(pos);
        ok(chunk !== null, "getChunkAt returned no chunk");
        ok(samePointer(region.getChunk(ChunkPos.create(0, 0)), chunk), "getChunk and getChunkAt disagree");
        strictEqual(region.getChunk(ChunkPos.create(4000, 4000)), null);

        const brightness = region.getBrightness(BlockPos.create(1, 201, 0));
        ok(brightness >= 0 && brightness <= 1, `brightness ${brightness}`);

        strictEqual(bedrockServer.level.destroyBlock(region, pos, false), true);
        strictEqual(region.getBlock(pos).getName(), "minecraft:air");
    }),
);

section("chunk source and dimension", () =>
    withLoadedOrigin(() => {
        const dimension = bedrockServer.level.getDimension(DimensionId.Overworld)!;
        const chunks = dimension.getChunkSource();
        strictEqual(chunks.isChunkKnown(ChunkPos.create(0, 0)), true);
        strictEqual(chunks.isChunkKnown(ChunkPos.create(4000, 4000)), false);
        strictEqual(chunks.isWithinWorldLimit(ChunkPos.create(0, 0)), true);
        // With no shutdown in progress the chain of chunk sources reports nothing left to finish.
        strictEqual(chunks.isShutdownDone(), true);
        strictEqual(typeof chunks.isChunkSaved(ChunkPos.create(0, 0)), "boolean");

        bedrockServer.level.setTime(6000);
        const noon = dimension.getTimeOfDay();
        bedrockServer.level.setTime(18000);
        const midnight = dimension.getTimeOfDay();
        ok(noon >= 0 && noon < 1 && midnight >= 0 && midnight < 1, `time of day ${noon} ${midnight}`);
        ok(Math.abs(noon - midnight) > 0.25, `noon ${noon} and midnight ${midnight} are too close`);
        const spawn = dimension.getSpawnPos();
        ok(Number.isInteger(spawn.x) && Number.isInteger(spawn.y) && Number.isInteger(spawn.z));
    }),
);

section("containers and block actors", () =>
    withLoadedOrigin(() => {
        const region = bedrockServer.level.getDimension(DimensionId.Overworld)!.getBlockSource();
        const pos = BlockPos.create(2, 200, 0);
        ok(run("setblock 2 200 0 chest"), "chest was not placed");
        const chest = region.getBlockEntity(pos);
        ok(chest instanceof ChestBlockActor, "the chest block actor was not recognised by its vtable");
        const container = chest.getContainer();
        ok(container !== null, "the chest has no container");

        strictEqual(container.isEmpty(), true);
        strictEqual(container.getItem(0).getAmount(), 0);
        const apples = ItemStack.constructWith("minecraft:apple", 5);
        try {
            strictEqual(container.hasRoomForItem(apples), true);
            strictEqual(container.addItemToFirstEmptySlot(apples), true);
            strictEqual(container.isEmpty(), false);
            strictEqual(container.getItem(0).getAmount(), 5);
            strictEqual(container.getItem(0).getName(), "minecraft:apple");
            strictEqual(container.getItemCount(apples), 5);

            const slots = container.getSlots();
            try {
                strictEqual(slots.size(), 27);
                strictEqual(slots.get(0).getAmount(), 5);
                strictEqual(slots.get(1).getAmount(), 0);
            } finally {
                slots.destruct();
            }

            // The game sees what was written: the chest's saved data lists the apples.
            const saved = chest.save();
            ok(saved !== null && Array.isArray(saved.Items) && saved.Items.length === 1, `saved items ${JSON.stringify(saved?.Items)}`);
            strictEqual(saved.Items[0].Name, "minecraft:apple");

            container.removeItem(0, 2);
            strictEqual(container.getItem(0).getAmount(), 3);
            const more = ItemStack.constructWith("minecraft:apple", 4);
            try {
                container.addItem(more);
                strictEqual(container.getItemCount(apples), 7);
                strictEqual(container.addItemToFirstEmptySlot(apples), true);
                strictEqual(container.getItemCount(apples), 12);
            } finally {
                more.destruct();
            }
            container.removeAllItems();
            strictEqual(container.isEmpty(), true);

            // Names: the block actor's own custom name round-trips and is saved.
            strictEqual(chest.getCustomName(), "");
            chest.setCustomName("bdsx chest");
            strictEqual(chest.getCustomName(), "bdsx chest");
            strictEqual(chest.save().CustomName, "bdsx chest");
            chest.setChanged();
            container.setCustomName("bdsx container");
        } finally {
            apples.destruct();
        }
    }),
);
