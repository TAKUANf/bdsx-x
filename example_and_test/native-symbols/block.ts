import { deepStrictEqual, ok, strictEqual } from "assert";
import { Actor, ActorType, DimensionId } from "bdsx/bds/actor";
import { VanillaBiomeTypes } from "bdsx/bds/biome";
import { Block, BlockSource, BlockUtils, ChestBlockActor } from "bdsx/bds/block";
import { BlockPos, ChunkBlockPos, Vec3 } from "bdsx/bds/blockpos";
import { GameMode } from "bdsx/bds/gamemode";
import { ItemStack } from "bdsx/bds/inventory";
import { ByteTag, CompoundTag, IntTag } from "bdsx/bds/nbt";
import { SimulatedPlayer } from "bdsx/bds/player";
import { CommandResultType } from "bdsx/commandresult";
import { CANCEL } from "bdsx/common";
import { AllocatedPointer, StaticPointer } from "bdsx/core";
import { events } from "bdsx/event";
import {
    BlockAttackEvent,
    BlockDestructionStartEvent,
    BlockPlaceEvent,
    CampfireTryDouseFire,
    CampfireTryLightFire,
    ChestPairEvent,
    PistonCheckEvent,
    PistonMoveEvent,
    SculkSensorActivateEvent,
    SculkShriekEvent,
} from "bdsx/event_impl/blockevent";
import { bedrockServer } from "bdsx/launcher";
import { makefunc } from "bdsx/makefunc";
import { bool_t, int32_t, uint8_t, void_t } from "bdsx/nativetype";
import { procHacker } from "bdsx/prochacker";
import { section, waitTicks } from "./harness";

// Blocks go on a temporary stone floor at y=289 in chunk (5, -5), above any terrain and kept
// loaded by a temporary ticking area, so the playerless server ticks them.
const CX = 84;
const CZ = -76;
const Y = 290;
const FLOOR = `${CX - 4} ${Y - 1} ${CZ - 4} ${CX + 4} ${Y - 1} ${CZ + 4}`;
const ABOVE = `${CX - 4} ${Y} ${CZ - 4} ${CX + 4} ${Y + 3} ${CZ + 4}`;
const NEAR = `x=${CX},y=${Y},z=${CZ},r=10`;
let areaCount = 0;
let playerCount = 0;

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

async function withFloor(test: (region: BlockSource) => void | Promise<void>): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxblock${areaCount++}`;
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${area}`)) await waitTicks(2);
    const added = bedrockServer.executeCommand(`tickingarea add circle ${CX} ${Y} ${CZ} 1 ${area}`, CommandResultType.Data);
    ok(added.isSuccess(), `ticking area was not created: ${JSON.stringify(added.data)}`);
    try {
        let placed = false;
        for (let attempt = 0; attempt < 20 && !placed; attempt++) {
            await waitTicks(10);
            placed = run(`fill ${FLOOR} stone`);
        }
        ok(placed, "the test chunk never loaded");
        await test(bedrockServer.level.getDimension(DimensionId.Overworld)!.getBlockSource());
    } finally {
        // Killed actors drop items, which appear on a later tick.
        run(`kill @e[type=!player,${NEAR}]`);
        await waitTicks(2);
        run(`kill @e[type=!player,${NEAR}]`);
        run(`fill ${ABOVE} air`);
        run(`fill ${FLOOR} air`);
        run(`tickingarea remove ${area}`);
    }
}

async function withSimulatedPlayer(test: (player: SimulatedPlayer) => void | Promise<void>): Promise<void> {
    const player = SimulatedPlayer.create(`bdsx_block_${playerCount++}`, BlockPos.create(CX - 3, Y, CZ), DimensionId.Overworld);
    ok(player instanceof SimulatedPlayer, "SimulatedPlayer.create returned no simulated player");
    try {
        await waitTicks(5);
        await test(player);
    } finally {
        player.simulateDisconnect();
    }
}

function xyz(pos: BlockPos): number[] {
    return [pos.x, pos.y, pos.z];
}

function blockState(region: BlockSource, pos: BlockPos, name: string): number {
    const block = region.getBlock(pos);
    const states = block.getSerializationId().get("states");
    ok(states instanceof CompoundTag, `${block.getName()} has no block states`);
    const value = states.get(name);
    ok(value instanceof ByteTag || value instanceof IntTag, `${block.getName()} has no ${name} state`);
    return value.data;
}

// VanillaBiomes::initVanillaBiomeTypeComponent; other biomes are data driven.
const BIOME_TYPES = new Map<string, VanillaBiomeTypes>();
for (const [type, names] of [
    [VanillaBiomeTypes.Beach, "beach cold_beach"],
    [VanillaBiomeTypes.Desert, "desert desert_hills desert_mutated"],
    [VanillaBiomeTypes.ExtremeHills, "extreme_hills extreme_hills_edge extreme_hills_plus_trees extreme_hills_mutated extreme_hills_plus_trees_mutated"],
    [
        VanillaBiomeTypes.Forest,
        "forest forest_hills birch_forest birch_forest_hills roofed_forest roofed_forest_mutated flower_forest birch_forest_mutated birch_forest_hills_mutated",
    ],
    [VanillaBiomeTypes.Hell, "hell"],
    [VanillaBiomeTypes.Ice, "ice_plains ice_mountains ice_plains_spikes"],
    [VanillaBiomeTypes.Jungle, "jungle jungle_hills jungle_edge bamboo_jungle bamboo_jungle_hills jungle_mutated jungle_edge_mutated"],
    [VanillaBiomeTypes.Mesa, "mesa mesa_plateau_stone mesa_plateau mesa_bryce mesa_plateau_stone_mutated mesa_plateau_mutated"],
    [VanillaBiomeTypes.MushroomIsland, "mushroom_island mushroom_island_shore"],
    [
        VanillaBiomeTypes.Ocean,
        "legacy_frozen_ocean ocean deep_ocean warm_ocean deep_warm_ocean lukewarm_ocean deep_lukewarm_ocean cold_ocean deep_cold_ocean frozen_ocean deep_frozen_ocean",
    ],
    [VanillaBiomeTypes.Plain, "plains sunflower_plains"],
    [VanillaBiomeTypes.River, "river frozen_river"],
    [VanillaBiomeTypes.Savanna, "savanna savanna_plateau savanna_mutated savanna_plateau_mutated"],
    [VanillaBiomeTypes.StoneBeach, "stone_beach"],
    [VanillaBiomeTypes.Swamp, "swampland swampland_mutated"],
    [
        VanillaBiomeTypes.Taiga,
        "taiga taiga_hills cold_taiga cold_taiga_hills mega_taiga mega_taiga_hills cold_taiga_mutated taiga_mutated redwood_taiga_mutated redwood_taiga_hills_mutated",
    ],
    [VanillaBiomeTypes.TheEnd, "the_end"],
] as [VanillaBiomeTypes, string][]) {
    for (const name of names.split(" ")) BIOME_TYPES.set(name, type);
}

section("level chunk accessors", () =>
    withFloor(async region => {
        const pos = BlockPos.create(CX, Y, CZ);
        let chunk = region.getChunkAt(pos);
        ok(chunk !== null, "getChunkAt returned no chunk");
        const chunkPos = chunk.getPosition();
        deepStrictEqual([chunkPos.x, chunkPos.z], [CX >> 4, CZ >> 4]);
        const min = chunk.getMin();
        const max = chunk.getMax();
        deepStrictEqual([min.x, min.z, max.x, max.z], [(CX >> 4) * 16, (CZ >> 4) * 16, (CX >> 4) * 16 + 15, (CZ >> 4) * 16 + 15]);
        ok(min.y < Y && max.y > Y && (max.y - min.y + 1) % 16 === 0, `chunk height range ${min.y}..${max.y}`);

        const local = ChunkBlockPos.create(CX & 15, Y - min.y, CZ & 15);
        deepStrictEqual(xyz(chunk.toWorldPos(local)), [CX, Y, CZ]);
        deepStrictEqual(xyz(chunk.toWorldPos(ChunkBlockPos.create(15, 0, 0))), [max.x, min.y, min.z]);

        ok(chunk.getLevel().equalsptr(bedrockServer.level), "LevelChunk::getLevel is not the server level");
        ok(region.getChunkSource().getLevel().equalsptr(bedrockServer.level), "ChunkSource::getLevel is not the server level");

        // isFullyLoaded is the per-chunk check of BlockSource::areChunksFullyLoaded, which a ticking chunk passes.
        let fullyLoaded = chunk.isFullyLoaded();
        for (let attempt = 0; attempt < 20 && !fullyLoaded; attempt++) {
            await waitTicks(5);
            chunk = region.getChunkAt(pos)!;
            fullyLoaded = chunk.isFullyLoaded();
        }
        ok(fullyLoaded, "the ticking chunk never reported fully loaded");

        const biome = chunk.getBiome(local);
        const biomeName = biome.name.replace(/^minecraft:/, "");
        ok(biomeName !== "", "the biome has no name");
        const type = biome.getBiomeType();
        ok(Number.isInteger(type) && type >= VanillaBiomeTypes.Beach && type <= VanillaBiomeTypes.DataDriven, `${biomeName} biome type ${type}`);
        const expected = BIOME_TYPES.get(biomeName);
        if (expected !== undefined) strictEqual(type, expected, `${biomeName} biome type`);

        const stand = Actor.summonAt(region, Vec3.create(CX + 0.5, Y, CZ + 0.5), ActorType.ArmorStand);
        ok(stand !== null, "summonAt(ArmorStand) returned null");
        await waitTicks(2);
        chunk = region.getChunkAt(pos)!;
        const refs = chunk.getChunkEntities();
        ok(
            refs.some(ref => ref.tryUnwrapActor()?.equalsptr(stand)),
            `the armor stand is not among the chunk's ${refs.length} entities`,
        );
        ok(chunk.getEntity(stand.getUniqueIdBin())?.equalsptr(stand), "getEntity did not find the armor stand by its unique id");
        strictEqual(chunk.getEntity(bedrockServer.level.getNewUniqueID()), null);
    }),
);

section("liquid helpers", () => {
    const pos = BlockPos.create(10, 64, -3);
    for (const [name, depth] of [
        ["minecraft:water", 0],
        ["minecraft:flowing_water", 3],
        ["minecraft:lava", 7],
        ["minecraft:flowing_lava", 8],
    ] as [string, number][]) {
        const block = Block.create(name, depth);
        ok(block !== null, `${name} is not registered`);
        const states = block.getSerializationId().get("states") as CompoundTag;
        strictEqual((states.get("liquid_depth") as IntTag).data, depth, `${name} legacy data ${depth} is not its liquid_depth`);
        strictEqual(BlockUtils.isFullFlowingLiquid(block), depth === 0 || depth >= 8, `${name} depth ${depth}`);
        const height = BlockUtils.getLiquidBlockHeight(block, pos);
        const expected = depth < 8 ? 65 - depth / 9 : 65;
        ok(Math.abs(height - expected) < 1e-5, `${name} depth ${depth}: height ${height}, expected ${expected}`);
    }
    const stone = Block.create("minecraft:stone")!;
    strictEqual(BlockUtils.isFullFlowingLiquid(stone), false);
    strictEqual(BlockUtils.getLiquidBlockHeight(stone, pos), 65);
});

section("piston events", () =>
    withFloor(async () => {
        ok(run(`setblock ${CX} ${Y + 1} ${CZ} stone`), "the pushed block was not placed");
        ok(run(`setblock ${CX} ${Y} ${CZ} piston ["facing_direction"=1]`), "the piston was not placed");
        const checks: number[][] = [];
        const moves: number[][][] = [];
        const onCheck = (ev: PistonCheckEvent): void => {
            checks.push([...xyz(ev.blockPos), ...xyz(ev.facingDirection)]);
        };
        const onMove = (ev: PistonMoveEvent): void => {
            moves.push([xyz(ev.blockPos), xyz(ev.facingDirection), ...ev.affectedBlocks.map(xyz)]);
        };
        events.pistonCheck.on(onCheck);
        events.pistonMove.on(onMove);
        try {
            // The redstone block replaces the floor under the piston and powers it.
            ok(run(`setblock ${CX} ${Y - 1} ${CZ} redstone_block`), "the redstone block was not placed");
            for (let attempt = 0; attempt < 20 && moves.length === 0; attempt++) await waitTicks(2);
        } finally {
            events.pistonCheck.remove(onCheck);
            events.pistonMove.remove(onMove);
        }
        ok(
            checks.some(c => c.join() === [CX, Y + 1, CZ, 0, 1, 0].join()),
            `no attached-block check of the pushed block facing up: ${JSON.stringify(checks)}`,
        );
        strictEqual(moves.length, 1, `piston moves ${JSON.stringify(moves)}`);
        deepStrictEqual(moves[0], [
            [CX, Y, CZ],
            [0, 1, 0],
            [CX, Y + 1, CZ],
        ]);
        // The moving block becomes stone again when the arm finishes extending.
        let pushed = false;
        for (let attempt = 0; attempt < 10 && !pushed; attempt++) {
            await waitTicks(2);
            pushed = run(`testforblock ${CX} ${Y + 2} ${CZ} stone`);
        }
        ok(pushed, "the piston did not push the block");
    }),
);

section("campfire hooks", () =>
    withFloor(region => {
        const pos = BlockPos.create(CX + 2, Y, CZ);
        ok(run(`setblock ${CX + 2} ${Y} ${CZ} campfire`), "the campfire was not placed");
        strictEqual(blockState(region, pos, "extinguished"), 0, "a placed campfire is lit");
        // Calls go through the event hooks installed on these functions.
        const tryDouseFire = procHacker.js(
            "?tryDouseFire@CampfireBlock@@SA_NAEAVBlockSource@@AEBVBlockPos@@PEAVActor@@_N@Z",
            bool_t,
            null,
            BlockSource,
            BlockPos,
            Actor,
            bool_t,
        );
        const tryLightFire = procHacker.js("?tryLightFire@CampfireBlock@@SA_NAEAVBlockSource@@AEBVBlockPos@@PEAVActor@@@Z", bool_t, null, BlockSource, BlockPos, Actor);
        const doused: number[][] = [];
        const lit: number[][] = [];
        let cancelDouse = false;
        const onDouse = (ev: CampfireTryDouseFire): CANCEL | void => {
            doused.push(xyz(ev.blockPos));
            if (cancelDouse) return CANCEL;
        };
        const onLight = (ev: CampfireTryLightFire): void => {
            lit.push(xyz(ev.blockPos));
        };
        events.campfireDouse.on(onDouse);
        events.campfireLight.on(onLight);
        try {
            strictEqual(tryDouseFire(region, pos, null, false), true);
            strictEqual(blockState(region, pos, "extinguished"), 1, "tryDouseFire left the campfire lit");
            strictEqual(tryLightFire(region, pos, null), true);
            strictEqual(blockState(region, pos, "extinguished"), 0, "tryLightFire left the campfire out");
            cancelDouse = true;
            strictEqual(tryDouseFire(region, pos, null, false), false);
            strictEqual(blockState(region, pos, "extinguished"), 0, "a cancelled douse put the campfire out");
        } finally {
            events.campfireDouse.remove(onDouse);
            events.campfireLight.remove(onLight);
        }
        deepStrictEqual(doused, [xyz(pos), xyz(pos)]);
        deepStrictEqual(lit, [xyz(pos)]);
    }),
);

section("chest pairing event", () =>
    withFloor(async region => {
        const pairs: string[] = [];
        const onPair = (ev: ChestPairEvent): void => {
            const a = ev.chest.getPosition();
            const b = ev.chest2.getPosition();
            pairs.push(`${a.x},${a.y},${a.z}>${b.x},${b.y},${b.z}:${ev.lead}`);
        };
        events.chestPair.on(onPair);
        try {
            // Whatever facing setblock gives, the first chest has one neighbour it can pair with.
            ok(run(`setblock ${CX} ${Y} ${CZ} chest`), "the first chest was not placed");
            ok(run(`setblock ${CX + 1} ${Y} ${CZ} chest`), "the second chest was not placed");
            ok(run(`setblock ${CX} ${Y} ${CZ + 1} chest`), "the third chest was not placed");
            for (let attempt = 0; attempt < 10 && pairs.length === 0; attempt++) await waitTicks(2);
        } finally {
            events.chestPair.remove(onPair);
        }
        const first = `${CX},${Y},${CZ}`;
        const partners = [`${CX + 1},${Y},${CZ}`, `${CX},${Y},${CZ + 1}`];
        ok(
            pairs.some(p => partners.some(partner => p === `${first}>${partner}:true` || p === `${partner}>${first}:true`)),
            `chest pairing events ${JSON.stringify(pairs)}`,
        );
        for (const pos of [BlockPos.create(CX, Y, CZ), BlockPos.create(CX + 1, Y, CZ), BlockPos.create(CX, Y, CZ + 1)]) {
            const chest = region.getBlockEntity(pos);
            ok(chest instanceof ChestBlockActor, `no chest block actor at ${xyz(pos)}`);
            deepStrictEqual(xyz(chest.getPosition()), xyz(pos));
        }
        strictEqual(region.getBlockEntity(BlockPos.create(CX, Y + 1, CZ)), null);
    }),
);

section("chest pairing cancel", () =>
    withFloor(async region => {
        const positions = [BlockPos.create(CX, Y, CZ), BlockPos.create(CX + 1, Y, CZ), BlockPos.create(CX, Y, CZ + 1)];
        const chestAt = (pos: BlockPos): ChestBlockActor => {
            const chest = region.getBlockEntity(pos);
            ok(chest instanceof ChestBlockActor, `no chest block actor at ${xyz(pos)}`);
            return chest;
        };
        const pairedPointer = (pos: BlockPos): StaticPointer | null => (chestAt(pos) as any as StaticPointer).getNullablePointer(0x310);
        let canceled = 0;
        const onPair = (): CANCEL => {
            canceled++;
            return CANCEL;
        };
        events.chestPair.on(onPair);
        try {
            ok(run(`setblock ${CX} ${Y} ${CZ} chest`), "the first chest was not placed");
            ok(run(`setblock ${CX + 1} ${Y} ${CZ} chest`), "the second chest was not placed");
            ok(run(`setblock ${CX} ${Y} ${CZ + 1} chest`), "the third chest was not placed");
            for (let attempt = 0; attempt < 10 && canceled === 0; attempt++) await waitTicks(2);
            ok(canceled >= 1, "no pairing was attempted");
            await waitTicks(10);
            // A cancelled pairing leaves no chest paired, on either side.
            for (const pos of positions) {
                strictEqual(pairedPointer(pos), null, `the chest at ${xyz(pos)} is paired`);
                strictEqual(chestAt(pos).isLargeChest(), false, `the chest at ${xyz(pos)} is a large chest`);
            }
        } finally {
            events.chestPair.remove(onPair);
        }
        // Without the listener the same chests pair on both sides.
        ok(run(`setblock ${CX} ${Y} ${CZ} air`), "the first chest was not removed");
        ok(run(`setblock ${CX} ${Y} ${CZ} chest`), "the first chest was not placed again");
        let first: StaticPointer | null = null;
        for (let attempt = 0; attempt < 20 && first === null; attempt++) {
            await waitTicks(2);
            first = pairedPointer(positions[0]);
        }
        ok(first !== null, "the chests did not pair without the listener");
        const partner = positions.slice(1).find(pos => first!.equalsptr(chestAt(pos)));
        ok(partner !== undefined, "the first chest is paired with an unknown chest");
        const back = pairedPointer(partner);
        ok(back !== null && back.equalsptr(chestAt(positions[0])), "the partner is not paired back");
        console.log(`BDSX symbols: chest pairing cancel saw ${canceled} cancelled attempts`);
    }),
);

section("block placement, permission and use", () =>
    withFloor(region =>
        withSimulatedPlayer(player => {
            const pickaxe = ItemStack.constructWith("minecraft:diamond_pickaxe");
            try {
                strictEqual(region.checkBlockDestroyPermission(player, BlockPos.create(CX + 1, Y - 1, CZ), pickaxe, false), true);
            } finally {
                pickaxe.destruct();
            }

            // Calls go through the blockPlace hook, which fires only for players and only when placing is allowed.
            const mayPlace = procHacker.js(
                "?mayPlace@BlockSource@@QEAA_NAEBVBlock@@AEBVBlockPos@@EPEAVActor@@_NVVec3@@@Z",
                bool_t,
                null,
                BlockSource,
                Block,
                BlockPos,
                int32_t,
                Actor,
                bool_t,
                Vec3,
            );
            const stone = Block.create("minecraft:stone")!;
            const free = BlockPos.create(CX + 1, Y, CZ - 2);
            const placed: string[] = [];
            let cancel = false;
            const onPlace = (ev: BlockPlaceEvent): CANCEL | void => {
                placed.push(`${ev.player.equalsptr(player)} ${ev.block.getName()} ${xyz(ev.blockPos)}`);
                if (cancel) return CANCEL;
            };
            events.blockPlace.on(onPlace);
            try {
                strictEqual(mayPlace(region, stone, free, 1, player, false, Vec3.create(0.5, 1, 0.5)), true);
                cancel = true;
                strictEqual(mayPlace(region, stone, free, 1, player, false, Vec3.create(0.5, 1, 0.5)), false);
                strictEqual(mayPlace(region, stone, BlockPos.create(CX + 1, Y - 1, CZ - 2), 1, player, false, Vec3.create(0.5, 1, 0.5)), false);
            } finally {
                events.blockPlace.remove(onPlace);
            }
            const expected = `true minecraft:stone ${xyz(free)}`;
            deepStrictEqual(placed, [expected, expected]);
            strictEqual(region.getBlock(free).getName(), "minecraft:air", "mayPlace placed a block");

            const lever = BlockPos.create(CX - 1, Y, CZ + 2);
            ok(run(`setblock ${CX - 1} ${Y} ${CZ + 2} lever ["lever_direction"="up_north_south"]`), "the lever was not placed");
            const before = blockState(region, lever, "open_bit");
            strictEqual(region.getBlock(lever).use(player, lever, 1), true);
            strictEqual(blockState(region, lever, "open_bit"), before ^ 1, "Block::use did not flip the lever");
        }),
    ),
);

section("block destruction start event", () =>
    withFloor(() =>
        withSimulatedPlayer(async player => {
            const target = BlockPos.create(CX - 1, Y, CZ + 1);
            ok(run(`setblock ${CX - 1} ${Y} ${CZ + 1} slime`), "the slime block was not placed");
            const started: string[] = [];
            const onStart = (ev: BlockDestructionStartEvent): void => {
                started.push(`${ev.player.equalsptr(player)} ${xyz(ev.blockPos)}`);
            };
            events.blockDestructionStart.on(onStart);
            try {
                // The simulated player starts destroying the block on its next tick.
                strictEqual(player.simulateDestroyBlock(target, 1), true);
                for (let attempt = 0; attempt < 20 && started.length === 0; attempt++) await waitTicks(2);
            } finally {
                events.blockDestructionStart.remove(onStart);
                player.simulateStopDestroyingBlock();
            }
            deepStrictEqual(started.slice(0, 1), [`true ${xyz(target)}`]);
        }),
    ),
);

section("block attack event", () =>
    withFloor(region =>
        withSimulatedPlayer(player => {
            // Creative players destroy without attacking the block first.
            ok(run(`gamemode survival ${player.getName()}`), "the simulated player was not put in survival");
            const target = BlockPos.create(CX - 1, Y, CZ - 1);
            ok(run(`setblock ${CX - 1} ${Y} ${CZ - 1} slime`), "the slime block was not placed");
            // GameMode slot 1: SurvivalMode::startDestroyBlock(BlockPos const&, uchar face, bool& hasDestroyedBlock)
            // checks trial mode and continues in GameMode::startDestroyBlock, which attacks the block first.
            const startDestroyBlock = makefunc.js([1 * 8], bool_t, { this: GameMode }, BlockPos, uint8_t, StaticPointer);
            const destroyed = new AllocatedPointer(8);
            const attacks: string[] = [];
            let cancel = true;
            const onAttack = (ev: BlockAttackEvent): CANCEL | void => {
                attacks.push(`${ev.player !== null && ev.player.equalsptr(player)} ${ev.block.getName()} ${xyz(ev.blockPos)}`);
                if (cancel) return CANCEL;
            };
            events.attackBlock.on(onAttack);
            try {
                destroyed.setUint8(0, 0);
                strictEqual(startDestroyBlock.call(player.getGameMode(), target, 1, destroyed), false, "startDestroyBlock went on after a cancelled attack");
                strictEqual(destroyed.getUint8(0), 0, "a cancelled attack reported a destroyed block");
                strictEqual(region.getBlock(target).getName(), "minecraft:slime", "a cancelled attack destroyed the block");
                cancel = false;
                // Slime breaks instantly, so an accepted attack lets startDestroyBlock destroy it at once.
                strictEqual(startDestroyBlock.call(player.getGameMode(), target, 1, destroyed), true, "startDestroyBlock failed after an accepted attack");
                strictEqual(destroyed.getUint8(0), 1, "startDestroyBlock did not destroy the slime block");
                strictEqual(region.getBlock(target).getName(), "minecraft:air", "the slime block is still there");
            } finally {
                events.attackBlock.remove(onAttack);
            }
            const expected = `true minecraft:slime ${xyz(target)}`;
            deepStrictEqual(attacks, [expected, expected]);
        }),
    ),
);

section("sculk sensor and shrieker hooks", () =>
    withFloor(region =>
        withSimulatedPlayer(player => {
            const sensor = BlockPos.create(CX - 2, Y, CZ - 2);
            ok(run(`setblock ${CX - 2} ${Y} ${CZ - 2} sculk_sensor`), "the sculk sensor was not placed");
            strictEqual(blockState(region, sensor, "sculk_sensor_phase"), 0, "a placed sculk sensor is active");
            // Calls go through the event hooks installed on these functions.
            const setActivePhase = procHacker.js(
                "?setActivePhase@SculkSensorBlock@@SAXAEAVBlockSource@@AEBVBlockPos@@PEAVActor@@HH@Z",
                void_t,
                null,
                BlockSource,
                BlockPos,
                Actor,
                int32_t,
                int32_t,
            );
            const activations: number[][] = [];
            const onActivate = (ev: SculkSensorActivateEvent): void => {
                activations.push(xyz(ev.pos));
            };
            events.sculkSensorActivate.on(onActivate);
            try {
                setActivePhase(region, sensor, null, 15, 1);
            } finally {
                events.sculkSensorActivate.remove(onActivate);
            }
            deepStrictEqual(activations, [xyz(sensor)]);
            strictEqual(blockState(region, sensor, "sculk_sensor_phase"), 1, "setActivePhase did not activate the sensor");

            const shrieker = BlockPos.create(CX + 2, Y, CZ - 2);
            ok(run(`setblock ${CX + 2} ${Y} ${CZ - 2} sculk_shrieker`), "the sculk shrieker was not placed");
            strictEqual(blockState(region, shrieker, "active"), 0, "a placed sculk shrieker is active");
            const shriek = procHacker.js(
                "?_shriek@SculkShriekerBlockActorInternal@@YAXAEAVBlockSource@@VBlockPos@@AEAVPlayer@@@Z",
                void_t,
                null,
                BlockSource,
                BlockPos,
                Actor,
            );
            const shrieks: string[] = [];
            const onShriek = (ev: SculkShriekEvent): void => {
                shrieks.push(`${xyz(ev.blockPos)} ${ev.entity !== null && ev.entity.equalsptr(player)}`);
            };
            events.sculkShriek.on(onShriek);
            try {
                shriek(region, BlockPos.create(shrieker.x, shrieker.y, shrieker.z), player);
            } finally {
                events.sculkShriek.remove(onShriek);
            }
            deepStrictEqual(shrieks, [`${xyz(shrieker)} true`]);
            strictEqual(blockState(region, shrieker, "active"), 1, "_shriek did not activate the shrieker");
        }),
    ),
);
