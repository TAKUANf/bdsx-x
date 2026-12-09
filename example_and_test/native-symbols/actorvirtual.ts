import { ok, strictEqual } from "assert";
import { Actor, ActorType, Mob } from "bdsx/bds/actor";
import { CANCEL } from "bdsx/common";
import { CommandResultType } from "bdsx/commandresult";
import { events } from "bdsx/event";
import { bedrockServer } from "bdsx/launcher";
import { section, waitTicks } from "./harness";

// A stone platform high above the world origin, inside a temporary ticking area, gives the
// playerless server a loaded place where summoned mobs stand still.
let areaCount = 0;
const PLATFORM = "-2 199 -2 2 199 2";
const NEAR = "x=0,y=200,z=0,r=6";

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

async function withPlatform(test: () => Promise<void>): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxactorvirtual${areaCount++}`;
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${area}`)) await waitTicks(2);
    ok(run(`tickingarea add circle 0 200 0 1 ${area}`), "ticking area was not created");
    try {
        let placed = false;
        for (let attempt = 0; attempt < 20 && !placed; attempt++) {
            await waitTicks(10);
            placed = run(`fill ${PLATFORM} stone`);
        }
        ok(placed, "the platform chunk never loaded");
        await test();
    } finally {
        run(`kill @e[type=!player,${NEAR}]`);
        run(`fill ${PLATFORM} air`);
        run(`tickingarea remove ${area}`);
    }
}

/** Summons a pig on the platform and returns it, found through the hurt event it triggers. */
function summonPig(): Mob {
    let pig: Mob | null = null;
    const capture = (event: { entity: Mob }): CANCEL | void => {
        if (event.entity.getEntityTypeId() !== ActorType.Pig) return;
        pig = event.entity;
        return CANCEL;
    };
    ok(run("summon minecraft:pig 0 200 0"), "summon failed");
    events.entityHurt.on(capture);
    try {
        // The capture cancels the hurt, so the command itself reports that nothing was damaged.
        run(`damage @e[type=pig,${NEAR},c=1] 1`);
    } finally {
        events.entityHurt.remove(capture);
    }
    ok(pig !== null, "the hurt hook did not see the summoned pig");
    return pig!;
}

section("mob state", () =>
    withPlatform(async () => {
        const pig = summonPig();
        ok(pig instanceof Mob);
        strictEqual(pig.getEntityTypeId(), ActorType.Pig);
        strictEqual(pig.isAlive(), true);
        strictEqual(Actor.prototype.isAlive.call(pig), true);
        strictEqual(pig.isInvisible(), false);
        strictEqual(pig.isImmobile(), false);
        strictEqual(pig.isBlocking(), false);
        strictEqual(pig.shouldDropDeathLoot(), true);
        strictEqual(pig.getArmorValue(), 0);
        strictEqual(pig.getCommandPermissionLevel(), 0);
        strictEqual(pig.getLastDeathPos().value(), undefined);
        strictEqual(pig.getLastDeathDimension().value(), undefined);
        strictEqual(pig.consumeTotem(), false);
        strictEqual(pig.getCarriedItem().getAmount(), 0);
        strictEqual(pig.getEquippedTotem().getAmount(), 0);

        // A mob that has not moved yet reports a speed of zero.
        const speed = pig.getSpeed();
        ok(speed >= 0 && speed < 2, `pig speed ${speed}`);
        pig.setSpeed(0.5);
        strictEqual(pig.getSpeed(), 0.5);
        pig.setSpeed(speed);
        strictEqual(pig.getSpeed(), speed);

        pig.setSneaking(true);
        strictEqual(pig.isSneaking(), true);
        pig.setSneaking(false);
        strictEqual(pig.isSneaking(), false);
        pig.setSprinting(true);
        pig.setSprinting(false);
        pig.setTarget(null);
    }),
);

section("mob hurt and die events", () =>
    withPlatform(async () => {
        const pig = summonPig();
        const full = pig.getHealth();
        ok(full > 2, `pig health ${full}`);

        // A cancelled hurt leaves the health alone; an accepted one takes the damage the
        // listener set and reports the knockback and ignition flags as booleans.
        const seen: { damage: number; knock: unknown; ignite: unknown }[] = [];
        let cancel = true;
        const onHurt = (event: { entity: Mob; damage: number; knock: boolean; ignite: boolean }): CANCEL | void => {
            if (!event.entity.equalsptr(pig)) return;
            seen.push({ damage: event.damage, knock: event.knock, ignite: event.ignite });
            if (cancel) return CANCEL;
            event.damage = 3;
        };
        events.entityHurt.on(onHurt);
        try {
            run(`damage @e[type=pig,${NEAR},c=1] 2`);
            strictEqual(seen.length, 1);
            strictEqual(seen[0].damage, 2);
            strictEqual(typeof seen[0].knock, "boolean");
            strictEqual(typeof seen[0].ignite, "boolean");
            strictEqual(pig.getHealth(), full);

            cancel = false;
            ok(run(`damage @e[type=pig,${NEAR},c=1] 2`), "damage was not applied");
            strictEqual(seen.length, 2);
            strictEqual(pig.getHealth(), full - 3);
        } finally {
            events.entityHurt.remove(onHurt);
        }

        let died = 0;
        const onDie = (event: { entity: Mob }): void => {
            if (event.entity.equalsptr(pig)) died++;
        };
        events.entityDie.on(onDie);
        try {
            pig.kill();
            strictEqual(died, 1);
            strictEqual(pig.isAlive(), false);
        } finally {
            events.entityDie.remove(onDie);
        }
    }),
);

section("riding and removal", () =>
    withPlatform(async () => {
        const pig = summonPig();
        ok(run("summon minecraft:minecart 1 200 1"), "summon failed");

        const found: { ride: Actor | null } = { ride: null };
        let cancel = true;
        let fired = 0;
        const onRide = (event: { entity: Actor; ride: Actor }): CANCEL | void => {
            if (!event.entity.equalsptr(pig)) return;
            fired++;
            found.ride = event.ride;
            if (cancel) return CANCEL;
        };
        events.entityStartRiding.on(onRide);
        try {
            run(`ride @e[type=pig,${NEAR},c=1] start_riding @e[type=minecart,${NEAR},c=1]`);
            strictEqual(fired, 1);
            ok(found.ride !== null);
            strictEqual(pig.isRiding(), false);

            cancel = false;
            strictEqual(pig.startRiding(found.ride!), true);
            strictEqual(fired, 2);
            strictEqual(pig.isRiding(), true);
        } finally {
            events.entityStartRiding.remove(onRide);
        }

        // remove() takes the actor out of the world on the next tick.
        ok(run(`testfor @e[type=minecart,${NEAR}]`), "the minecart was not found before removal");
        ok(run(`ride @e[type=pig,${NEAR},c=1] stop_riding`), "stop_riding failed");
        found.ride!.remove();
        pig.despawn();
        await waitTicks(3);
        strictEqual(run(`testfor @e[type=minecart,${NEAR}]`), false);
        strictEqual(run(`testfor @e[type=pig,${NEAR}]`), false);
    }),
);
