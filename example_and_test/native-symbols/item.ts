import { deepStrictEqual, ok, strictEqual } from "assert";
import { Actor, DimensionId } from "bdsx/bds/actor";
import { BlockPos, Vec3 } from "bdsx/bds/blockpos";
import { CommandItem } from "bdsx/bds/command";
import { EnchantmentNames, EnchantUtils } from "bdsx/bds/enchants";
import { ItemStack } from "bdsx/bds/inventory";
import { SimulatedPlayer } from "bdsx/bds/player";
import { CANCEL } from "bdsx/common";
import { CommandResultType } from "bdsx/commandresult";
import { AllocatedPointer, StaticPointer } from "bdsx/core";
import { events } from "bdsx/event";
import { ItemUseEvent, ItemUseOnBlockEvent } from "bdsx/event_impl/entityevent";
import { bedrockServer } from "bdsx/launcher";
import { bin64_t, uint8_t, void_t } from "bdsx/nativetype";
import { procHacker } from "bdsx/prochacker";
import { section, waitTicks } from "./harness";

/** Creates the stacks, runs the test and destructs them again. */
function withStacks(specs: [string, number][], test: (...stacks: ItemStack[]) => void): void {
    const stacks = specs.map(([name, amount]) => ItemStack.constructWith(name, amount));
    try {
        test(...stacks);
    } finally {
        for (const stack of stacks) stack.destruct();
    }
}

function serializedName(stack: ItemStack): string {
    const item = stack.getItem();
    return item === null ? "" : item.getSerializedName();
}

section("item names and stacks", () => {
    withStacks(
        [
            ["minecraft:diamond_sword", 1],
            ["minecraft:dirt", 12],
            ["minecraft:ender_pearl", 3],
        ],
        (sword, dirt, pearl) => {
            strictEqual(serializedName(sword), "minecraft:diamond_sword");
            strictEqual(serializedName(dirt), "minecraft:dirt");
            strictEqual(serializedName(pearl), "minecraft:ender_pearl");
            strictEqual(sword.getMaxStackSize(), 1);
            strictEqual(dirt.getMaxStackSize(), 64);
            strictEqual(pearl.getMaxStackSize(), 16);
            strictEqual(sword.isStackable(), false);
            strictEqual(dirt.isStackable(), true);
            strictEqual(dirt.isFullStack(), false);

            strictEqual(sword.hasCustomName(), false);
            sword.setCustomName("BDSX blade");
            strictEqual(sword.hasCustomName(), true);
            strictEqual(sword.getCustomName(), "BDSX blade");
            sword.setCustomName("§a緑の剣 ✓");
            strictEqual(sword.getCustomName(), "§a緑の剣 ✓");

            dirt.remove(5);
            strictEqual(dirt.amount, 7);
            strictEqual(dirt.isNull(), false);
            dirt.remove(7);
            strictEqual(dirt.isNull(), true);
        },
    );
});

section("item damage", () => {
    withStacks(
        [
            ["minecraft:diamond_sword", 1],
            ["minecraft:dirt", 1],
        ],
        (sword, dirt) => {
            strictEqual(sword.getDamageValue(), 0);
            strictEqual(sword.isDamaged(), false);
            sword.setDamageValue(10);
            strictEqual(sword.getDamageValue(), 10);
            strictEqual(sword.isDamaged(), true);
            strictEqual(sword.isStackable(), false);

            // No Unbreaking enchantment, so every point of damage applies.
            strictEqual(sword.hurtAndBreak(5, null), true);
            strictEqual(sword.getDamageValue(), 15);
            strictEqual(sword.isNull(), false);
            strictEqual(sword.hurtAndBreak(2000, null), true);
            strictEqual(sword.isNull(), true, "a sword past its durability must break");

            strictEqual(dirt.hurtAndBreak(1, null), false);
            strictEqual(dirt.isDamaged(), false);
            strictEqual(dirt.amount, 1);
        },
    );
});

section("item lore", () => {
    withStacks([["minecraft:stick", 1]], stick => {
        deepStrictEqual(stick.getCustomLore(), []);
        stick.setCustomLore(["first line", "§bsecond line"]);
        deepStrictEqual(stick.getCustomLore(), ["first line", "§bsecond line"]);
        stick.setCustomLore("only line");
        deepStrictEqual(stick.getCustomLore(), ["only line"]);
    });
});

section("item enchants", () => {
    withStacks(
        [
            ["minecraft:diamond_sword", 1],
            ["minecraft:diamond_sword", 1],
        ],
        (sword, other) => {
            strictEqual(EnchantUtils.getEnchantLevel(EnchantmentNames.Sharpness, sword), 0);
            strictEqual(EnchantUtils.hasEnchant(EnchantmentNames.Sharpness, sword), false);
            strictEqual(sword.isEnchanted(), false);

            strictEqual(EnchantUtils.applyEnchant(sword, EnchantmentNames.Sharpness, 3, false), true);
            strictEqual(EnchantUtils.getEnchantLevel(EnchantmentNames.Sharpness, sword), 3);
            strictEqual(EnchantUtils.hasEnchant(EnchantmentNames.Sharpness, sword), true);
            strictEqual(EnchantUtils.hasEnchant(EnchantmentNames.Unbreaking, sword), false);
            strictEqual(sword.isEnchanted(), true);

            strictEqual(EnchantUtils.hasCurse(sword), false);
            strictEqual(EnchantUtils.applyEnchant(sword, EnchantmentNames.VanishingCurse, 1, true), true);
            strictEqual(EnchantUtils.getEnchantLevel(EnchantmentNames.VanishingCurse, sword), 1);
            strictEqual(EnchantUtils.hasCurse(sword), true);

            const enchants = sword.constructItemEnchantsFromUserData();
            try {
                const pairs: number[][] = [];
                for (const list of [enchants.enchants1, enchants.enchants2, enchants.enchants3]) {
                    for (const instance of list.toArray()) pairs.push([instance.type, instance.level]);
                }
                pairs.sort((a, b) => a[0] - b[0]);
                deepStrictEqual(pairs, [
                    [EnchantmentNames.Sharpness, 3],
                    [EnchantmentNames.VanishingCurse, 1],
                ]);
                other.saveEnchantsToUserData(enchants);
            } finally {
                enchants.destruct();
            }
            strictEqual(EnchantUtils.getEnchantLevel(EnchantmentNames.Sharpness, other), 3);
            strictEqual(EnchantUtils.hasCurse(other), true);
            strictEqual(other.isEnchanted(), true);
        },
    );
});

section("item nbt round trip", () => {
    const check = (stack: ItemStack, label: string): void => {
        strictEqual(serializedName(stack), "minecraft:diamond_sword", label);
        strictEqual(stack.amount, 1, label);
        strictEqual(stack.getCustomName(), "Saved blade", label);
        deepStrictEqual(stack.getCustomLore(), ["kept line"], label);
        strictEqual(stack.getDamageValue(), 42, label);
        strictEqual(EnchantUtils.getEnchantLevel(EnchantmentNames.Sharpness, stack), 2, label);
    };
    withStacks([["minecraft:diamond_sword", 1]], sword => {
        sword.setCustomName("Saved blade");
        sword.setCustomLore(["kept line"]);
        sword.setDamageValue(42);
        ok(EnchantUtils.applyEnchant(sword, EnchantmentNames.Sharpness, 2, false));

        const nbt = sword.save();
        strictEqual(nbt.Name, "minecraft:diamond_sword");
        strictEqual(Number(nbt.Count), 1);
        strictEqual(Number(nbt.Damage), 0, "Damage at the top level is the aux value");
        strictEqual(Number(nbt.tag.Damage), 42);
        strictEqual(nbt.tag.display.Name, "Saved blade");
        deepStrictEqual(nbt.tag.display.Lore, ["kept line"]);
        deepStrictEqual(
            nbt.tag.ench.map((entry: Record<string, unknown>) => [Number(entry.id), Number(entry.lvl)]),
            [[EnchantmentNames.Sharpness, 2]],
        );

        const loaded = ItemStack.fromTag(nbt);
        try {
            check(loaded, "fromTag(NBT)");
        } finally {
            loaded.destruct();
        }

        const tag = sword.allocateAndSave();
        let fromNative: ItemStack;
        try {
            fromNative = ItemStack.fromTag(tag);
        } finally {
            tag.dispose();
        }
        try {
            check(fromNative, "fromTag(CompoundTag)");
        } finally {
            fromNative.destruct();
        }

        withStacks([["minecraft:stick", 5]], target => {
            target.load(nbt);
            check(target, "load");
        });

        const copy = sword.clone();
        try {
            check(copy, "clone");
            ok(!copy.getUserData().equalsptr(sword.getUserData()), "the copy must own its user data");
            copy.setCustomName("Copy");
            strictEqual(sword.getCustomName(), "Saved blade");
        } finally {
            copy.destruct();
        }
    });
});

section("item command item", () => {
    const ids: number[] = [];
    withStacks(
        [
            ["minecraft:diamond_sword", 1],
            ["minecraft:dirt", 1],
        ],
        (sword, dirt) => {
            ids.push(sword.getId(), dirt.getId());
        },
    );
    const commandItem = new CommandItem(true);
    // With a non-zero version, createInstance looks the item up by its numeric id (Item::mId).
    // Versions 1 and 2 clamp the count to the stack size; later versions reject a larger count.
    commandItem.version = 3;
    commandItem.id = ids[0];
    const sword = commandItem.createInstance(1);
    try {
        strictEqual(serializedName(sword), "minecraft:diamond_sword");
        strictEqual(sword.amount, 1);
    } finally {
        sword.destruct();
    }
    const tooMany = commandItem.createInstance(2);
    try {
        strictEqual(tooMany.isNull(), true, "more swords than the stack size give no item");
    } finally {
        tooMany.destruct();
    }
    commandItem.version = 1;
    const clamped = commandItem.createInstance(2);
    try {
        strictEqual(serializedName(clamped), "minecraft:diamond_sword");
        strictEqual(clamped.amount, 1);
    } finally {
        clamped.destruct();
    }
    commandItem.version = 3;
    commandItem.id = ids[1];
    const dirt = commandItem.createInstance(10);
    try {
        strictEqual(serializedName(dirt), "minecraft:dirt");
        strictEqual(dirt.amount, 10);
    } finally {
        dirt.destruct();
    }
});

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

// A stone platform at 80 200 80, inside a temporary ticking area, gives the playerless server a
// loaded place for a simulated player.
const PLATFORM = "77 199 77 83 199 83";
async function withSimulatedPlayer(name: string, test: (player: SimulatedPlayer) => Promise<void> | void): Promise<void> {
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove bdsxitem`)) await waitTicks(2);
    ok(run("tickingarea add circle 80 200 80 1 bdsxitem"), "ticking area was not created");
    let player: SimulatedPlayer | null = null;
    try {
        let placed = false;
        for (let attempt = 0; attempt < 20 && !placed; attempt++) {
            await waitTicks(10);
            placed = run(`fill ${PLATFORM} stone`);
        }
        ok(placed, "the platform chunk never loaded");
        player = SimulatedPlayer.create(name, BlockPos.create(80, 200, 80), DimensionId.Overworld);
        ok(player instanceof SimulatedPlayer, "SimulatedPlayer.create returned no simulated player");
        await waitTicks(5);
        await test(player);
    } finally {
        if (player !== null) {
            run(`clear ${name}`);
            player.simulateDisconnect();
        }
        run(`fill ${PLATFORM} air`);
        run("tickingarea remove bdsxitem");
    }
}

section("item inventory and use hooks", async () => {
    const name = "bdsx_item_user";
    await withSimulatedPlayer(name, player => {
        ok(run(`give ${name} stick 1`), "give stick");
        ok(run(`give ${name} dirt 10`), "give dirt");

        // GameMode::useItem
        const used: [string, boolean][] = [];
        const onUse = (event: ItemUseEvent): CANCEL => {
            used.push([serializedName(event.itemStack), event.player.equalsptr(player)]);
            return CANCEL;
        };
        events.itemUse.on(onUse);
        try {
            player.simulateUseItemInSlot(0);
        } finally {
            events.itemUse.remove(onUse);
        }
        deepStrictEqual(used, [["minecraft:stick", true]]);

        // ItemStack::useOn, called directly; the hook decodes the 1.26 arguments.
        const useOn = procHacker.js(
            "?useOn@ItemStack@@QEAA?AVInteractionResult@@AEAVActor@@AEBVBlockPos@@EW4HandSlot@@AEBVVec3@@UItemUsedOnEventContext@@@Z",
            void_t,
            { this: ItemStack },
            StaticPointer,
            Actor,
            BlockPos,
            uint8_t,
            uint8_t,
            Vec3,
            bin64_t,
        );
        const notifyFirstEvent = "\u0001\u0000\u0001\u0000"; // NotifyItemUsedOnEvent::Notify, isFirstEvent
        const result = new AllocatedPointer(8);
        withStacks([["minecraft:stick", 1]], stick => {
            const seen: unknown[][] = [];
            const onUseOn = (event: ItemUseOnBlockEvent): CANCEL | void => {
                seen.push([
                    serializedName(event.itemStack),
                    event.actor.equalsptr(player),
                    event.x,
                    event.y,
                    event.z,
                    event.face,
                    event.clickX,
                    event.clickY,
                    event.clickZ,
                ]);
                if (seen.length === 1) return CANCEL;
            };
            events.itemUseOnBlock.on(onUseOn);
            try {
                result.fill(0xff, 8);
                useOn.call(stick, result, player, BlockPos.create(80, 199, 80), 1, 0, Vec3.create(0.5, 1, 0.25), notifyFirstEvent);
                strictEqual(result.getUint8(0), 0, "a cancelled use reports no success");
                strictEqual(result.getUint8(1), 0xff, "InteractionResult is a single byte");

                result.fill(0xff, 8);
                useOn.call(stick, result, player, BlockPos.create(80, 199, 80), 1, 0, Vec3.create(0.5, 1, 0.5), notifyFirstEvent);
                strictEqual(result.getUint8(0) & ~3, 0, "the game wrote an InteractionResult");
                strictEqual(result.getUint8(1), 0xff, "InteractionResult is a single byte");
            } finally {
                events.itemUseOnBlock.remove(onUseOn);
            }
            deepStrictEqual(seen, [
                ["minecraft:stick", true, 80, 199, 80, 1, 0.5, 1, 0.25],
                ["minecraft:stick", true, 80, 199, 80, 1, 0.5, 1, 0.5],
            ]);
        });

        // FillingContainer::removeResource returns how many of the requested items were not found.
        withStacks([["minecraft:dirt", 1]], dirt => {
            const inventory = player.getInventory();
            strictEqual(inventory.removeResource(dirt, true, false, 3), 0);
            strictEqual(inventory.removeResource(dirt, true, false, 100), 93);
            strictEqual(inventory.removeResource(dirt, true, false, 5), 5);
        });
    });
});
