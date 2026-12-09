import { deepStrictEqual, ok, strictEqual, throws } from "assert";
import { Actor, ActorDataIDs, ActorType, DimensionId } from "bdsx/bds/actor";
import { AttributeId } from "bdsx/bds/attribute";
import { Block } from "bdsx/bds/block";
import { BlockPos, Vec3 } from "bdsx/bds/blockpos";
import { OnHitSubcomponent } from "bdsx/bds/components";
import { JsonValue } from "bdsx/bds/connreq";
import { MobEffectIds } from "bdsx/bds/effects";
import { GameMode } from "bdsx/bds/gamemode";
import { HandSlot, ItemStack } from "bdsx/bds/inventory";
import { SimulatedPlayer } from "bdsx/bds/player";
import { proc } from "bdsx/bds/symbols";
import { CANCEL } from "bdsx/common";
import { CommandResultType } from "bdsx/commandresult";
import { AllocatedPointer, StaticPointer } from "bdsx/core";
import { events } from "bdsx/event";
import type { EntityHealthChangeEvent, SplashPotionHitEvent } from "bdsx/event_impl/entityevent";
import { bedrockServer } from "bdsx/launcher";
import { makefunc } from "bdsx/makefunc";
import { bool_t, uint8_t } from "bdsx/nativetype";
import { procHacker } from "bdsx/prochacker";
import { section, waitTicks } from "./harness";

const USE_ITEM_ON = "?useItemOn@GameMode@@UEAA?AVInteractionResult@@AEAVItemStack@@AEBVBlockPos@@EAEBVVec3@@W4HandSlot@@PEBVBlock@@_N@Z";
const HEALTH_CHANGE = "HealthAttributeDelegate::change (HealthAttributeDelegate*, std::optional<float>*, float, float, AttributeBuff const&, arg6*)";
const BLOCK_INTERACTED_WITH = "?onBlockInteractedWith@VanillaServerGameplayEventListener@@UEAA?AW4EventResult@@AEAVPlayer@@AEBVBlockPos@@@Z";
const POTION_HIT = "?doOnHitEffect@ThrownPotionEffectSubcomponent@@UEAAXAEAVActor@@AEAVProjectileComponent@@@Z";
const SEND_PACKET =
    "?sendPacket@BatchedNetworkPeer@@UEAAXAEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@W4Reliability@NetworkPeer@@W4Compressibility@@@Z";
const FREEZE_TABLE = "??_7FreezeOnHitSubcomponent@@6B@";
const FREEZE_WRITE_JSON = "?writetoJSON@FreezeOnHitSubcomponent@@UEBAXAEAVValue@Json@@@Z";
const FREEZE_GET_NAME = "?getName@FreezeOnHitSubcomponent@@UEAAPEBDXZ";
// VanillaServerGameplayEventListener derives from four dispatchers, in this order.
const LISTENER_TABLES = [
    "??_7VanillaServerGameplayEventListener@@6B?$EventListenerDispatcher@VActorEventListener@@@@@",
    "??_7VanillaServerGameplayEventListener@@6B?$EventListenerDispatcher@VBlockEventListener@@@@@",
    "??_7VanillaServerGameplayEventListener@@6B?$EventListenerDispatcher@VPlayerEventListener@@@@@",
    "??_7VanillaServerGameplayEventListener@@6B?$EventListenerDispatcher@VLevelEventListener@@@@@",
];

// A closed stone box (floor at y 199, roof at y 203) high above the world, inside a temporary
// ticking area, keeps summoned mobs and dropped potions together. The hollow inside spans blocks
// CX-2..CX+2, 200..202, CZ-2..CZ+2.
const CX = 112;
const CZ = -112;
const BOX = `${CX - 3} 199 ${CZ - 3} ${CX + 3} 203 ${CZ + 3}`;
const INSIDE = `${CX - 2} 200 ${CZ - 2} ${CX + 2} 202 ${CZ + 2}`;
const NEAR = `x=${CX},y=200,z=${CZ},r=8`;
const FACE_UP = 1;
let areaCount = 0;
let playerCount = 0;

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

async function withBox(test: () => Promise<void> | void): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxhooks${areaCount++}`;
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

/** Summons an entity and returns it: the one actor of its type that did not exist before. */
function summon(identifier: string, type: ActorType, x: number, y: number, z: number): Actor {
    const before = actorsOf(type);
    const command = `summon ${identifier} ${x} ${y} ${z}`;
    ok(run(command), `${command} failed`);
    const added = actorsOf(type).filter(actor => !before.some(old => old.equalsptr(actor)));
    strictEqual(added.length, 1, `${command} did not add exactly one actor`);
    return added[0];
}

async function waitUntil(condition: () => boolean, ticks: number, message: string): Promise<void> {
    for (let waited = 0; waited < ticks && !condition(); waited++) {
        await waitTicks(1);
    }
    ok(condition(), message);
}

/** The function pointer in a slot of a located vtable. */
function slot(table: string, index: number): StaticPointer {
    return proc[table].getPointer(index * 8);
}

section("hook targets and the gameplay listener", () => {
    // Each hooked function sits in the slot its callers dispatch through.
    ok(slot("??_7GameMode@@6B@", 13).equalsptr(proc[USE_ITEM_ON]), "GameMode slot 13 is not useItemOn");
    ok(slot("??_7HealthAttributeDelegate@@6B@", 4).equalsptr(proc[HEALTH_CHANGE]), "HealthAttributeDelegate slot 4 is not change");
    ok(slot(LISTENER_TABLES[1], 8).equalsptr(proc[BLOCK_INTERACTED_WITH]), "BlockEventListener slot 8 is not onBlockInteractedWith");
    ok(slot("??_7ThrownPotionEffectSubcomponent@@6B@", 3).equalsptr(proc[POTION_HIT]), "ThrownPotionEffectSubcomponent slot 3 is not doOnHitEffect");
    ok(slot("??_7BatchedNetworkPeer@@6B@", 1).equalsptr(proc[SEND_PACKET]), "BatchedNetworkPeer slot 1 is not sendPacket");
    // jsv calls through the first slot that holds the function, which must be its own slot.
    strictEqual(proc.vftable[`${FREEZE_TABLE}\\${FREEZE_WRITE_JSON}`][0], 2 * 8);
    strictEqual(proc.vftable[`${FREEZE_TABLE}\\${FREEZE_GET_NAME}`][0], 4 * 8);

    // Minecraft keeps its shared_ptr<GameModuleServer> at +0x40, and VanillaGameModuleServer keeps
    // its VanillaServerGameplayEventListener at +0x50, one dispatcher table per 8 bytes.
    const module = (bedrockServer.minecraft as any as StaticPointer).getPointer(0x40);
    ok(module.getPointer(0).equalsptr(proc["??_7VanillaGameModuleServer@@6B@"]), "Minecraft+0x40 is not the VanillaGameModuleServer");
    const listener = module.getPointer(0x50);
    LISTENER_TABLES.forEach((table, index) => {
        ok(listener.getPointer(index * 8).equalsptr(proc[table]), `the listener does not hold ${table} at +${index * 8}`);
    });
    // The typed fields reach the same objects.
    const minecraft = bedrockServer.minecraft;
    const gameModule = minecraft.vanillaGameModuleServer.p;
    ok(gameModule !== null, "Minecraft.vanillaGameModuleServer holds no module");
    ok(gameModule.equalsptr(module), "Minecraft.vanillaGameModuleServer is not the module at +0x40");
    ok(gameModule.listener.equalsptr(listener), "VanillaGameModuleServer.listener is not the listener at +0x50");

    // The DedicatedServer keeps a NonOwnerPointer<Minecraft> whose pointer is at +0x18, and Minecraft keeps the
    // DedicatedServer as its app at +0x148.
    const dedicated = bedrockServer.dedicatedServer as any as StaticPointer;
    ok(dedicated.getPointer(0x18).equalsptr(minecraft), "DedicatedServer+0x18 is not the Minecraft");
    ok(minecraft.server.equalsptr(dedicated), "Minecraft.server is not the DedicatedServer");
});

section("health change hook", () =>
    withBox(async () => {
        const pig = summon("minecraft:pig", ActorType.Pig, CX + 0.5, 200, CZ + 0.5);
        // AttributeInstance keeps its delegate at +0x58, and the health delegate keeps its Mob at +0x18.
        const health = pig.getAttributes().getMutableInstance(AttributeId.Health);
        ok(health !== null, "the pig has no health attribute");
        const delegate = (health as any as StaticPointer).getPointer(0x58);
        ok(delegate.getPointer(0).equalsptr(proc["??_7HealthAttributeDelegate@@6B@"]), "the health attribute has no HealthAttributeDelegate");
        ok(delegate.getPointer(0x18).equalsptr(pig), "the health delegate does not point back to the pig");
        strictEqual(pig.getHealth(), 10);

        const seen: [number, number][] = [];
        let replacement: number | null = null;
        const onChange = (event: EntityHealthChangeEvent): void => {
            if (!event.entity.equalsptr(pig)) return;
            seen.push([event.oldHealth, event.newHealth]);
            if (replacement !== null) event.newHealth = replacement;
        };
        events.entityHealthChange.on(onChange);
        try {
            ok(run(`damage @e[type=pig,${NEAR}] 3`), "damage failed");
            deepStrictEqual(seen, [[10, 7]]);
            strictEqual(pig.getHealth(), 7);

            // The game applies the newHealth a listener sets.
            await waitTicks(12); // past the hurt cooldown
            seen.length = 0;
            replacement = 6;
            ok(run(`damage @e[type=pig,${NEAR}] 3`), "damage failed");
            deepStrictEqual(seen, [[7, 4]]);
            strictEqual(pig.getHealth(), 6);
        } finally {
            events.entityHealthChange.remove(onChange);
        }
    }),
);

interface UseItemOnCall {
    gameMode: boolean;
    item: boolean;
    pos: [number, number, number];
    face: number;
    hit: [number, number, number];
    hand: HandSlot;
    noBlock: boolean;
    isFirstEvent: boolean;
    returnsResult: boolean;
    success: boolean;
}
let useItemOnWatch: { player: SimulatedPlayer; item: ItemStack; calls: UseItemOnCall[] } | null = null;
let useItemOnHooked = false;

/** Hooks GameMode::useItemOn once; the hook records the calls made for the watched player. */
function hookUseItemOn(): void {
    if (useItemOnHooked) return;
    useItemOnHooked = true;
    const original = procHacker.hooking(USE_ITEM_ON, StaticPointer, null, GameMode, StaticPointer, ItemStack, BlockPos, uint8_t, Vec3, uint8_t, Block, bool_t)(
        (gameMode, result, item, pos, face, hit, hand, block, isFirstEvent) => {
            const returned = original(gameMode, result, item, pos, face, hit, hand, block, isFirstEvent);
            const watch = useItemOnWatch;
            if (watch !== null && gameMode.actor.equalsptr(watch.player)) {
                watch.calls.push({
                    gameMode: gameMode.equalsptr(watch.player.getGameMode()),
                    item: item.equalsptr(watch.item),
                    pos: [pos.x, pos.y, pos.z],
                    face,
                    hit: [hit.x, hit.y, hit.z],
                    hand,
                    noBlock: block === null || (block as any as StaticPointer).isNull(),
                    isFirstEvent,
                    returnsResult: returned.equalsptr(result),
                    // InteractionResult is one byte: bit 0 success, bit 1 swing.
                    success: (result.getUint8(0) & 1) !== 0,
                });
            }
            return returned;
        },
    );
}

section("use item on block hook", () =>
    withBox(async () => {
        hookUseItemOn();
        const name = `bdsx_hooks_${playerCount++}`;
        const player = SimulatedPlayer.create(name, BlockPos.create(CX, 200, CZ), DimensionId.Overworld);
        ok(player instanceof SimulatedPlayer, "SimulatedPlayer.create returned no simulated player");
        try {
            run(`gamemode survival @a[name=${name}]`);
            await waitTicks(12);
            const dirt = ItemStack.constructWith("minecraft:dirt", 1);
            const calls: UseItemOnCall[] = [];
            useItemOnWatch = { player, item: dirt, calls };
            try {
                strictEqual(player.simulateUseItemOnBlock(dirt, BlockPos.create(CX + 1, 199, CZ + 1), FACE_UP, Vec3.create(0.5, 1, 0.5)), true);
            } finally {
                useItemOnWatch = null;
                dirt.destruct();
            }
            // simulateUseItemOnBlock passes the main hand, no block, a first event, and the click
            // point as an absolute position.
            deepStrictEqual(calls, [
                {
                    // The player's own game mode object; its class is a GameMode subclass, so its
                    // table is not GameMode's.
                    gameMode: true,
                    item: true,
                    pos: [CX + 1, 199, CZ + 1],
                    face: FACE_UP,
                    hit: [CX + 1.5, 200, CZ + 1.5],
                    hand: HandSlot.Mainhand,
                    noBlock: true,
                    isFirstEvent: true,
                    returnsResult: true,
                    success: true,
                },
            ]);
            ok(run(`testforblock ${CX + 1} 200 ${CZ + 1} dirt`), "useItemOn placed no dirt");
        } finally {
            player.simulateDisconnect();
        }
    }),
);

// The poison potion's index in Potion::mPotions; a summoned splash potion carries water (0).
const POTION_POISON = 25;
// A splash potion keeps its potion id in AUX_VALUE_DATA (SynchedActorData item 36), a short.
const AUX_VALUE_DATA = 36;
const getDataItemType = makefunc.js([0x10], uint8_t, { this: StaticPointer });
function auxValueItem(potion: Actor): StaticPointer | null {
    // Actor+0x150 points to SynchedActorData, which starts with its DataItem* vector.
    const data = (potion as any as StaticPointer).getPointer(0x150);
    const items = data.getPointer(0);
    if (AUX_VALUE_DATA * 8 >= data.getPointer(8).subptr(items)) return null;
    return items.getNullablePointer(AUX_VALUE_DATA * 8);
}

section("splash potion hit hook", () =>
    withBox(async () => {
        const pig = summon("minecraft:pig", ActorType.Pig, CX + 0.5, 200, CZ + 0.5);
        const hits: [boolean, number][] = [];
        let dropped: Actor | null = null;
        let replacement: number | null = null;
        let cancel = false;
        const onHit = (event: SplashPotionHitEvent): CANCEL | void => {
            hits.push([dropped !== null && event.entity.equalsptr(dropped), event.potionEffect]);
            if (replacement !== null) event.potionEffect = replacement;
            if (cancel) return CANCEL;
        };
        /** Drops a splash potion of water on the pig and waits until it breaks. */
        const dropPotion = async (): Promise<void> => {
            hits.length = 0;
            const pos = pig.getPosition();
            const potion = summon("minecraft:splash_potion", ActorType.ThrownPotion, pos.x, 202, pos.z);
            dropped = potion;
            const item = auxValueItem(potion);
            ok(item !== null, "the splash potion has no AUX_VALUE_DATA item");
            strictEqual(getDataItemType.call(item), 1, "AUX_VALUE_DATA is not a short item");
            strictEqual(item.getUint8(8), 1, "the DataItem type byte is not at +8");
            strictEqual(item.getInt16(0xc), 0);
            await waitUntil(() => hits.length !== 0, 60, "the splash potion never hit");
            await waitTicks(2);
            run(`kill @e[type=splash_potion,${NEAR}]`);
        };
        events.splashPotionHit.on(onHit);
        try {
            // The event reports the id the game reads from the potion.
            await dropPotion();
            deepStrictEqual(hits, [[true, 0]]);
            strictEqual(pig.hasEffect(MobEffectIds.Poison), false);

            // A canceled hit applies nothing, whatever id the listener set.
            replacement = POTION_POISON;
            cancel = true;
            await dropPotion();
            deepStrictEqual(hits[0], [true, 0]);
            strictEqual(pig.hasEffect(MobEffectIds.Poison), false, "a canceled hit applied the potion");

            // The game applies the id a listener sets.
            cancel = false;
            await dropPotion();
            deepStrictEqual(hits, [[true, 0]]);
            strictEqual(pig.hasEffect(MobEffectIds.Poison), true, "the changed potion was not applied");
        } finally {
            events.splashPotionHit.remove(onHit);
        }
    }),
);

section("on-hit subcomponent virtual calls", () => {
    // A FreezeOnHitSubcomponent: Shape at +8 (1 = sphere), size at +0xc, snap_to_block at +0x10.
    const storage = new AllocatedPointer(0x18);
    storage.setPointer(proc[FREEZE_TABLE], 0);
    storage.setInt32(1, 8);
    storage.setFloat32(2.5, 0xc);
    storage.setUint8(1, 0x10);
    const subcomponent = storage.as(OnHitSubcomponent);
    strictEqual(subcomponent.getName(), "freeze_on_hit");
    const json = JsonValue.constructWith({});
    try {
        subcomponent.writetoJSON(json);
        deepStrictEqual(json.value(), { shape: "sphere", size: 2.5, snap_to_block: true });
        throws(() => subcomponent.readfromJSON(json), /readfromJSON/);
    } finally {
        json.destruct();
    }
});

// SynchedActorData ids (the game's ActorDataIDs; BDSX's enum names only a few) with their item types. Every actor
// defines them with the values noted; the mooshroom definition sets its mark variant to -1.
const DATA_NAME = 4 as ActorDataIDs; // String
const DATA_OWNER = 5 as ActorDataIDs; // Int64, -1
const DATA_AIR_SUPPLY_MAX = 42 as ActorDataIDs; // Short, 300
const DATA_MARK_VARIANT = 43 as ActorDataIDs; // Int
const DATA_TRACK_COMMAND_OUTPUT = 73 as ActorDataIDs; // Byte, 1
const DATA_SCORE = 84 as ActorDataIDs; // String
const DATA_FALL_DAMAGE_MULTIPLIER = 111 as ActorDataIDs; // Float, 1; Mob::causeFallDamageToActor multiplies fall damage by it
let dataTagCount = 0;

/** Whether the game's dirty bit for a data item, bit `id` of SynchedActorData+0x18, is set. */
function isDataDirty(actor: Actor, id: number): boolean {
    const data = (actor as any as StaticPointer).getPointer(0x150);
    return (data.getUint8(0x18 + (id >> 3)) & (1 << (id & 7))) !== 0;
}

section("synched actor data: integers and dirty bits", () =>
    withBox(async () => {
        const cow = summon("minecraft:mooshroom", ActorType.MushroomCow, CX + 0.5, 200, CZ + 0.5);
        const data = cow.getEntityData();
        await waitTicks(2); // the definition's spawn event and components have applied
        // Values the game wrote, read through each integer item type.
        strictEqual(cow.getVariant(), 0);
        strictEqual(data.getInt(ActorDataIDs.Variant), 0);
        strictEqual(data.getInt(DATA_MARK_VARIANT), -1, "the Int MarkVariant item does not hold the definition's -1");
        strictEqual(data.getInt(DATA_AIR_SUPPLY_MAX), 300, "the Short AirSupplyMax item does not hold 15 seconds of air in ticks");
        strictEqual(data.getInt(DATA_TRACK_COMMAND_OUTPUT), 1, "the Byte TrackCommandOutput item does not hold its default 1");
        // An Int64 or Float item is not an integer for getInt.
        strictEqual(data.getInt(DATA_OWNER), 0);
        strictEqual(data.getInt(DATA_FALL_DAMAGE_MULTIPLIER), 0);
        strictEqual(data.getFloat(DATA_FALL_DAMAGE_MULTIPLIER), 1);

        // The game's variant writes reach getInt, and the game's getVariant reads what setInt writes.
        const tag = `bdsxhooks_data${dataTagCount++}`;
        ok(cow.addTag(tag), "the tag was not added");
        ok(run(`event entity @e[tag=${tag}] minecraft:become_brown`), "become_brown failed");
        await waitUntil(() => cow.getVariant() === 1, 20, "become_brown did not make the mooshroom brown");
        strictEqual(data.getInt(ActorDataIDs.Variant), 1);
        strictEqual(data.getFloat(ActorDataIDs.Variant), 0, "getFloat read an Int item");
        await waitUntil(() => !isDataDirty(cow, ActorDataIDs.Variant), 20, "the game's data pass did not clear the variant's dirty bit");
        data.setInt(ActorDataIDs.Variant, 5);
        strictEqual(cow.getVariant(), 5, "the game does not read the variant setInt wrote");
        ok(isDataDirty(cow, ActorDataIDs.Variant), "setInt did not mark the variant dirty");
        ok(run(`event entity @e[tag=${tag}] minecraft:become_red`), "become_red failed");
        await waitUntil(() => cow.getVariant() === 0, 20, "become_red did not make the mooshroom red");
        strictEqual(data.getInt(ActorDataIDs.Variant), 0);
        // The setters leave items of another type alone.
        data.setInt(DATA_FALL_DAMAGE_MULTIPLIER, 3);
        strictEqual(data.getFloat(DATA_FALL_DAMAGE_MULTIPLIER), 1);
        data.setFloat(ActorDataIDs.Variant, 2.5);
        strictEqual(cow.getVariant(), 0);

        // setNameTag sets the dirty bit the game's data pass checks. That pass runs on the actor's tick, with no
        // client too: it sends the item and clears the bit.
        const name = `bdsx hooks ${tag}`;
        await waitUntil(() => !isDataDirty(cow, DATA_NAME), 20, "the name stayed dirty");
        cow.setNameTag(name);
        strictEqual(cow.getNameTag(), name);
        ok(isDataDirty(cow, DATA_NAME), "setNameTag did not mark the name dirty");
        await waitUntil(() => !isDataDirty(cow, DATA_NAME), 20, "the game's data pass did not clear the name's dirty bit");
        strictEqual(cow.getNameTag(), name);
        // Like the game's setters, an unchanged value marks nothing.
        cow.setNameTag(name);
        ok(!isDataDirty(cow, DATA_NAME), "an unchanged name was marked dirty");
        // Only players have the Score item, so on a mob the setter changes and marks nothing, like the game's.
        cow.setScoreTag("12");
        strictEqual(cow.getScoreTag(), "");
        ok(!isDataDirty(cow, DATA_SCORE), "setScoreTag marked an item the mob does not have");
    }),
);

section("synched actor data: a float the game reads", () =>
    withBox(async () => {
        // Two pigs fall eight blocks onto the box's roof, whose top is at y 204. One keeps the fall damage
        // multiplier every actor starts with; the other gets 0 through setFloat before it lands.
        // Both carry a tag, so they are removed even if they are still in the air.
        const tag = `bdsxhooks_data${dataTagCount++}`;
        const control = summon("minecraft:pig", ActorType.Pig, CX - 0.5, 212, CZ + 0.5);
        try {
            ok(control.addTag(tag), "the tag was not added");
            const cushioned = summon("minecraft:pig", ActorType.Pig, CX + 1.5, 212, CZ + 0.5);
            ok(cushioned.addTag(tag), "the tag was not added");
            strictEqual(control.getEntityData().getFloat(DATA_FALL_DAMAGE_MULTIPLIER), 1);
            const data = cushioned.getEntityData();
            strictEqual(data.getFloat(DATA_FALL_DAMAGE_MULTIPLIER), 1);
            data.setFloat(DATA_FALL_DAMAGE_MULTIPLIER, 0);
            strictEqual(data.getFloat(DATA_FALL_DAMAGE_MULTIPLIER), 0);
            ok(isDataDirty(cushioned, DATA_FALL_DAMAGE_MULTIPLIER), "setFloat did not mark the multiplier dirty");

            await waitUntil(() => control.getHealth() < 10, 100, "the control pig took no fall damage");
            await waitTicks(5);
            ok(cushioned.getFeetPos().y < 205, "the other pig has not landed");
            strictEqual(cushioned.getHealth(), 10, "the game did not use the multiplier setFloat wrote");
            strictEqual(data.getFloat(DATA_FALL_DAMAGE_MULTIPLIER), 0);
        } finally {
            run(`kill @e[tag=${tag}]`);
        }
    }),
);
