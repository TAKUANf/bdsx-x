import { deepStrictEqual, ok, strictEqual } from "assert";
import { Actor, DimensionId } from "bdsx/bds/actor";
import { BlockPos, Vec3 } from "bdsx/bds/blockpos";
import { ItemStack } from "bdsx/bds/inventory";
import { SimulatedPlayer } from "bdsx/bds/player";
import { proc } from "bdsx/bds/symbols";
import { CommandResultType } from "bdsx/commandresult";
import { StaticPointer } from "bdsx/core";
import { events } from "bdsx/event";
import { PlayerLeftEvent } from "bdsx/event_impl/entityevent";
import { bedrockServer } from "bdsx/launcher";
import { section, waitTicks } from "./harness";

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

// SimulatedPlayer fields in BDS 1.26.70.3 (0x48 higher than in 1.26.66.1), as the simulate* functions read and write them.
const MOVEMENT_INDEX = 0xfa8; // variant index of mSimulatedMovement
const LOOK_AT_INDEX = 0xfd8; // variant index of mLookAtIntent
const DESTROYING_POS = 0xfe0; // optional<BlockPos> mDestroyingBlockPos, engaged flag at +0xc
const DESTROYING_FACE = 0xff0; // optional<uchar> mDestroyingBlockFace, engaged flag at +1
const COOLDOWN_SET = 0x1018; // engaged flag of optional<Tick> mInputCooldownTick

const MOVEMENT_NONE = 0;
const MOVEMENT_DIRECTION = 1;
const MOVEMENT_POSITION = 2;
const MOVEMENT_PATH = 3;
// sim::lookAt keeps an instant look for 20 ticks; positions and entities have their own alternatives.
const LOOK_AT_NONE = 0;
const LOOK_AT_POSITION_INSTANT = 1;
const LOOK_AT_POSITION = 2;
const LOOK_AT_ENTITY_INSTANT = 3;
const LOOK_DURATION_CONTINUOUS = 1; // sim::LookDuration
const FACE_UP = 1; // ScriptModuleMinecraft::ScriptFacing

// A stone floor far above any terrain, inside a temporary ticking area, gives the playerless
// server a loaded place where simulated players stand still.
const CENTER_X = -48;
const CENTER_Z = -48;
const FEET_Y = 290;
const FLOOR = `${CENTER_X - 7} ${FEET_Y - 1} ${CENTER_Z - 7} ${CENTER_X + 7} ${FEET_Y - 1} ${CENTER_Z + 7}`;
const ABOVE = `${CENTER_X - 7} ${FEET_Y} ${CENTER_Z - 7} ${CENTER_X + 7} ${FEET_Y + 2} ${CENTER_Z + 7}`;
const NEAR = `x=${CENTER_X},y=${FEET_Y},z=${CENTER_Z},r=16`;
let areaCount = 0;
let playerCount = 0;

async function withPlatform(test: () => Promise<void>): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxsimplayer${areaCount++}`;
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${area}`)) await waitTicks(2);
    ok(run(`tickingarea add circle ${CENTER_X} ${FEET_Y} ${CENTER_Z} 1 ${area}`), "ticking area was not created");
    try {
        let placed = false;
        for (let attempt = 0; attempt < 20 && !placed; attempt++) {
            await waitTicks(10);
            placed = run(`fill ${FLOOR} stone`);
        }
        ok(placed, "the platform chunk never loaded");
        await test();
    } finally {
        run(`kill @e[type=!player,${NEAR}]`);
        run(`fill ${ABOVE} air`);
        run(`fill ${FLOOR} air`);
        run(`tickingarea remove ${area}`);
    }
}

function spawn(blockX: number, blockZ: number): [SimulatedPlayer, string] {
    const name = `bdsx_sim_${playerCount++}`;
    const player = SimulatedPlayer.create(name, BlockPos.create(blockX, FEET_Y, blockZ), DimensionId.Overworld);
    ok(player instanceof SimulatedPlayer, "SimulatedPlayer.create returned no simulated player");
    return [player, name];
}

/** Spawns simulated players on the platform, 3 blocks apart along -x, and disconnects them afterwards. */
function withSimulatedPlayers(count: number, test: (players: SimulatedPlayer[], names: string[]) => Promise<void>): Promise<void> {
    return withPlatform(async () => {
        const players: SimulatedPlayer[] = [];
        const names: string[] = [];
        try {
            for (let index = 0; index < count; index++) {
                const [player, name] = spawn(CENTER_X - 3 * index, CENTER_Z);
                players.push(player);
                names.push(name);
            }
            await waitTicks(10);
            await test(players, names);
        } finally {
            for (const player of players) player.simulateDisconnect();
        }
    });
}

function field(player: SimulatedPlayer, offset: number): number {
    return player.as(StaticPointer).getUint8(offset);
}

function near(actual: number, expected: number, what: string, tolerance = 0.01): void {
    ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected}`);
}

function nearYaw(actual: number, expected: number, what: string): void {
    const difference = Math.abs(((actual - expected + 540) % 360) - 180);
    ok(difference <= 0.01, `${what}: yaw ${actual}, expected ${expected}`);
}

async function waitUntil(condition: () => boolean, ticks: number, message: string): Promise<void> {
    for (let waited = 0; waited < ticks && !condition(); waited++) {
        await waitTicks(1);
    }
    ok(condition(), message);
}

section("simulated player lifecycle", () =>
    withPlatform(async () => {
        const [player, name] = spawn(CENTER_X, CENTER_Z);
        let connected = true;
        try {
            ok(player.vftable.equalsptr(proc["??_7SimulatedPlayer@@6B@"]), "the created player is not a native SimulatedPlayer");
            ok(run(`testfor @a[name=${name}]`), "the simulated player is not in the level");
            const found = SimulatedPlayer.tryGetFromEntity(player.ctxbase, false);
            ok(found !== null && found.equalsptr(player), "tryGetFromEntity did not return the simulated player");

            // create() takes the feet position; the player stands at the bottom center of the block.
            await waitTicks(5);
            const feet = player.getFeetPos();
            near(feet.x, CENTER_X + 0.5, "feet x");
            near(feet.y, FEET_Y, "feet y");
            near(feet.z, CENTER_Z + 0.5, "feet z");

            // playerLeft fires once, from ServerPlayer::disconnect, before the player is marked removed.
            const left: [boolean, boolean, boolean][] = [];
            const onLeft = (event: PlayerLeftEvent): void => {
                const live = SimulatedPlayer.tryGetFromEntity(player.ctxbase, false);
                left.push([event.player.equalsptr(player), event.skipMessage, live !== null]);
            };
            events.playerLeft.on(onLeft);
            try {
                connected = false;
                player.simulateDisconnect();
            } finally {
                events.playerLeft.remove(onLeft);
            }
            deepStrictEqual(left, [[true, false, true]]);

            // Actor::remove sets the removed flag at once; the level drops the player on a later tick.
            strictEqual(SimulatedPlayer.tryGetFromEntity(player.ctxbase, false), null);
            const removed = SimulatedPlayer.tryGetFromEntity(player.ctxbase, true);
            ok(removed !== null && removed.equalsptr(player), "tryGetFromEntity(entity, true) did not return the removed player");
        } finally {
            if (connected) player.simulateDisconnect();
        }
        await waitTicks(3);
        strictEqual(run(`testfor @a[name=${name}]`), false);
    }),
);

section("simulated player look and attack", () =>
    withSimulatedPlayers(2, async ([player, other], names) => {
        const rotation = player.getRotation();

        // simulateSetBodyRotation wraps the yaw into [-180, 180) and drops the look-at intent.
        player.simulateSetBodyRotation(45);
        near(rotation.y, 45, "yaw after simulateSetBodyRotation(45)", 0.001);
        player.simulateSetBodyRotation(270);
        near(rotation.y, -90, "yaw after simulateSetBodyRotation(270)", 0.001);
        strictEqual(field(player, LOOK_AT_INDEX), LOOK_AT_NONE);

        // simulateLookAt turns the yaw toward the target at once and keeps a look-at intent.
        // The implementation takes the sim::LookDuration as an optional second argument.
        const lookAt = player.simulateLookAt as unknown as (this: SimulatedPlayer, target: Vec3 | BlockPos | Actor, duration?: number) => void;
        const feet = player.getFeetPos();
        player.simulateSetBodyRotation(0);
        lookAt.call(player, Vec3.create(feet.x + 5, feet.y + 1.62, feet.z));
        nearYaw(rotation.y, -90, "look at a position to the east");
        strictEqual(field(player, LOOK_AT_INDEX), LOOK_AT_POSITION_INSTANT);
        lookAt.call(player, BlockPos.create(CENTER_X, FEET_Y, CENTER_Z + 3), LOOK_DURATION_CONTINUOUS);
        nearYaw(rotation.y, 0, "look at a block to the south");
        strictEqual(field(player, LOOK_AT_INDEX), LOOK_AT_POSITION);
        lookAt.call(player, other); // 3 blocks west
        nearYaw(rotation.y, 90, "look at the player to the west");
        strictEqual(field(player, LOOK_AT_INDEX), LOOK_AT_ENTITY_INSTANT);
        player.simulateSetBodyRotation(90);
        strictEqual(field(player, LOOK_AT_INDEX), LOOK_AT_NONE);

        // simulateAttack hits regardless of reach, then waits 10 ticks before the next input.
        for (const name of names) run(`gamemode survival @a[name=${name}]`);
        await waitTicks(12);
        const health = other.getHealth();
        strictEqual(player.simulateAttack(other), true, "simulateAttack missed (is the pvp game rule off?)");
        strictEqual(field(player, COOLDOWN_SET), 1);
        ok(other.getHealth() < health, `the attacked player still has ${other.getHealth()} health`);
        strictEqual(player.simulateAttack(other), false);
    }),
);

section("simulated player movement and jump", () =>
    withSimulatedPlayers(1, async ([player]) => {
        const start = player.getFeetPos();

        // simulateJump pushes the player up from the ground; it lands again within a second.
        let top = start.y;
        player.simulateJump();
        for (let waited = 0; waited < 12; waited++) {
            await waitTicks(1);
            top = Math.max(top, player.getFeetPos().y);
        }
        ok(top > start.y + 0.5, `simulateJump reached only y=${top}`);
        await waitUntil(() => Math.abs(player.getFeetPos().y - start.y) < 0.01, 40, "the player did not land after the jump");

        // Each simulate call replaces the movement intent at once; the player walks on later ticks.
        player.simulateMoveToLocation(Vec3.create(start.x + 3, start.y, start.z), 1, true);
        strictEqual(field(player, MOVEMENT_INDEX), MOVEMENT_POSITION);
        await waitUntil(() => player.getFeetPos().x > start.x + 2, 80, "simulateMoveToLocation did not walk east");
        player.simulateStopMoving();
        strictEqual(field(player, MOVEMENT_INDEX), MOVEMENT_NONE);

        // A local direction is relative to the rotation: forward is +z at yaw 0.
        player.simulateSetBodyRotation(0);
        const before = player.getFeetPos();
        player.simulateLocalMove(Vec3.create(0, 0, 1), 1);
        strictEqual(field(player, MOVEMENT_INDEX), MOVEMENT_DIRECTION);
        await waitUntil(() => player.getFeetPos().z > before.z + 1, 40, "simulateLocalMove did not walk forward");
        player.simulateStopMoving();
        strictEqual(field(player, MOVEMENT_INDEX), MOVEMENT_NONE);
        ok(Math.abs(player.getFeetPos().x - before.x) < 0.5, "simulateLocalMove walked sideways");

        const distance = (): number => {
            const feet = player.getFeetPos();
            return Math.hypot(feet.x - start.x, feet.z - start.z);
        };
        const away = distance();
        player.simulateNavigateToLocations([Vec3.create(start.x, start.y, start.z)], 1);
        strictEqual(field(player, MOVEMENT_INDEX), MOVEMENT_PATH);
        await waitUntil(() => distance() < away - 1, 100, "simulateNavigateToLocations did not walk back along the path");
        player.simulateStopMoving();
        strictEqual(field(player, MOVEMENT_INDEX), MOVEMENT_NONE);

        await waitTicks(5);
        const rest = player.getFeetPos();
        await waitTicks(5);
        const after = player.getFeetPos();
        ok(Math.hypot(after.x - rest.x, after.z - rest.z) < 0.05, "the player kept walking after simulateStopMoving");
    }),
);

section("simulated player items and blocks", () =>
    withSimulatedPlayers(1, async ([player], [name]) => {
        run(`gamemode survival @a[name=${name}]`);
        ok(run(`replaceitem entity @a[name=${name}] slot.hotbar 0 snowball 4`), "replaceitem failed");
        ok(run(`replaceitem entity @a[name=${name}] slot.hotbar 1 dirt 4`), "replaceitem failed");
        await waitTicks(12);

        // An empty slot is refused before the input cooldown starts.
        strictEqual(player.simulateUseItemInSlot(5), false);
        strictEqual(field(player, COOLDOWN_SET), 0);
        // Throwing a snowball writes the smaller stack back to the slot.
        strictEqual(player.simulateUseItemInSlot(0), true);
        strictEqual(field(player, COOLDOWN_SET), 1);
        ok(run(`testfor @a[name=${name},hasitem={item=snowball,quantity=3}]`), "the thrown snowball was not taken from the slot");
        strictEqual(player.simulateUseItemInSlot(0), false); // input cooldown
        await waitTicks(12);

        // Using a block item on the top face of the floor places it above.
        const dirt = ItemStack.constructWith("minecraft:dirt", 1);
        try {
            strictEqual(player.simulateUseItemOnBlock(dirt, BlockPos.create(CENTER_X + 2, FEET_Y - 1, CENTER_Z - 2), FACE_UP, Vec3.create(0.5, 1, 0.5)), true);
        } finally {
            dirt.destruct();
        }
        ok(run(`testforblock ${CENTER_X + 2} ${FEET_Y} ${CENTER_Z - 2} dirt`), "simulateUseItemOnBlock placed no dirt");
        await waitTicks(12);
        strictEqual(player.simulateUseItemInSlotOnBlock(1, BlockPos.create(CENTER_X - 1, FEET_Y - 1, CENTER_Z - 2), FACE_UP, Vec3.create(0.5, 1, 0.5)), true);
        ok(run(`testforblock ${CENTER_X - 1} ${FEET_Y} ${CENTER_Z - 2} dirt`), "simulateUseItemInSlotOnBlock placed no dirt");

        // simulateDestroyBlock records the block and face; a slime block breaks on the next ticks.
        const slime = BlockPos.create(CENTER_X + 2, FEET_Y, CENTER_Z + 2);
        ok(run(`setblock ${slime.x} ${slime.y} ${slime.z} slime`), "setblock failed");
        strictEqual(player.simulateDestroyBlock(slime, FACE_UP), true);
        const state = player.as(StaticPointer);
        deepStrictEqual([state.getInt32(DESTROYING_POS), state.getInt32(DESTROYING_POS + 4), state.getInt32(DESTROYING_POS + 8)], [slime.x, slime.y, slime.z]);
        strictEqual(state.getUint8(DESTROYING_POS + 0xc), 1);
        deepStrictEqual([state.getUint8(DESTROYING_FACE), state.getUint8(DESTROYING_FACE + 1)], [FACE_UP, 1]);
        await waitUntil(() => run(`testforblock ${slime.x} ${slime.y} ${slime.z} air`), 40, "the simulated player did not break the slime block");
        // Air cannot be picked, so a new target stops the old one and is refused.
        strictEqual(player.simulateDestroyBlock(BlockPos.create(slime.x, slime.y + 1, slime.z), FACE_UP), false);
        strictEqual(state.getUint8(DESTROYING_POS + 0xc), 0);
    }),
);
