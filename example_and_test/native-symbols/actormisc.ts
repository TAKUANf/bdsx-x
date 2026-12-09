import { ok, strictEqual } from "assert";
import {
    Actor,
    ActorDamageByActorSource,
    ActorDamageByChildActorSource,
    ActorDamageCause,
    ActorDamageSource,
    ActorDefinitionIdentifier,
    ActorType,
    DimensionId,
    Mob,
} from "bdsx/bds/actor";
import { BlockSource } from "bdsx/bds/block";
import { Vec3 } from "bdsx/bds/blockpos";
import { CommandPermissionLevel, CommandPositionFloat } from "bdsx/bds/command";
import { CommandOriginType, ServerCommandOrigin, VirtualCommandOrigin } from "bdsx/bds/commandorigin";
import { ContainerComponent } from "bdsx/bds/components";
import { MobEffect, MobEffectIds, MobEffectInstance } from "bdsx/bds/effects";
import { ItemStack } from "bdsx/bds/inventory";
import { ServerLevel } from "bdsx/bds/level";
import { proc } from "bdsx/bds/symbols";
import { CommandResultType } from "bdsx/commandresult";
import { StaticPointer } from "bdsx/core";
import { events } from "bdsx/event";
import { ProjectileHitEvent, ProjectileShootEvent } from "bdsx/event_impl/entityevent";
import { bedrockServer } from "bdsx/launcher";
import { section, waitTicks } from "./harness";

// A stone platform high above (144, -144), inside a temporary ticking area, gives the playerless
// server a loaded place where spawned actors tick.
const CX = 144;
const CZ = -144;
const PY = 280; // feet level; the platform is the layer below
const PLATFORM = `${CX - 4} ${PY - 1} ${CZ - 4} ${CX + 4} ${PY - 1} ${CZ + 4}`;
const NEAR = `x=${CX},y=${PY},z=${CZ},r=12`;
let areaCount = 0;

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

/** Reads fields that the BDSX classes do not declare. */
function raw(value: object): StaticPointer {
    return value as StaticPointer;
}

function near(a: number, b: number, tolerance = 1e-3): boolean {
    return Math.abs(a - b) < tolerance;
}

async function withPlatform(test: (region: BlockSource) => Promise<void>): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxactormisc${areaCount++}`;
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${area}`)) await waitTicks(2);
    ok(run(`tickingarea add circle ${CX} ${PY} ${CZ} 1 ${area}`), "ticking area was not created");
    try {
        let placed = false;
        for (let attempt = 0; attempt < 20 && !placed; attempt++) {
            await waitTicks(10);
            // fill also fails when every block is stone already
            placed = run(`fill ${PLATFORM} stone`) || run(`testforblock ${CX} ${PY - 1} ${CZ} stone`);
        }
        ok(placed, "the platform chunk never loaded");
        const overworld = bedrockServer.level.getDimension(DimensionId.Overworld);
        ok(overworld !== null, "the overworld must exist");
        await test(overworld.getBlockSource());
    } finally {
        // Killed mobs and minecarts drop their loot and contents as item actors.
        run(`kill @e[type=!player,${NEAR}]`);
        await waitTicks(3);
        run(`kill @e[type=item,${NEAR}]`);
        run(`fill ${PLATFORM} air`);
        run(`tickingarea remove ${area}`);
    }
}

function summon(region: BlockSource, type: ActorType, x: number, y: number, z: number): Actor {
    const actor = Actor.summonAt(region, Vec3.create(x, y, z), type);
    ok(actor !== null, `summonAt(${ActorType[type]}) returned null`);
    return actor;
}

section("actor definition identifiers", () => {
    // Both constructors finish in ActorDefinitionIdentifier::_initialize, which sets the full name to
    // canonical name + "<" + init event + ">" even when the init event is empty.
    const byName = ActorDefinitionIdentifier.constructWith("minecraft:pig");
    try {
        strictEqual(byName.namespace, "minecraft");
        strictEqual(byName.identifier, "pig");
        strictEqual(byName.initEvent, "");
        strictEqual(byName.fullName, "minecraft:pig<>");
        strictEqual(byName.canonicalName.str, "minecraft:pig");
    } finally {
        byName.destruct();
    }

    // "namespace:identifier<initEvent>": the canonical name leaves the init event out.
    const withEvent = ActorDefinitionIdentifier.constructWith("minecraft:zombie<minecraft:as_baby>");
    try {
        strictEqual(withEvent.namespace, "minecraft");
        strictEqual(withEvent.identifier, "zombie");
        strictEqual(withEvent.initEvent, "minecraft:as_baby");
        strictEqual(withEvent.fullName, "minecraft:zombie<minecraft:as_baby>");
        strictEqual(withEvent.canonicalName.str, "minecraft:zombie");
    } finally {
        withEvent.destruct();
    }

    // The ActorType constructor takes the (empty) init event by value.
    const byType = ActorDefinitionIdentifier.constructWith(ActorType.Pig);
    try {
        strictEqual(byType.namespace, "minecraft");
        strictEqual(byType.identifier, "pig");
        strictEqual(byType.initEvent, "");
        strictEqual(byType.fullName, "minecraft:pig<>");
        strictEqual(byType.canonicalName.str, "minecraft:pig");
    } finally {
        byType.destruct();
    }
});

section("summon and spawn actors", () =>
    withPlatform(async region => {
        // CommandUtils::spawnEntityAt puts the actor exactly at the given position.
        const pig = summon(region, ActorType.Pig, CX + 0.5, PY, CZ + 0.5);
        ok(pig instanceof Mob);
        strictEqual(pig.getEntityTypeId(), ActorType.Pig);
        const pigPos = pig.getPosition();
        ok(near(pigPos.x, CX + 0.5) && near(pigPos.y, PY) && near(pigPos.z, CZ + 0.5), `pig at ${pigPos.x} ${pigPos.y} ${pigPos.z}`);

        const cowId = ActorDefinitionIdentifier.constructWith("minecraft:cow");
        let cow: Actor;
        try {
            cow = Actor.summonAt(region, Vec3.create(CX + 2.5, PY, CZ + 0.5), cowId);
        } finally {
            cowId.destruct();
        }
        ok(cow !== null, "summonAt(minecraft:cow) returned null");
        strictEqual(cow.getEntityTypeId(), ActorType.Cow);

        const spawner = bedrockServer.level.getSpawner();
        const chickenId = ActorDefinitionIdentifier.constructWith("minecraft:chicken");
        let chicken: Actor;
        try {
            chicken = spawner.spawnMob(region, chickenId, Vec3.create(CX - 1.5, PY, CZ + 0.5));
        } finally {
            chickenId.destruct();
        }
        ok(chicken !== null, "spawnMob returned null");
        ok(chicken instanceof Mob);
        strictEqual(chicken.getEntityTypeId(), ActorType.Chicken);
        const chickenPos = chicken.getPosition();
        ok(near(chickenPos.x, CX - 1.5) && near(chickenPos.z, CZ + 0.5), `chicken at ${chickenPos.x} ${chickenPos.y} ${chickenPos.z}`);

        // spawnItem copies the stack into the new item actor and leaves the source alone.
        const stack = ItemStack.constructWith("minecraft:dirt", 5);
        try {
            const item = spawner.spawnItem(region, stack, Vec3.create(CX + 0.5, PY + 0.5, CZ - 1.5), 10);
            ok(item !== null, "spawnItem returned null");
            strictEqual(item.getEntityTypeId(), ActorType.Item);
            strictEqual(item.itemStack.amount, 5);
            // ItemStackBase::mItem (+0x08) points at the item's shared counter
            ok(raw(item.itemStack).getPointer(0x08).equalsptr(raw(stack).getPointer(0x08)), "the item actor holds another item");
            strictEqual(stack.amount, 5);
        } finally {
            stack.destruct();
        }

        ok(run(`testfor @e[type=pig,${NEAR}]`), "the summoned pig is not in the world");
        ok(run(`testfor @e[type=cow,${NEAR}]`), "the summoned cow is not in the world");
        ok(run(`testfor @e[type=chicken,${NEAR}]`), "the spawned chicken is not in the world");
        ok(run(`testfor @e[type=item,${NEAR}]`), "the spawned item is not in the world");
    }),
);

section("damage sources", () =>
    withPlatform(async region => {
        // ActorDamageSource: cause at +0x08, death message override (std::string) at +0x10
        const plain = ActorDamageSource.create(ActorDamageCause.Fall);
        try {
            ok(plain.vftable.equalsptr(proc["??_7ActorDamageSource@@6B@"]), "wrong ActorDamageSource vtable");
            strictEqual(plain.cause, ActorDamageCause.Fall);
            strictEqual(raw(plain).getCxxString(0x10), "");
            plain.setCause(ActorDamageCause.Lava);
            strictEqual(plain.cause, ActorDamageCause.Lava);
        } finally {
            plain.destruct();
        }

        const pig = summon(region, ActorType.Pig, CX + 0.5, PY, CZ + 0.5);
        const cow = summon(region, ActorType.Cow, CX + 2.5, PY, CZ + 0.5);

        // ActorDamageByActorSource: the actor's unique id at +0x40, its type at +0x48
        const byActor = ActorDamageByActorSource.constructWith(pig, ActorDamageCause.EntityAttack);
        try {
            ok(byActor.vftable.equalsptr(proc["??_7ActorDamageByActorSource@@6B@"]), "wrong ActorDamageByActorSource vtable");
            strictEqual(byActor.cause, ActorDamageCause.EntityAttack);
            strictEqual(raw(byActor).getBin64(0x40), pig.getUniqueIdBin());
            strictEqual(raw(byActor).getInt32(0x48), ActorType.Pig);
        } finally {
            byActor.destruct();
        }

        // ActorDamageByChildActorSource(child, damaging): the base part describes the damaging actor,
        // the child's unique id is at +0x78.
        const byChild = ActorDamageByChildActorSource.constructWith(cow, pig, ActorDamageCause.Projectile);
        try {
            ok(byChild.vftable.equalsptr(proc["??_7ActorDamageByChildActorSource@@6B@"]), "wrong ActorDamageByChildActorSource vtable");
            strictEqual(byChild.cause, ActorDamageCause.Projectile);
            strictEqual(raw(byChild).getBin64(0x40), pig.getUniqueIdBin());
            strictEqual(raw(byChild).getInt32(0x48), ActorType.Pig);
            strictEqual(byChild.getChildEntityUniqueId(), cow.getUniqueIdBin());
        } finally {
            byChild.destruct();
        }
    }),
);

section("mob effects", () => {
    for (let id = 1; id <= MobEffectIds.Freezing; id++) {
        const effect = MobEffect.create(id);
        ok(effect !== null, `no MobEffect for id ${id}`);
        strictEqual(effect.id, id);
    }
    strictEqual(MobEffect.create(MobEffectIds.Speed).descriptionId, "potion.moveSpeed");
    strictEqual(MobEffect.create(MobEffectIds.Wither).descriptionId, "potion.wither");
    strictEqual(MobEffect.create(MobEffectIds.Speed).harmful, false);
    strictEqual(MobEffect.create(MobEffectIds.Poison).harmful, true);
    strictEqual(MobEffect.create((MobEffectIds.Freezing + 1) as MobEffectIds), null);
    strictEqual(MobEffect.create(-1 as MobEffectIds), null);

    const instance = MobEffectInstance.create(MobEffectIds.Regeneration, 200, 2, true, false, true);
    try {
        strictEqual(instance.id, MobEffectIds.Regeneration);
        strictEqual(instance.duration, 200);
        strictEqual(instance.durationEasy, undefined);
        strictEqual(instance.amplifier, 2);
        strictEqual(instance.ambient, true);
        strictEqual(instance.showParticles, false);
        strictEqual(instance.displayAnimation, true);

        const saved = instance.save();
        strictEqual(Number(saved.Id), MobEffectIds.Regeneration);
        strictEqual(Number(saved.Amplifier), 2);
        strictEqual(Number(saved.Duration), 200);
        strictEqual(Number(saved.Ambient), 1);
        strictEqual(Number(saved.ShowParticles), 0);
        strictEqual(Number(saved.DisplayOnScreenTextureAnimation), 1);

        const tag = instance.allocateAndSave();
        try {
            const loaded = MobEffectInstance.load(tag);
            try {
                strictEqual(loaded.id, MobEffectIds.Regeneration);
                strictEqual(loaded.duration, 200);
                strictEqual(loaded.amplifier, 2);
                strictEqual(loaded.ambient, true);
                strictEqual(loaded.showParticles, false);
                strictEqual(loaded.displayAnimation, true);
            } finally {
                loaded.destruct();
            }

            const target = MobEffectInstance.create(MobEffectIds.Speed, 20);
            try {
                target.load(tag);
                strictEqual(target.id, MobEffectIds.Regeneration);
                strictEqual(target.duration, 200);
                strictEqual(target.amplifier, 2);
            } finally {
                target.destruct();
            }
        } finally {
            tag.dispose();
        }
    } finally {
        instance.destruct();
    }
});

/** Slot of the container that ContainerComponent::addItem fills: its items start at +0x1a8, 0x98 bytes each. */
function containerSlot(container: ContainerComponent, index: number): ItemStack {
    return raw(container).getPointer(0x1a8).addAs(ItemStack, index * 0x98);
}

section("container component add item", () =>
    withPlatform(async region => {
        const cart = summon(region, ActorType.MinecartChest, CX + 0.5, PY, CZ + 0.5);
        const container = cart.tryGetComponent("minecraft:container");
        ok(container !== null, "the chest minecart has no container component");
        strictEqual(containerSlot(container, 0).amount, 0);

        const stack = ItemStack.constructWith("minecraft:dirt", 10);
        try {
            // addItem moves up to `count` items out of the source stack.
            strictEqual(container.addItem(stack, 4), true);
            strictEqual(stack.amount, 6);
            const first = containerSlot(container, 0);
            strictEqual(first.amount, 4);
            ok(raw(first).getPointer(0x08).equalsptr(raw(stack).getPointer(0x08)), "slot 0 holds another item");

            // addItem tries the slots in order, so the dirt in slot 0 takes these too.
            strictEqual(container.addItem(stack, 3), true);
            strictEqual(containerSlot(container, 0).amount, 7);
            strictEqual(containerSlot(container, 1).amount, 0);
            strictEqual(stack.amount, 3);
        } finally {
            stack.destruct();
        }
    }),
);

section("teleport and virtual command origin", () =>
    withPlatform(async region => {
        const pig = summon(region, ActorType.Pig, CX + 0.5, PY, CZ + 0.5);
        // Slowness 255 keeps the pig from walking away from where it was teleported.
        ok(run(`effect @e[type=pig,${NEAR}] slowness 60 255 true`), "slowness was not applied");

        const dest = Vec3.create(CX + 2.5, PY, CZ - 2.5);
        pig.teleport(dest);
        ok(near(dest.x, CX + 2.5) && near(dest.y, PY) && near(dest.z, CZ - 2.5), "teleport changed the destination argument");
        const arrived = (): boolean => {
            const pos = pig.getPosition();
            return near(pos.x, CX + 2.5, 0.01) && near(pos.y, PY, 0.01) && near(pos.z, CZ - 2.5, 0.01);
        };
        for (let tick = 0; tick < 5 && !arrived(); tick++) await waitTicks(1);
        const pos = pig.getPosition();
        ok(arrived(), `pig at ${pos.x} ${pos.y} ${pos.z}`);

        // The virtual origin runs as an ActorCommandOrigin for the pig and reports to a clone of the outer origin.
        const serverOrigin = ServerCommandOrigin.constructWith("Server", bedrockServer.level as ServerLevel, CommandPermissionLevel.Operator, pig.getDimension());
        let origin: VirtualCommandOrigin;
        try {
            origin = VirtualCommandOrigin.constructWith(serverOrigin, pig, CommandPositionFloat.create(pos.x, false, pos.y, false, pos.z, false, false));
        } finally {
            serverOrigin.destruct();
        }
        try {
            strictEqual(origin.getOriginType(), CommandOriginType.Virtual);
            const entity = origin.getEntity();
            ok(entity !== null && entity.equalsptr(pig), "the virtual origin does not run as the pig");
        } finally {
            origin.destruct();
        }

        // runCommand runs through a VirtualCommandOrigin, so @s is the pig.
        ok(pig.runCommand("tag @s add bdsxactormisc", CommandResultType.Data).isSuccess(), "runCommand failed");
        ok(run(`testfor @e[type=pig,tag=bdsxactormisc,${NEAR}]`), "@s did not select the pig");
    }),
);

section("projectile shoot and hit", () =>
    withPlatform(async region => {
        // Slowness 255 keeps the pig under the snowball dropped onto it below.
        const pig = summon(region, ActorType.Pig, CX - 1.5, PY, CZ - 1.5);
        ok(run(`effect @e[type=pig,${NEAR}] slowness 60 255 true`), "slowness was not applied");

        // ProjectileComponent::shoot(projectile, shooter) fires projectileShoot and launches the
        // projectile along the shooter's view at the component's power (1.5 blocks a tick for a snowball).
        const start = { x: CX + 3.5, y: PY + 1.5, z: CZ + 0.5 };
        const shots: ProjectileShootEvent[] = [];
        const onShoot = (event: ProjectileShootEvent): void => {
            shots.push(event);
        };
        events.projectileShoot.on(onShoot);
        try {
            const snowball = summon(region, ActorType.Snowball, start.x, start.y, start.z);
            const component = snowball.tryGetComponent("minecraft:projectile");
            ok(component !== null, "the snowball has no projectile component");
            component.shoot(snowball, pig);
            strictEqual(shots.length, 1);
            ok(shots[0].projectile.equalsptr(snowball), "the shoot hook saw another projectile");
            ok(shots[0].shooter.equalsptr(pig), "the shoot hook saw another shooter");
        } finally {
            events.projectileShoot.remove(onShoot);
        }
        // A snowball that was only summoned falls 0.09 blocks in two ticks.
        await waitTicks(2);
        strictEqual(run(`testfor @e[type=snowball,x=${start.x},y=${start.y},z=${start.z},r=1.5]`), false, "the shot snowball did not move");
        run(`kill @e[type=snowball,${NEAR}]`);
        await waitTicks(1);

        const hits: { projectile: Actor; victim: Actor | null; type: number; blockY: number }[] = [];
        const onHit = (event: ProjectileHitEvent): void => {
            // HitResult: mType at +0x18 (0 block, 1 entity), mBlock at +0x20
            const result = raw(event.result);
            hits.push({ projectile: event.projectile, victim: event.victim, type: result.getInt32(0x18), blockY: result.getInt32(0x24) });
        };
        events.projectileHit.on(onHit);
        try {
            const onPig = summon(region, ActorType.Snowball, CX - 1.5, PY + 1.6, CZ - 1.5);
            const onStone = summon(region, ActorType.Snowball, CX + 2.5, PY + 1, CZ + 2.5);
            const hitOf = (projectile: Actor) => hits.find(hit => hit.projectile.equalsptr(projectile));
            for (let tick = 0; tick < 60 && !(hitOf(onPig) && hitOf(onStone)); tick++) await waitTicks(1);
            const pigHit = hitOf(onPig);
            const stoneHit = hitOf(onStone);
            ok(pigHit !== undefined, "the snowball above the pig did not hit");
            ok(stoneHit !== undefined, "the snowball above the platform did not hit");
            strictEqual(pigHit.type, 1);
            ok(pigHit.victim !== null && pigHit.victim.equalsptr(pig), "HitResult::getEntity did not return the pig");
            strictEqual(stoneHit.type, 0);
            strictEqual(stoneHit.victim, null);
            strictEqual(stoneHit.blockY, PY - 1);
        } finally {
            events.projectileHit.remove(onHit);
        }
    }),
);

section("shooter component", () =>
    withPlatform(async region => {
        // Llamas have minecraft:shooter in their base components. A projectile that aims at the
        // shooter's target (the default) is removed again when the shooter has no target.
        const llama = summon(region, ActorType.Llama, CX + 0.5, PY, CZ + 0.5);
        const pig = summon(region, ActorType.Pig, CX + 3.5, PY, CZ + 0.5);
        llama.setTarget(pig);
        const shooter = llama.tryGetComponent("minecraft:shooter");
        ok(shooter !== null, "the llama has no shooter component");
        strictEqual(run(`testfor @e[type=snowball,${NEAR}]`), false);
        const id = ActorDefinitionIdentifier.constructWith("minecraft:snowball");
        try {
            shooter.shootProjectile(llama, id, 0);
        } finally {
            id.destruct();
        }
        ok(run(`testfor @e[type=snowball,${NEAR}]`), "_shootProjectile did not spawn the projectile");
        run(`kill @e[type=snowball,${NEAR}]`);
    }),
);
