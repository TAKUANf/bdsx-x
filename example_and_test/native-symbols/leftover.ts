import { deepStrictEqual, ok, strictEqual } from "assert";
import { Actor, ActorType, DimensionId, Mob } from "bdsx/bds/actor";
import { ButtonBlock, ChestBlock, ChestBlockActor } from "bdsx/bds/block";
import { BlockPos } from "bdsx/bds/blockpos";
import { ItemStack } from "bdsx/bds/inventory";
import { CompoundTag } from "bdsx/bds/nbt";
import { Player, SimulatedPlayer } from "bdsx/bds/player";
import { proc } from "bdsx/bds/symbols";
import { CANCEL } from "bdsx/common";
import { CommandResultType } from "bdsx/commandresult";
import { AllocatedPointer, StaticPointer, VoidPointer } from "bdsx/core";
import { events } from "bdsx/event";
import { ButtonPressEvent, ChestOpenEvent } from "bdsx/event_impl/blockevent";
import { PlayerCritEvent } from "bdsx/event_impl/entityevent";
import { bedrockServer } from "bdsx/launcher";
import { makefunc } from "bdsx/makefunc";
import { bool_t, float32_t, int32_t, uint8_t, void_t } from "bdsx/nativetype";
import { procHacker } from "bdsx/prochacker";
import { section, waitTicks } from "./harness";

// A stone floor high above the terrain, inside a temporary ticking area, gives the playerless
// server a loaded place where a simulated player and a pig stand still.
const X = 96;
const Z = -96;
const FEET_Y = 200;
const FLOOR = `${X - 3} ${FEET_Y - 1} ${Z - 3} ${X + 3} ${FEET_Y - 1} ${Z + 3}`;
const ABOVE = `${X - 3} ${FEET_Y} ${Z - 3} ${X + 3} ${FEET_Y + 2} ${Z + 3}`;
const NEAR = `x=${X},y=${FEET_Y},z=${Z},r=8`;
const PLAYING_DEAD = 98; // ActorFlags::PlayingDead
let areaCount = 0;
let playerCount = 0;

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

async function withPlayer(test: (player: SimulatedPlayer) => Promise<void> | void): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxleftover${areaCount++}`;
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${area}`)) await waitTicks(2);
    ok(run(`tickingarea add circle ${X} ${FEET_Y} ${Z} 1 ${area}`), "ticking area was not created");
    let player: SimulatedPlayer | null = null;
    try {
        let placed = false;
        for (let attempt = 0; attempt < 20 && !placed; attempt++) {
            await waitTicks(10);
            placed = run(`fill ${FLOOR} stone`);
        }
        ok(placed, "the platform chunk never loaded");
        player = SimulatedPlayer.create(`bdsx_leftover_${playerCount++}`, BlockPos.create(X, FEET_Y, Z), DimensionId.Overworld);
        ok(player instanceof SimulatedPlayer, "SimulatedPlayer.create returned no simulated player");
        await waitTicks(5);
        await test(player);
    } finally {
        if (player !== null) player.simulateDisconnect();
        // Killed mobs drop items, which appear on a later tick.
        run(`kill @e[type=!player,${NEAR}]`);
        await waitTicks(2);
        run(`kill @e[type=!player,${NEAR}]`);
        run(`fill ${ABOVE} air`);
        run(`fill ${FLOOR} air`);
        run(`tickingarea remove ${area}`);
    }
}

/** Summons a pig on the floor and returns it, found through the hurt event it triggers. */
function summonPig(): Mob {
    let pig: Mob | null = null;
    const capture = (event: { entity: Mob }): CANCEL | void => {
        if (event.entity.getEntityTypeId() !== ActorType.Pig) return;
        pig = event.entity;
        return CANCEL;
    };
    ok(run(`summon minecraft:pig ${X + 2} ${FEET_Y} ${Z + 2}`), "summon failed");
    events.entityHurt.on(capture);
    try {
        // The capture cancels the hurt, so the pig keeps its health.
        run(`damage @e[type=pig,${NEAR},c=1] 1`);
    } finally {
        events.entityHurt.remove(capture);
    }
    ok(pig !== null, "the hurt hook did not see the summoned pig");
    return pig!;
}

section("leftover empty item", () => {
    const empty = ItemStack.EMPTY_ITEM;
    ok(empty.equalsptr(proc["?EMPTY_ITEM@ItemStack@@2V1@B"]), "EMPTY_ITEM is not the static object");
    strictEqual(ItemStack.EMPTY_ITEM, empty);
    // The static initializer constructs a complete ItemStack there.
    ok(empty.as(StaticPointer).getPointer(0).equalsptr(proc["??_7ItemStack@@6B@"]), "EMPTY_ITEM does not hold the ItemStack vtable");
    strictEqual(empty.isNull(), true);
    strictEqual(empty.getAmount(), 0);
});

section("leftover default data load helper", () => {
    // The helper is a bare vtable pointer; its load functions return what they are given.
    const vftable = proc["??_7DefaultDataLoadHelper@@6B@"];
    const helper = new AllocatedPointer(8);
    helper.setPointer(vftable, 0);
    const slot = (index: number): VoidPointer => vftable.getPointer(index * 8);
    const loadBlockPosition = makefunc.js(slot(2), BlockPos, { this: VoidPointer, structureReturn: true }, BlockPos);
    const loadRotationDegreesX = makefunc.js(slot(4), float32_t, { this: VoidPointer }, float32_t);
    const loadFacingID = makefunc.js(slot(8), uint8_t, { this: VoidPointer }, uint8_t);
    const getType = makefunc.js(slot(16), int32_t, { this: VoidPointer });
    const shouldResetTime = makefunc.js(slot(17), bool_t, { this: VoidPointer });

    const pos = loadBlockPosition.call(helper, BlockPos.create(12, -34, 56));
    deepStrictEqual([pos.x, pos.y, pos.z], [12, -34, 56]);
    strictEqual(loadRotationDegreesX.call(helper, 37.5), 37.5);
    strictEqual(loadFacingID.call(helper, 5), 5);
    strictEqual(getType.call(helper), 0); // DataLoadHelperType::Default
    strictEqual(shouldResetTime.call(helper), false);
});

section("leftover actor save, attack and crit", () =>
    withPlayer(player => {
        const pig = summonPig();

        const saved = pig.save();
        strictEqual(saved.identifier, "minecraft:pig");
        ok(Array.isArray(saved.Pos) && saved.Pos.length === 3, `saved Pos ${JSON.stringify(saved.Pos)}`);
        const y = Number(saved.Pos[1]);
        ok(y > FEET_Y - 1 && y < FEET_Y + 2, `saved Pos y ${y}`);
        const tag = CompoundTag.allocate();
        try {
            strictEqual(pig.save(tag), true);
            strictEqual(tag.value().identifier, "minecraft:pig");
        } finally {
            tag.dispose();
        }

        // Neither has minecraft:cannot_be_attacked, so only a missing or playing-dead target is refused.
        strictEqual(player.canAttack(pig), true);
        strictEqual(pig.canAttack(player), true);
        strictEqual(player.canAttack(null), false);
        pig.setStatusFlag(PLAYING_DEAD, true);
        try {
            strictEqual(player.canAttack(pig), false);
        } finally {
            pig.setStatusFlag(PLAYING_DEAD, false);
        }
        strictEqual(player.canAttack(pig), true);

        // Player::attack calls this on a critical hit; calling it directly goes through the same hook.
        const emitCriticalHitParticles = procHacker.js("?emitCriticalHitParticles@Player@@UEAAXAEBVActor@@H@Z", void_t, null, Player, Actor, int32_t);
        const crits: PlayerCritEvent[] = [];
        const onCrit = (event: PlayerCritEvent): void => {
            crits.push(event);
        };
        events.playerCrit.on(onCrit);
        try {
            emitCriticalHitParticles(player, pig, 55);
        } finally {
            events.playerCrit.remove(onCrit);
        }
        strictEqual(crits.length, 1);
        strictEqual(crits[0].player, player);
        strictEqual(crits[0].victim, pig);
    }),
);

section("leftover button and chest use", () =>
    withPlayer(player => {
        const button = BlockPos.create(X + 1, FEET_Y, Z);
        const chest = BlockPos.create(X - 1, FEET_Y, Z);
        ok(run(`setblock ${button.x} ${button.y} ${button.z} stone_button ["facing_direction"=1]`), "the button was not placed");
        ok(run(`setblock ${chest.x} ${chest.y} ${chest.z} chest`), "the chest was not placed");
        const pressed = (value: boolean): boolean => run(`testforblock ${button.x} ${button.y} ${button.z} stone_button ["button_pressed_bit"=${value}]`);
        ok(pressed(false), "the new button is already pressed");

        // Block::use reports whether a handler marked the interaction successful, so a canceled
        // event (handler skipped) makes it return false.
        let cancel = true;
        const presses: [Player, number[], number][] = [];
        const onPress = (event: ButtonPressEvent): CANCEL | void => {
            ok(event.buttonBlock instanceof ButtonBlock);
            presses.push([event.player, [event.blockPos.x, event.blockPos.y, event.blockPos.z], event.playerOrientation]);
            if (cancel) return CANCEL;
        };
        events.buttonPress.on(onPress);
        try {
            strictEqual(player.simulateInteractWithBlock(button, 1), false);
            ok(pressed(false), "a canceled press pressed the button");
            cancel = false;
            strictEqual(player.simulateInteractWithBlock(button, 1), true);
            ok(pressed(true), "the press did not reach ButtonBlock::use");
        } finally {
            events.buttonPress.remove(onPress);
        }
        strictEqual(presses.length, 2);
        for (const [who, pos, face] of presses) {
            strictEqual(who, player);
            deepStrictEqual(pos, [button.x, button.y, button.z]);
            strictEqual(face, 1);
        }

        cancel = true;
        const opens: [Player, number[], number][] = [];
        const onOpen = (event: ChestOpenEvent): CANCEL | void => {
            ok(event.chestBlock instanceof ChestBlock);
            opens.push([event.player, [event.blockPos.x, event.blockPos.y, event.blockPos.z], event.face]);
            if (cancel) return CANCEL;
        };
        events.chestOpen.on(onOpen);
        try {
            strictEqual(player.simulateInteractWithBlock(chest, 2), false);
            cancel = false;
            strictEqual(player.simulateInteractWithBlock(chest, 2), true);
        } finally {
            events.chestOpen.remove(onOpen);
        }
        strictEqual(opens.length, 2);
        for (const [who, pos, face] of opens) {
            strictEqual(who, player);
            deepStrictEqual(pos, [chest.x, chest.y, chest.z]);
            strictEqual(face, 2);
        }

        // ChestBlock::use opens the chest through ChestBlockActor::openBy; the binding calls it directly.
        const chestActor = player.getRegion().getBlockEntity(chest);
        ok(chestActor instanceof ChestBlockActor, "the chest block actor was not found");
        chestActor.openBy(player);
    }),
);
