import { deepStrictEqual, ok, strictEqual } from "assert";
import { Actor, ActorDamageCause, ActorInitializationMethod, ActorType, ActorUniqueID } from "bdsx/bds/actor";
import { Vec3 } from "bdsx/bds/blockpos";
import { MobEffectIds, MobEffectInstance } from "bdsx/bds/effects";
import { ArmorSlot } from "bdsx/bds/inventory";
import { CANCEL } from "bdsx/common";
import { CommandResultType } from "bdsx/commandresult";
import { StaticPointer } from "bdsx/core";
import { events } from "bdsx/event";
import type { EntityCreatedEvent, EntityHurtEvent, EntityStopRidingEvent } from "bdsx/event_impl/entityevent";
import { bedrockServer } from "bdsx/launcher";
import { makefunc } from "bdsx/makefunc";
import { uint8_t } from "bdsx/nativetype";
import { section, waitTicks } from "./harness";

// A closed stone box (floor at y 199, walls, roof at y 203) high above the world, inside a
// temporary ticking area, keeps summoned mobs together and out of the rain, and gives canSee
// a wall to look through. The hollow inside spans blocks CX-2..CX+2, 200..202, CZ-2..CZ+2.
const CX = -80;
const CZ = 80;
const BOX = `${CX - 3} 199 ${CZ - 3} ${CX + 3} 203 ${CZ + 3}`;
const INSIDE = `${CX - 2} 200 ${CZ - 2} ${CX + 2} 202 ${CZ + 2}`;
const NEAR = `x=${CX},y=200,z=${CZ},r=8`;
let areaCount = 0;

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

async function withBox(test: () => Promise<void> | void): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxactor${areaCount++}`;
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${area}`)) await waitTicks(2);
    ok(run(`tickingarea add circle ${CX} 200 ${CZ} 1 ${area}`), "ticking area was not created");
    try {
        let placed = false;
        for (let attempt = 0; attempt < 20 && !placed; attempt++) {
            await waitTicks(10);
            placed = run(`fill ${BOX} stone`);
        }
        ok(placed, "the box chunk never loaded");
        ok(run(`fill ${INSIDE} air`), "the box was not hollowed out");
        run(`kill @e[type=item,${NEAR}]`);
        await test();
    } finally {
        run(`kill @e[type=!player,${NEAR}]`);
        run(`fill ${BOX} air`);
        run(`tickingarea remove ${area}`);
    }
}

function actorsOf(type: ActorType): Actor[] {
    return bedrockServer.level.getEntities().filter(actor => actor.getEntityTypeId() === type);
}

/** Summons an entity inside the box and returns it: the one actor of its type that did not exist before. */
function summon(identifier: string, type: ActorType, x: number, z: number, name?: string): Actor {
    const before = actorsOf(type);
    const command = name === undefined ? `summon ${identifier} ${x} 200 ${z}` : `summon ${identifier} "${name}" ${x} 200 ${z}`;
    ok(run(command), `${command} failed`);
    const added = actorsOf(type).filter(actor => !before.some(old => old.equalsptr(actor)));
    strictEqual(added.length, 1, `${command} did not add exactly one actor`);
    return added[0];
}

function approx(actual: number, expected: number, tolerance: number, message: string): void {
    ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} is not ${expected}`);
}

// Reads an int entity data item the way Actor::getVariant does: the actor holds its
// SynchedActorData pointer at 0x150, whose item pointer vector starts at 0; an item of type 2
// (DataItem virtual slot 2) is an int whose value sits at 0xc.
const getDataItemType = makefunc.js([0x10], uint8_t, { this: StaticPointer });
function readIntItem(actor: Actor, id: number): number | null {
    const data = (actor as any as StaticPointer).getPointer(0x150);
    const items = data.getPointer(0);
    if (id * 8 >= data.getPointer(8).subptr(items)) return null;
    const item = items.getNullablePointer(id * 8);
    if (item === null || getDataItemType.call(item) !== 2) return null;
    return item.getInt32(0xc);
}

section("actor tags", () =>
    withBox(() => {
        const pig = summon("minecraft:pig", ActorType.Pig, CX, CZ);
        const tag = "bdsx_actor_tag";
        strictEqual(pig.hasTag(tag), false);
        strictEqual(pig.addTag(tag), true);
        strictEqual(pig.addTag(tag), false, "adding a tag the actor has succeeded");
        strictEqual(pig.hasTag(tag), true);
        deepStrictEqual(pig.getTags(), [tag]);
        // Selectors see the tag the binding added, and the binding sees a tag the command added.
        ok(run(`testfor @e[type=pig,tag=${tag},${NEAR}]`), "the selector did not see the added tag");
        ok(run(`tag @e[type=pig,${NEAR}] add bdsx_actor_cmd`), "tag add failed");
        strictEqual(pig.hasTag("bdsx_actor_cmd"), true);
        deepStrictEqual(pig.getTags().sort(), ["bdsx_actor_cmd", tag]);

        strictEqual(pig.removeTag(tag), true);
        strictEqual(pig.removeTag(tag), false, "removing a missing tag succeeded");
        strictEqual(pig.hasTag(tag), false);
        strictEqual(run(`testfor @e[type=pig,tag=${tag},${NEAR}]`), false);
        strictEqual(pig.removeTag("bdsx_actor_cmd"), true);
        deepStrictEqual(pig.getTags(), []);
    }),
);

section("actor name and identity", () =>
    withBox(() => {
        const pig = summon("minecraft:pig", ActorType.Pig, CX, CZ);
        strictEqual(pig.getNameTag(), "");
        const named = summon("minecraft:pig", ActorType.Pig, CX + 1, CZ, "bdsx actor pig");
        strictEqual(named.getNameTag(), "bdsx actor pig");

        // The unique id is created once, and the level finds the actor by it.
        const id = pig.getUniqueIdBin();
        ok(id !== ActorUniqueID.INVALID_ID, "the pig has no unique id");
        strictEqual(pig.getUniqueIdBin(), id);
        ok(named.getUniqueIdBin() !== id, "two actors share a unique id");
        const found = Actor.fromUniqueIdBin(id);
        ok(found !== null && found.equalsptr(pig), "the level did not find the pig by its unique id");

        // isType compares the exact type id, so the pig's base types do not match.
        strictEqual(pig.isType(ActorType.Pig), true);
        strictEqual(pig.isType(ActorType.Animal), false);
        strictEqual(pig.isType(ActorType.Cow), false);
        // The vanilla pig's type families are "pig" and "mob".
        strictEqual(pig.hasFamily("pig"), true);
        strictEqual(pig.hasFamily("mob"), true);
        strictEqual(pig.hasFamily("monster"), false);
    }),
);

section("actor variant and hurt time", () =>
    withBox(async () => {
        // A spawned mooshroom is red (variant 0); the vanilla become_brown event sets variant 1.
        const mooshroom = summon("minecraft:mooshroom", ActorType.MushroomCow, CX, CZ);
        strictEqual(mooshroom.getVariant(), 0);
        ok(run(`event entity @e[type=mooshroom,${NEAR}] minecraft:become_brown`), "become_brown failed");
        await waitTicks(2);
        strictEqual(mooshroom.getVariant(), 1);
        // The test's reader agrees with the game's own getter.
        strictEqual(readIntItem(mooshroom, 2), 1);
        ok(run(`event entity @e[type=mooshroom,${NEAR}] minecraft:become_red`), "become_red failed");
        await waitTicks(2);
        strictEqual(mooshroom.getVariant(), 0);

        // Minecarts keep their hurt time in data item 11 (Hurt); a hit makes one shake, and the
        // game's minecart hurt handler then writes 10 to the same item.
        const cart = summon("minecraft:minecart", ActorType.MinecartRideable, CX + 1, CZ + 1);
        cart.setHurtTime(7);
        strictEqual(readIntItem(cart, 11), 7);
        ok(run(`damage @e[type=minecart,${NEAR}] 1`), "damage failed");
        strictEqual(readIntItem(cart, 11), 10);
        cart.setHurtTime(0);
        strictEqual(readIntItem(cart, 11), 0);
    }),
);

section("actor effects", () =>
    withBox(() => {
        const pig = summon("minecraft:pig", ActorType.Pig, CX, CZ);
        const target = `@e[type=pig,${NEAR}]`;
        strictEqual(pig.hasEffect(MobEffectIds.Speed), false);
        strictEqual(pig.getEffect(MobEffectIds.Speed), null);

        const speed = MobEffectInstance.create(MobEffectIds.Speed, 600, 1);
        try {
            pig.addEffect(speed);
        } finally {
            speed.destruct();
        }
        strictEqual(pig.hasEffect(MobEffectIds.Speed), true);
        const added = pig.getEffect(MobEffectIds.Speed);
        ok(added !== null, "getEffect did not return the added effect");
        strictEqual(added.id, MobEffectIds.Speed);
        strictEqual(added.amplifier, 1);
        // The effect command removes the effect the binding added, and only once.
        ok(run(`effect ${target} clear speed`), "the command did not find the added effect");
        strictEqual(pig.hasEffect(MobEffectIds.Speed), false);
        strictEqual(run(`effect ${target} clear speed`), false);

        ok(run(`effect ${target} slowness 30 2 true`), "effect failed");
        const slowness = pig.getEffect(MobEffectIds.Slowness);
        ok(slowness !== null, "getEffect did not see the commanded effect");
        strictEqual(slowness.amplifier, 2);
        strictEqual(slowness.duration, 600);
        pig.removeEffect(MobEffectIds.Slowness);
        strictEqual(pig.hasEffect(MobEffectIds.Slowness), false);
        strictEqual(run(`effect ${target} clear slowness`), false, "removeEffect left the effect");

        ok(run(`effect ${target} speed 30 0 true`), "effect failed");
        ok(run(`effect ${target} slowness 30 0 true`), "effect failed");
        pig.removeAllEffects();
        strictEqual(pig.hasEffect(MobEffectIds.Speed), false);
        strictEqual(pig.hasEffect(MobEffectIds.Slowness), false);
        strictEqual(run(`effect ${target} clear`), false, "removeAllEffects left effects");
    }),
);

section("actor hurt", () =>
    withBox(() => {
        const pig = summon("minecraft:pig", ActorType.Pig, CX, CZ);
        const full = pig.getHealth();
        ok(full > 4, `pig health ${full}`);
        const seen: { damage: number; knock: boolean; ignite: boolean }[] = [];
        let cancel = true;
        const onHurt = (event: EntityHurtEvent): CANCEL | void => {
            if (!event.entity.equalsptr(pig)) return;
            seen.push({ damage: event.damage, knock: event.knock, ignite: event.ignite });
            if (cancel) return CANCEL;
        };
        events.entityHurt.on(onHurt);
        try {
            // Mob::_hurt receives the damage and the hurt parameters; a cancelled hurt is
            // reported as not hurt and leaves the health alone.
            strictEqual(pig.hurt(ActorDamageCause.Magic, 2, true, false), false);
            deepStrictEqual(seen, [{ damage: 2, knock: true, ignite: false }]);
            strictEqual(pig.getHealth(), full);

            cancel = false;
            strictEqual(pig.hurt(ActorDamageCause.Magic, 2, false, false), true);
            deepStrictEqual(seen[1], { damage: 2, knock: false, ignite: false });
            strictEqual(pig.getHealth(), full - 2);
        } finally {
            events.entityHurt.remove(onHurt);
        }
    }),
);

section("actor velocity and view", () =>
    withBox(async () => {
        const stand = summon("minecraft:armor_stand", ActorType.ArmorStand, CX, CZ);
        await waitTicks(10);
        const restY = stand.getPosition().y;
        strictEqual(stand.getSpeedInMetersPerSecond(), 0);

        // An upward velocity lifts the stand (by under a block, below the roof). The speed is the
        // distance between the position and the previous position times 20, and the game copies the
        // position into the previous position at the end of every tick, so at the tick boundaries
        // where levelTick fires it reads 0 even while the stand moves.
        stand.setVelocity(Vec3.create(0, 0.3, 0));
        let top = restY;
        for (let tick = 0; tick < 4; tick++) {
            await waitTicks(1);
            const y = stand.getPosition().y;
            top = Math.max(top, y);
            strictEqual(stand.getSpeedInMetersPerSecond(), 0, `speed at a tick boundary at y ${y}`);
        }
        ok(top > restY + 0.1, `the stand did not rise: ${restY} -> ${top}`);
        await waitTicks(40);
        approx(stand.getPosition().y, restY, 0.01, "the stand did not land again");
        strictEqual(stand.getSpeedInMetersPerSecond(), 0);

        // Yaw 0 looks along +z and yaw 90 along -x.
        const views: [number, [number, number, number]][] = [
            [90, [-1, 0, 0]],
            [180, [0, 0, -1]],
            [0, [0, 0, 1]],
        ];
        for (const [yaw, [x, y, z]] of views) {
            ok(run(`tp @e[type=armor_stand,${NEAR}] ${CX} 200 ${CZ} ${yaw} 0`), "tp failed");
            await waitTicks(5);
            const view = stand.getViewVector();
            approx(view.x, x, 1e-3, `view x at yaw ${yaw}`);
            approx(view.y, y, 1e-3, `view y at yaw ${yaw}`);
            approx(view.z, z, 1e-3, `view z at yaw ${yaw}`);
        }
    }),
);

section("actor sight and neighbours", () =>
    withBox(async () => {
        const stand = summon("minecraft:armor_stand", ActorType.ArmorStand, CX, CZ);
        const cow = summon("minecraft:cow", ActorType.Cow, CX + 2, CZ);
        const pig = summon("minecraft:pig", ActorType.Pig, CX - 2, CZ + 2);
        await waitTicks(5);
        const pos = stand.getPosition();
        const [sx, sy, sz] = [pos.x, pos.y, pos.z];

        // Inside the box the view is clear; the wall and the roof block points beyond them.
        strictEqual(stand.canSee(Vec3.create(sx + 2, sy + 1, sz)), true);
        strictEqual(stand.canSee(Vec3.create(sx + 6, sy + 1, sz)), false);
        strictEqual(stand.canSee(Vec3.create(sx, sy + 6, sz)), false);
        strictEqual(stand.canSee(cow), true);

        // Undefined lists every other actor near the stand, nearest first, with the squared distance
        // between positions; a type lists only actors of that type.
        const all = stand.fetchNearbyActorsSorted(Vec3.create(6, 6, 6), ActorType.Undefined);
        ok(all.some(near => near.entity.equalsptr(cow)), "the cow was not listed");
        ok(all.some(near => near.entity.equalsptr(pig)), "the pig was not listed");
        ok(!all.some(near => near.entity.equalsptr(stand)), "the stand listed itself");
        for (let i = 0; i < all.length; i++) {
            if (i > 0) ok(all[i - 1].distanceSq <= all[i].distanceSq, "the list is not sorted");
            const p = all[i].entity.getPosition();
            approx(all[i].distanceSq, (p.x - sx) ** 2 + (p.y - sy) ** 2 + (p.z - sz) ** 2, 1e-3, "distanceSq");
        }
        const cows = stand.fetchNearbyActorsSorted(Vec3.create(6, 6, 6), ActorType.Cow);
        strictEqual(cows.length, 1);
        ok(cows[0].entity.equalsptr(cow), "the cow filter did not return the cow");
    }),
);

section("actor owner", () =>
    withBox(() => {
        const pig = summon("minecraft:pig", ActorType.Pig, CX, CZ);
        const cow = summon("minecraft:cow", ActorType.Cow, CX + 1, CZ);
        strictEqual(pig.getOwner(), null);
        pig.setOwner(cow.getUniqueIdBin());
        const owner = pig.getOwner();
        ok(owner !== null && owner.equalsptr(cow), "getOwner did not return the cow");
        pig.setOwner(ActorUniqueID.INVALID_ID);
        strictEqual(pig.getOwner(), null);
    }),
);

section("actor equipment containers", () =>
    withBox(() => {
        const stand = summon("minecraft:armor_stand", ActorType.ArmorStand, CX, CZ);
        const target = `@e[type=armor_stand,${NEAR}]`;
        ok(run(`replaceitem entity ${target} slot.armor.head 0 minecraft:diamond_helmet`), "replaceitem head failed");
        ok(run(`replaceitem entity ${target} slot.weapon.mainhand 0 minecraft:stick 3`), "replaceitem mainhand failed");

        const armor = stand.getArmorContainer();
        const helmet = armor.getItem(ArmorSlot.Head);
        strictEqual(helmet.getName(), "minecraft:diamond_helmet");
        strictEqual(helmet.getAmount(), 1);
        strictEqual(armor.getItem(ArmorSlot.Feet).getAmount(), 0);

        // getCarriedItem reads main hand slot 0 of the same container.
        const hand = stand.getHandContainer();
        const stick = hand.getItem(0);
        strictEqual(stick.getName(), "minecraft:stick");
        strictEqual(stick.getAmount(), 3);
        ok(stand.getCarriedItem().equalsptr(stick), "getCarriedItem is not hand slot 0");
        strictEqual(hand.getItem(1).getAmount(), 0);
    }),
);

section("entity stop riding event", () =>
    withBox(async () => {
        const pig = summon("minecraft:pig", ActorType.Pig, CX, CZ);
        summon("minecraft:minecart", ActorType.MinecartRideable, CX + 1, CZ + 1);
        ok(run(`ride @e[type=pig,${NEAR}] start_riding @e[type=minecart,${NEAR},c=1]`), "start_riding failed");
        await waitTicks(2);
        strictEqual(pig.isRiding(), true);

        const seen: boolean[][] = [];
        let cancel = true;
        const onStop = (event: EntityStopRidingEvent): CANCEL | void => {
            if (!event.entity.equalsptr(pig)) return;
            seen.push([event.exitFromRider, event.actorIsBeingDestroyed, event.switchingRides]);
            if (cancel) return CANCEL;
        };
        events.entityStopRiding.on(onStop);
        try {
            // The ride command stops riding as an exit by the passenger, not destroyed, not switching.
            run(`ride @e[type=pig,${NEAR}] stop_riding`);
            deepStrictEqual(seen, [[true, false, false]]);
            // stopRiding only requests the dismount, which happens on a later tick.
            await waitTicks(3);
            strictEqual(pig.isRiding(), true, "a cancelled stop dismounted the pig");

            cancel = false;
            const before = seen.length;
            run(`ride @e[type=pig,${NEAR}] stop_riding`);
            strictEqual(seen.length, before + 1);
            await waitTicks(3);
            strictEqual(pig.isRiding(), false);
        } finally {
            events.entityStopRiding.remove(onStop);
        }
    }),
);

section("entity created event", () =>
    withBox(() => {
        const created: { entity: Actor; method: ActorInitializationMethod }[] = [];
        const onCreated = (event: EntityCreatedEvent): void => {
            if (event.entity.getEntityTypeId() !== ActorType.Cow) return;
            created.push({ entity: event.entity, method: event.method });
        };
        events.entityCreated.on(onCreated);
        let cow: Actor;
        try {
            cow = summon("minecraft:cow", ActorType.Cow, CX, CZ);
        } finally {
            events.entityCreated.remove(onCreated);
        }
        strictEqual(created.length, 1, "the summon did not fire entityCreated once");
        ok(created[0].entity.equalsptr(cow), "the event carried another actor");
        // A summoned actor is created as spawned, or by its spawn event when the summon names one.
        ok(
            created[0].method === ActorInitializationMethod.Spawned || created[0].method === ActorInitializationMethod.Event,
            `initialization method ${created[0].method}`,
        );
    }),
);

section("actor fire", () =>
    withBox(async () => {
        const pig = summon("minecraft:pig", ActorType.Pig, CX - 1, CZ);
        const cow = summon("minecraft:cow", ActorType.Cow, CX + 1, CZ);
        const pigHealth = pig.getHealth();
        const cowHealth = cow.getHealth();
        // A burning mob takes fire damage once a second; the roof keeps the rain off.
        pig.setOnFire(2);
        cow.setOnFireNoEffects(2);
        await waitTicks(30);
        ok(pig.getHealth() < pigHealth, `the pig did not burn: ${pigHealth} -> ${pig.getHealth()}`);
        ok(cow.getHealth() < cowHealth, `the cow did not burn: ${cowHealth} -> ${cow.getHealth()}`);

        // On a burning actor setOnFireNoEffects lengthens the fire: the cow keeps burning after the
        // first two seconds, the pig does not.
        cow.setOnFireNoEffects(5);
        // Negative seconds and a positive duration that wraps to negative ticks both leave the current fire alone.
        pig.setOnFireNoEffects(-107_374_183);
        cow.setOnFireNoEffects(107_374_183);
        await waitTicks(30);
        const pigLater = pig.getHealth();
        const cowLater = cow.getHealth();
        await waitTicks(40);
        strictEqual(pig.getHealth(), pigLater, "the pig kept burning");
        ok(cow.getHealth() < cowLater, `the cow stopped burning: ${cowLater} -> ${cow.getHealth()}`);
    }),
);
