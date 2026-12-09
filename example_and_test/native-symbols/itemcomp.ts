import { ok, strictEqual } from "assert";
import { Actor, ActorDefinitionIdentifier, ActorType, DimensionId } from "bdsx/bds/actor";
import { BlockPos, Vec3 } from "bdsx/bds/blockpos";
import { HashedString } from "bdsx/bds/hashedstring";
import { ComponentItem, ItemDescriptor, ItemStack, NetworkItemStackDescriptor } from "bdsx/bds/inventory";
import {
    ArmorItemComponent,
    CooldownItemComponent,
    DiggerItemComponent,
    DisplayNameItemComponent,
    DurabilityItemComponent,
    EntityPlacerItemComponent,
    FoodItemComponent,
    FuelItemComponent,
    IconItemComponent,
    ItemComponent,
    OnUseItemComponent,
    PlanterItemComponent,
    ProjectileItemComponent,
    RecordItemComponent,
    RenderOffsetsItemComponent,
    RepairableItemComponent,
    ShooterItemComponent,
    ThrowableItemComponent,
    WeaponItemComponent,
    WearableItemComponent,
} from "bdsx/bds/item_component";
import { SimulatedPlayer } from "bdsx/bds/player";
import { CommandResultType } from "bdsx/commandresult";
import { StaticPointer } from "bdsx/core";
import { bedrockServer } from "bdsx/launcher";
import { section, waitTicks } from "./harness";

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

function closeTo(actual: number, expected: number, message: string): void {
    ok(Math.abs(actual - expected) < 1e-3, `${message}: ${actual} is not close to ${expected}`);
}

function raw(component: ItemComponent): StaticPointer {
    return component as unknown as StaticPointer;
}

/** Runs the test with the named item's ComponentItem and destroys the stack afterwards. */
function withItem(name: string, test: (item: ComponentItem, stack: ItemStack) => void): void {
    const stack = ItemStack.constructWith(name);
    try {
        const item = stack.getComponentItem();
        ok(item !== null, `${name} has no item`);
        test(item, stack);
    } finally {
        stack.destruct();
    }
}

function getComponent(item: ComponentItem, identifier: HashedString): ItemComponent {
    const component = item.getComponent(identifier.str) as ItemComponent | null;
    ok(component !== null, `the item has no ${identifier.str} component`);
    return component;
}

// A stone platform inside a temporary ticking area gives the playerless server a loaded place
// for a summoned mob and a simulated player.
let areaCount = 0;
const PLATFORM = "93 199 93 99 199 99";
const NEAR = "x=96,y=200,z=96,r=6";

async function withPlatform(test: () => Promise<void> | void): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxitemcomp${areaCount++}`;
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${area}`)) await waitTicks(2);
    ok(run(`tickingarea add circle 96 200 96 1 ${area}`), "ticking area was not created");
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

section("item component identifiers", () => {
    const identifiers: [{ getIdentifier(): HashedString }, string][] = [
        [ArmorItemComponent, "minecraft:armor"],
        [CooldownItemComponent, "minecraft:cooldown"],
        [DiggerItemComponent, "minecraft:digger"],
        [DisplayNameItemComponent, "minecraft:display_name"],
        [DurabilityItemComponent, "minecraft:durability"],
        [EntityPlacerItemComponent, "minecraft:entity_placer"],
        [FoodItemComponent, "minecraft:food"],
        [FuelItemComponent, "minecraft:fuel"],
        [IconItemComponent, "minecraft:icon"],
        [OnUseItemComponent, "minecraft:on_use"],
        [PlanterItemComponent, "minecraft:block_placer"],
        [ProjectileItemComponent, "minecraft:projectile"],
        [RecordItemComponent, "minecraft:record"],
        [RenderOffsetsItemComponent, "minecraft:render_offsets"],
        [RepairableItemComponent, "minecraft:repairable"],
        [ShooterItemComponent, "minecraft:shooter"],
        [ThrowableItemComponent, "minecraft:throwable"],
        [WeaponItemComponent, "minecraft:weapon"],
        [WearableItemComponent, "minecraft:wearable"],
    ];
    for (const [cls, name] of identifiers) {
        const identifier = cls.getIdentifier();
        strictEqual(identifier.str, name);
        // Durability, Repairable and Wearable return the game's static, hashed by the game.
        const expected = HashedString.constructWith(name);
        try {
            strictEqual(identifier.hash?.getAddressBin(), expected.hash?.getAddressBin(), `${name} hash`);
        } finally {
            expected.destruct();
        }
        ok(cls.getIdentifier().equalsptr(identifier), `${name} is not one shared identifier`);
    }
});

section("food component", () => {
    // behavior_packs/vanilla_1.20.50 redefines minecraft:apple in format 1.26.30 with
    // "minecraft:food": { "nutrition": 4, "saturation_modifier": 0.3 }.
    withItem("minecraft:apple", item => {
        const food = getComponent(item, FoodItemComponent.getIdentifier()) as FoodItemComponent;
        ok(food.isFood(), "the apple's food component resolved to another class");
        strictEqual(raw(food).getInt32(0x18), 4); // mNutrition
        strictEqual(raw(food).getFloat32(0x1c), Math.fround(0.3)); // mSaturationModifier
        strictEqual(raw(food).getUint8(0x30), 0); // mCanAlwaysEat

        const original = raw(food).getNullablePointer(0x28);
        const descriptor = food.getUsingConvertsToItemDescriptor();
        const copy = descriptor.as(StaticPointer);
        const implementation = copy.getNullablePointer(8);
        // If a broken copy aliases the component, only the component may destroy it.
        ok(original === null || !original.equalsptr(implementation), "the food descriptor aliases the component");
        try {
            ok(copy.getNullablePointer(0) !== null, "the descriptor has no vtable");
            strictEqual(copy.getBin64(0), raw(food).getBin64(0x20));
            strictEqual(implementation === null, original === null);
        } finally {
            descriptor.destruct();
        }
    });
});

section("owned item descriptors", () => {
    function copyNonempty(source: ItemDescriptor): ItemDescriptor {
        const original = source.as(StaticPointer).getNullablePointer(8);
        ok(original !== null, "expected a populated source descriptor");
        const copy = ItemDescriptor.construct(source);
        const implementation = copy.as(StaticPointer).getNullablePointer(8);
        // Check before registering cleanup so a shallow copy never frees its source.
        ok(implementation !== null && !implementation.equalsptr(original), "expected an independent descriptor implementation");
        return copy;
    }

    const empty = ItemDescriptor.construct();
    try {
        const baseVtable = empty.as(StaticPointer).getNullablePointer();
        ok(baseVtable !== null, "the default descriptor has no vtable");
        strictEqual(empty.as(StaticPointer).getNullablePointer(8), null);
        withItem("minecraft:apple", (_item, stack) => {
            const source = NetworkItemStackDescriptor.constructWith(stack);
            let copy: ItemDescriptor;
            try {
                copy = copyNonempty(source.descriptor);
            } finally {
                source.destruct();
            }
            try {
                ok(baseVtable.equalsptr(copy.as(StaticPointer).getPointer()), "the copy has a derived vtable");
                const second = copyNonempty(copy);
                second.destruct();
            } finally {
                copy.destruct();
            }
        });
    } finally {
        empty.destruct();
    }
});

section("durability component", () => {
    // FishingRodItem's constructor: max damage 384, damage chance 100..100.
    withItem("minecraft:fishing_rod", item => {
        const durability = getComponent(item, DurabilityItemComponent.getIdentifier());
        ok(durability.isDurability(), "the fishing rod's durability component resolved to another class");
        strictEqual(raw(durability).getInt32(0x10), 384); // mMaxDamage
        strictEqual(raw(durability).getInt32(0x14), 100); // mDamageChance
        strictEqual(raw(durability).getInt32(0x18), 100);
    });
    // behavior_packs/vanilla_1.26.0 copper_spear: "max_durability": 190, "damage_chance": 0..100.
    withItem("minecraft:copper_spear", item => {
        const durability = getComponent(item, DurabilityItemComponent.getIdentifier());
        ok(durability.isDurability(), "the spear's durability component resolved to another class");
        strictEqual(raw(durability).getInt32(0x10), 190);
        strictEqual(raw(durability).getInt32(0x14), 0);
        strictEqual(raw(durability).getInt32(0x18), 100);
    });
});

section("repairable component", () => {
    // copper_spear repairs with copper_ingot by "query.max_durability * 0.25": 47.5, truncated to 47.
    withItem("minecraft:copper_spear", (item, spear) => {
        const repairable = getComponent(item, RepairableItemComponent.getIdentifier()) as RepairableItemComponent;
        ok(repairable.isRepairable(), "the spear's repairable component resolved to another class");
        spear.setDamageValue(100);
        strictEqual(spear.getDamageValue(), 100);

        const ingot = ItemStack.constructWith("minecraft:copper_ingot");
        const stick = ItemStack.constructWith("minecraft:stick");
        try {
            const repaired = repairable.handleItemRepair(spear, ingot, false);
            try {
                strictEqual(repaired.materialUsed, 1);
                strictEqual(repaired.resultItem.getRawNameId(), "copper_spear");
                strictEqual(repaired.resultItem.getDamageValue(), 53);
            } finally {
                repaired.destruct();
            }
            // The repair works on a copy of the input.
            strictEqual(spear.getDamageValue(), 100);

            const refused = repairable.handleItemRepair(spear, stick, false);
            try {
                strictEqual(refused.materialUsed, 0);
                ok(refused.resultItem.isNull(), "a stick repaired the spear");
            } finally {
                refused.destruct();
            }
        } finally {
            ingot.destruct();
            stick.destruct();
        }
    });
});

section("throwable and projectile components", () => {
    // SnowballItem's constructor: swing, no draw time, launch power scale 1 and max 1, power not
    // scaled by draw time; projectile minecraft:snowball with minimum critical power -1.
    withItem("minecraft:snowball", item => {
        const throwable = getComponent(item, ThrowableItemComponent.getIdentifier()) as ThrowableItemComponent;
        ok(throwable.isThrowable(), "the snowball's throwable component resolved to another class");
        const fields = raw(throwable);
        strictEqual(fields.getUint8(0x10), 1); // mDoSwing
        strictEqual(fields.getFloat32(0x18), 0); // mDrawDuration
        strictEqual(fields.getFloat32(0x1c), 1); // mLaunchPowerScale
        strictEqual(fields.getFloat32(0x20), 1); // mMaxLaunchPower
        strictEqual(fields.getUint8(0x24), 0); // mScalePowerByDrawDuration
        strictEqual(throwable.getLaunchPower(71990, 20, 72000), 1);
        fields.setUint8(1, 0x24);
        try {
            // 10 of 20 draw ticks: ((0.5 + 0.5) + 0.5 * 0.5) / 3; 40 ticks reach the cap of 1.
            strictEqual(throwable.getLaunchPower(71990, 20, 72000), Math.fround(1.25 / 3));
            strictEqual(throwable.getLaunchPower(71960, 20, 72000), 1);
        } finally {
            fields.setUint8(0, 0x24);
        }

        const projectile = getComponent(item, ProjectileItemComponent.getIdentifier());
        ok(projectile.isProjectile(), "the snowball's projectile component resolved to another class");
        strictEqual(raw(projectile).getFloat32(0x10), -1); // mMinCriticalPower
        // The game always appends the init event in angle brackets to the full name, even an empty one.
        strictEqual(raw(projectile).addAs(ActorDefinitionIdentifier, 0x18).fullName, "minecraft:snowball<>");
    });
    // ArrowItem's constructor: projectile minecraft:arrow with minimum critical power 1, wearable
    // in the offhand slot (1) without protection.
    withItem("minecraft:arrow", item => {
        const projectile = getComponent(item, ProjectileItemComponent.getIdentifier());
        ok(projectile.isProjectile(), "the arrow's projectile component resolved to another class");
        strictEqual(raw(projectile).getFloat32(0x10), 1);
        strictEqual(raw(projectile).addAs(ActorDefinitionIdentifier, 0x18).fullName, "minecraft:arrow<>");
        const wearable = getComponent(item, WearableItemComponent.getIdentifier());
        ok(wearable.isWearable(), "the arrow's wearable component resolved to another class");
        strictEqual(raw(wearable).getInt32(0x10), 1); // mEquipmentSlot
        strictEqual(raw(wearable).getInt32(0x14), 0); // mProtection
    });
});

section("entity placer custom name", () =>
    withPlatform(() => {
        ok(run("summon minecraft:pig 96 200 96"), "summon failed");
        let pig: Actor | null = null;
        for (const actor of bedrockServer.level.getEntities()) {
            if (actor.getEntityTypeId() !== ActorType.Pig) continue;
            const pos = actor.getPosition();
            if (Math.abs(pos.x - 96.5) < 2 && Math.abs(pos.y - 200) < 2 && Math.abs(pos.z - 96.5) < 2) {
                pig = actor;
                break;
            }
        }
        ok(pig !== null, "the summoned pig was not found");
        const target = pig;
        try {
            strictEqual(target.getNameTag(), "");
            // No vanilla item carries minecraft:entity_placer. The game's helper is static, so the
            // method does not need a component instance.
            const setActorCustomName = EntityPlacerItemComponent.prototype.setActorCustomName;
            // The spawn egg is a plain Item, not a ComponentItem; only its stack is needed.
            const egg = ItemStack.constructWith("minecraft:pig_spawn_egg", 1);
            try {
                strictEqual(egg.getComponentItem(), null);
                setActorCustomName.call(null as unknown as EntityPlacerItemComponent, target, egg);
                strictEqual(target.getNameTag(), "", "an unnamed item named the pig");
                egg.setCustomName("bdsx itemcomp pig");
                setActorCustomName.call(null as unknown as EntityPlacerItemComponent, target, egg);
                strictEqual(target.getNameTag(), "bdsx itemcomp pig");
            } finally {
                egg.destruct();
            }
        } finally {
            target.despawn();
        }
    }),
);

section("projectile shot by a simulated player", () =>
    withPlatform(async () => {
        const player = SimulatedPlayer.create("bdsx_itemcomp", BlockPos.create(96, 200, 96), DimensionId.Overworld);
        ok(player instanceof SimulatedPlayer, "SimulatedPlayer.create returned no simulated player");
        try {
            await waitTicks(5);
            withItem("minecraft:snowball", item => {
                const projectile = getComponent(item, ProjectileItemComponent.getIdentifier()) as ProjectileItemComponent;
                ok(projectile.isProjectile(), "the snowball's projectile component resolved to another class");
                // Facing west (yaw 90) and 30 degrees down, not riding anything.
                const rotation = player.getRotation();
                rotation.x = 30;
                rotation.y = 90;
                const dir = projectile.getShootDir(player, 0);
                closeTo(dir.x, -Math.cos(Math.PI / 6), "x");
                closeTo(dir.y, -0.5, "y");
                closeTo(dir.z, 0, "z");
                // The angle offset turns the direction about the vertical axis.
                const turned = projectile.getShootDir(player, 90);
                closeTo(turned.x, 0, "turned x");
                closeTo(turned.y, -0.5, "turned y");
                closeTo(turned.z, Math.cos(Math.PI / 6), "turned z");

                const pos = player.getPosition();
                const aimPos = Vec3.create(pos.x, pos.y + 1.5, pos.z);
                const region = player.getRegion();
                strictEqual(projectile.shootProjectile(region, aimPos, dir, 1, null), null);
                const shot = projectile.shootProjectile(region, aimPos, dir, 1, player);
                ok(shot !== null, "no projectile was spawned");
                try {
                    strictEqual(shot.getEntityTypeId(), ActorType.Snowball);
                } finally {
                    shot.despawn();
                }
            });
        } finally {
            player.simulateDisconnect();
        }
    }),
);
