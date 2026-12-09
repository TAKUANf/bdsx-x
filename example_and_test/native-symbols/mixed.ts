import { ok, strictEqual, throws } from "assert";
import { DimensionId } from "bdsx/bds/actor";
import { BlockPos, ChunkPos } from "bdsx/bds/blockpos";
import { CommandItem } from "bdsx/bds/command";
import { ComponentItem, ItemStack } from "bdsx/bds/inventory";
import {
    cereal,
    CooldownItemComponent,
    DisplayNameItemComponent,
    DurabilityItemComponent,
    FoodItemComponent,
    FuelItemComponent,
    IconItemComponent,
    ItemComponent,
    RepairableItemComponent,
} from "bdsx/bds/item_component";
import { SimulatedPlayer } from "bdsx/bds/player";
import { proc } from "bdsx/bds/symbols";
import { ITickingArea, TickingAreaList } from "bdsx/bds/tickingarea";
import { commandParser } from "bdsx/commandparser";
import { CommandResultType } from "bdsx/commandresult";
import { StaticPointer } from "bdsx/core";
import { bedrockServer } from "bdsx/launcher";
import { CxxString, NativeType } from "bdsx/nativetype";
import { section, waitTicks } from "./harness";

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

function raw(obj: unknown): StaticPointer {
    return obj as StaticPointer;
}

function withItem(name: string, test: (item: ComponentItem, stack: ItemStack) => void): void {
    const stack = ItemStack.constructWith(name);
    try {
        const item = stack.getComponentItem();
        ok(item !== null, `${name} has no ComponentItem`);
        test(item, stack);
    } finally {
        stack.destruct();
    }
}

function getComponent(item: ComponentItem, name: string): ItemComponent {
    const component = item.getComponent(name) as ItemComponent | null;
    ok(component !== null, `item has no ${name} component`);
    return component;
}

let areaCount = 0;
let playerCount = 0;

section("item component resolver, food canAlwaysEat and network tag", () => {
    // All active ItemComponent vtables resolved for this server version must be present and distinct.
    const vtableSymbols = [
        "??_7ArmorItemComponent@@6B@",
        "??_7CooldownItemComponent@@6B@",
        "??_7DiggerItemComponent@@6B@",
        "??_7DisplayNameItemComponent@@6B@",
        "??_7DurabilityItemComponent@@6B@",
        "??_7EntityPlacerItemComponent@@6B@",
        "??_7FoodItemComponent@@6B?$NetworkedItemComponent@VFoodItemComponent@@@@@",
        "??_7FuelItemComponent@@6B@",
        "??_7IconItemComponent@@6B@",
        "??_7InteractButtonItemComponent@@6B@",
        "??_7ItemComponent@@6B@",
        "??_7PlanterItemComponent@@6B@",
        "??_7ProjectileItemComponent@@6B@",
        "??_7RecordItemComponent@@6B@",
        "??_7RenderOffsetsItemComponent@@6B@",
        "??_7RepairableItemComponent@@6B@",
        "??_7ShooterItemComponent@@6B@",
        "??_7ThrowableItemComponent@@6B@",
        "??_7WearableItemComponent@@6B@",
    ];
    const seen = new Set<string>();
    for (const sym of vtableSymbols) {
        ok(sym in proc, `missing vtable symbol ${sym}`);
        const addr = proc[sym].getAddressBin();
        ok(!seen.has(addr), `duplicate vtable address for ${sym}`);
        seen.add(addr);
    }

    // minecraft:apple carries food, display_name and icon; OnUse and Weapon are no longer ItemComponents.
    withItem("minecraft:apple", item => {
        const food = getComponent(item, FoodItemComponent.getIdentifier().str) as FoodItemComponent;
        ok(food.isFood(), "apple food component did not resolve to FoodItemComponent");
        strictEqual(food.canAlwaysEat(), false);
        // Verify canAlwaysEat reads mCanAlwaysEat at +0x30 (not mUsingConvertsTo at +0x20).
        raw(food).setUint8(1, 0x30);
        try {
            strictEqual(food.canAlwaysEat(), true);
        } finally {
            raw(food).setUint8(0, 0x30);
        }
        strictEqual(food.canAlwaysEat(), false);

        const displayName = getComponent(item, DisplayNameItemComponent.getIdentifier().str);
        ok(displayName.isDisplayName(), "apple display_name did not resolve to DisplayNameItemComponent");
        const icon = getComponent(item, IconItemComponent.getIdentifier().str);
        ok(icon.isIcon(), "apple icon did not resolve to IconItemComponent");

        strictEqual(item.getComponent("minecraft:on_use"), null);
        strictEqual(item.getComponent("minecraft:weapon"), null);
    });

    // minecraft:wooden_spear carries cooldown, display_name, fuel (duration 10.0), icon, durability and repairable.
    withItem("minecraft:wooden_spear", item => {
        ok(getComponent(item, CooldownItemComponent.getIdentifier().str).isCooldown(), "wooden_spear cooldown did not resolve to CooldownItemComponent");
        ok(
            getComponent(item, DisplayNameItemComponent.getIdentifier().str).isDisplayName(),
            "wooden_spear display_name did not resolve to DisplayNameItemComponent",
        );
        ok(getComponent(item, IconItemComponent.getIdentifier().str).isIcon(), "wooden_spear icon did not resolve to IconItemComponent");
        ok(getComponent(item, DurabilityItemComponent.getIdentifier().str).isDurability(), "wooden_spear durability did not resolve to DurabilityItemComponent");
        ok(getComponent(item, RepairableItemComponent.getIdentifier().str).isRepairable(), "wooden_spear repairable did not resolve to RepairableItemComponent");

        const fuel = getComponent(item, FuelItemComponent.getIdentifier().str) as FuelItemComponent;
        ok(fuel.isFuel(), "wooden_spear fuel did not resolve to FuelItemComponent");
        strictEqual(raw(fuel).getFloat32(0x10), 10); // FuelItemComponent::mFuelDuration

        // ComponentItem::mCtx is NotNullNonOwnerPtr<const cereal::ReflectionCtx> at +0x298 (raw ptr at +0x2a8).
        const ctx = raw(item).getPointerAs(cereal.ReflectionCtx, 0x2a8);
        throws(() => fuel.buildNetworkTag(null as unknown as cereal.ReflectionCtx), TypeError);
        const tag = fuel.buildNetworkTag(ctx);
        try {
            ok(tag !== null, "FuelItemComponent::buildNetworkTag returned null");
            const value = tag.value();
            strictEqual(Number(value.duration), 10);
            throws(() => fuel.initializeFromNetwork(tag, null as unknown as cereal.ReflectionCtx), TypeError);

            raw(fuel).setFloat32(25, 0x10);
            try {
                strictEqual(raw(fuel).getFloat32(0x10), 25);
                strictEqual(fuel.initializeFromNetwork(tag, ctx), true);
                strictEqual(raw(fuel).getFloat32(0x10), 10);
            } finally {
                raw(fuel).setFloat32(10, 0x10);
            }
        } finally {
            tag.dispose();
        }
    });
});

section("item cooldown category", () => {
    const cases: [string, string][] = [
        ["minecraft:ender_pearl", "ender_pearl"],
        ["minecraft:wooden_spear", "spear"],
        ["minecraft:stick", ""],
    ];
    for (const [name, expected] of cases) {
        const stack = ItemStack.constructWith(name);
        try {
            const item = stack.getItem();
            ok(item !== null, `${name} has no Item`);
            strictEqual(item.getCooldownType().str, expected, `${name} cooldown category`);
        } finally {
            stack.destruct();
        }
    }
});

section("command parser symbols and CommandItem layout", () => {
    const stringParserSymbol =
        "??$parse@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z";
    const resolvedEnumSymbols = [
        "??$parseEnum@W4Mode@ExecuteCommand@@U?$DefaultIdConverter@W4Mode@ExecuteCommand@@@CommandRegistry@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z",
        "??$parseEnum@W4DebuggerAction@ScriptDebugCommand@@U?$DefaultIdConverter@W4DebuggerAction@ScriptDebugCommand@@@CommandRegistry@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z",
        "??$parseEnum@W4ActionType@ResourceUriCommand@@U?$DefaultIdConverter@W4ActionType@ResourceUriCommand@@@CommandRegistry@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z",
        "??$parseEnum@W4StructureActionType@@U?$DefaultIdConverter@W4StructureActionType@@@CommandRegistry@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z",
        "??$parseEnum@W4Biomes@LocateCommandUtil@@U?$DefaultIdConverter@W4Biomes@LocateCommandUtil@@@CommandRegistry@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z",
        "??$parseEnum@W4ActorLocation@@U?$DefaultIdConverter@W4ActorLocation@@@CommandRegistry@@@CommandRegistry@@AEBA_NPEAXAEBUParseToken@0@AEBVCommandOrigin@@HAEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEAV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@4@@Z",
    ];

    strictEqual(commandParser.has(CxxString), true);
    const stringParser = commandParser.get(CxxString);
    strictEqual(commandParser.getType(stringParser), commandParser.Type.String);
    ok(stringParserSymbol in proc, "string parser symbol missing from manifest");
    ok(proc[stringParserSymbol].equalsptr(stringParser), "string parser symbol disagrees with ParseRuleFor<std::string>");

    const intEnumParser = proc["CommandRegistry::parseEnum (32-bit value)"];
    strictEqual(commandParser.getType(intEnumParser), commandParser.Type.Int);
    for (const sym of resolvedEnumSymbols) {
        ok(sym in proc, `missing enum parser symbol ${sym}`);
        ok(proc[sym].equalsptr(intEnumParser), `enum parser ${sym} disagrees with 32-bit parseEnum`);
        strictEqual(commandParser.getType(proc[sym]), commandParser.Type.Int);
    }

    // CommandItem layout: int16_t mVersion (+0), bool mOverrideAux (+2), int32_t mId (+4).
    strictEqual(CommandItem[NativeType.size], 8);
    strictEqual(CommandItem.offsetOf("version"), 0);
    strictEqual(CommandItem.offsetOf("overrideAux"), 2);
    strictEqual(CommandItem.offsetOf("id"), 4);

    let appleId = 0;
    const sample = ItemStack.constructWith("minecraft:apple", 1);
    try {
        appleId = sample.getId();
    } finally {
        sample.destruct();
    }
    const cmdItem = new CommandItem(true);
    cmdItem.version = 3;
    cmdItem.overrideAux = true;
    cmdItem.id = appleId;
    const bytes = raw(cmdItem);
    strictEqual(bytes.getInt16(0), 3);
    strictEqual(bytes.getUint8(2), 1);
    strictEqual(bytes.getInt32(4), appleId);
    // Writing version (int16) must not clobber overrideAux at +2.
    cmdItem.version = 2;
    strictEqual(cmdItem.version, 2);
    strictEqual(cmdItem.overrideAux, true);

    const created = cmdItem.createInstance(4);
    try {
        strictEqual(created.getItem()?.getSerializedName(), "minecraft:apple");
        strictEqual(created.amount, 4);
    } finally {
        created.destruct();
    }
});

section("ticking areas", async () => {
    const areaName = `bdsxmixed_ta_${areaCount++}_${process.pid}`;
    // Chunk (9, 9) spans blocks [144..159, 144..159], away from other test sections.
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${areaName}`)) await waitTicks(2);
    ok(run(`tickingarea add circle 144 290 144 1 ${areaName}`), "ticking area was not created");
    let removed = false;
    try {
        let loaded = false;
        for (let attempt = 0; attempt < 20 && !loaded; attempt++) {
            await waitTicks(10);
            loaded = run("testforblock 144 290 144 air");
        }
        ok(loaded, "ticking area chunk (9, 9) never loaded");

        const dimension = bedrockServer.level.getDimension(DimensionId.Overworld)!;
        // Dimension::mTickingAreaList is std::shared_ptr<TickingAreaList> at +0x300.
        const list = dimension.as(StaticPointer).getPointerAs(TickingAreaList, 0x300);
        let found: ITickingArea | null = null;
        for (const entry of list.getAreas()) {
            const area = entry.p;
            if (area === null) continue;
            // TickingArea::mName is std::string at +0x18 (returned by slot 2 getName).
            if (CxxString[NativeType.getter](area.as(StaticPointer), 0x18) === areaName) {
                found = area;
                break;
            }
        }
        ok(found !== null, `ticking area ${areaName} was not found in Dimension::mTickingAreaList`);
        ok(found.as(StaticPointer).getPointer(0).equalsptr(proc["??_7TickingArea@@6B@"]), "area vtable mismatch");
        strictEqual(found.isRemoved(), false);

        const view = found.getView();
        ok(view.as(StaticPointer).getPointer(0).equalsptr(proc["??_7TickingAreaView@@6B@"]), "view vtable mismatch");

        const expectedChunk = dimension.getBlockSource().getChunk(ChunkPos.create(9, 9));
        ok(expectedChunk !== null, "BlockSource::getChunk(9, 9) returned null");
        const available = view.getAvailableChunk(ChunkPos.create(9, 9));
        try {
            ok(available.p !== null, "getAvailableChunk(9, 9) returned null");
            ok(available.p.equalsptr(expectedChunk), "getAvailableChunk(9, 9) disagrees with BlockSource::getChunk");
        } finally {
            available.dispose();
        }

        const unloaded = view.getAvailableChunk(ChunkPos.create(4000, 4000));
        try {
            strictEqual(unloaded.p, null, "unloaded chunk (4000, 4000) should not be available");
        } finally {
            unloaded.dispose();
        }

        ok(run(`tickingarea remove ${areaName}`), "ticking area removal failed");
        removed = true;
        // TickingArea::remove sets mRemoved (+0x57) immediately; pruning happens on a later tick.
        strictEqual(found.isRemoved(), true);
    } finally {
        if (!removed) run(`tickingarea remove ${areaName}`);
    }
});

section("simulated player simulateStopDestroyingBlock", async () => {
    const CENTER_X = 144;
    const CENTER_Z = 144;
    const FEET_Y = 290;
    const FLOOR = `${CENTER_X - 4} ${FEET_Y - 1} ${CENTER_Z - 4} ${CENTER_X + 4} ${FEET_Y - 1} ${CENTER_Z + 4}`;
    const ABOVE = `${CENTER_X - 4} ${FEET_Y} ${CENTER_Z - 4} ${CENTER_X + 4} ${FEET_Y + 2} ${CENTER_Z + 4}`;
    const areaName = `bdsxmixed_sim_${areaCount++}_${process.pid}`;
    const playerName = `bdsx_mixed_${playerCount++}_${process.pid}`;

    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${areaName}`)) await waitTicks(2);
    ok(run(`tickingarea add circle ${CENTER_X} ${FEET_Y} ${CENTER_Z} 1 ${areaName}`), "ticking area was not created");
    let player: SimulatedPlayer | null = null;
    try {
        let placed = false;
        for (let attempt = 0; attempt < 20 && !placed; attempt++) {
            await waitTicks(10);
            placed = run(`fill ${FLOOR} stone`);
        }
        ok(placed, "platform chunk never loaded");

        player = SimulatedPlayer.create(playerName, BlockPos.create(CENTER_X, FEET_Y, CENTER_Z), DimensionId.Overworld);
        ok(player instanceof SimulatedPlayer, "SimulatedPlayer.create failed");
        await waitTicks(5);
        run(`gamemode survival @a[name=${playerName}]`);
        await waitTicks(5);

        const state = player.as(StaticPointer);
        const obsidian = BlockPos.create(CENTER_X + 2, FEET_Y, CENTER_Z);
        ok(run(`setblock ${obsidian.x} ${obsidian.y} ${obsidian.z} obsidian`), "setblock obsidian failed");
        strictEqual(player.simulateDestroyBlock(obsidian, 1), true);
        strictEqual(state.getUint8(0xfec), 1); // mDestroyingBlockPos engaged
        strictEqual(state.getUint8(0xff1), 1); // mDestroyingBlockFace engaged
        await waitTicks(2);

        player.simulateStopDestroyingBlock();
        strictEqual(state.getUint8(0xb62), 0); // Player::mDestroyingBlock
        strictEqual(state.getUint8(0xfec), 0); // mDestroyingBlockPos reset
        strictEqual(state.getUint8(0xff1), 0); // mDestroyingBlockFace reset
        ok(run(`testforblock ${obsidian.x} ${obsidian.y} ${obsidian.z} obsidian`), "obsidian should remain intact");

        // A slime block breaks within ticks if destruction continues; stopping immediately keeps it intact.
        const slime = BlockPos.create(CENTER_X + 2, FEET_Y, CENTER_Z + 2);
        ok(run(`setblock ${slime.x} ${slime.y} ${slime.z} slime`), "setblock slime failed");
        strictEqual(player.simulateDestroyBlock(slime, 1), true);
        strictEqual(state.getUint8(0xfec), 1);
        player.simulateStopDestroyingBlock();
        strictEqual(state.getUint8(0xb62), 0);
        strictEqual(state.getUint8(0xfec), 0);
        strictEqual(state.getUint8(0xff1), 0);
        await waitTicks(20);
        ok(run(`testforblock ${slime.x} ${slime.y} ${slime.z} slime`), "slime block broke after simulateStopDestroyingBlock");
    } finally {
        if (player !== null) player.simulateDisconnect();
        run(`fill ${ABOVE} air`);
        run(`fill ${FLOOR} air`);
        run(`tickingarea remove ${areaName}`);
    }
});
