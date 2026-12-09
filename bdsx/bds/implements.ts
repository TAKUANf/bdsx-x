import { asmcode } from "../asm/asmcode";
import { Register } from "../assembler";
import { bin } from "../bin";
import { capi } from "../capi";
import { commandParser } from "../commandparser";
import { CommandResult, CommandResultType } from "../commandresult";
import { AttributeName, VectorXYZ, abstract } from "../common";
import { AllocatedPointer, StaticPointer, VoidPointer } from "../core";
import { CxxPair } from "../cxxpair";
import { CxxVector, CxxVectorToArray } from "../cxxvector";
import { decay } from "../decay";
import { events } from "../event";
import { bedrockServer } from "../launcher";
import { makefunc } from "../makefunc";
import { mce } from "../mce";
import { remapAndPrintError } from "../source-map-support";
import { AbstractClass, NativeClass, NativeClassType, nativeClass, nativeField, vectorDeletingDestructor } from "../nativeclass";
import {
    CxxString,
    CxxStringView,
    CxxStringWith8Bytes,
    NativeType,
    Type,
    bin64_t,
    bool_t,
    float32_t,
    int16_t,
    int32_t,
    int64_as_float_t,
    int8_t,
    uint16_t,
    uint32_t,
    uint64_as_float_t,
    uint8_t,
    void_t,
} from "../nativetype";
import { CxxStringWrapper, Wrapper } from "../pointer";
import { procHacker } from "../prochacker";
import { CxxSharedPtr } from "../sharedpointer";
import { Abilities, AbilitiesIndex, AbilitiesLayer, Ability, LayeredAbilities } from "./abilities";
import {
    Actor,
    ActorDamageByActorSource,
    ActorDamageByBlockSource,
    ActorDamageByChildActorSource,
    ActorDamageCause,
    ActorDamageSource,
    ActorDefinitionIdentifier,
    ActorRuntimeID,
    ActorType,
    ActorUniqueID,
    DimensionId,
    DistanceSortedActor,
    EntityContext,
    ItemActor,
    KnockbackParameters,
    Mob,
    OwnerStorageEntity,
    SynchedActorDataEntityWrapper,
    WeakEntityRef,
} from "./actor";
import { AttributeId, AttributeInstance, BaseAttributeMap } from "./attribute";
import { Bedrock } from "./bedrock";
import { Biome, VanillaBiomeTypes } from "./biome";
import { Block, BlockActor, BlockLegacy, BlockSource, BlockUtils, ChestBlockActor, PistonBlockActor } from "./block";
import { BlockPos, ChunkBlockPos, ChunkPos, RelativeFloat, Vec2, Vec3 } from "./blockpos";
import { ChunkSource, LevelChunk } from "./chunk";
import { CommandSymbols } from "./cmdsymbolloader";
import * as command from "./command";
import {
    Command,
    CommandContext,
    CommandOutput,
    CommandOutputSender,
    CommandOutputType,
    CommandPermissionLevel,
    CommandPositionFloat,
    CommandRegistry,
    CommandVersion,
    MCRESULT,
} from "./command";
import { CommandName } from "./commandname";
import { CommandOrigin, ServerCommandOrigin, VirtualCommandOrigin } from "./commandorigin";
import "./commandparsertypes";
import {
    ActorDataDirtyFlagsComponent,
    ActorDataFlagComponent,
    CommandBlockComponent,
    ConditionalBandwidthOptimizationComponent,
    ContainerComponent,
    DamageSensorComponent,
    HitResult,
    NameableComponent,
    NavigationComponent,
    NpcComponent,
    OnHitSubcomponent,
    Path,
    PhysicsComponent,
    ProjectileComponent,
    PushableComponent,
    RideableComponent,
    ShooterComponent,
} from "./components";
import { Certificate, ConnectionRequest, JsonValue } from "./connreq";
import { CxxOptional, CxxOptionalToUndefUnion } from "./cxxoptional";
import { Dimension } from "./dimension";
import { MobEffect, MobEffectInstance } from "./effects";
import { Enchant, EnchantmentInstance, EnchantUtils, ItemEnchants } from "./enchants";
import { GameMode } from "./gamemode";
import { GameRule, GameRuleId, GameRules } from "./gamerules";
import { HashedString, HashedStringToString } from "./hashedstring";
import {
    ComponentItem,
    Container,
    EnderChestContainer,
    FillingContainer,
    HandSlot,
    Inventory,
    InventoryAction,
    InventorySource,
    InventoryTransaction,
    InventoryTransactionItemGroup,
    Item,
    ItemDescriptor,
    ItemStack,
    ItemStackBase,
    NetworkItemStackDescriptor,
    PlayerInventory,
    PlayerUIContainer,
    PlayerUISlot,
    SimpleContainer,
} from "./inventory";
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
    RepairItemResult,
    ShooterItemComponent,
    ThrowableItemComponent,
    WeaponItemComponent,
    WearableItemComponent,
    cereal,
} from "./item_component";
import { ActorFactory, AdventureSettings, BlockPalette, JsonUtil, Level, LevelData, ServerLevel, Spawner, TagRegistry } from "./level";
import {
    ByteArrayTag,
    ByteTag,
    CompoundTag,
    CompoundTagVariant,
    DoubleTag,
    EndTag,
    FloatTag,
    Int64Tag,
    IntArrayTag,
    IntTag,
    ListTag,
    NBT,
    ShortTag,
    StringTag,
    Tag,
    TagPointer,
} from "./nbt";
import { NetworkConnection, NetworkIdentifier, NetworkSystem, ServerNetworkHandler } from "./networkidentifier";
import { Packet } from "./packet";
import {
    AnimateEntityPacket,
    AttributeData,
    BlockActorDataPacket,
    GameRulesChangedPacket,
    ItemStackRequestAction,
    ItemStackRequestData,
    PlayerAuthInputPacket,
    PlayerListEntry,
    PlayerListPacket,
    SetDifficultyPacket,
    SetTimePacket,
    UpdateAbilitiesPacket,
    UpdateAttributesPacket,
} from "./packets";
import { BatchedNetworkPeer } from "./peer";
import { GameType, InputMode, Player, ServerPlayer, SimulatedPlayer } from "./player";
import { RakNet } from "./raknet";
import { RakNetConnector } from "./raknetinstance";
import { DisplayObjective, Objective, ObjectiveCriteria, ScoreInfo, Scoreboard, ScoreboardId, ScoreboardIdentityRef } from "./scoreboard";
import {
    DedicatedServer,
    Minecraft,
    Minecraft$Something,
    ScriptFramework,
    SemVersion,
    ServerInstance,
    VanillaGameModuleServer,
    VanillaServerGameplayEventListener,
} from "./server";
import { WeakPtr } from "./sharedptr";
import { SerializedSkin } from "./skin";
import { BinaryStream } from "./stream";
import { StructureManager, StructureSettings, StructureTemplate, StructureTemplateData } from "./structure";
import { proc } from "./symbols";
import { WeakRefT } from "./weakreft";

// avoiding circular dependency

// EnTT ECS & SynchedActorData universal helpers (first read from Actor::getOrCreateUniqueID and Actor::getHealth of BDS 1.26.66.1; the same in 1.26.70.3)
const ENTT_PAGE_SIZE = 0x80; // 128 elements per packed page
function enttTryGetComponent(enttReg: StaticPointer | null, entityId: number, typeHash: number, elemSize: number): StaticPointer | null {
    if (enttReg === null || entityId === 0xffffffff) return null;
    const bucketsBeg = enttReg.getNullablePointer(0x48);
    const bucketsEnd = enttReg.getNullablePointer(0x50);
    if (bucketsBeg === null || bucketsEnd === null) return null;
    const bucketCount = bucketsEnd.subptr(bucketsBeg) >>> 3;
    if (bucketCount === 0) return null;
    const bucketIdx = (typeHash & (bucketCount - 1)) >>> 0;
    const pools = enttReg.getNullablePointer(0x68);
    const poolsEnd = enttReg.getNullablePointer(0x70);
    if (pools === null || poolsEnd === null) return null;
    let slot = bucketsBeg.getInt64AsFloat(bucketIdx * 8);
    let storage: StaticPointer | null = null;
    while (slot !== -1) {
        const entryOff = slot * 32;
        if (pools.add(entryOff).equalsptr(poolsEnd)) return null;
        if (pools.getUint32(entryOff + 8) === typeHash >>> 0) {
            storage = pools.getNullablePointer(entryOff + 16);
            break;
        }
        slot = pools.getInt64AsFloat(entryOff);
    }
    if (storage === null) return null;
    const entIdx = entityId & 0x3ffff;
    const pageIdx = entIdx >>> 11;
    const sparseBeg = storage.getNullablePointer(0x08);
    const sparseEnd = storage.getNullablePointer(0x10);
    if (sparseBeg === null || sparseEnd === null) return null;
    const numPages = sparseEnd.subptr(sparseBeg) >>> 3;
    if (pageIdx >= numPages) return null;
    const sparsePage = sparseBeg.getNullablePointer(pageIdx * 8);
    if (sparsePage === null) return null;
    const denseEnt = sparsePage.getUint32((entIdx & 0x7ff) * 4);
    if (((entityId & 0xfffc0000) ^ denseEnt) >>> 0 > 0x3fffe) return null;
    if (elemSize === 0) return storage; // empty tag component present
    const packedPages = storage.getNullablePointer(0x50);
    if (packedPages === null) return null;
    const packedPage = packedPages.getNullablePointer((denseEnt & 0x3ff80) >>> 4);
    if (packedPage === null) return null;
    return packedPage.add((denseEnt & (ENTT_PAGE_SIZE - 1)) * elemSize);
}
function enttActorComponent(actor: Actor, typeHash: number, elemSize: number): StaticPointer | null {
    const p = actor as any as StaticPointer;
    return enttTryGetComponent(p.getNullablePointer(0x10), p.getUint32(0x18), typeHash, elemSize);
}
// SynchedActorDataEntityWrapper (Actor+0x150) points to SynchedActorData first. SynchedActorData starts with the
// vector<unique_ptr<DataItem>> indexed by id and keeps its dirty bitset<142> at +0x18. A DataItem keeps its
// DataItemType byte at +8 and its id at +0xa; Byte, Short, Int and Float values are at +0xc, String and Int64
// values at +0x10.
enum DataItemType {
    Byte = 0,
    Short = 1,
    Int = 2,
    Float = 3,
    String = 4,
    CompoundTag = 5,
    Pos = 6,
    Int64 = 7,
    Vec3 = 8,
}
function synchedDataGetItem(wrapper: StaticPointer, id: number, type?: DataItemType): StaticPointer | null {
    const dataComp = wrapper.getNullablePointer(0x00);
    if (dataComp === null) return null;
    const beg = dataComp.getNullablePointer(0x00);
    const end = dataComp.getNullablePointer(0x08);
    if (beg === null || end === null) return null;
    const count = end.subptr(beg) >>> 3;
    if (id < 0 || id >= count) return null;
    const item = beg.getNullablePointer(id * 8);
    if (item === null || (type !== undefined && item.getUint8(8) !== type)) return null;
    return item;
}
// The game's setters (Actor::setOwner at 0x37d050, and the string setter at 0x43d140 behind Actor::setNameTag and
// Actor::setScoreTag) write only a changed value, then set bit item->getId() of SynchedActorData+0x18. The data
// pass of the next actor tick sends the marked items and clears the bits.
function synchedDataMarkDirty(wrapper: StaticPointer, item: StaticPointer): void {
    const id = item.getUint16(0xa);
    if (id >= 142) return;
    const data = wrapper.getPointer(0x00);
    const offset = 0x18 + (id >>> 3);
    data.setUint8(data.getUint8(offset) | (1 << (id & 7)), offset);
}

// Wrappers
// std::vector
const CxxVector$Vec3 = CxxVector.make(Vec3);
const CxxVector$string = CxxVector.make(CxxString);
const CxxVector$ScoreboardId = CxxVector.make(ScoreboardId);
const CxxVector$EntityContext = CxxVector.make(EntityContext);
const CxxVector$CommandName = CxxVector.make(CommandName);
const CxxVector$CxxStringWith8Bytes = CxxVector.make(CxxStringWith8Bytes);
const CxxVector$ItemStackRequestActionRef = CxxVector.make(ItemStackRequestAction.ref());
const CxxVector$BlockRef = CxxVector.make(Block.ref());

// utils
namespace CommandUtils {
    export const createItemStack = procHacker.js(
        "?createItemStack@CommandUtils@@YA?AVItemStack@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@HH@Z",
        ItemStack,
        { structureReturn: true },
        CxxString,
        int32_t,
        int32_t,
    );
    export const spawnEntityAt = procHacker.js(
        "?spawnEntityAt@CommandUtils@@YAPEAVActor@@AEAVBlockSource@@AEBVVec3@@AEBUActorDefinitionIdentifier@@AEAUActorUniqueID@@PEAV2@@Z",
        Actor,
        null,
        BlockSource,
        Vec3,
        ActorDefinitionIdentifier,
        StaticPointer,
        VoidPointer,
    );
    export function getFeetPos(actor: Actor): Vec3 {
        const pos = actor.getPosition();
        const aabb = (actor as any as StaticPointer).getNullablePointer(0x250);
        return Vec3.create(pos.x, aabb !== null ? aabb.getFloat32(4) : pos.y, pos.z);
    }
}

namespace OnFireSystem {
    export const setOnFire = procHacker.js("?setOnFire@OnFireSystem@@SAXAEAVActor@@H@Z", void_t, null, Actor, int32_t);
    // The game has no setOnFireNoEffects: it raises OnFireComponent::mOnFireTicks (EnTT hash
    // 0x7e613ff3, 8-byte component: int ticks at 0, bool ignited-this-tick at 4) to seconds * 20,
    // ignoring water, rain and fire protection. setOnFire hands those two to _setOnFireImpl, which
    // also gets or adds the component; TS cannot add an EnTT component, so a missing one is created
    // through the impl with neither (it then also thaws the actor and marks the fire as ignited).
    const setOnFireImpl = procHacker.js("OnFireSystem::_setOnFireImpl (Actor&, int, bool, int)", void_t, null, Actor, int32_t, bool_t, int32_t);
    export function setOnFireNoEffects(actor: Actor, seconds: number): void {
        const onFire = enttActorComponent(actor, 0x7e613ff3, 0x08);
        if (onFire === null) {
            setOnFireImpl(actor, seconds, false, 0);
            return;
        }
        const durationSeconds = seconds | 0;
        if (durationSeconds <= 0) return;
        const ticks = Math.imul(durationSeconds, 20);
        if (onFire.getInt32(0) < ticks) onFire.setInt32(ticks, 0);
    }
}

// level.ts
// assume all Level is always ServerLevel.
const DimensionWeakRef = WeakRefT.make(Dimension);
const getOrCreateDimensionSymbol = "?getOrCreateDimension@Level@@UEAA?AV?$WeakRef@VDimension@@@@UDimensionType@@@Z";
const Level$getOrCreateDimension = procHacker.js(
    getOrCreateDimensionSymbol in proc ? getOrCreateDimensionSymbol : "?getOrCreateDimension@Level@@UEAA?AV?$WeakRef@VDimension@@@@V?$AutomaticID@VDimension@@H@@@Z",
    DimensionWeakRef,
    { this: Level, structureReturn: true },
    int32_t,
);
function nativeDimensionId(id: DimensionId): DimensionId {
    // The dimension manager accepts 16-bit IDs and returns an empty handle for Undefined.
    return Number.isInteger(id) && id >= 0 && id <= 0xffff ? id : DimensionId.Undefined;
}
function takeDimension(ref: WeakRefT<Dimension>): Dimension | null {
    try {
        const owner = ref.ref;
        return owner !== null && owner.useRef !== 0 ? ref.p : null;
    } finally {
        ref.dispose();
    }
}
Level.prototype.getOrCreateDimension = function (id) {
    return Level$getOrCreateDimension.call(this, nativeDimensionId(id));
};
Level.prototype.createDimension = function (id) {
    const dimension = takeDimension(this.getOrCreateDimension(id));
    if (dimension === null) throw Error(`Could not create dimension ${id}`);
    return dimension;
};
// BDS 1.26: destroyBlock also takes the change context and whether to play the break sound.
const Level$destroyBlock = procHacker.js(
    "?destroyBlock@Level@@UEAA_NAEAVBlockSource@@AEBVBlockPos@@_NAEBVBlockChangeContext@@W4BlockDestroySound@@@Z",
    bool_t,
    { this: Level },
    BlockSource,
    BlockPos,
    bool_t,
    StaticPointer,
    uint8_t,
);
const CURRENT_COMMAND_VERSION = 55; // CurrentCmdVersion::Latest in 1.26.6x
/**
 * BlockChangeContext with no source, as the game's own callers build it:
 * zeroed 0x38 bytes, the command version at 0x18 and tick scheduling enabled at 0x1c.
 */
function makeBlockChangeContext(): AllocatedPointer {
    const context = new AllocatedPointer(0x38);
    context.fill(0, 0x38);
    context.setInt32(CURRENT_COMMAND_VERSION, 0x18);
    context.setUint8(1, 0x1c);
    return context;
}
Level.prototype.destroyBlock = function (blockSource, blockPos, dropResources) {
    return Level$destroyBlock.call(this, blockSource, blockPos, dropResources, makeBlockChangeContext(), 0);
};
Level.prototype.fetchEntity = procHacker.js("?fetchEntity@Level@@UEBAPEAVActor@@UActorUniqueID@@_N@Z", Actor, { this: Level }, bin64_t, bool_t);
Level.prototype.getActivePlayerCount = procHacker.js("?getActivePlayerCount@Level@@UEBAHXZ", int32_t, { this: Level });
Level.prototype.getActorFactory = procHacker.js("?getActorFactory@Level@@UEAAAEAVActorFactory@@XZ", ActorFactory, { this: Level });
Level.prototype.getAdventureSettings = procHacker.js("?getAdventureSettings@Level@@UEAAAEAUAdventureSettings@@XZ", AdventureSettings, { this: Level });
Level.prototype.getBlockPalette = procHacker.js("?getBlockPalette@Level@@UEAAAEAVBlockPalette@@XZ", BlockPalette, { this: Level });
Level.prototype.getDimension = function (id) {
    return takeDimension(this.getDimensionWeakRef(id));
};
const getDimensionSymbol = "?getDimension@Level@@UEBA?AV?$WeakRef@VDimension@@@@UDimensionType@@@Z";
const Level$getDimension = procHacker.js(
    getDimensionSymbol in proc ? getDimensionSymbol : "?getDimension@Level@@UEBA?AV?$WeakRef@VDimension@@@@V?$AutomaticID@VDimension@@H@@@Z",
    DimensionWeakRef,
    { this: Level, structureReturn: true },
    int32_t,
);
Level.prototype.getDimensionWeakRef = function (id) {
    return Level$getDimension.call(this, nativeDimensionId(id));
};
Level.prototype.getLevelData = procHacker.js("?getLevelData@Level@@UEAAAEAVLevelData@@XZ", LevelData.ref(), { this: Level });
Level.prototype.getGameRules = function () {
    return bedrockServer.gameRules;
};
Level.prototype.getScoreboard = procHacker.js("?getScoreboard@Level@@UEAAAEAVScoreboard@@XZ", Scoreboard, { this: Level });
Level.prototype.getSeed = procHacker.js("?getSeed@Level@@UEAAIXZ", uint32_t, {
    this: Level,
});

class StructureManagerShim extends StructureManager {
    [NativeType.dtor](): void {
        // empty
    }
}

Level.prototype.getStructureManager = function () {
    return bedrockServer.structureManager.as(StructureManagerShim);
};
Level.prototype.getSpawner = procHacker.js("?getSpawner@Level@@UEBAAEAVSpawner@@XZ", Spawner, { this: Level });
Level.prototype.getTagRegistry = procHacker.js(
    "?getTagRegistry@Level@@UEAAAEAV?$TagRegistry@U?$IDType@ULevelTagIDType@@@@U?$IDType@ULevelTagSetIDType@@@@@@XZ",
    TagRegistry,
    { this: Level },
);
Level.prototype.hasCommandsEnabled = procHacker.js("?hasCommandsEnabled@Level@@UEBA_NXZ", bool_t, { this: Level });
Level.prototype.setCommandsEnabled = procHacker.js("?setCommandsEnabled@ServerLevel@@UEAAX_N@Z", void_t, { this: ServerLevel }, bool_t);
Level.prototype.setShouldSendSleepMessage = function (_shouldSend: boolean): void {
    // inlined/removed in BDS 1.26
};
Level.prototype.getPlayerByXuid = procHacker.js(
    "?getPlayerByXuid@Level@@UEBAPEAVPlayer@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    Player,
    { this: Level },
    CxxString,
);

const unique_ptr$GameRulesChangedPacket = Wrapper.make(GameRulesChangedPacket.ref());
const GameRules$createAllGameRulesPacket = procHacker.js(
    "?createAllGameRulesPacket@GameRules@@QEBA?AV?$unique_ptr@VGameRulesChangedPacket@@U?$default_delete@VGameRulesChangedPacket@@@std@@@std@@XZ",
    unique_ptr$GameRulesChangedPacket,
    { this: GameRules },
    unique_ptr$GameRulesChangedPacket,
);
Level.prototype.syncGameRules = function () {
    const wrapper = new unique_ptr$GameRulesChangedPacket(true);
    GameRules$createAllGameRulesPacket.call(bedrockServer.gameRules, wrapper);
    const packet = wrapper.value;
    try {
        for (const player of bedrockServer.serverInstance.getPlayers()) {
            player.sendNetworkPacket(packet);
        }
    } finally {
        // The unique_ptr owns the packet; its deleting destructor frees it with the game's allocator.
        vectorDeletingDestructor.deleteIt.call(packet);
    }
};
Level.prototype.spawnParticleEffect = procHacker.js(
    "?spawnParticleEffect@Level@@UEAAXAEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEBVVec3@@PEAVDimension@@@Z",
    void_t,
    { this: Level },
    CxxString,
    Vec3,
    Dimension,
);
const level$setTime = procHacker.js("?setTime@Level@@UEAAXH@Z", void_t, { this: Level }, int32_t);
Level.prototype.setTime = function (time: number): void {
    level$setTime.call(this, time);
    const packet = SetTimePacket.allocate();
    packet.time = time;
    for (const player of bedrockServer.serverInstance.getPlayers()) {
        player.sendNetworkPacket(packet);
    }
    packet.dispose();
};

Level.prototype.getPlayers = function () {
    const out: ServerPlayer[] = [];
    for (const user of this.getUsers()) {
        const entity = ServerPlayer.tryGetFromEntity(user);
        if (entity) out.push(entity);
    }
    return out;
};
Level.prototype.getUsers = procHacker.js(
    "?getUsers@Level@@UEBAAEBV?$vector@V?$OwnerPtr@VEntityContext@@@@V?$allocator@V?$OwnerPtr@VEntityContext@@@@@std@@@std@@XZ",
    CxxVector$EntityContext,
    { this: Level },
);
Level.prototype.getActiveUsers = procHacker.js(
    "?getActiveUsers@Level@@UEBAAEBV?$vector@VWeakEntityRef@@V?$allocator@VWeakEntityRef@@@std@@@std@@XZ",
    CxxVector.make(WeakEntityRef),
    { this: Level },
);
(Level.prototype as any)._getEntities = procHacker.js(
    "?getEntities@Level@@UEBAAEBV?$vector@V?$OwnerPtr@VEntityContext@@@@V?$allocator@V?$OwnerPtr@VEntityContext@@@@@std@@@std@@XZ",
    CxxVector$EntityContext,
    { this: Level },
);
Level.prototype.getEntities = function () {
    const out: Actor[] = [];
    for (const context of (this as any)._getEntities()) {
        const entity = Actor.tryGetFromEntity(context);
        if (entity === null) continue;
        out.push(entity);
    }
    return out;
};

const Level$getRuntimeEntity = procHacker.js("?getRuntimeEntity@Level@@UEBAPEAVActor@@VActorRuntimeID@@_N@Z", Actor, null, Level, ActorRuntimeID, bool_t);
Level.prototype.getRuntimeEntity = function (id, getRemoved = false) {
    return Level$getRuntimeEntity(this, id, getRemoved);
};
Level.prototype.getRuntimePlayer = procHacker.js("?getRuntimePlayer@Level@@UEBAPEAVPlayer@@VActorRuntimeID@@@Z", Player, { this: Level }, ActorRuntimeID);
Level.prototype.getTime = procHacker.js("?getTime@Level@@UEBAHXZ", int32_t, { this: Level });
Level.prototype.getCurrentTick = procHacker.js("?getCurrentTick@Level@@UEBAAEBUTick@@XZ", int64_as_float_t.ref(), { this: Level }); // You can run the server for 1.4202551784875594e+22 years till it exceeds the max safe integer

Level.prototype.getRandomPlayer = function () {
    const players = this.getPlayers();
    if (players.length === 0) return null;
    return players[(Math.random() * players.length) | 0];
};
Level.prototype.updateWeather = procHacker.js("?updateWeather@Level@@UEAAXMHMH@Z", void_t, { this: Level }, float32_t, int32_t, float32_t, int32_t);
Level.prototype.setDefaultSpawn = procHacker.js("?setDefaultSpawn@Level@@UEAAXAEBVBlockPos@@@Z", void_t, { this: Level }, BlockPos);
Level.prototype.getDefaultSpawn = procHacker.js("?getDefaultSpawn@Level@@UEBAAEBVBlockPos@@XZ", BlockPos, { this: Level });
Level.prototype.explode = procHacker.js(
    "?explode@Level@@UEAA_NAEAVBlockSource@@PEAVActor@@AEBVVec3@@M_N3M3@Z",
    bool_t,
    { this: Level },
    BlockSource,
    VoidPointer,
    Vec3,
    float32_t,
    bool_t,
    bool_t,
    float32_t,
    bool_t,
);
Level.prototype.getDifficulty = procHacker.js("?getDifficulty@Level@@UEBA?AW4Difficulty@@XZ", int32_t, { this: Level });
const Level$setDifficulty = procHacker.js("?setDifficulty@Level@@UEAAXW4Difficulty@@@Z", void_t, { this: Level }, int32_t);
Level.prototype.setDifficulty = function (difficulty) {
    Level$setDifficulty.call(this, difficulty);
    const pkt = SetDifficultyPacket.allocate();
    pkt.difficulty = difficulty;
    for (const player of this.getPlayers()) {
        player.sendNetworkPacket(pkt);
    }
    pkt.dispose();
};
Level.prototype.getNewUniqueID = procHacker.js("?getNewUniqueID@Level@@UEAA?AUActorUniqueID@@XZ", ActorUniqueID, { this: Level, structureReturn: true });
Level.prototype.getNextRuntimeID = procHacker.js("?getNextRuntimeID@Level@@UEAA?AVActorRuntimeID@@XZ", ActorRuntimeID, { this: Level, structureReturn: true });
Level.prototype.sendAllPlayerAbilities = procHacker.js("?sendAllPlayerAbilities@Level@@UEAAXAEBVPlayer@@@Z", void_t, { this: Level }, Player);

Level.abstract({
    vftable: VoidPointer,
});

ServerLevel.abstract({});

// LevelData offsets, the same in BDS 1.26.66.1 and 1.26.70.3 (Level::getDifficulty reads the difficulty at +0x3c0)
LevelData.prototype.getGameDifficulty = function () {
    return (this as any as StaticPointer).getUint32(0x3c0);
};
LevelData.prototype.setGameDifficulty = function (difficulty) {
    (this as any as StaticPointer).setUint32(difficulty, 0x3c0);
};
LevelData.prototype.getRainLevel = function () {
    return (this as any as StaticPointer).getFloat32(0x374);
};
LevelData.prototype.setRainLevel = function (level) {
    (this as any as StaticPointer).setFloat32(level, 0x374);
};
LevelData.prototype.getRainTime = function () {
    return (this as any as StaticPointer).getInt32(0x378);
};
LevelData.prototype.setRainTime = function (time) {
    (this as any as StaticPointer).setInt32(time, 0x378);
};
LevelData.prototype.getLightningLevel = function () {
    return (this as any as StaticPointer).getFloat32(0x37c);
};
LevelData.prototype.setLightningLevel = function (level) {
    (this as any as StaticPointer).setFloat32(level, 0x37c);
};
LevelData.prototype.getLightningTime = function () {
    return (this as any as StaticPointer).getInt32(0x380);
};
LevelData.prototype.setLightningTime = function (time) {
    (this as any as StaticPointer).setInt32(time, 0x380);
};

JsonUtil.getBlockLegacy = function (name: string): BlockLegacy | null {
    return Block.create(name)?.blockLegacy ?? null;
};

BlockPalette.prototype.getBlock = function (runtimeId: number): Block {
    return (this as any as StaticPointer).addAs(CxxVector$BlockRef, 0x68).get(runtimeId)!;
};

const Spawner$spawnItem = procHacker.js(
    "?spawnItem@Spawner@@QEAAPEAVItemActor@@AEAVBlockSource@@AEBVItemStack@@PEAVActor@@AEBVVec3@@H@Z",
    ItemActor,
    null,
    Spawner,
    BlockSource,
    ItemStack,
    VoidPointer,
    Vec3,
    int32_t,
);
Spawner.prototype.spawnItem = function (region: BlockSource, itemStack: ItemStack, pos: Vec3, throwTime: number): ItemActor {
    return Spawner$spawnItem(this, region, itemStack, null, pos, throwTime);
};
const Spawner$spawnMob = procHacker.js(
    "?spawnMob@Spawner@@QEAAPEAVMob@@AEAVBlockSource@@AEBUActorDefinitionIdentifier@@PEAVActor@@AEBVVec3@@_N44@Z",
    Actor,
    null,
    Spawner,
    BlockSource,
    ActorDefinitionIdentifier,
    VoidPointer,
    Vec3,
    bool_t,
    bool_t,
    bool_t,
);
Spawner.prototype.spawnMob = function (
    region: BlockSource,
    id: ActorDefinitionIdentifier,
    pos: Vec3,
    naturalSpawn = false,
    surface = true,
    fromSpawner = false,
): Actor {
    return Spawner$spawnMob(this, region, id, null, pos, naturalSpawn, surface, fromSpawner);
};

// dimension.ts
const Dimension$getTimeOfDay = procHacker.jsv("??_7Dimension@@6B@", "?getTimeOfDay@Dimension@@UEBAMHM@Z", float32_t, { this: Dimension }, int32_t, float32_t);
Dimension.prototype.fetchNearestAttackablePlayer = function (actor: Actor, distance: number, blockPos?: BlockPos): Player {
    const pos = blockPos ? { x: blockPos.x, y: blockPos.y, z: blockPos.z } : actor.getPosition();
    let found: Player | null = null;
    let nearestDistSq = distance * distance;
    for (const player of this.getPlayers()) {
        if (player.isCreative() || player.isSpectator()) continue;
        const distSq = player.getPosition().distanceSq(pos);
        if (distSq <= nearestDistSq) {
            found = player;
            nearestDistSq = distSq;
        }
    }
    return found!;
};
Dimension.prototype.getTimeOfDay = function (a: number = 0): number {
    return Dimension$getTimeOfDay.call(this, bedrockServer.level.getTime() | 0, a);
};
Dimension.prototype.getSunAngle = function (a: number = 0): number {
    return this.getTimeOfDay(a) * Math.PI * 2;
};
Dimension.prototype.isDay = function (): boolean {
    const t = this.getTimeOfDay(0);
    return t < 0.25 || t > 0.75;
};
Dimension.prototype.distanceToNearestPlayerSqr2D = function (origin: Vec3): number {
    let minSq = Infinity;
    for (const player of this.getPlayers()) {
        const p = player.getPosition();
        const dx = p.x - origin.x;
        const dz = p.z - origin.z;
        const sq = dx * dx + dz * dz;
        if (sq < minSq) minSq = sq;
    }
    return minSq;
};
Dimension.prototype.transferEntityToUnloadedChunk = function (_actor: Actor, _chunk: LevelChunk): void {
    // removed/inlined in BDS 1.26
};
Dimension.prototype.getSpawnPos = procHacker.jsv("??_7OverworldDimension@@6BIDimension@@@", "?getSpawnPos@Dimension@@UEBA?AVBlockPos@@XZ", BlockPos, {
    this: Dimension,
    structureReturn: true,
});
Dimension.prototype.getPlayers = function () {
    const id = this.getDimensionId();
    const players: Player[] = [];
    const users = bedrockServer.level.getActiveUsers();
    for (const user of users) {
        const player = user.tryUnwrapPlayer();
        if (player === null) continue;
        if (player.getDimensionId() !== id) continue;
        players.push(player);
    }
    return players;
};
Dimension.prototype.fetchNearestPlayerToActor = function (actor, distance) {
    const actorPos = actor.getPosition();
    return this.fetchNearestPlayerToPosition(actorPos.x, actorPos.y, actorPos.z, distance, false);
};
Dimension.prototype.fetchNearestPlayerToPosition = function (x, y, z, distance, findAnyNearPlayer) {
    let found: Player | null = null;
    let nearestDistSq = distance * distance;
    const pos = { x, y, z };
    const users = bedrockServer.level.getActiveUsers();
    for (const user of users) {
        const player = user.tryUnwrapPlayer();
        if (player === null) continue;
        const distSq = player.getPosition().distanceSq(pos);
        if (distSq <= nearestDistSq) {
            if (findAnyNearPlayer) return player;
            found = player;
            nearestDistSq = distSq;
        }
    }
    return found;
};
const MOON_BRIGHTNESS = [1.0, 0.75, 0.5, 0.25, 0.0, 0.25, 0.5, 0.75];
Dimension.prototype.getMoonPhase = function (): number {
    return Math.floor(bedrockServer.level.getTime() / 24000) & 7;
};
Dimension.prototype.getMoonBrightness = function (): number {
    return MOON_BRIGHTNESS[this.getMoonPhase()];
};
Dimension.prototype.getHeight = function (): number {
    return (this as any as StaticPointer).getInt16(0xca); // Dimension::mHeightRange.mMax
};
Dimension.prototype.tryGetClosestPublicRegion = function (_chunkpos: ChunkPos) {
    return this.getBlockSource();
};
Dimension.prototype.removeActorByID = function (id: ActorUniqueID): void {
    bedrockServer.level.fetchEntity(id, false)?.remove();
};
Dimension.prototype.getMinHeight = function (): number {
    return (this as any as StaticPointer).getInt16(0xc8); // Dimension::mHeightRange.mMin
};
// Since BDS 1.26.66 the virtual returns a two-byte biome ID through the caller's output buffer.
Dimension.prototype.getDefaultBiome = makefunc.js([26 * 8], uint16_t, { this: Dimension, structureReturn: true });
const getDimensionBiomeRegistry = makefunc.js([9 * 8], StaticPointer, { this: Dimension });
const findBiomeById = procHacker.js("BiomeRegistry::findBiomeById (uint16)", Biome, null, StaticPointer, uint16_t);
Dimension.prototype.getDefaultBiomeString = function (): string {
    const id = this.getDefaultBiome();
    const biome = findBiomeById(getDimensionBiomeRegistry.call(this), id);
    if (biome === null) throw Error(`Default biome ${id} is missing from the dimension's biome registry`);
    return biome.name.replace(/^minecraft:/, "");
};

// actor.ts
const actorMaps = new Map<string, Actor>();
const Actor$teleportTo = procHacker.jsv(
    "??_7Actor@@6B@",
    "?teleportTo@Actor@@UEAAXAEBVVec3@@_NHH1@Z",
    void_t,
    { this: Actor },
    Vec3,
    bool_t,
    int32_t,
    int32_t,
    bool_t,
);
Actor.abstract({
    vftable: VoidPointer,
    ctxbase: EntityContext, // accessed in ServerNetworkHandler::_displayGameMessage before calling EntityContextBase::_enttRegistry
});

Actor.prototype.changeDimension = procHacker.jsv("??_7Actor@@6B@", "?changeDimension@Actor@@UEAAXUDimensionType@@@Z", void_t, { this: Actor }, int32_t);
Actor.prototype.teleportTo = function (position: Vec3, shouldStopRiding: boolean, cause: number, sourceEntityType: number, unknown?: ActorUniqueID | bool_t) {
    if (typeof unknown === "string") unknown = false;
    Actor$teleportTo.call(this, position, shouldStopRiding, cause, sourceEntityType, unknown);
};

// `includeSimulatedPlayer` is for deprecated overload
Actor.prototype.isPlayer = function (includeSimulatedPlayer: boolean = false) {
    return this instanceof ServerPlayer;
};
Actor.prototype.isSimulatedPlayer = function () {
    return this instanceof SimulatedPlayer;
};

Actor.setResolver(ptr => {
    if (ptr === null) return null;
    const binptr = ptr.getAddressBin();
    let actor = actorMaps.get(binptr);
    if (actor != null) return actor;
    const vftable = ptr.getPointer();
    if (vftable.equalsptr(proc["??_7SimulatedPlayer@@6B@"])) {
        actor = ptr.as(SimulatedPlayer);
    } else if (vftable.equalsptr(proc["??_7ServerPlayer@@6B@"])) {
        actor = ptr.as(ServerPlayer);
    } else if (vftable.equalsptr(proc["??_7ItemActor@@6B@"])) {
        actor = ptr.as(ItemActor);
    } else if (Actor$hasType.call(ptr, ActorType.Mob)) {
        actor = ptr.as(Mob);
    } else {
        actor = ptr.as(Actor);
    }
    actorMaps.set(binptr, actor);
    return actor;
});
Actor.all = function (): IterableIterator<Actor> {
    return actorMaps.values();
};

Actor.summonAt = function (
    region: BlockSource,
    pos: Vec3,
    type: ActorDefinitionIdentifier | ActorType,
    id: ActorUniqueID | int64_as_float_t | Actor = -1,
    summoner: Actor | null = null,
): Actor {
    const ptr = new AllocatedPointer(8);
    switch (typeof id) {
        case "number":
            ptr.setInt64WithFloat(id);
            break;
        case "string":
            ptr.setBin(id);
            break;
        case "object":
            ptr.setInt64WithFloat(-1);
            summoner = id;
            break;
    }
    if (!(type instanceof ActorDefinitionIdentifier)) {
        type = ActorDefinitionIdentifier.constructWith(type);
        const res = CommandUtils.spawnEntityAt(region, pos, type, ptr, summoner);
        type.destruct();
        return res;
    } else {
        return CommandUtils.spawnEntityAt(region, pos, type, ptr, summoner);
    }
};
Actor.prototype.addItem = procHacker.js("?add@Actor@@UEAA_NAEAVItemStack@@@Z", bool_t, { this: Actor }, ItemStack);
Actor.prototype.getAttributes = function () {
    return enttActorComponent(this, 0xfd3b0613, 0x50)!.as(BaseAttributeMap);
};
Actor.prototype.getNameTag = procHacker.js("?getNameTag@Actor@@QEBAAEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@XZ", CxxString, { this: Actor });
// Sets the Name item (ActorDataIDs::Name = 4, a String) like the game's string setter. The game's own
// Actor::setNameTag (0x3a14d0) also renames a ContainerComponent, clears the filtered name and stores the name's
// hash at Actor+0x1b0.
Actor.prototype.setNameTag = function (name: string): void {
    const wrapper = this.getEntityData() as any as StaticPointer;
    const item = synchedDataGetItem(wrapper, 4, DataItemType.String);
    if (item === null || item.getCxxString(0x10) === name) return;
    item.setCxxString(name, 0x10);
    synchedDataMarkDirty(wrapper, item);
};
Actor.prototype.setNameTagVisible = function (visible: boolean): void {
    this.setStatusFlag(14, visible); // ActorFlags::CanShowName = 14
};
Actor.prototype.addTag = procHacker.js(
    "?addTag@Actor@@QEAA_NAEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    bool_t,
    { this: Actor },
    CxxString,
);
Actor.prototype.hasTag = procHacker.js(
    "?hasTag@Actor@@QEBA_NAEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    bool_t,
    { this: Actor },
    CxxString,
);
Actor.prototype.despawn = procHacker.js("?despawn@Actor@@UEAAXXZ", void_t, {
    this: Actor,
});
Actor.prototype.removeTag = procHacker.js(
    "?removeTag@Actor@@QEAA_NAEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    bool_t,
    { this: Actor },
    CxxString,
);
Actor.prototype.getPosition = function () {
    const sv = (this as any as StaticPointer).getNullablePointer(0x248) ?? enttActorComponent(this, 0x1b5d5238, 0x24);
    return sv!.as(Vec3);
};
Actor.prototype.getFeetPos = function (): Vec3 {
    return CommandUtils.getFeetPos(this);
};
Actor.prototype.getRotation = function () {
    return enttActorComponent(this, 0x75df36b7, 0x10)!.as(Vec2);
};

Actor.prototype.getScoreTag = function () {
    // ActorDataIDs::Score = 84 (0x54)
    const item = synchedDataGetItem(this.getEntityData() as any as StaticPointer, 0x54);
    return item !== null ? item.getCxxString(0x10) : "";
};
// The game's Actor::setScoreTag (0x3a1670) is only the string setter on the Score item (84, a String).
Actor.prototype.setScoreTag = function (scoreTag: string): void {
    const wrapper = this.getEntityData() as any as StaticPointer;
    const item = synchedDataGetItem(wrapper, 0x54, DataItemType.String);
    if (item === null || item.getCxxString(0x10) === scoreTag) return;
    item.setCxxString(scoreTag, 0x10);
    synchedDataMarkDirty(wrapper, item);
};
function getActorDimension(actor: Actor): Dimension | null {
    const weak = actor.addAs(DimensionWeakRef, 0x1f0);
    const owners = weak.ref;
    return owners !== null && owners.useRef > 0 ? weak.p : null;
}
Actor.prototype.getDimension = function () {
    const dimension = getActorDimension(this);
    if (dimension === null) throw Error("Actor has no live dimension");
    return dimension;
};
Actor.prototype.hasDimension = function () {
    return getActorDimension(this) !== null;
};
Actor.prototype.getDimensionId = function () {
    return this.getDimension().getDimensionId();
};
Actor.prototype.getDimensionBlockSource = Actor.prototype.getRegion = function () {
    return this.getDimension().getBlockSource();
};
Actor.prototype.getUniqueIdPointer = procHacker.js("?getOrCreateUniqueID@Actor@@QEBAAEBUActorUniqueID@@XZ", StaticPointer, { this: Actor });
Actor.prototype.getEntityTypeId = function () {
    const comp = enttActorComponent(this, 0x4f6ba419, 0x04);
    return comp !== null ? comp.getInt32(0) : 0;
};
Actor.prototype.getRuntimeID = function () {
    const comp = enttActorComponent(this, 0xfc0dbbb5, 0x08);
    return ActorRuntimeID.fromAddressBin(comp !== null ? comp.getBin64(0) : bin.zero(4));
};
Actor.prototype.getActorIdentifier = procHacker.js("?getActorIdentifier@Actor@@QEBAAEBUActorDefinitionIdentifier@@XZ", ActorDefinitionIdentifier, { this: Actor });
Actor.prototype.getCommandPermissionLevel = procHacker.js("?getCommandPermissionLevel@Actor@@UEBA?AW4CommandPermissionLevel@@XZ", int32_t, { this: Actor });
Actor.prototype.getCarriedItem = procHacker.js("?getCarriedItem@Actor@@UEBAAEBVItemStack@@XZ", ItemStack, { this: Actor });
Actor.prototype.setCarriedItem = procHacker.jsv("??_7Actor@@6B@", "?setCarriedItem@Actor@@UEAAXAEBVItemStack@@@Z", void_t, { this: Actor }, ItemStack); // Actor::setCarriedItem Agent::setCarriedItem Player::setCarriedItem
Actor.prototype.getOffhandSlot = function () {
    return this.getHandContainer().getItem(1);
};
Actor.prototype.setOffhandSlot = procHacker.js("?setOffhandSlot@Actor@@UEAAXAEBVItemStack@@@Z", void_t, { this: Actor }, ItemStack);

// RotationCommandUtils::RotationData: two RelativeFloat and a std::optional<Vec2> (flag at +0x18), 0x1c bytes.
// computeTarget reads the std::optional<RotationData> flag at +0x1c.
@nativeClass()
class TeleportRotationData extends NativeClass {
    @nativeField(RelativeFloat)
    rx: RelativeFloat;
    @nativeField(RelativeFloat)
    ry: RelativeFloat;
    @nativeField(Vec2)
    pos: Vec2;
    @nativeField(bool_t)
    hasPos: bool_t;
}

const TeleportCommand$computeTarget = procHacker.js(
    "?computeTarget@TeleportCommand@@SA?AVTeleportTarget@@AEAVActor@@VVec3@@PEAV4@V?$AutomaticID@VDimension@@H@@AEBV?$optional@VRotationData@RotationCommandUtils@@@std@@H@Z",
    void_t,
    null,
    StaticPointer,
    Actor,
    Vec3,
    Vec3,
    int32_t,
    CxxOptionalToUndefUnion.make(TeleportRotationData),
    int32_t,
);
// applyTarget(Actor& victim, TeleportTarget target, int commandVersion, bool keepVelocity). The 0x30-byte TeleportTarget
// is passed by value as a pointer to the caller's copy; applyTarget takes the ChangeDimensionRequest out of it.
const TeleportCommand$applyTarget = procHacker.js(
    "?applyTarget@TeleportCommand@@SAXAEAVActor@@VTeleportTarget@@H_N@Z",
    void_t,
    null,
    Actor,
    StaticPointer,
    int32_t,
    bool_t,
);
Actor.prototype.teleport = function (pos: Vec3, dimensionId: DimensionId = DimensionId.Overworld, facePosition: Vec3 | null = null) {
    const target = new AllocatedPointer(0x80);
    const commandVersion = 0;
    const keepVelocity = false;
    // the destination is passed by value and computeTarget may change its copy (player height offset), so pass a copy
    TeleportCommand$computeTarget(target, this, Vec3.create(pos), facePosition, dimensionId, undefined, commandVersion); // it fills `target`
    TeleportCommand$applyTarget(this, target, commandVersion, keepVelocity); // it consumes `target`
};
Actor.prototype.getArmor = function (slot) {
    return this.getArmorContainer().getItem(slot);
};

const Actor$hasType = (Actor.prototype.hasType = procHacker.js("?hasType@Actor@@QEBA_NW4ActorType@@@Z", bool_t, { this: Actor }, int32_t));
Actor.prototype.isType = procHacker.js("?isType@Actor@@QEBA_NW4ActorType@@@Z", bool_t, { this: Actor }, int32_t);

Actor.prototype.kill = procHacker.jsv("??_7Actor@@6B@", "?kill@Actor@@UEAAXXZ", void_t, { this: Actor });
Actor.prototype.die = procHacker.jsv("??_7Actor@@6B@", "?die@Actor@@UEAAXAEBVActorDamageSource@@@Z", void_t, { this: Actor }, ActorDamageSource);
Actor.prototype.isSneaking = function () {
    return this.getStatusFlag(1); // ActorFlags::Sneaking
};
Actor.prototype.isMoving = function () {
    return this.getStatusFlag(34); // ActorFlags::Moving
};
Actor.prototype.setSneaking = procHacker.js("?setSneaking@Actor@@UEAAX_N@Z", void_t, { this: Actor }, bool_t);
Actor.prototype.getHealth = function () {
    const inst = this.getAttributes().getMutableInstance(AttributeId.Health);
    return inst !== null ? Math.ceil(inst.currentValue) | 0 : 0;
};
Actor.prototype.getMaxHealth = function () {
    const inst = this.getAttributes().getMutableInstance(AttributeId.Health);
    return inst !== null ? Math.ceil(inst.maxValue) | 0 : 0;
};
const Actor$startRiding = procHacker.jsv("??_7Actor@@6B@", "?startRiding@Actor@@UEAA_NAEAV1@_N@Z", bool_t, { this: Actor }, Actor, bool_t);
Actor.prototype.startRiding = function (actor: Actor): boolean {
    return Actor$startRiding.call(this, actor, false);
};

const defaultSaveContext = new AllocatedPointer(8);
defaultSaveContext.setUint8(2, 0); // SaveContext::SaveUseCase::Clone = 2
const Actor$save = procHacker.js("?save@Actor@@QEBA_NAEAVCompoundTag@@@Z", bool_t, { this: Actor }, CompoundTag);
Actor.prototype.save = function (tag?: CompoundTag): any {
    if (tag != null) {
        return Actor$save.call(this, tag);
    } else {
        tag = CompoundTag.allocate();
        Actor$save.call(this, tag);
        const nbt = tag.value();
        tag.dispose();
        return nbt;
    }
};

const Actor$getTags = procHacker.js(
    "?getTags@Actor@@QEBA?BV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@std@@XZ",
    CxxVector$string,
    { this: Actor, structureReturn: true },
);
Actor.prototype.getTags = function () {
    const tags: CxxVector<CxxString> = Actor$getTags.call(this);
    const out = tags.toArray();
    tags.destruct();
    return out;
};

const VirtualCommandOrigin$VirtualCommandOrigin = procHacker.js(
    "??0VirtualCommandOrigin@@QEAA@AEBVCommandOrigin@@AEAVActor@@AEBVCommandPositionFloat@@H@Z",
    void_t,
    null,
    VirtualCommandOrigin,
    CommandOrigin,
    Actor,
    CommandPositionFloat,
    int32_t,
);
Actor.prototype.runCommand = function (
    command: string,
    mute: CommandResultType = true,
    permissionLevel: CommandPermissionLevel = CommandPermissionLevel.Operator,
): CommandResult<CommandResult.Any> {
    const actorPos = CommandUtils.getFeetPos(this);
    const cmdPos = CommandPositionFloat.create(actorPos.x, false, actorPos.y, false, actorPos.z, false, false);

    const serverOrigin = ServerCommandOrigin.constructWith("Server", this.getLevel() as ServerLevel, permissionLevel, this.getDimension());
    let origin: VirtualCommandOrigin;
    try {
        origin = VirtualCommandOrigin.constructWith(serverOrigin, this, cmdPos);
    } finally {
        serverOrigin.destruct();
    }

    try {
        return executeCommandWithOutput(command, origin, mute);
    } finally {
        origin.destruct();
    }
};

@nativeClass()
class DefaultDataLoaderHelper extends NativeClass {
    static get vftable(): VoidPointer {
        return proc["??_7DefaultDataLoadHelper@@6B@"];
    }
    @nativeField(VoidPointer)
    vftable: VoidPointer;

    [NativeType.ctor](): void {
        this.vftable = DefaultDataLoaderHelper.vftable;
    }

    static create(): DefaultDataLoaderHelper {
        const v = new DefaultDataLoaderHelper(true);
        v.vftable = DefaultDataLoaderHelper.vftable;
        return v;
    }
}
const Actor$readAdditionalSaveData = procHacker.jsv(
    "??_7Actor@@6B@",
    "?readAdditionalSaveData@Actor@@MEAAXAEBVCompoundTag@@AEAVDataLoadHelper@@@Z",
    void_t,
    { this: Actor },
    CompoundTag,
    DefaultDataLoaderHelper,
);
Actor.prototype.readAdditionalSaveData = function (tag: CompoundTag | NBT.Compound): void {
    if (tag instanceof Tag) {
        Actor$readAdditionalSaveData.call(this, tag, DefaultDataLoaderHelper.create());
    } else {
        tag = NBT.allocate(tag) as CompoundTag;
        Actor$readAdditionalSaveData.call(this, tag, DefaultDataLoaderHelper.create());
        tag.dispose();
    }
};

const Actor$load = procHacker.js("?load@Actor@@UEAA_NAEBVCompoundTag@@AEAVDataLoadHelper@@@Z", void_t, { this: Actor }, CompoundTag, DefaultDataLoaderHelper);
Actor.prototype.load = function (tag: CompoundTag | NBT.Compound): void {
    if (tag instanceof Tag) {
        Actor$load.call(this, tag, DefaultDataLoaderHelper.create());
    } else {
        tag = NBT.allocate(tag) as CompoundTag;
        Actor$load.call(this, tag, DefaultDataLoaderHelper.create());
        tag.dispose();
    }
};

// Actor::hurt returns a 16-byte ActorHurtResult through a hidden pointer; its first field is the
// result type, 0 meaning not hurt, which is what DamageCommand reports as a failure. HurtParameters
// (0x18 bytes): knockback at 0, ignition at 1, optional<Vec3> aim direction at 4 (engaged flag at
// 0x10), extra knockback power at 0x14.
const Actor$hurt = procHacker.js(
    "?hurt@Actor@@QEAA?AVActorHurtResult@@AEBVActorDamageSource@@MAEBUHurtParameters@@@Z",
    void_t,
    null,
    Actor,
    StaticPointer,
    ActorDamageSource,
    float32_t,
    StaticPointer,
);
(Actor.prototype as any).hurt_ = function (this: Actor, source: ActorDamageSource, damage: number, knock: boolean, ignite: boolean): boolean {
    const params = new AllocatedPointer(0x18);
    params.setBoolean(knock, 0);
    params.setBoolean(ignite, 1);
    params.setUint8(0, 0x10);
    params.setFloat32(0, 0x14);
    const result = new AllocatedPointer(0x10);
    Actor$hurt(this, result, source, damage, params);
    return result.getInt32(0) !== 0;
};

Actor.prototype.setStatusFlag = function (flag: number, value: boolean): void {
    if (flag < 0 || flag >= 131) return;
    const p = this as any as StaticPointer;
    const flagComp = p.getNullablePointer(0x158);
    if (flagComp === null) return;
    const byteOff = flag >>> 3;
    const bit = 1 << (flag & 7);
    const cur = flagComp.getUint8(byteOff);
    const next = value ? cur | bit : cur & ~bit;
    if (next !== cur) {
        flagComp.setUint8(next, byteOff);
        const dirtyComp = p.getNullablePointer(0x160);
        if (dirtyComp !== null) {
            dirtyComp.setUint8(dirtyComp.getUint8(byteOff) | bit, byteOff);
        }
    }
};
Actor.prototype.getStatusFlag = function (flag: number): boolean {
    if (flag < 0 || flag >= 131) return false;
    const flagComp = (this as any as StaticPointer).getNullablePointer(0x158);
    if (flagComp === null) return false;
    return (flagComp.getUint8(flag >>> 3) & (1 << (flag & 7))) !== 0;
};

Actor.prototype.getLevel = function () {
    return (this as any as StaticPointer).getPointerAs(Level, 0x200);
};

Actor.prototype.isAlive = procHacker.js("?isAlive@Actor@@UEBA_NXZ", bool_t, {
    this: Actor,
});
Actor.prototype.isInvisible = procHacker.js("?isInvisible@Actor@@UEBA_NXZ", bool_t, { this: Actor });
(Actor.prototype as any)._isRiding = function (): boolean {
    return enttActorComponent(this, 0x98e40c0e, 0x10) !== null; // PassengerComponent
};
(Actor.prototype as any)._isRidingOn = function (target: Actor): boolean {
    const pass = enttActorComponent(this, 0x98e40c0e, 0x10);
    if (pass === null) return false;
    return pass.getUint32(0) === (target as any as StaticPointer).getUint32(0x18);
};
(Actor.prototype as any)._isPassenger = function (passenger: Actor): boolean {
    return (passenger as any)._isRidingOn(this);
};
// The velocity is StateVectorComponent::mPosDelta (Vec3 at +0x18) of the built-in state vector
// component, whose pointer the actor keeps at +0x240.
Actor.prototype.setVelocity = function (dest: Vec3): void {
    const stateVector = (this as any as StaticPointer).getNullablePointer(0x248);
    if (stateVector === null) return;
    stateVector.setFloat32(dest.x, 0x18);
    stateVector.setFloat32(dest.y, 0x1c);
    stateVector.setFloat32(dest.z, 0x20);
};
Actor.prototype.isInWater = function (): boolean {
    return enttActorComponent(this, 0x1e60a6c3, 0) !== null || this.isSwimming();
};

namespace ActorEquipment {
    export function getArmorContainer(context: EntityContext): SimpleContainer {
        abstract();
    }
    export function getHandContainer(context: EntityContext): SimpleContainer {
        abstract();
    }
}
ActorEquipment.getArmorContainer = procHacker.js(
    "?getArmorContainer@ActorEquipment@@YAAEBVSimpleContainer@@AEBVEntityContext@@@Z",
    SimpleContainer,
    null,
    EntityContext,
);
ActorEquipment.getHandContainer = procHacker.js(
    "?getHandContainer@ActorEquipment@@YAAEAVSimpleContainer@@AEAVEntityContext@@@Z",
    SimpleContainer,
    null,
    EntityContext,
);
Actor.prototype.getArmorContainer = function () {
    return ActorEquipment.getArmorContainer(this.ctxbase);
};
Actor.prototype.getHandContainer = function () {
    return ActorEquipment.getHandContainer(this.ctxbase);
};

Actor.fromUniqueIdBin = function (bin, getRemovedActor = true) {
    return bedrockServer.level.fetchEntity(bin, getRemovedActor);
};

// The hurt time is the int DataItem ActorDataIDs::Hurt (11). DataItem virtual slot 2 returns the item
// type (2 = int) and an int keeps its value at +0xc; SynchedActorData marks changed items in a dirty
// bitset at +0x18.
const DataItem$getType = makefunc.js([0x10], uint8_t, { this: StaticPointer });
Actor.prototype.setHurtTime = function (time: number): void {
    const wrapper = this.getEntityData() as any as StaticPointer;
    const item = synchedDataGetItem(wrapper, 11);
    if (item === null || DataItem$getType.call(item) !== 2) return;
    if (item.getInt32(0xc) === (time | 0)) return;
    item.setInt32(time, 0xc);
    const data = wrapper.getPointer(0);
    data.setUint8(data.getUint8(0x18 + (11 >> 3)) | (1 << (11 & 7)), 0x18 + (11 >> 3));
};
Actor.prototype.addEffect = procHacker.js("?addEffect@Actor@@QEAAXAEBVMobEffectInstance@@@Z", void_t, { this: Actor }, MobEffectInstance);
Actor.prototype.removeEffect = procHacker.js("?removeEffect@Actor@@QEAAXH@Z", void_t, { this: Actor }, int32_t);
(Actor.prototype as any)._getEffect = procHacker.js("?getEffect@Actor@@QEBAPEBVMobEffectInstance@@AEBVMobEffect@@@Z", MobEffectInstance, { this: Actor }, MobEffect);
// The game has no separate hasEffect; its own callers test getEffect for null.
(Actor.prototype as any)._hasEffect = function (this: Actor, effect: MobEffect): boolean {
    return (this as any)._getEffect(effect) !== null;
};
Actor.prototype.removeAllEffects = procHacker.js("?removeAllEffects@Actor@@QEAAXXZ", void_t, { this: Actor });
Actor.prototype.setOnFire = function (seconds: number) {
    OnFireSystem.setOnFire(this, seconds);
};
Actor.prototype.setOnFireNoEffects = function (seconds: number) {
    OnFireSystem.setOnFireNoEffects(this, seconds);
};
Actor.prototype.getEquippedTotem = procHacker.js("?getEquippedTotem@Actor@@UEBAAEBVItemStack@@XZ", ItemStack, { this: Actor });
Actor.prototype.consumeTotem = procHacker.js("?consumeTotem@Actor@@UEAA_NXZ", bool_t, { this: Actor });
Actor.prototype.hasTotemEquipped = function () {
    return !this.getEquippedTotem().isNull();
};
(Actor.prototype as any).hasFamily_ = procHacker.js("?hasFamily@Actor@@QEBA_NAEBVHashedString@@@Z", bool_t, { this: Actor }, HashedString);
Actor.prototype.distanceTo = function (pos: Vec3): number {
    return this.getPosition().distance(pos);
};
Actor.prototype.getLastHurtByMob = function () {
    const id = (this as any as StaticPointer).getBin64(0x360);
    if (id === ActorUniqueID.INVALID_ID) return null;
    const e = bedrockServer.level.fetchEntity(id, false);
    return e instanceof Mob ? e : null;
};
Actor.prototype.getLastHurtCause = function () {
    return (this as any as StaticPointer).getInt32(0x378);
};
Actor.prototype.getLastHurtDamage = function () {
    return (this as any as StaticPointer).getFloat32(0x37c);
};
Actor.prototype.getLastHurtMob = function () {
    const id = (this as any as StaticPointer).getBin64(0x358);
    if (id === ActorUniqueID.INVALID_ID) return null;
    const e = bedrockServer.level.fetchEntity(id, false);
    return e instanceof Mob ? e : null;
};
Actor.prototype.wasLastHitByPlayer = function () {
    return (this as any as StaticPointer).getBin64(0x368) !== ActorUniqueID.INVALID_ID;
};
// The distance between StateVectorComponent::mPos (+0) and mPosPrev (+0xc) times 20 ticks per second.
// ActorUpdatePreviousPositionSystem copies mPos into mPosPrev at the end of every tick, so between
// ticks this is 0 for an actor that only the tick moved.
Actor.prototype.getSpeedInMetersPerSecond = function (): number {
    const stateVector = (this as any as StaticPointer).getNullablePointer(0x248);
    if (stateVector === null) return 0;
    const dx = stateVector.getFloat32(0x0) - stateVector.getFloat32(0xc);
    const dy = stateVector.getFloat32(0x4) - stateVector.getFloat32(0x10);
    const dz = stateVector.getFloat32(0x8) - stateVector.getFloat32(0x14);
    return Math.fround(Math.sqrt(dx * dx + dy * dy + dz * dz) * 20);
};
(Actor.prototype as any).fetchNearbyActorsSorted_ = procHacker.js(
    "?fetchNearbyActorsSorted@Actor@@QEAA?AV?$vector@UDistanceSortedActor@@V?$allocator@UDistanceSortedActor@@@std@@@std@@AEBVVec3@@W4ActorType@@@Z",
    CxxVector.make(DistanceSortedActor),
    { this: Actor, structureReturn: true },
    Vec3,
    int32_t,
);
const getActorGameType = procHacker.js("ActorGameTypeComponent::getGameType (EntityContext)", int32_t, null, EntityContext);
const getDefaultGameType = makefunc.js([0x468], int32_t, { this: Level });
function actorHasGameType(actor: Actor, type: GameType): boolean {
    const gameType = getActorGameType(actor.ctxbase);
    return gameType === type || (gameType === GameType.Default && getDefaultGameType.call(actor.getLevel()) === type);
}
Actor.prototype.isCreative = function () {
    return actorHasGameType(this, GameType.Creative);
};
Actor.prototype.isAdventure = function () {
    return this.isPlayer() && (this as unknown as Player).getGameType() === 2;
};
Actor.prototype.isSurvival = function () {
    return this.isPlayer() && (this as unknown as Player).getGameType() === 0;
};
Actor.prototype.isSpectator = function () {
    return actorHasGameType(this, GameType.Spectator);
};
Actor.prototype.remove = procHacker.jsv("??_7Actor@@6B@", "?remove@Actor@@UEAAXXZ", void_t, { this: Actor });
Actor.prototype.isAngry = function () {
    return this.getStatusFlag(25); // ActorFlags::Angry
};
Actor.prototype.getBlockTarget = function () {
    const pos = this.getPosition();
    return BlockPos.create(Math.floor(pos.x), Math.floor(pos.y), Math.floor(pos.z));
};
Actor.prototype.isAttackableGamemode = function () {
    return !this.isCreative() && !this.isSpectator();
};
Actor.prototype.isInvulnerableTo = procHacker.jsv(
    "??_7Actor@@6B@",
    "?isInvulnerableTo@Actor@@UEBA_NAEBVActorDamageSource@@@Z",
    bool_t,
    { this: Actor },
    ActorDamageSource,
);
// The last argument is the ShapeType the ray tests blocks with; the game's own line-of-sight checks
// pass ShapeType::Collision (1).
const Actor$canSeePos = procHacker.js("?canSee@Actor@@QEBA_NAEBVVec3@@W4ShapeType@@@Z", bool_t, null, Actor, Vec3, uint8_t);
Actor.prototype.canSee = function (target) {
    if (target instanceof Actor) {
        return Actor$canSeePos(this, target.getPosition(), 1);
    } else {
        return Actor$canSeePos(this, target, 1);
    }
};
const Actor$isValidTarget = procHacker.jsv("??_7ServerPlayer@@6B@", "?isValidTarget@ServerPlayer@@UEBA_NPEAVActor@@@Z", bool_t, { this: Actor }, Actor);
Actor.prototype.isValidTarget = function (source = null) {
    return Actor$isValidTarget.call(this, source);
};
// Actor::canAttack takes the target by reference and has no flag parameter, so `unknown` is ignored.
const Actor$canAttack = procHacker.js("?canAttack@Actor@@QEBA_NAEBV1@@Z", bool_t, { this: Actor }, Actor);
Actor.prototype.canAttack = function (target) {
    return target !== null && Actor$canAttack.call(this, target);
};
Actor.prototype.getLastDeathPos = procHacker.jsv("??_7Actor@@6B@", "?getLastDeathPos@Actor@@UEBA?AV?$optional@VBlockPos@@@std@@XZ", CxxOptional.make(BlockPos), {
    this: Actor,
    structureReturn: true,
});
Actor.prototype.getLastDeathDimension = procHacker.jsv(
    "??_7Actor@@6B@",
    "?getLastDeathDimension@Actor@@UEBA?AV?$optional@V?$AutomaticID@VDimension@@H@@@std@@XZ",
    CxxOptional.make(int32_t),
    { this: Actor, structureReturn: true },
);
(Actor.prototype as any)._getViewVector = procHacker.js("?getViewVector@Actor@@QEBA?AVVec3@@M@Z", Vec3, { this: Actor, structureReturn: true }, float32_t);
Actor.prototype.isImmobile = procHacker.jsv("??_7Actor@@6B@", "?isImmobile@Actor@@UEBA_NXZ", bool_t, { this: Actor });
Actor.prototype.isSwimming = function () {
    return this.getStatusFlag(57); // ActorFlags::Swimming
};
Actor.prototype.isInsidePortal = function () {
    const pos = this.getPosition();
    const b = this.getDimensionBlockSource().getBlock(BlockPos.create(Math.floor(pos.x), Math.floor(pos.y), Math.floor(pos.z)));
    return b.getName().includes("portal");
};
Actor.prototype.isInWorld = function () {
    if (!this.hasDimension()) return false;
    const active = this.getLevel().getRuntimeEntity(this.getRuntimeID(), false);
    return active !== null && active.equalsptr(this);
};
Actor.prototype.isInRain = function () {
    return this.getLevel().getLevelData().getRainLevel() > 0 && this.isInWorld();
};
Actor.prototype.isInThunderstorm = function () {
    return this.getLevel().getLevelData().getLightningLevel() > 0 && this.isInRain();
};
Actor.prototype.isInSnow = function () {
    return false;
};
Actor.prototype.isInScaffolding = function () {
    const pos = this.getPosition();
    const b = this.getDimensionBlockSource().getBlock(BlockPos.create(Math.floor(pos.x), Math.floor(pos.y), Math.floor(pos.z)));
    return b.getName() === "minecraft:scaffolding";
};
Actor.prototype.isInPrecipitation = function () {
    return this.isInRain() || this.isInSnow();
};
Actor.prototype.isInWaterOrRain = function () {
    return this.isInWater() || this.isInRain();
};
Actor.prototype.isInLove = function () {
    return (this as any as StaticPointer).getBin64(0x2c8) !== ActorUniqueID.INVALID_ID;
};

Actor.prototype.getLastHurtByPlayer = function () {
    const id = (this as any as StaticPointer).getBin64(0x368);
    if (id === ActorUniqueID.INVALID_ID) return null;
    const e = bedrockServer.level.fetchEntity(id, false);
    return e instanceof Player ? e : null;
};
Actor.prototype.getLastHurtByMobTime = function () {
    return (this as any as StaticPointer).getInt32(0x384);
};
Actor.prototype.getLastHurtByMobTimestamp = function () {
    return (this as any as StaticPointer).getInt32(0x388);
};
Actor.prototype.getLastHurtMobTimestamp = function () {
    return (this as any as StaticPointer).getInt32(0x380);
};
Actor.prototype.getLastHurtTimestamp = function () {
    return (this as any as StaticPointer).getUint64AsFloat(0x370);
};

Actor.prototype.isInLava = function () {
    const pos = this.getPosition();
    const b = this.getDimensionBlockSource().getBlock(BlockPos.create(Math.floor(pos.x), Math.floor(pos.y), Math.floor(pos.z)));
    const name = b.getName();
    return name === "minecraft:lava" || name === "minecraft:flowing_lava";
};
Actor.prototype.isInContactWithWater = function () {
    return this.isInWater();
};
Actor.prototype.isInClouds = function () {
    return this.getPosition().y >= 192;
};
Actor.prototype.isBaby = function () {
    return this.getStatusFlag(11); // ActorFlags::Baby
};
Actor.prototype.getEntityData = function () {
    return (this as any as StaticPointer).addAs(SynchedActorDataEntityWrapper, 0x150);
};
Actor.prototype.getOwner = procHacker.js("?getOwner@Actor@@QEBAPEAVMob@@XZ", Mob, { this: Actor });
Actor.prototype.setOwner = procHacker.js("?setOwner@Actor@@UEAAXUActorUniqueID@@@Z", void_t, { this: Actor }, ActorUniqueID);
Actor.prototype.getVariant = procHacker.js("?getVariant@Actor@@QEBAHXZ", int32_t, { this: Actor });
Actor.prototype.setVariant = function (variant: number): void {
    this.getEntityData().setInt(2, variant); // ActorDataIDs::Variant = 2
};
Actor.prototype.setTarget = procHacker.jsv("??_7Actor@@6B@", "?setTarget@Actor@@UEAAXPEAV1@@Z", void_t, { this: Actor }, Actor);
Actor.prototype.playAnimation = function (animation, options = {}) {
    const pk = AnimateEntityPacket.allocate();
    pk.animation = animation;
    pk.nextState = options.nextState ?? "default";
    pk.blendOutTime = options.blendOutTime ?? 0;
    pk.stopExpression = options.stopExpression ?? "query.any_animation_finished";
    pk.stopExpressionVersion = 1;
    pk.controller = options.controller ?? "__runtime_controller";
    pk.runtimeIds.push(this.getRuntimeID());
    const players = options.players ?? bedrockServer.serverInstance.getPlayers();
    for (const player of players) {
        player.sendNetworkPacket(pk);
    }
    pk.dispose();
};

// All 12 Actor components via binary-verified EnTT FNV-1a type hashes & element sizes. BDS 1.26.70.3 keeps the
// hashes of 1.26.66.1; the command block component grew from 0xc8 to 0xf0 bytes and the shooter from 0xe0 to 0xe8.
(Actor.prototype as any)._tryGetComponent = function (comp: string) {
    let p: StaticPointer | null = null;
    switch (comp) {
        case "minecraft:projectile":
            p = enttActorComponent(this, 0x94488499, 0x300);
            return p !== null ? p.as(ProjectileComponent) : null;
        case "minecraft:physics":
            p = enttActorComponent(this, 0x142cc0c1, 0);
            return p !== null ? p.as(PhysicsComponent) : null;
        case "minecraft:damage_sensor":
            p = enttActorComponent(this, 0xaf9a1d7d, 0x28);
            return p !== null ? p.as(DamageSensorComponent) : null;
        case "minecraft:command_block":
            p = enttActorComponent(this, 0x42d5de32, 0xf0);
            return p !== null ? p.as(CommandBlockComponent) : null;
        case "minecraft:nameable":
            p = enttActorComponent(this, 0x97d981a9, 0x02);
            return p !== null ? p.as(NameableComponent) : null;
        case "minecraft:navigation":
            p = enttActorComponent(this, 0xbb725ebe, 0x60);
            return p !== null ? p.as(NavigationComponent) : null;
        case "minecraft:npc":
            p = enttActorComponent(this, 0xc5b76c7f, 0x178);
            return p !== null ? p.as(NpcComponent) : null;
        case "minecraft:rideable":
            p = enttActorComponent(this, 0x80aae216, 0xa8);
            return p !== null ? p.as(RideableComponent) : null;
        case "minecraft:container":
            p = enttActorComponent(this, 0x1779e2c7, 0x200);
            return p !== null ? p.as(ContainerComponent) : null;
        case "minecraft:pushable":
            // PushableComponent was split in BDS 1.26
            return null;
        case "minecraft:shooter":
            p = enttActorComponent(this, 0x1792e3c2, 0xe8);
            return p !== null ? p.as(ShooterComponent) : null;
        case "minecraft:conditional_bandwidth_optimization":
            p = enttActorComponent(this, 0x62a584c8, 0xd0);
            return p !== null ? p.as(ConditionalBandwidthOptimizationComponent) : null;
        default:
            return null;
    }
};

PhysicsComponent.prototype.setHasCollision = function (actor: Actor, bool: boolean): void {
    actor.setStatusFlag(47, bool); // ActorFlags::HasCollision = 47
};
PhysicsComponent.prototype.setAffectedByGravity = function (actorData: ActorDataFlagComponent, actorDirtyData: ActorDataDirtyFlagsComponent, bool: boolean): void {
    const flagComp = actorData as any as StaticPointer;
    const dirtyComp = actorDirtyData as any as StaticPointer;
    const flag = 48; // ActorFlags::AffectedByGravity = 48
    const byteOff = flag >>> 3;
    const bit = 1 << (flag & 7);
    const cur = flagComp.getUint8(byteOff);
    const next = bool ? cur | bit : cur & ~bit;
    if (next !== cur) {
        flagComp.setUint8(next, byteOff);
        dirtyComp.setUint8(dirtyComp.getUint8(byteOff) | bit, byteOff);
    }
};

ProjectileComponent.prototype.shoot = procHacker.js("?shoot@ProjectileComponent@@QEAAXAEAVActor@@0@Z", void_t, { this: ProjectileComponent }, Actor, Actor);
ProjectileComponent.prototype.setOwnerId = function (uniqueId: ActorUniqueID): void {
    (this as any as StaticPointer).setBin(uniqueId, 0x08);
};

DamageSensorComponent.prototype.isFatal = function (): boolean {
    return (this as any as StaticPointer).getBoolean(0x04);
};

CommandBlockComponent.prototype.addAdditionalSaveData = function (_tag: CompoundTag): void {
    // non-exported helper in BDS 1.26
};
// The tick count is at +0xe8 and the ticking flag at +0xec (0xc0 and 0xc4 before BDS 1.26.70).
CommandBlockComponent.prototype.getTicking = function (): boolean {
    return (this as any as StaticPointer).getBoolean(0xec);
};
CommandBlockComponent.prototype.setTicking = function (ticking: boolean): void {
    (this as any as StaticPointer).setBoolean(ticking, 0xec);
};
CommandBlockComponent.prototype.resetCurrentTicking = function (): void {
    (this as any as StaticPointer).setInt32(0, 0xe8);
};

NameableComponent.prototype.nameEntity = function (actor: Actor, name: string): void {
    actor.setNameTag(name);
};
(NavigationComponent.prototype as any)._createPath = function (_component: NavigationComponent, _actor: Actor, _target: Actor | Vec3): Path {
    return null as any;
};
NavigationComponent.prototype.setPath = function (path: Path): void {
    (this as any as StaticPointer).setPointer(path, 0x50);
};
NavigationComponent.prototype.stop = function (_mob: Mob): void {
    (this as any as StaticPointer).setPointer(null, 0x50);
};
NavigationComponent.prototype.getMaxDistance = function (_actor: Actor): number {
    return 16;
};
NavigationComponent.prototype.isDone = function (): boolean {
    return (this as any as StaticPointer).getNullablePointer(0x50) === null;
};
NavigationComponent.prototype.getSpeed = function (): number {
    return (this as any as StaticPointer).getFloat32(0x10);
};
NavigationComponent.prototype.getAvoidSun = function (): boolean {
    return false;
};
NavigationComponent.prototype.getCanFloat = function (): boolean {
    return false;
};
NavigationComponent.prototype.getCanPathOverLava = function (): boolean {
    return false;
};
NavigationComponent.prototype.getLastStuckCheckPosition = function (): Vec3 {
    const p = this as any as StaticPointer;
    return Vec3.create(p.getFloat32(0x18), p.getFloat32(0x1c), p.getFloat32(0x20));
};
NavigationComponent.prototype.isStuck = function (ticks: number): boolean {
    const p = this as any as StaticPointer;
    return p.getInt32(0x00) - p.getInt32(0x08) >= ticks;
};
NavigationComponent.prototype.setCanFloat = function (_bool: boolean): void {
    // Not bound on BDS 1.26: the call has no effect.
};
NavigationComponent.prototype.setAvoidWater = function (_bool: boolean): void {
    // Not bound on BDS 1.26: the call has no effect.
};
NavigationComponent.prototype.setAvoidSun = function (_bool: boolean): void {
    // Not bound on BDS 1.26: the call has no effect.
};
NavigationComponent.prototype.setSpeed = function (speed: number): void {
    (this as any as StaticPointer).setFloat32(speed, 0x10);
};

RideableComponent.prototype.areSeatsFull = function (_actor: Actor): boolean {
    return false;
};
RideableComponent.prototype.canAddPassenger = function (_ride: Actor, _rider: Actor): boolean {
    return false;
};
RideableComponent.prototype.pullInEntity = function (_ride: Actor, _rider: Actor): boolean {
    return false;
};

// ContainerComponent::addItem(ItemStack& item, int face, int itemCount) moves up to itemCount items of `item` into the
// first slot that takes any (an empty slot or a stack of the same item) and removes them from `item`; 1.26 ignores face.
const ContainerComponent$addItem$ItemStack$count = procHacker.js(
    "?addItem@ContainerComponent@@QEAA_NAEAVItemStack@@HH@Z",
    bool_t,
    null,
    ContainerComponent,
    ItemStack,
    int32_t,
    int32_t,
);
// called as this._addItem(item, count, data) by ContainerComponent.addItem
(ContainerComponent.prototype as any)._addItem = function (this: ContainerComponent, item: ItemStack | ItemActor, count?: number, data: number = 0): boolean {
    if (item instanceof ItemActor) {
        return this.addAs(Container, 0x10).addItemToFirstEmptySlot(item.itemStack);
    } else if (count !== undefined) {
        return ContainerComponent$addItem$ItemStack$count(this, item, data, count);
    } else {
        return this.addAs(Container, 0x10).addItemToFirstEmptySlot(item);
    }
};
ContainerComponent.prototype.getEmptySlotsCount = function (): number {
    const slots = this.getSlots();
    let empty = 0;
    for (const s of slots) {
        if (s.isNull()) empty++;
    }
    slots.destruct();
    return empty;
};
ContainerComponent.prototype.getSlots = function () {
    return (this as any as StaticPointer).addAs(Container, 0x10).getSlots();
};
(PushableComponent.prototype as any)._push = function (_entity: Actor, _entityOrVec: Actor | Vec3, _bool: bool_t) {
    // Not bound on BDS 1.26: the call has no effect.
};
ShooterComponent.prototype.shootProjectile = procHacker.js(
    "?_shootProjectile@ShooterComponent@@AEAAXAEAVActor@@AEBUActorDefinitionIdentifier@@H@Z",
    void_t,
    { this: ShooterComponent },
    Actor,
    ActorDefinitionIdentifier,
    int32_t,
);

Mob.prototype.getArmorValue = procHacker.jsv("??_7Mob@@6B@", "?getArmorValue@Mob@@UEBAHXZ", int32_t, { this: Actor });
const Mob$knockback126 = procHacker.jsv(
    "??_7Mob@@6B@",
    "?knockback@Mob@@UEAAXPEAVActor@@MMMAEBUKnockbackParameters@@@Z",
    void_t,
    { this: Mob },
    Actor,
    float32_t,
    float32_t,
    float32_t,
    KnockbackParameters,
);
Mob.prototype.knockback = function (
    source: Actor | null,
    damage: number,
    xd: number,
    zd: number,
    horizontalPower: number,
    verticalPower: number,
    heightCap: number,
): void {
    const params = KnockbackParameters.fromPowers(horizontalPower, verticalPower, heightCap);
    Mob$knockback126.call(this, source, damage, xd, zd, params);
};
Mob.prototype.getSpeed = procHacker.js("?getSpeed@Mob@@UEBAMXZ", float32_t, {
    this: Mob,
});
Mob.prototype.setSpeed = procHacker.js("?setSpeed@Mob@@UEAAXM@Z", void_t, { this: Mob }, float32_t);
Mob.prototype.isSprinting = function () {
    return this.getStatusFlag(3); // ActorFlags::Sprinting
};
Mob.prototype.sendArmorSlot = function (_slot: number): void {
    if (this instanceof ServerPlayer) this.sendArmor(0b1111);
};
Mob.prototype.setSprinting = procHacker.js("?setSprinting@Mob@@UEAAX_N@Z", void_t, { this: Mob }, bool_t);
Mob.prototype.isAlive = procHacker.js("?isAlive@Mob@@UEBA_NXZ", bool_t, {
    this: Mob,
});
(Mob.prototype as any)._sendInventory = procHacker.js("?sendInventory@Mob@@UEAAX_N@Z", void_t, { this: Mob }, bool_t);
const Mob$hurtEffects = procHacker.jsv(
    "??_7Mob@@6B@",
    "?hurtEffects@Mob@@UEAAXAEBVActorDamageSource@@MAEBUHurtEffectsSettings@@@Z",
    void_t,
    { this: Mob },
    ActorDamageSource,
    float32_t,
    StaticPointer,
);
(Mob.prototype as any).hurtEffects_ = function (this: Mob, source: ActorDamageSource, damage: number, knock: boolean, ignite: boolean): boolean {
    // HurtEffectsSettings: knockback at 0, ignition at 1, receive-damage at 2, then an empty
    // optional aim direction and the extra knockback power, 0x18 bytes in all.
    const settings = new AllocatedPointer(0x18);
    settings.fill(0, 0x18);
    settings.setBoolean(knock, 0);
    settings.setBoolean(ignite, 1);
    settings.setBoolean(true, 2);
    Mob$hurtEffects.call(this, source, damage, settings);
    return true;
};
Mob.prototype.getArmorCoverPercentage = function () {
    const armors = this.getArmorContainer();
    let count = 0;
    for (let i = 0; i < 4; i++) {
        if (!armors.getItem(i).isNull()) count++;
    }
    return count / 4;
};
Mob.prototype.getToughnessValue = function () {
    let toughness = 0;
    const armors = this.getArmorContainer();
    const slots = armors.getSlots();
    for (const stack of slots) {
        const item = stack.getItem();
        if (item === null) continue;
        toughness += item.getToughnessValue();
    }
    slots.destruct();
    return toughness;
};
Mob.prototype.isBlocking = procHacker.jsv("??_7Mob@@6B@", "?isBlocking@Mob@@UEBA_NXZ", bool_t, { this: Mob });
Mob.prototype.shouldDropDeathLoot = procHacker.jsv("??_7Mob@@6B@", "?shouldDropDeathLoot@Mob@@UEBA_NXZ", bool_t, { this: Mob });

OwnerStorageEntity.prototype._getStackRef = function () {
    return (this as any as StaticPointer).as(EntityContext);
};
Actor.tryGetFromEntity = function (entity: EntityContext, _getRemoved?: boolean): Actor | null {
    const ctx = entity as any as StaticPointer;
    const comp = enttTryGetComponent(ctx.getNullablePointer(0x08), ctx.getUint32(0x10), 0x85b93800, 0x08); // ActorOwnerComponent
    if (comp === null) return null;
    const ptr = comp.getNullablePointer(0);
    return ptr !== null ? Actor.from(ptr) : null;
};

// getFloat and setFloat take Float items only. getInt and setInt take the integer items whose values fit an int32:
// Byte (int8), Short (int16) and Int (int32); setInt stores the value truncated to the item's width. For other
// item types, and for ids the actor does not have, the getters return 0 and the setters change nothing.
SynchedActorDataEntityWrapper.prototype.getFloat = function (id: number): number {
    const item = synchedDataGetItem(this as any as StaticPointer, id, DataItemType.Float);
    return item !== null ? item.getFloat32(0xc) : 0;
};
SynchedActorDataEntityWrapper.prototype.setFloat = function (id: number, value: number): void {
    const item = synchedDataGetItem(this as any as StaticPointer, id, DataItemType.Float);
    if (item === null || item.getFloat32(0xc) === Math.fround(value)) return;
    item.setFloat32(value, 0xc);
    synchedDataMarkDirty(this as any as StaticPointer, item);
};
SynchedActorDataEntityWrapper.prototype.getInt = function (id: number): number {
    const item = synchedDataGetItem(this as any as StaticPointer, id);
    if (item === null) return 0;
    switch (item.getUint8(8)) {
        case DataItemType.Byte:
            return item.getInt8(0xc);
        case DataItemType.Short:
            return item.getInt16(0xc);
        case DataItemType.Int:
            return item.getInt32(0xc);
        default:
            return 0;
    }
};
SynchedActorDataEntityWrapper.prototype.setInt = function (id: number, value: number): void {
    const item = synchedDataGetItem(this as any as StaticPointer, id);
    if (item === null) return;
    const type = item.getUint8(8);
    if (type === DataItemType.Byte) {
        const byte = (value << 24) >> 24;
        if (item.getInt8(0xc) === byte) return;
        item.setInt8(byte, 0xc);
    } else if (type === DataItemType.Short) {
        const short = (value << 16) >> 16;
        if (item.getInt16(0xc) === short) return;
        item.setInt16(short, 0xc);
    } else if (type === DataItemType.Int) {
        const int = value | 0;
        if (item.getInt32(0xc) === int) return;
        item.setInt32(int, 0xc);
    } else {
        return;
    }
    synchedDataMarkDirty(this as any as StaticPointer, item);
};

WeakEntityRef.prototype.tryUnwrap = function <T extends typeof Actor>(clazz: T, getRemoved: boolean = false): InstanceType<T> | null {
    const p = this as any as StaticPointer;
    const reg = p.getNullablePointer(0x00);
    const ref = p.getNullablePointer(0x08);
    if (reg === null || ref === null) return null;
    if (ref.getUint32(0x08) === 0) return null; // expired weak_ptr
    const entId = p.getUint32(0x10);
    const ctx = new AllocatedPointer(0x18);
    ctx.setPointer(reg, 0x00);
    ctx.setPointer(reg.add(0x30), 0x08); // EntityRegistry::mRegistry (entt::basic_registry) at +0x30
    ctx.setUint32(entId, 0x10);
    return clazz.tryGetFromEntity(ctx.as(EntityContext), getRemoved) as any;
};
WeakEntityRef.prototype.tryUnwrapPlayer = function (getRemoved = false) {
    return this.tryUnwrap(Player, getRemoved);
};
WeakEntityRef.prototype.tryUnwrapActor = function (getRemoved = false) {
    return this.tryUnwrap(Actor, getRemoved);
};

// ActorDefinitionIdentifier(ActorType, std::string initEvent): the init event is passed by value and the constructor moves from it.
const ActorDefinitionIdentifier$ActorDefinitionIdentifier$ActorType = procHacker.js(
    "??0ActorDefinitionIdentifier@@QEAA@W4ActorType@@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    void_t,
    null,
    ActorDefinitionIdentifier,
    int32_t,
    CxxStringWrapper,
);
const ActorDefinitionIdentifier$ActorDefinitionIdentifier$CxxString = procHacker.js(
    "??0ActorDefinitionIdentifier@@QEAA@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    void_t,
    null,
    ActorDefinitionIdentifier,
    CxxString,
);
ActorDefinitionIdentifier.constructWith = function (type: string | number): ActorDefinitionIdentifier {
    const identifier = new ActorDefinitionIdentifier(true);
    if (typeof type === "number") {
        ActorDefinitionIdentifier$ActorDefinitionIdentifier$ActorType(identifier, type, CxxStringWrapper.constructWith(""));
    } else {
        ActorDefinitionIdentifier$ActorDefinitionIdentifier$CxxString(identifier, type);
    }
    return identifier;
};

// ActorDamageSource(ActorDamageCause, std::string deathMessageOverride): the string is passed by value; the constructor copies it to +0x10 and destroys the parameter.
const ActorDamageSource$ActorDamageSource = procHacker.js(
    "??0ActorDamageSource@@QEAA@W4ActorDamageCause@Legacy@SharedTypes@@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    void_t,
    null,
    ActorDamageSource,
    int32_t,
    CxxStringWrapper,
);
ActorDamageSource.create = function (cause): ActorDamageSource {
    const source = new ActorDamageSource(true);
    ActorDamageSource$ActorDamageSource(source, cause, CxxStringWrapper.constructWith(""));
    return source;
};

ActorDamageSource.setResolver(ptr => {
    if (ptr === null) return null;
    const vftable = ptr.getPointer();
    if (vftable.equalsptr(proc["??_7ActorDamageByActorSource@@6B@"])) {
        return ptr.as(ActorDamageByActorSource);
    }
    if (vftable.equalsptr(proc["??_7ActorDamageByChildActorSource@@6B@"])) {
        return ptr.as(ActorDamageByChildActorSource);
    }
    if (vftable.equalsptr(proc["??_7ActorDamageByBlockSource@@6B@"])) {
        return ptr.as(ActorDamageByBlockSource);
    }
    return ptr.as(ActorDamageSource);
});

// Slot 17 of the damage source vtable. The base class shares one function between this slot
// and getEntityUniqueID (slot 12), so the slot cannot be found by scanning for the function.
ActorDamageSource.prototype.getDamagingEntityUniqueID = makefunc.js([17 * 8], ActorUniqueID, { this: ActorDamageSource, structureReturn: true });
ActorDamageSource.prototype.setCause = function (cause: ActorDamageCause): void {
    (this as any as StaticPointer).setInt32(cause, 0x08);
};

ActorDamageByActorSource.prototype[NativeType.dtor] = vectorDeletingDestructor;
const ActorDamageByActorSource$ActorDamageByActorSource = procHacker.js(
    "??0ActorDamageByActorSource@@QEAA@AEBVActor@@W4ActorDamageCause@@@Z",
    void_t,
    null,
    ActorDamageByActorSource,
    Actor,
    int32_t,
);
ActorDamageByActorSource.constructWith = function (damagingEntity, cause: ActorDamageCause = ActorDamageCause.EntityAttack): ActorDamageByActorSource {
    const source = new ActorDamageByActorSource(true);
    ActorDamageByActorSource$ActorDamageByActorSource(source, damagingEntity as Actor, cause);
    return source;
};

ActorDamageByChildActorSource.prototype[NativeType.dtor] = vectorDeletingDestructor;
const ActorDamageByChildActorSource$ActorDamageByChildActorSource = procHacker.js(
    "??0ActorDamageByChildActorSource@@QEAA@AEBVActor@@0W4ActorDamageCause@@@Z",
    ActorDamageByChildActorSource,
    null,
    ActorDamageByChildActorSource,
    Actor,
    Actor,
    int32_t,
);
ActorDamageByChildActorSource.constructWith = function (
    childEntity,
    damagingEntity?: Actor | ActorDamageCause,
    cause: ActorDamageCause = ActorDamageCause.Projectile,
): ActorDamageByChildActorSource {
    const source = new ActorDamageByChildActorSource(true);
    ActorDamageByChildActorSource$ActorDamageByChildActorSource(source, childEntity as Actor, damagingEntity as Actor, cause);
    return source;
};

ItemActor.abstract({
    itemStack: [ItemStack, 0x3e8], // ItemActor::mItem; 0x3d0 before BDS 1.26.70, where the Actor base grew by 0x18
});

ServerPlayer.prototype.setAttribute = function (id: AttributeId, value: number): AttributeInstance | null {
    const attr = Actor.prototype.setAttribute.call(this, id, value);
    if (attr === null) return null;
    const packet = UpdateAttributesPacket.allocate();
    packet.actorId = this.getRuntimeID();
    const data = AttributeData.construct();
    const attrKey = AttributeId[id] as keyof typeof AttributeId;
    data.name.set(AttributeName[attrKey]);
    data.current = value;
    data.min = attr.minValue;
    data.max = attr.maxValue;
    data.default = attr.defaultValue;
    packet.attributes.push(data);
    data.destruct();
    this.sendNetworkPacket(packet);
    packet.dispose();
    return attr;
};

function _removeActor(actorptr: VoidPointer): void {
    const addrbin = actorptr.getAddressBin();
    const actor = actorMaps.get(addrbin);
    if (actor != null) {
        actorMaps.delete(addrbin);
        decay(actor);
    }
}

const Actor$tryGetFromEntity_by_EntityContext = procHacker.js("?tryGetFromEntity@Player@@SAPEAV1@AEAVEntityContext@@_N@Z", Player, null, VoidPointer, bool_t);
const Level$levelCleanupQueueEntityRemoval = procHacker.hooking(
    "?levelCleanupQueueEntityRemoval@Level@@UEAAXV?$OwnerPtr@VEntityContext@@@@@Z",
    void_t,
    null,
    Level,
    StaticPointer,
)((level, OwnerPtr$EntityContext) => {
    const actor = Actor$tryGetFromEntity_by_EntityContext(OwnerPtr$EntityContext, true);
    Level$levelCleanupQueueEntityRemoval(level, OwnerPtr$EntityContext);
    if (actor !== null) _removeActor(actor);
});

asmcode.removeActor = makefunc.np(_removeActor, void_t, null, VoidPointer);
procHacker.hookingRawWithCallOriginal("??1Actor@@UEAA@XZ", asmcode.actorDestructorHook, [Register.rcx], []);

// player.ts
Player.abstract({
    enderChestContainer: [EnderChestContainer.ref(), 0x850], // Player::mEnderChestInventory (0x838 before BDS 1.26.70)
    playerUIContainer: [PlayerUIContainer, 0x8f8], // Player::mPlayerUIContainer (0x8e0 before BDS 1.26.70)
    deviceId: [CxxString, 0xcc8], // Player::mDeviceId (0xcb0 before BDS 1.26.70)
});
(Player.prototype as any)._setName = function (name: string): void {
    (this as any as StaticPointer).setCxxString(name, 0xc00); // Player::mName
    this.setNameTag(name);
};
Player.prototype.setName = function (name: string): void {
    (this as any)._setName(name);
    this.updatePlayerList();
};
Player.prototype.updatePlayerList = function () {
    // PlayerListPacket::mEntries uses std::variant<RemoveEntry, AddEntry> in 1.26;
    // sync via SetActorData / name tag update safely
};

Player.prototype.getGameMode = function () {
    return (this as any as StaticPointer).getPointerAs(GameMode, 0xae0); // Player::mGameMode
};
Player.prototype.getGameType = function () {
    if (this.isCreative()) return 1;
    if (this.isSpectator()) return 6;
    const ab = this.getAbilities();
    if (!ab.getBool(AbilitiesIndex.Build) && !ab.getBool(AbilitiesIndex.Mine)) return 2;
    return 0;
};
Player.prototype.getInventory = Player.prototype.getSupplies = function () {
    return (this as any as StaticPointer).getPointerAs(PlayerInventory, 0x5f8); // Player::mInventory (verified in Player::getCarriedItem 0x1157ea0)
};
Player.prototype.getCommandPermissionLevel = procHacker.js("?getCommandPermissionLevel@Player@@UEBA?AW4CommandPermissionLevel@@XZ", int32_t, { this: Actor });
Player.prototype.getPermissionLevel = function () {
    return this.getAbilities().getPlayerPermissions();
};
Player.prototype.getSkin = function () {
    // Player::mSkin (+0xad8) is a unique_ptr<SerializedSkinRef>, and the ref starts with the shared_ptr to the
    // SerializedSkinImpl (PlayerListEntry::PlayerListEntry(Player const&) copies [[player+0xad8]] and its control block).
    return (this as any as StaticPointer).getPointer(0xaf0).getPointerAs(SerializedSkin, 0);
};
Player.prototype.startCooldown = function (_item: Item): void {
    // inlined in BDS 1.26
};
Player.prototype.getItemCooldownLeft = procHacker.js("?getItemCooldownLeft@Player@@QEBAHAEBVHashedString@@@Z", int32_t, { this: Player }, HashedString);
Player.prototype.setGameType = procHacker.js("?setPlayerGameType@ServerPlayer@@UEAAXW4GameType@@@Z", void_t, { this: Player }, int32_t);
Player.prototype.setPermissions = function (perm: CommandPermissionLevel): void {
    this.getAbilities().setCommandPermissions(perm);
    this.syncAbilities();
};
Player.prototype.setSleeping = procHacker.js("?setSleeping@Player@@UEAAX_N@Z", void_t, { this: Player }, bool_t);
Player.prototype.isSleeping = procHacker.js("?isSleeping@Player@@UEBA_NXZ", bool_t, { this: Player });
Player.prototype.isJumping = function () {
    return this.getStatusFlag(46);
};

Player.prototype.syncAbilities = function () {
    bedrockServer.level.sendAllPlayerAbilities(this);
};

Player.prototype.clearRespawnPosition = function () {
    const p = this as any as StaticPointer;
    p.setInt32(0, 0xb20);
    p.setInt32(-2147483648, 0xb24);
    p.setInt32(0, 0xb28);
    p.setInt32(0, 0xb2c);
    p.setInt32(-2147483648, 0xb30);
    p.setInt32(0, 0xb34);
};
Player.prototype.hasRespawnPosition = function () {
    return (this as any as StaticPointer).getInt32(0xb30) !== -2147483648;
};
Player.prototype.setRespawnPosition = procHacker.js(
    "?setRespawnPosition@Player@@QEAAXAEBVBlockPos@@V?$AutomaticID@VDimension@@H@@@Z",
    void_t,
    { this: Player },
    BlockPos,
    int32_t,
);
Player.prototype.setBedRespawnPosition = function (pos: BlockPos): void {
    this.setRespawnPosition(pos, DimensionId.Overworld);
};
Player.prototype.getSpawnDimension = function () {
    return (this as any as StaticPointer).getInt32(0xb38); // Player::mPlayerRespawnPoint.mDimension
};
Player.prototype.getSpawnPosition = function () {
    return (this as any as StaticPointer).addAs(BlockPos, 0xb2c); // Player::mPlayerRespawnPoint.mPlayerPosition
};
Player.prototype.getCarriedItem = procHacker.js("?getCarriedItem@Player@@UEBAAEBVItemStack@@XZ", ItemStack, { this: Player });
Player.prototype.setOffhandSlot = procHacker.js("?setOffhandSlot@Player@@UEAAXAEBVItemStack@@@Z", void_t, { this: Player }, ItemStack);
Player.prototype.addItem = procHacker.js("?add@Player@@UEAA_NAEAVItemStack@@@Z", bool_t, { this: Player }, ItemStack);
Player.prototype.getEquippedTotem = procHacker.js("?getEquippedTotem@Player@@UEBAAEBVItemStack@@XZ", ItemStack, { this: Player });
Player.prototype.consumeTotem = procHacker.js("?consumeTotem@Player@@UEAA_NXZ", bool_t, { this: Player });
Player.prototype.setSpeed = procHacker.js("?setSpeed@Player@@UEAAXM@Z", void_t, { this: Player }, float32_t);
(Player.prototype as any)._sendInventory = procHacker.js("?sendInventory@Player@@UEAAX_N@Z", void_t, { this: Player }, bool_t);

@nativeClass(0x250)
class UserEntityIdentifierComponent extends NativeClass {
    @nativeField(NetworkIdentifier, 0x00)
    networkIdentifier: NetworkIdentifier;
    @nativeField(mce.UUID, 0xb8) // UserEntityIdentifierComponent::mClientUUID
    uuid: mce.UUID;
    @nativeField(Certificate, 0xd0) // PlayerAuthenticationInfo (inline 0x180 bytes at +0xd0)
    certificate: Certificate;
}

EntityContext.prototype.isValid = function () {
    const p = this as any as StaticPointer;
    return p.getNullablePointer(0x08) !== null && p.getUint32(0x10) !== 0xffffffff;
};
EntityContext.prototype._enttRegistry = function () {
    return (this as any as StaticPointer).getPointer(0x08);
};
EntityContext.prototype._getEntityId = function () {
    return (this as any as StaticPointer).add(0x10);
};

function TryGetUserEntityIdComponent(actor: Actor): UserEntityIdentifierComponent {
    return enttActorComponent(actor, 0x0b845379, 0x250)!.as(UserEntityIdentifierComponent);
}

Player.prototype.getCertificate = function () {
    return TryGetUserEntityIdComponent(this).certificate;
};
Player.prototype.getDestroySpeed = function (block: Block): number {
    return this.getCarriedItem().getDestroySpeed(block);
};
Player.prototype.canDestroy = function (block: Block): boolean {
    return this.getCarriedItem().canDestroySpecial(block);
};
Player.prototype.addExperience = procHacker.js("?addExperience@Player@@UEAAXH@Z", void_t, { this: Player }, int32_t);
Player.prototype.addExperienceLevels = procHacker.js("?addLevels@Player@@UEAAXH@Z", void_t, { this: Player }, int32_t);
Player.prototype.resetExperienceLevels = procHacker.js("?resetPlayerLevel@Player@@QEAAXXZ", void_t, { this: Player });
Player.prototype.getXpNeededForNextLevel = function (): number {
    const lv = this.getExperienceLevel() | 0;
    if (lv >= 30) return 112 + (lv - 30) * 9;
    if (lv >= 15) return 37 + (lv - 15) * 5;
    return 7 + lv * 2;
};
Player.prototype.setCursorSelectedItem = function (item: ItemStack): void {
    this.setPlayerUIItem(PlayerUISlot.CursorSelected, item);
};
Player.prototype.getCursorSelectedItem = function (): ItemStack {
    return this.getPlayerUIItem(PlayerUISlot.CursorSelected);
};
Player.prototype.getPlayerUIItem = function (slot: PlayerUISlot): ItemStack {
    return this.playerUIContainer.getItem(slot);
};
const SimpleContainer$setItem = procHacker.jsv(
    "??_7SimpleContainer@@6B@",
    "?setItem@SimpleContainer@@UEAAXHAEBVItemStack@@@Z",
    void_t,
    { this: Container },
    int32_t,
    ItemStack,
);
Player.prototype.setPlayerUIItem = function (slot: PlayerUISlot, item: ItemStack): void {
    SimpleContainer$setItem.call(this.playerUIContainer, slot, item);
};
Player.prototype.getPlatform = function () {
    return (this as any as StaticPointer).getInt32(0x4cc); // Player::mBuildPlatform
};
Player.prototype.getXuid = procHacker.js("?getXuid@Player@@UEBA?AV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@XZ", CxxString, {
    this: Player,
    structureReturn: true,
});
Player.prototype.getUuid = function () {
    return TryGetUserEntityIdComponent(this).uuid;
};
Player.prototype.forceAllowEating = function () {
    return this.isCreative() || this.getLevel().getDifficulty() === 0;
};
Player.prototype.getSpeed = procHacker.js("?getSpeed@Player@@UEBAMXZ", float32_t, { this: Player });
Player.prototype.hasOpenContainer = function () {
    return (this as any as StaticPointer).getNullablePointer(0x5e0) !== null; // Player::mContainerManager
};
Player.prototype.isHungry = function () {
    const inst = this.getAttributes().getMutableInstance(AttributeId.PlayerHunger);
    return inst !== null && inst.currentValue < inst.maxValue;
};
Player.prototype.isHurt = function () {
    const hp = this.getHealth();
    return hp > 0 && hp < this.getMaxHealth();
};
Player.prototype.isSpawned = function () {
    return (this as any as StaticPointer).getBoolean(0x749); // Player::mIsInitialSpawnDone
};
Player.prototype.isLoading = procHacker.jsv("??_7ServerPlayer@@6B@", "?isLoading@ServerPlayer@@UEBA_NXZ", bool_t, { this: Player });
Player.prototype.isPlayerInitialized = procHacker.jsv("??_7ServerPlayer@@6B@", "?isPlayerInitialized@ServerPlayer@@UEBA_NXZ", bool_t, { this: Player });
Player.prototype.getDestroyProgress = procHacker.js("?getDestroyProgress@Player@@QEBAMAEBVBlock@@@Z", float32_t, { this: Player }, Block);
Player.prototype.respawn = procHacker.js("?respawn@Player@@UEAAXXZ", void_t, {
    this: Player,
});
Player.prototype.setRespawnReady = function (pos: Vec3): void {
    const p = this as any as StaticPointer;
    p.setFloat32(pos.x, 0x710);
    p.setFloat32(pos.y, 0x714);
    p.setFloat32(pos.z, 0x718);
    p.setBoolean(true, 0x740);
};
Player.prototype.setSpawnBlockRespawnPosition = function (pos: BlockPos, dim: DimensionId): void {
    this.setRespawnPosition(pos, dim);
};
Player.prototype.setSelectedSlot = procHacker.js("?setSelectedSlot@Player@@QEAAAEBVItemStack@@H@Z", ItemStack, { this: Player }, int32_t);
Player.prototype.getDirection = function () {
    return Math.floor((this.getRotation().y * 4) / 360 + 0.5) & 3;
};
Player.prototype.isFlying = function () {
    return this.getAbilities().isFlying();
};
Player.prototype.isHiddenFrom = function (_mob: Mob): boolean {
    return this.isCreative() || this.isSpectator();
};
Player.prototype.isInRaid = function (): boolean {
    return false;
};
Player.prototype.isUsingItem = function (): boolean {
    return !(this as any as StaticPointer).addAs(ItemStack, 0x768).isNull();
};
Player.prototype.getAbilities = procHacker.js("?getAbilities@Player@@QEAAAEAVLayeredAbilities@@XZ", LayeredAbilities, { this: Player });
Player.prototype.getSelectedItem = function () {
    return this.getSupplies().getSelectedItem();
};
Player.prototype.getName = function () {
    return (this as any as StaticPointer).getCxxString(0xc00); // Player::mName
};

const Player$tryGetFromEntity = procHacker.js("?tryGetFromEntity@Player@@SAPEAV1@AEAVEntityContext@@_N@Z", Player, null, EntityContext, bool_t);
Player.tryGetFromEntity = function (entity: EntityContext, getRemoved = false): Player | null {
    return Player$tryGetFromEntity(entity, getRemoved);
};

ServerPlayer.prototype.nextContainerCounter = function () {
    const p = this as any as StaticPointer;
    let c = p.getUint8(0xe18);
    c = (c % 100) + 1;
    p.setUint8(c, 0xe18);
    return c;
};
ServerPlayer.prototype.openInventory = procHacker.js("?openInventory@ServerPlayer@@UEAAXXZ", void_t, { this: ServerPlayer });
ServerPlayer.prototype.resendAllChunks = function () {
    // inlined in BDS 1.26
};
ServerPlayer.prototype.sendNetworkPacket = procHacker.js("?sendNetworkPacket@ServerPlayer@@UEBAXAEAVPacket@@@Z", void_t, { this: ServerPlayer }, Packet);
ServerPlayer.prototype.getNetworkIdentifier = function () {
    return TryGetUserEntityIdComponent(this).networkIdentifier;
};
ServerPlayer.prototype.setArmor = procHacker.js("?setArmor@ServerPlayer@@UEAAXW4ArmorSlot@@AEBVItemStack@@@Z", void_t, { this: ServerPlayer }, uint32_t, ItemStack);
const ServerPlayer$sendArmor = procHacker.js("?sendArmor@ServerPlayer@@UEAAXV?$bitset@$04@std@@@Z", void_t, { this: ServerPlayer }, int32_t);
ServerPlayer.prototype.sendArmor = function (value: number = 0b1111): void {
    ServerPlayer$sendArmor.call(this, value);
};
ServerPlayer.prototype.getInputMode = function () {
    // PlayerInputModeComponent contains the 32-bit input mode followed by the 32-bit play mode.
    const component = enttActorComponent(this, 0xbd68c2e2, 8);
    return component === null ? InputMode.Undefined : component.getInt32();
};
ServerPlayer.prototype.setOffhandSlot = procHacker.js("?setOffhandSlot@ServerPlayer@@UEAAXAEBVItemStack@@@Z", void_t, { this: ServerPlayer }, ItemStack);
(ServerPlayer.prototype as any)._sendInventory = procHacker.js("?sendInventory@ServerPlayer@@UEAAX_N@Z", void_t, { this: ServerPlayer }, bool_t);
const ServerNetworkHandlerNonOwnerPointer = Bedrock.NonOwnerPointer.make(ServerNetworkHandler);
SimulatedPlayer.abstract({});
const SimulatedPlayer$create = procHacker.js(
    "?create@SimulatedPlayer@@SAPEAV1@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEBVVec3@@UDimensionType@@V?$not_null@V?$NonOwnerPointer@VServerNetworkHandler@@@Bedrock@@@gsl@@0V?$optional@UActorUniqueID@@@3@@Z",
    SimulatedPlayer,
    null,
    CxxString,
    Vec3,
    int32_t,
    ServerNetworkHandlerNonOwnerPointer,
    CxxString,
    CxxOptionalToUndefUnion.make(ActorUniqueID),
);

const shHandler = ServerNetworkHandlerNonOwnerPointer.construct();

SimulatedPlayer.create = function (name: string, blockPos: VectorXYZ, dimensionId: DimensionId) {
    // create() takes the feet position; the GameTest helper spawns at the bottom center of the block.
    const block = blockPos instanceof BlockPos ? blockPos : BlockPos.create(blockPos);
    const spawnPos = Vec3.create(block.x + 0.5, block.y, block.z + 0.5);
    shHandler.assign(bedrockServer.nonOwnerPointerServerNetworkHandler);
    const xuid = "";
    return SimulatedPlayer$create(name, spawnPos, dimensionId, shHandler, xuid, undefined); // it destructs shHandler
};
const ServerPlayer$disconnect = procHacker.js("?disconnect@ServerPlayer@@QEAAXXZ", void_t, null, ServerPlayer);
const SimulatedPlayer$setGameTestHelper = procHacker.js(
    "?setGameTestHelper@SimulatedPlayer@@QEAAXV?$NonOwnerPointer@VBaseGameTestHelper@gametest@@@Bedrock@@@Z",
    void_t,
    null,
    SimulatedPlayer,
    VoidPointer,
);
// Bedrock::NonOwnerPointer<gametest::BaseGameTestHelper>: 0x18 bytes, all null.
const nullGameTestHelper = new AllocatedPointer(0x18);
nullGameTestHelper.fill(0, 0x18);
SimulatedPlayer.prototype.simulateDisconnect = function () {
    // BDS 1.26 inlines simulateDisconnect into each caller as these three calls.
    ServerPlayer$disconnect(this);
    this.remove();
    SimulatedPlayer$setGameTestHelper(this, nullGameTestHelper); // it destructs the argument, which stays null
};
SimulatedPlayer.prototype.simulateAttack = procHacker.js("?simulateAttack@SimulatedPlayer@@QEAA_NPEAVActor@@@Z", bool_t, { this: SimulatedPlayer }, Actor);
const SimulatedPlayer$simulateLookAtEntity = procHacker.js(
    "?simulateLookAt@SimulatedPlayer@@QEAAXAEAVActor@@W4LookDuration@sim@@@Z",
    void_t,
    null,
    SimulatedPlayer,
    Actor,
    uint8_t,
);
const SimulatedPlayer$simulateLookAtBlock = procHacker.js(
    "?simulateLookAt@SimulatedPlayer@@QEAAXAEBVBlockPos@@W4LookDuration@sim@@@Z",
    void_t,
    null,
    SimulatedPlayer,
    BlockPos,
    uint8_t,
);
const SimulatedPlayer$simulateLookAtLocation = procHacker.js(
    "?simulateLookAt@SimulatedPlayer@@QEAAXAEBVVec3@@W4LookDuration@sim@@@Z",
    void_t,
    null,
    SimulatedPlayer,
    Vec3,
    uint8_t,
);
SimulatedPlayer.prototype.simulateLookAt = function (target: BlockPos | Actor | Vec3, duration: uint8_t = 0) {
    if (target instanceof Actor) {
        SimulatedPlayer$simulateLookAtEntity(this, target, duration);
    } else if (target instanceof BlockPos) {
        SimulatedPlayer$simulateLookAtBlock(this, target, duration);
    } else {
        SimulatedPlayer$simulateLookAtLocation(this, target, duration);
    }
};
SimulatedPlayer.tryGetFromEntity = procHacker.js("?tryGetFromEntity@SimulatedPlayer@@SAPEAV1@AEAVEntityContext@@_N@Z", SimulatedPlayer, null, EntityContext, bool_t);

const SimulatedPlayer$simulateNavigateToLocations = procHacker.js(
    "?simulateNavigateToLocations@SimulatedPlayer@@QEAAX$$QEAV?$vector@VVec3@@V?$allocator@VVec3@@@std@@@std@@M@Z",
    void_t,
    null,
    SimulatedPlayer,
    CxxVector$Vec3,
    float32_t,
);
SimulatedPlayer.prototype.simulateNavigateToLocations = function (_locations, speed) {
    const locations = CxxVector$Vec3.construct();
    locations.reserve(_locations.length);
    for (const location of _locations) {
        locations.push(location);
    }
    SimulatedPlayer$simulateNavigateToLocations(this, locations, speed);
    locations.destruct();
};

// Player::interact returns its InteractionResult (one byte of flags) through a hidden pointer.
const Player$interact = procHacker.js(
    "?interact@Player@@QEAA?AVInteractionResult@@AEAVActor@@AEBVVec3@@W4HandSlot@@@Z",
    uint8_t,
    { this: Player, structureReturn: true },
    Actor,
    Vec3,
    uint8_t,
);
SimulatedPlayer.prototype.simulateInteractWithActor = function (actor: Actor): boolean {
    if (!this.isAlive()) return false;
    const result = Player$interact.call(this, actor, Vec3.create(0, 0, 0), HandSlot.Mainhand);
    return (result & 1) !== 0; // InteractionResult::mSuccess is the first bit.
};
SimulatedPlayer.prototype.simulateInteractWithBlock = function (blockPos: BlockPos, direction: number = 1): boolean {
    if (!this.isAlive()) return false;
    const block = this.getDimensionBlockSource().getBlock(blockPos);
    return Block$use.call(block, this, blockPos, direction, HandSlot.Mainhand, Vec3.create(0, 0, 0));
};
SimulatedPlayer.prototype.simulateJump = procHacker.js("?simulateJump@SimulatedPlayer@@QEAA_NXZ", void_t, { this: SimulatedPlayer });
SimulatedPlayer.prototype.simulateSetBodyRotation = procHacker.js(
    "?simulateSetBodyRotation@SimulatedPlayer@@QEAAXM@Z",
    void_t,
    { this: SimulatedPlayer },
    float32_t,
);
SimulatedPlayer.prototype.simulateSetItem = function (item: ItemStack, _ignoreQuantity: boolean, slot: number): boolean {
    this.getSupplies().setItem(slot, item, 0, false);
    return true;
};
const SimulatedPlayer$simulateDestroyBlock = procHacker.js(
    "?simulateDestroyBlock@SimulatedPlayer@@QEAA_NAEBVBlockPos@@W4ScriptFacing@ScriptModuleMinecraft@@@Z",
    bool_t,
    null,
    SimulatedPlayer,
    BlockPos,
    int32_t,
);
SimulatedPlayer.prototype.simulateDestroyBlock = function (pos: BlockPos, direction: number = 1) {
    return SimulatedPlayer$simulateDestroyBlock(this, pos, direction);
};
const GameMode$stopDestroyBlock = makefunc.js([4 * 8], void_t, { this: GameMode }, BlockPos);
SimulatedPlayer.prototype.simulateStopDestroyingBlock = function (): void {
    // Inlined in SimulatedPlayer::simulateDestroyBlock (0x96bb30): clears Player::mDestroyingBlock
    // (+0xb4a), stops GameMode destruction when mDestroyingBlockPos (+0xf98, engaged at +0xfa4)
    // is set and the player is alive, and resets mDestroyingBlockPos and mDestroyingBlockFace (+0xfa9).
    const self = this as any as StaticPointer;
    self.setBoolean(false, 0xb62);
    if (self.getBoolean(0xfec)) {
        if (this.isAlive()) {
            const gameMode = this.getGameMode();
            if (gameMode != null) {
                GameMode$stopDestroyBlock.call(gameMode, self.addAs(BlockPos, 0xfe0));
            }
        }
        self.setBoolean(false, 0xfec);
    }
    self.setBoolean(false, 0xff1);
};
SimulatedPlayer.prototype.simulateLocalMove = procHacker.js(
    "?simulateLocalMove@SimulatedPlayer@@QEAAXAEBVVec3@@M@Z",
    void_t,
    { this: SimulatedPlayer },
    Vec3,
    float32_t,
);
SimulatedPlayer.prototype.simulateMoveToLocation = procHacker.js(
    "?simulateMoveToLocation@SimulatedPlayer@@QEAAXAEBVVec3@@M_N@Z",
    void_t,
    { this: SimulatedPlayer },
    Vec3,
    float32_t,
    bool_t,
);
SimulatedPlayer.prototype.simulateStopMoving = procHacker.js("?simulateStopMoving@SimulatedPlayer@@QEAAXXZ", void_t, { this: SimulatedPlayer });
SimulatedPlayer.prototype.simulateUseItem = function (_item: ItemStack): boolean {
    return this.simulateUseItemInSlot(this.getSupplies().getSelectedSlot());
};
SimulatedPlayer.prototype.simulateUseItemInSlot = procHacker.js("?simulateUseItemInSlot@SimulatedPlayer@@QEAA_NH@Z", bool_t, { this: SimulatedPlayer }, int32_t);
const SimulatedPlayer$simulateUseItemOnBlock = procHacker.js(
    "?simulateUseItemOnBlock@SimulatedPlayer@@QEAA_NAEAVItemStack@@AEBVBlockPos@@W4ScriptFacing@ScriptModuleMinecraft@@AEBVVec3@@@Z",
    bool_t,
    null,
    SimulatedPlayer,
    ItemStack,
    BlockPos,
    int32_t,
    Vec3,
);
SimulatedPlayer.prototype.simulateUseItemOnBlock = function (item: ItemStack, pos: BlockPos, direction: number = 1, clickPos: Vec3 = Vec3.create(0, 0, 0)) {
    return SimulatedPlayer$simulateUseItemOnBlock(this, item, pos, direction, clickPos);
};
const SimulatedPlayer$simulateUseItemInSlotOnBlock = procHacker.js(
    "?simulateUseItemInSlotOnBlock@SimulatedPlayer@@QEAA_NHAEBVBlockPos@@W4ScriptFacing@ScriptModuleMinecraft@@AEBVVec3@@@Z",
    bool_t,
    null,
    SimulatedPlayer,
    int32_t,
    BlockPos,
    int32_t,
    Vec3,
);
SimulatedPlayer.prototype.simulateUseItemInSlotOnBlock = function (slot: number, pos: BlockPos, direction: number = 1, clickPos: Vec3 = Vec3.create(0, 0, 0)) {
    return SimulatedPlayer$simulateUseItemInSlotOnBlock(this, slot, pos, direction, clickPos);
};

const PlayerListEntry$PlayerListEntry = procHacker.js("??0PlayerListEntry@@QEAA@AEBVPlayer@@@Z", void_t, null, PlayerListEntry, Player);
PlayerListEntry.constructWith = function (player: Player): PlayerListEntry {
    // Return the allocating object itself: the memory lives as long as it does.
    const entry = new PlayerListEntry(true);
    PlayerListEntry$PlayerListEntry(entry, player);
    return entry;
};
PlayerListEntry.prototype[NativeType.dtor] = procHacker.js("??1PlayerListEntry@@QEAA@XZ", void_t, { this: PlayerListEntry });

// networkidentifier.ts
NetworkIdentifier.prototype.getActor = function (): ServerPlayer | null {
    return bedrockServer.serverNetworkHandler._getServerPlayer(this, 0);
};
NetworkIdentifier.prototype.getAddress = function (): string {
    if (this.type === 3) {
        // NetworkIdentifier::Type::NetherNet. Such a connection has no IP address; its identity is the
        // NetherNet::NetworkID at +0x00: a 64-bit or 128-bit value, by the kind byte at +0x10.
        const ptr = this as any as StaticPointer;
        const kind = ptr.getUint8(0x10);
        if (kind === 1) return `nethernet:${bin.toString(ptr.getBin64(0))}`;
        if (kind === 2) return `nethernet:${bin.hex(ptr.getBin(8, 0))}`;
        return "nethernet:";
    }
    // BDS 1.26.70 removed the RakNet transport, so an identifier of any other type has no address. This is what
    // RakNet printed for an address that is not assigned.
    return "UNASSIGNED_SYSTEM_ADDRESS";
};
const NetworkIdentifier$equalsTypeData = procHacker.js("?equalsTypeData@NetworkIdentifier@@AEBA_NAEBV1@@Z", bool_t, null, NetworkIdentifier, NetworkIdentifier);
NetworkIdentifier.prototype.equals = function (other): boolean {
    if (this.type !== other.type) return false;
    return NetworkIdentifier$equalsTypeData(this, other);
};

const NetworkIdentifier_getHash = procHacker.js("?getHash@NetworkIdentifier@@QEBA_KXZ", bin64_t, null, NetworkIdentifier);
NetworkIdentifier.prototype.hash = function () {
    const hash = NetworkIdentifier_getHash(this);
    return bin.int32(hash) ^ bin.int32_high(hash);
};

NetworkConnection.abstract({
    networkIdentifier: [NetworkIdentifier, 0],
});
Object.defineProperties(NetworkSystem.prototype, {
    instance: {
        get() {
            return bedrockServer.connector;
        },
    },
});

// NetworkSystem::Connection* NetworkSystem::getConnectionFromId(const NetworkIdentifier& ni)
// NetworkSystem::_sendInternal walks the same vector: mConnections is at +0xc0 (+0xc8 before BDS 1.26.70), and a
// connection keeps the type of its NetworkIdentifier at +0xa8.
NetworkSystem.prototype.getConnectionFromId = function (ni: NetworkIdentifier): NetworkConnection | null {
    const p = this as any as StaticPointer;
    const beg = p.getNullablePointer(0xc0);
    const end = p.getNullablePointer(0xc8);
    if (beg === null || end === null) return null;
    const count = end.subptr(beg) >>> 3;
    for (let i = 0; i < count; i++) {
        const conn = beg.getNullablePointer(i * 8);
        if (conn !== null && conn.getInt32(0xa8) === ni.type && NetworkIdentifier$equalsTypeData(conn.as(NetworkIdentifier), ni)) {
            return conn.as(NetworkConnection);
        }
    }
    return null;
};

// void NetworkSystem::send(const NetworkIdentifier& ni, Packet& packet, unsigned char senderSubClientId)
NetworkSystem.prototype.send = makefunc.js(
    asmcode.packetSendHook, // pass hooked function directly, reduce overhead
    void_t,
    { this: NetworkSystem },
    NetworkIdentifier,
    Packet,
    uint8_t,
);

// void NetworkSystem::_sendInternal(const NetworkIdentifier& ni, Packet* packet, std::string& data)
NetworkSystem.prototype.sendInternal = procHacker.js(
    "?_sendInternal@NetworkSystem@@AEAAXAEBVNetworkIdentifier@@AEBVPacket@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    void_t,
    { this: NetworkSystem },
    NetworkIdentifier,
    Packet,
    CxxStringWrapper,
);

NetworkConnection.prototype.disconnect = function () {
    // NetworkConnection::mDisconnected at +0x170, unchanged in BDS 1.26.70
    (this as any as StaticPointer).setUint8(1, 0x170);
};

const BatchedNetworkPeer$sendPacket = procHacker.js(
    "?sendPacket@BatchedNetworkPeer@@UEAAXAEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@W4Reliability@NetworkPeer@@W4Compressibility@@@Z",
    void_t,
    { this: BatchedNetworkPeer },
    CxxString,
    int32_t,
    int32_t,
);
BatchedNetworkPeer.prototype.sendPacket = function (data: CxxString, reliability: number, compressibility: number, oldparam?: number, oldparam2?: number) {
    if (oldparam2 !== undefined) {
        compressibility = oldparam2;
    } else if (oldparam !== undefined) {
        compressibility = oldparam;
    }
    BatchedNetworkPeer$sendPacket.call(this, data, reliability, compressibility);
};
Object.defineProperties(RakNetConnector.prototype, {
    peer: {
        get() {
            return bedrockServer.rakPeer;
        },
    },
});
// BDS 1.26.70 removed the RakNet transport, and with it everything these functions called.
RakNetConnector.prototype.getPort = RakNet.unavailable("RakNetConnector.getPort");
RakNet.RakPeer.prototype.GetAveragePing = RakNet.unavailable("RakNet.RakPeer.GetAveragePing");
RakNet.RakPeer.prototype.GetLastPing = RakNet.unavailable("RakNet.RakPeer.GetLastPing");
RakNet.RakPeer.prototype.GetLowestPing = RakNet.unavailable("RakNet.RakPeer.GetLowestPing");

// packet.ts
Packet.prototype[NativeType.dtor] = vectorDeletingDestructor;
Packet.prototype.sendTo = function (target: NetworkIdentifier, senderSubClientId: number = 0): void {
    bedrockServer.networkSystem.send(target, this, senderSubClientId);
};
Packet.prototype.getId = procHacker.jsv("??_7SetTitlePacket@@6B@", "?getId@SetTitlePacket@@UEBA?AW4MinecraftPacketIds@@XZ", int32_t, { this: Packet });
// CRITICAL 1.26 ABI FIX: Packet::getName() returns std::string_view (16 bytes via sret), NOT std::string!
const Packet$getNameView = procHacker.jsv(
    "??_7LoginPacket@@6B@",
    "?getName@LoginPacket@@UEBA?AV?$basic_string_view@DU?$char_traits@D@std@@@std@@XZ",
    CxxStringView,
    { this: Packet, structureReturn: true },
);
Packet.prototype.getName = function (): string {
    return Packet$getNameView.call(this);
};
Packet.prototype.write = procHacker.jsv("??_7LoginPacket@@6B@", "?write@LoginPacket@@UEBAXAEAVBinaryStream@@@Z", void_t, { this: Packet }, BinaryStream);
Packet.prototype.read = procHacker.jsv(
    "??_7LoginPacket@@6B@",
    "?_read@LoginPacket@@EEAA?AV?$Result@XVerror_code@std@@@Bedrock@@AEAVReadOnlyBinaryStream@@@Z",
    Bedrock.VoidErrorCodeResult,
    // The 0x48-byte result comes back through a hidden pointer in rdx; the stream is in r8.
    { this: Packet, structureReturn: true },
    BinaryStream,
);

ItemStackRequestData.prototype.getStringsToFilter = function () {
    // ItemStackRequestData::mStringsToFilter at +0x10
    return this.addAs(CxxVector$string, 0x10);
};
ItemStackRequestData.prototype.getActions = function () {
    // ItemStackRequestData::mActions at +0x30
    return this.addAs(CxxVector$ItemStackRequestActionRef, 0x30);
};
ItemStackRequestData.prototype.tryFindAction = function (actionType: number) {
    const actions = this.getActions();
    for (const act of actions) {
        if ((act as any as StaticPointer).getUint8(0x08) === actionType) return act;
    }
    return null as any;
};

PlayerAuthInputPacket.prototype.getInput = function (inputData: number): boolean {
    // PlayerAuthInputPacketPayload::mInputData (Bedrock::EnumSet<InputData, 66>) at +0x88; handle(PlayerAuthInputPacket)
    // tests HandledTeleport (37) as bit 5 of byte +0x8c.
    if (!Number.isInteger(inputData) || inputData < 0 || inputData >= 66) return false;
    const p = this as any as StaticPointer;
    return (p.getUint8(0x88 + (inputData >>> 3)) & (1 << (inputData & 7))) !== 0;
};

// networkidentifier.ts
ServerNetworkHandler.prototype._getServerPlayer = procHacker.js(
    "?_getServerPlayer@ServerNetworkHandler@@EEAAPEAVServerPlayer@@AEBVNetworkIdentifier@@W4SubClientId@@@Z",
    ServerPlayer,
    { this: ServerNetworkHandler },
    NetworkIdentifier,
    uint8_t,
);
// (id, subId, reason, message, filteredMessage); filteredMessage is a by-value std::optional<std::string>.
const ServerNetworkHandler$disconnectClientWithMessage = procHacker.js(
    "?disconnectClientWithMessage@ServerNetworkHandler@@QEAAXAEBVNetworkIdentifier@@W4SubClientId@@W4DisconnectFailReason@Connection@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$optional@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@7@@Z",
    void_t,
    null,
    ServerNetworkHandler,
    NetworkIdentifier,
    uint8_t,
    int32_t,
    CxxString,
    CxxOptionalToUndefUnion.make(CxxString),
);
ServerNetworkHandler.prototype.disconnectClient = function (
    client: NetworkIdentifier,
    message: string = "disconnectionScreen.disconnected",
    _skipMessage: boolean = false,
): void {
    // BDS 1.26 always sends the message with the DisconnectPacket, so skipMessage has no effect.
    ServerNetworkHandler$disconnectClientWithMessage(this, client, /** subClientId */ 0, /** disconnectFailReason */ 0, message, undefined);
};
ServerNetworkHandler.prototype.allowIncomingConnections = procHacker.js(
    "?allowIncomingConnections@ServerNetworkHandler@@QEAAXAEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@_N@Z",
    void_t,
    { this: ServerNetworkHandler },
    CxxString,
    bool_t,
);
ServerNetworkHandler.prototype.updateServerAnnouncement = procHacker.js("?updateServerAnnouncement@ServerNetworkHandler@@QEAAXXZ", void_t, {
    this: ServerNetworkHandler,
});
ServerNetworkHandler.prototype.setMaxNumPlayers = function (maxPlayers: number): void {
    (this as any as StaticPointer).setInt32(maxPlayers, 0x3c8); // ServerNetworkHandler::mMaxNumPlayers
    this.updateServerAnnouncement();
};
ServerNetworkHandler.prototype.fetchConnectionRequest = function (ni: NetworkIdentifier): ConnectionRequest {
    // ServerNetworkHandler::mClients at +0x58: std::unordered_map<NetworkIdentifier, std::unique_ptr<Client>>.
    // Its elements are the nodes of the list at +0x08 of the map (head node, then the count): a node holds the next
    // node, the previous one, the 0xb0 bytes of the key and the client, whose first member is its primary request.
    const map = (this as any as StaticPointer).add(0x58);
    const head = map.getPointer(0x08);
    const count = map.getInt32(0x10);
    let node = head.getPointer();
    for (let i = 0; i < count && !node.equalsptr(head); i++) {
        if (node.addAs(NetworkIdentifier, 0x10).equals(ni)) {
            const client = node.getNullablePointer(0xc0);
            return (client !== null ? client.getNullablePointerAs(ConnectionRequest) : null) as any;
        }
        node = node.getPointer();
    }
    // No such client: a simulated player, or a connection that is not logged in.
    return null as any;
};

// connreq.ts — BDS 1.26 uses PlayerAuthenticationInfo inline at UserEntityIdentifierComponent+0xd0:
// +0x00 Xuid (std::string), +0x120 BestDisplayName (std::string), +0x168 AuthenticatedUuid (mce::UUID)
Certificate.prototype.getXuid = function (_b): string {
    return (this as any as StaticPointer).getCxxString(0x00);
};
Certificate.prototype.getIdentityName = function (): string {
    return (this as any as StaticPointer).getCxxString(0x120);
};
Certificate.prototype.getIdentity = function (): mce.UUID {
    return (this as any as StaticPointer).getBin(8, 0x168) as any;
};

// A login carries no certificate on BDS 1.26. The identity of a connection request is the PlayerAuthenticationInfo that
// ServerConnectionAuthValidator::_validateBase makes from its game server token (BaseConnectionRequest+0x90) while the
// server handles the Login packet. The hook below keeps what the server accepted, and getCertificate() answers from it.
const LOGIN_IDENTITY_LIMIT = 64;
const loginIdentities = new Map<string, Certificate>();

/** A certificate that holds the values of a PlayerAuthenticationInfo, which itself lives only during the validation. */
function copyLoginIdentity(info: StaticPointer): Certificate {
    const xuid = info.getCxxString(0x00);
    const name = info.getCxxString(0x120);
    const uuid = info.getBin(8, 0x168) as mce.UUID;
    return Object.defineProperties(Object.create(Certificate.prototype), {
        getXuid: { value: () => xuid },
        getIdentityName: { value: () => name },
        getIdentity: { value: () => uuid },
    });
}

/** @internal the result is a std::variant: PlayerAuthenticationInfo at +0x00 when the index byte at +0x180 is 0 */
export function rememberLoginIdentity(result: StaticPointer, request: StaticPointer): void {
    const token = request.getCxxString(0x90);
    loginIdentities.delete(token);
    if (result.getUint8(0x180) !== 0) return; // rejected: the variant holds a Connection::DisconnectFailReason
    if (loginIdentities.size >= LOGIN_IDENTITY_LIMIT) loginIdentities.delete(loginIdentities.keys().next().value!);
    loginIdentities.set(token, copyLoginIdentity(result));
}

const ServerConnectionAuthValidator$_validateBase = procHacker.hooking(
    "?_validateBase@ServerConnectionAuthValidator@@QEBA?AV?$variant@UPlayerAuthenticationInfo@@W4DisconnectFailReason@Connection@@@std@@AEBVBaseConnectionRequest@@@Z",
    StaticPointer,
    null,
    VoidPointer,
    StaticPointer,
    StaticPointer,
)((validator, result, request) => {
    const ret = ServerConnectionAuthValidator$_validateBase(validator, result, request);
    try {
        rememberLoginIdentity(result, request);
    } catch (err) {
        remapAndPrintError(err);
    }
    return ret;
});

ConnectionRequest.prototype.getCertificate = function () {
    // null before the server has validated the request, and when it rejected it
    return loginIdentities.get((this as any as StaticPointer).getCxxString(0x90)) ?? (null as any);
};

// attribute.ts — offsets first read from Actor::getHealth of BDS 1.26.66.1; the same in 1.26.70.3
AttributeInstance.abstract({
    vftable: VoidPointer,
    u1: VoidPointer,
    u2: VoidPointer,
    defaultValue: [float32_t, 0x70],
    minValue: [float32_t, 0x74],
    maxValue: [float32_t, 0x78],
    currentValue: [float32_t, 0x7c],
});

// Binary-verified BaseAttributeMap brstd::flat_map<uint32_t, AttributeInstance> (0x2334a60):
// +0x00 keys.begin (uint32_t*), +0x08 keys.end, +0x18 values.begin (AttributeInstance*, stride 0x88)
BaseAttributeMap.prototype.getMutableInstance = function (id: AttributeId): AttributeInstance | null {
    const p = this as any as StaticPointer;
    const keysBeg = p.getNullablePointer(0x00);
    const keysEnd = p.getNullablePointer(0x08);
    const valsBeg = p.getNullablePointer(0x18);
    if (keysBeg === null || keysEnd === null || valsBeg === null) return null;
    let lo = 0;
    let hi = keysEnd.subptr(keysBeg) >>> 2;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        const k = keysBeg.getUint32(mid * 4);
        if (k < id) lo = mid + 1;
        else if (k > id) hi = mid;
        else return valsBeg.addAs(AttributeInstance, mid * 0x88);
    }
    return null;
};

// server.ts
// VanillaGameModuleServer keeps its VanillaServerGameplayEventListener at +0x50 (BDS 1.26.70; +0x28 before).
VanillaGameModuleServer.abstract({
    listener: [VanillaServerGameplayEventListener.ref(), 0x50],
});
DedicatedServer.abstract({
    vftable: VoidPointer,
});
// The Minecraft constructor (0x3557e0) stores mGameModuleServer, a shared_ptr, at +0x40. Minecraft holds no
// DedicatedServer: the DedicatedServer keeps a NonOwnerPointer<Minecraft>, and bedrockServer.dedicatedServer
// is the DedicatedServer.
Minecraft.abstract({
    vftable: VoidPointer,
    vanillaGameModuleServer: [CxxSharedPtr.make(VanillaGameModuleServer), 0x40],
    // Minecraft keeps the DedicatedServer as its app at +0x158 (and again at +0x1d8): the fields from +0xb8 on
    // moved up by 0x10 in BDS 1.26.70, as the constructor (0x9db8f0) shows.
    server: [DedicatedServer.ref(), 0x158],
});
Minecraft.prototype.getLevel = function () {
    return bedrockServer.level;
};
Minecraft.prototype.getNetworkHandler = function () {
    return bedrockServer.networkSystem;
};
Minecraft.prototype.getNonOwnerPointerServerNetworkHandler = procHacker.js(
    "?getServerNetworkHandler@Minecraft@@QEAA?AV?$NonOwnerPointer@VServerNetworkHandler@@@Bedrock@@XZ",
    Bedrock.NonOwnerPointer.make(ServerNetworkHandler),
    { this: Minecraft, structureReturn: true },
);
Minecraft.prototype.getServerNetworkHandler = function () {
    return bedrockServer.serverNetworkHandler;
};
Minecraft.prototype.getCommands = function () {
    return bedrockServer.minecraftCommands;
};
ScriptFramework.abstract({
    vftable: VoidPointer,
});
ServerInstance.abstract({
    vftable: VoidPointer,
});
Object.defineProperties(ServerInstance.prototype, {
    server: {
        get() {
            return bedrockServer.dedicatedServer;
        },
    },
    minecraft: {
        get() {
            return bedrockServer.minecraft;
        },
    },
    networkSystem: {
        get() {
            return bedrockServer.networkSystem;
        },
    },
});
(ServerInstance.prototype as any)._disconnectAllClients = function (message: string): void {
    for (const player of this.getPlayers()) {
        this.disconnectClient(player.getNetworkIdentifier(), message);
    }
};

ServerInstance.prototype.createDimension = function (id: DimensionId): Dimension {
    return bedrockServer.level.createDimension(id);
};
ServerInstance.prototype.getActivePlayerCount = function (): number {
    return bedrockServer.level.getActivePlayerCount();
};
ServerInstance.prototype.disconnectClient = function (
    client: NetworkIdentifier,
    message: string = "disconnectionScreen.disconnected",
    skipMessage: boolean = false,
): void {
    return bedrockServer.serverNetworkHandler.disconnectClient(client, message, skipMessage);
};
ServerInstance.prototype.getMotd = function (): string {
    return bedrockServer.serverNetworkHandler.motd;
};
ServerInstance.prototype.setMotd = function (motd: string): void {
    return bedrockServer.serverNetworkHandler.setMotd(motd);
};
ServerInstance.prototype.getMaxPlayers = function (): number {
    return bedrockServer.serverNetworkHandler.maxPlayers;
};
ServerInstance.prototype.setMaxPlayers = function (count: number): void {
    bedrockServer.serverNetworkHandler.setMaxNumPlayers(count);
};
ServerInstance.prototype.getPlayers = function (): ServerPlayer[] {
    return bedrockServer.level.getPlayers();
};
ServerInstance.prototype.updateCommandList = function (): void {
    const pk = bedrockServer.commandRegistry.serializeAvailableCommands();
    for (const player of this.getPlayers()) {
        player.sendNetworkPacket(pk);
    }
    pk.dispose();
};
// The protocol version of BDS 1.26.70.3: ServerNetworkHandler::handle(RequestNetworkSettingsPacket) compares the
// client's version with 0x8d3 (2259) at 0x11f8519, and NetherNetServerLocator::announceServer announces the same number.
const networkProtocolVersion = 2259;
ServerInstance.prototype.getNetworkProtocolVersion = function (): number {
    return networkProtocolVersion;
};
const currentGameSemVersion = SemVersion.construct();
currentGameSemVersion.major = 1;
currentGameSemVersion.minor = 26;
currentGameSemVersion.patch = 70;
currentGameSemVersion.fullVersionString = "1.26.70.3";
currentGameSemVersion.validVersion = true;
currentGameSemVersion.anyVersion = false;
ServerInstance.prototype.getGameVersion = function (): SemVersion {
    return currentGameSemVersion;
};

Object.defineProperties(Minecraft$Something.prototype, {
    network: { get: () => bedrockServer.networkSystem },
    level: { get: () => bedrockServer.level },
    shandler: { get: () => bedrockServer.serverNetworkHandler },
});

// gamemode.ts
GameMode.abstract({
    actor: [Player.ref(), 8],
});

Item.setResolver(ptr => {
    if (ptr === null) return null;
    return ptr.as(Item);
});

Item.prototype.isMusicDisk = function () {
    return this.getSerializedName().includes("music_disc_");
};

// inventory.ts
Item.prototype.allowOffhand = function () {
    return ((this as any as StaticPointer).getUint8(0x220) & 3) !== 0; // Item::mAllowOffhand : 2 at +0x220 (0x210 before BDS 1.26.70)
};
Item.prototype.isDamageable = procHacker.js("?isDamageable@Item@@UEBA_NXZ", bool_t, { this: Item });
Item.prototype.isFood = procHacker.js("?isFood@Item@@UEBA_NXZ", bool_t, {
    this: Item,
});
Item.prototype.setAllowOffhand = function (allow: boolean): void {
    const p = this as any as StaticPointer;
    const cur = p.getUint8(0x220);
    p.setUint8((cur & ~3) | (allow ? 1 : 0), 0x220);
};
Item.prototype.getSerializedName = procHacker.js("?getSerializedName@Item@@QEBA?AV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@XZ", CxxString, {
    this: Item,
    structureReturn: true,
});
Item.prototype.getCommandNames = function () {
    const vec = CxxVector$CxxStringWith8Bytes.construct();
    const raw = (this as any as StaticPointer).addAs(HashedString, 0xd0).str;
    const full = (this as any as StaticPointer).addAs(HashedString, 0x128).str;
    if (full.length > 0) vec.push(full);
    else if (raw.length > 0) vec.push(raw);
    return vec;
};
Item.prototype.getCommandNames2 = function () {
    const vec = CxxVector$CommandName.construct();
    const full = (this as any as StaticPointer).addAs(HashedString, 0x128).str || (this as any as StaticPointer).addAs(HashedString, 0xd0).str;
    if (full.length > 0) {
        const cn = vec.prepare();
        cn.construct();
        cn.name = full;
    }
    return vec;
};
Item.prototype.getCreativeCategory = function () {
    return (this as any as StaticPointer).getUint8(0x190); // Item::mCreativeCategory
};

ItemStackBase.prototype[NativeType.dtor] = vectorDeletingDestructor;

const Item$isHumanoidArmor = makefunc.js([10 * 8], bool_t, { this: Item });
const Item$canDestroySpecial = makefunc.js([32 * 8], bool_t, { this: Item }, Block);
const Item$isStackedByData = makefunc.js([34 * 8], bool_t, { this: Item });
const Item$getMaxDamage = makefunc.js([35 * 8], int16_t, { this: Item });
const Item$getAttackDamage = makefunc.js([36 * 8], int32_t, { this: Item });
const Item$isGlint = makefunc.js([39 * 8], bool_t, { this: Item }, ItemStackBase);
const Item$isPattern = makefunc.js([40 * 8], bool_t, { this: Item });
const Item$canDestroyInCreative = makefunc.js([47 * 8], bool_t, { this: Item });
const Item$isLiquidClipItem = makefunc.js([49 * 8], bool_t, { this: Item });
const Item$getArmorValue = makefunc.js([57 * 8], int32_t, { this: Item });
const Item$getToughnessValue = makefunc.js([58 * 8], int32_t, { this: Item });
const Item$isValidAuxValue = makefunc.js([66 * 8], bool_t, { this: Item }, int32_t);
// Slot 102 is Item::getCooldownCategory() returning HashedString const& (slot 104 returns the uint8 CooldownType enum).
const Item$getCooldownType = makefunc.js([102 * 8], HashedString, { this: Item });

Item.prototype.isArmor = Item$isHumanoidArmor;
Item.prototype.getArmorValue = Item$getArmorValue;
Item.prototype.getToughnessValue = Item$getToughnessValue;
Item.prototype.getCooldownType = Item$getCooldownType;
Item.prototype.canDestroyInCreative = Item$canDestroyInCreative;

ItemStackBase.prototype.toString = procHacker.jsv(
    "??_7ItemStackBase@@6B@",
    "?toString@ItemStackBase@@UEBA?AV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@XZ",
    CxxString,
    { this: ItemStackBase, structureReturn: true },
);
ItemStackBase.prototype.toDebugString = procHacker.jsv(
    "??_7ItemStackBase@@6B@",
    "?toDebugString@ItemStackBase@@UEBA?AV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@XZ",
    CxxString,
    { this: ItemStackBase, structureReturn: true },
);

ItemStackBase.prototype.remove = procHacker.js("?remove@ItemStackBase@@QEAAXH@Z", void_t, { this: ItemStackBase }, int32_t);
ItemStackBase.prototype.addAmount = function (delta: number): void {
    const next = this.amount + delta;
    if (next <= 0) this.setNull();
    else this.amount = Math.min(255, next);
};
ItemStackBase.prototype.setAuxValue = function (aux: number): void {
    this.aux = aux;
};
ItemStackBase.prototype.getAuxValue = function (): number {
    return this.aux;
};
ItemStackBase.prototype.isValidAuxValue = function (aux: number): boolean {
    const item = this.getItem();
    return item !== null ? Item$isValidAuxValue.call(item, aux) : false;
};
// Returns unsigned char in al only; the upper bits of eax are not cleared.
ItemStackBase.prototype.getMaxStackSize = procHacker.js("?getMaxStackSize@ItemStackBase@@QEBAEXZ", uint8_t, { this: ItemStackBase });
ItemStackBase.prototype.getId = function (): number {
    const item = this.getItem();
    return item !== null ? (item as any as StaticPointer).getInt16(0xaa) : 0; // Item::mId
};
ItemStackBase.prototype.getRawNameId = function (): string {
    const item = this.getItem();
    return item !== null ? (item as any as StaticPointer).addAs(HashedString, 0xd0).str : "";
};
ItemStackBase.prototype.getCustomName = procHacker.js("?getName@ItemStackBase@@QEBA?AV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@XZ", CxxString, {
    this: ItemStackBase,
    structureReturn: true,
});
const ItemStackBase$setCustomName = procHacker.js(
    "?setCustomName@ItemStackBase@@QEAAXAEBVRedactableString@Safety@Bedrock@@@Z",
    void_t,
    { this: ItemStackBase },
    StaticPointer,
);
ItemStackBase.prototype.setCustomName = function (name: string): void {
    // Bedrock::Safety::RedactableString (0x48 bytes): std::string mUnredactedString at 0x00,
    // std::optional<std::string> mRedactedString at 0x20 with its engaged flag at 0x40 (left empty).
    const redactable = new AllocatedPointer(0x48);
    redactable.fill(0, 0x48);
    CxxString[NativeType.ctor](redactable);
    try {
        redactable.setCxxString(name);
        ItemStackBase$setCustomName.call(this, redactable);
    } finally {
        CxxString[NativeType.dtor](redactable);
    }
};
ItemStackBase.prototype.getUserData = function (): CompoundTag {
    // ItemStackBase::mUserData (std::unique_ptr<CompoundTag>), empty until the stack gets extra data.
    const userData = (this as any as StaticPointer).getNullablePointer(0x10);
    return (userData !== null ? userData.as(CompoundTag) : null) as CompoundTag;
};
ItemStackBase.prototype.hasCustomName = function (): boolean {
    const ud = this.getUserData();
    if (ud === null) return false;
    const disp = ud.get<CompoundTag>("display");
    return disp !== null && disp.has("Name");
};
ItemStackBase.prototype.isBlock = function (): boolean {
    return (this as any as StaticPointer).getNullablePointer(0x18) !== null;
};
ItemStackBase.prototype.isNull = procHacker.js("?isNull@ItemStackBase@@QEBA_NXZ", bool_t, { this: ItemStackBase });
ItemStackBase.prototype.setNull = procHacker.js(
    "?setNull@ItemStackBase@@UEAAXV?$optional@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@std@@@Z",
    void_t,
    { this: ItemStackBase },
    CxxOptionalToUndefUnion.make(CxxString),
);
ItemStackBase.prototype.getEnchantValue = function (): number {
    return 0;
};
ItemStackBase.prototype.isEnchanted = function (): boolean {
    const ud = this.getUserData();
    return ud !== null && ud.has("ench");
};
ItemStackBase.prototype.setDamageValue = procHacker.js("?setDamageValue@ItemStackBase@@QEAAXF@Z", void_t, { this: ItemStackBase }, int16_t);
ItemStackBase.prototype.setItem = procHacker.js("?_setItem@ItemStackBase@@AEAA_NH_N@Z", bool_t, { this: ItemStackBase }, int32_t);
ItemStackBase.prototype.startCoolDown = function (player: ServerPlayer): void {
    const item = this.getItem();
    if (item !== null) player.startCooldown(item);
};
ItemStackBase.prototype.sameItem = function (other: ItemStackBase): boolean {
    return this.getId() === other.getId() && this.isNull() === other.isNull();
};
ItemStackBase.prototype.sameItemAndAux = function (other: ItemStackBase): boolean {
    return this.sameItem(other) && this.getAuxValue() === other.getAuxValue();
};
ItemStackBase.prototype.isStackedByData = function (): boolean {
    const item = this.getItem();
    return item !== null ? Item$isStackedByData.call(item) : false;
};
ItemStackBase.prototype.isStackable = procHacker.js("?isStackable@ItemStackBase@@QEBA_NXZ", bool_t, { this: ItemStackBase });
ItemStackBase.prototype.isPotionItem = function (): boolean {
    return this.getRawNameId().includes("potion");
};
ItemStackBase.prototype.isPattern = function (): boolean {
    const item = this.getItem();
    return item !== null ? Item$isPattern.call(item) : false;
};
ItemStackBase.prototype.isLiquidClipItem = function (): boolean {
    const item = this.getItem();
    return item !== null ? Item$isLiquidClipItem.call(item) : false;
};
ItemStackBase.prototype.isHorseArmorItem = function (): boolean {
    return this.getRawNameId().includes("horse_armor");
};
ItemStackBase.prototype.isGlint = function (): boolean {
    const item = this.getItem();
    return item !== null ? Item$isGlint.call(item, this) : false;
};
ItemStackBase.prototype.isFullStack = function (): boolean {
    return this.amount >= this.getMaxStackSize();
};
ItemStackBase.prototype.isFireResistant = function (): boolean {
    const item = this.getItem();
    return item !== null ? ((item as any as StaticPointer).getUint8(0x162) & 0x20) !== 0 : false;
};
ItemStackBase.prototype.isExplodable = function (): boolean {
    return true;
};
ItemStackBase.prototype.isDamaged = procHacker.js("?isDamaged@ItemStackBase@@QEBA_NXZ", bool_t, { this: ItemStackBase });
ItemStackBase.prototype.isDamageableItem = function (): boolean {
    const item = this.getItem();
    return item !== null ? item.isDamageable() : false;
};
ItemStackBase.prototype.isArmorItem = function (): boolean {
    const item = this.getItem();
    return item !== null ? item.isArmor() : false;
};
const Item$isComponentBased = makefunc.js([9 * 8], bool_t, { this: Item });
ItemStackBase.prototype.getComponentItem = function (): ComponentItem | null {
    // ItemStackBase::getComponentItem is inlined in 1.26: the item, when it is component based.
    const item = this.getItem();
    if (item === null || !Item$isComponentBased.call(item)) return null;
    return (item as any as StaticPointer).as(ComponentItem);
};
ItemStackBase.prototype.getMaxDamage = function (): number {
    const item = this.getItem();
    return item !== null ? Item$getMaxDamage.call(item) : 0;
};
ItemStackBase.prototype.getDamageValue = function (): number {
    const ud = this.getUserData();
    if (ud === null) return 0;
    const dmg = ud.get("Damage");
    return dmg !== null ? dmg.value() | 0 : 0;
};
ItemStackBase.prototype.getAttackDamage = function (): number {
    const item = this.getItem();
    return item !== null ? Item$getAttackDamage.call(item) : 0;
};
ItemStackBase.prototype.isHumanoidWearableItem = function (): boolean {
    return this.isArmorItem();
};
ItemStackBase.prototype.isHumanoidWearableBlockItem = function (): boolean {
    return this.isBlock() && this.getRawNameId().includes("pumpkin");
};
ItemStackBase.prototype.isHumanoidWearableArmorItem = function (): boolean {
    return this.isArmorItem();
};
const ItemStackBase$save = procHacker.js(
    "?save@ItemStackBase@@QEBA?AV?$unique_ptr@VCompoundTag@@U?$default_delete@VCompoundTag@@@std@@@std@@AEBVSaveContext@@@Z",
    CompoundTag.ref(),
    { this: ItemStackBase, structureReturn: true },
    StaticPointer,
);
ItemStackBase.prototype.allocateAndSave = function (): CompoundTag {
    return ItemStackBase$save.call(this, defaultSaveContext);
};
ItemStackBase.prototype.isMusicDiscItem = function () {
    return this.getItem()?.isMusicDisk() === true;
};

(ItemStackBase.prototype as any)._getItem = function (): Item | null {
    const holder = (this as any as StaticPointer).getNullablePointer(0x08);
    if (holder === null) return null;
    const raw = holder.getNullablePointer(0x00);
    return raw !== null ? Item.from(raw) : null;
};
(ItemStackBase.prototype as any)._setCustomLore = procHacker.js(
    "?setCustomLore@ItemStackBase@@QEAAXAEBV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@std@@@Z",
    void_t,
    { this: ItemStackBase },
    CxxVector.make(CxxStringWrapper),
);
const ItemStackBase$getCustomLore = procHacker.js(
    "?getCustomLore@ItemStackBase@@QEBA?AV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@std@@XZ",
    CxxVector$string,
    { this: ItemStackBase, structureReturn: true },
);
ItemStackBase.prototype.getCustomLore = function () {
    const lore: CxxVector<CxxString> = ItemStackBase$getCustomLore.call(this);
    const res = lore.toArray();
    lore.destruct();
    return res;
};

ItemStackBase.prototype.constructItemEnchantsFromUserData = procHacker.js(
    "?constructItemEnchantsFromUserData@ItemStackBase@@QEBA?AVItemEnchants@@XZ",
    ItemEnchants,
    { this: ItemStackBase, structureReturn: true },
);
ItemStackBase.prototype.saveEnchantsToUserData = procHacker.js(
    "?saveEnchantsToUserData@ItemStackBase@@QEAAXAEBVItemEnchants@@@Z",
    void_t,
    { this: ItemStackBase },
    ItemEnchants,
);
ItemStackBase.prototype.canDestroySpecial = function (block: Block): boolean {
    const item = this.getItem();
    return item !== null ? Item$canDestroySpecial.call(item, block) : false;
};
const ItemStackBase$hurtAndBreak = procHacker.js("?hurtAndBreak@ItemStackBase@@QEAA_NHPEAVActor@@@Z", bool_t, { this: ItemStackBase }, int32_t, Actor);
ItemStackBase.prototype.hurtAndBreak = function (count: number, actor: Actor | null = null): boolean {
    return ItemStackBase$hurtAndBreak.call(this, count, actor);
};
ItemStackBase.prototype.matchesItem = function (other: ItemStackBase): boolean {
    if (!this.sameItemAndAux(other)) return false;
    const u1 = this.getUserData();
    const u2 = other.getUserData();
    if (u1 === null && u2 === null) return true;
    if (u1 === null || u2 === null) return false;
    return u1.equals(u2);
};
ItemStackBase.prototype.matches = function (other: ItemStackBase): boolean {
    return this.amount === other.amount && this.matchesItem(other);
};

const ItemStackBase$operatorAssign = procHacker.js("??4ItemStackBase@@IEAAAEAV0@AEBV0@@Z", ItemStackBase, null, ItemStackBase, ItemStackBase);
ItemStackBase.prototype.load = function (tag) {
    const loaded = ItemStack.fromTag(tag);
    ItemStackBase$operatorAssign(this, loaded);
    loaded.destruct();
};

ItemStack.prototype.clone = function (target?: ItemStack): any {
    if (target != null) {
        ItemStackBase$operatorAssign(target, this);
        return target;
    }
    const out = ItemStack.constructWith("minecraft:air", 0, 0);
    ItemStackBase$operatorAssign(out, this);
    return out;
};
ItemStack.prototype.getDestroySpeed = function (_block: Block): number {
    return 1.0;
};
ItemStack.constructWith = function (itemName: CxxString, amount: int32_t = 1, data: int32_t = 0): ItemStack {
    return CommandUtils.createItemStack(itemName, amount, data);
};
ItemStack.fromDescriptor = function (_descriptor: NetworkItemStackDescriptor, _palette: BlockPalette, _unknown: boolean): ItemStack {
    return ItemStack.constructWith("minecraft:air", 0, 0);
};
const NetworkItemStackDescriptor$fromItemStack = procHacker.js(
    "??0NetworkItemStackDescriptor@@QEAA@AEBVItemStack@@@Z",
    void_t,
    { this: NetworkItemStackDescriptor },
    ItemStack,
);
NetworkItemStackDescriptor.prototype[NativeType.ctor] = function (): void {
    // The packet factory initializes an empty descriptor before constructing its payload.
    const ptr = this.add();
    ptr.fill(0, NetworkItemStackDescriptor[NativeType.size]);
    ptr.setPointer(proc["??_7NetworkItemStackDescriptor@@6B@"]);
    CxxString[NativeType.ctor](ptr.add(NetworkItemStackDescriptor.offsetOf("_unknown")));
};
NetworkItemStackDescriptor.constructWith = function (itemStack: ItemStack): NetworkItemStackDescriptor {
    const descriptor = new NetworkItemStackDescriptor(true);
    NetworkItemStackDescriptor$fromItemStack.call(descriptor, itemStack);
    return descriptor;
};
NetworkItemStackDescriptor.prototype[NativeType.dtor] = vectorDeletingDestructor;
NetworkItemStackDescriptor.prototype[NativeType.ctor_copy] = procHacker.js(
    "??0NetworkItemStackDescriptor@@QEAA@AEBV0@@Z",
    void_t,
    { this: NetworkItemStackDescriptor },
    NetworkItemStackDescriptor,
);
NetworkItemStackDescriptor.prototype[NativeType.ctor_move] = NetworkItemStackDescriptor.prototype[NativeType.ctor_copy];

const ItemStack$fromTag = procHacker.js("?fromTag@ItemStack@@SA?AV1@AEBVCompoundTag@@@Z", ItemStack, { structureReturn: true }, CompoundTag);
ItemStack.fromTag = function (tag) {
    if (tag instanceof Tag) {
        return ItemStack$fromTag(tag);
    } else {
        const allocated = NBT.allocate(tag);
        const res = ItemStack$fromTag(allocated as CompoundTag);
        allocated.dispose();
        return res;
    }
};

ComponentItem.prototype.buildNetworkTag = procHacker.jsv(
    "??_7ComponentItem@@6B@",
    "?buildNetworkTag@ComponentItem@@UEBA?AV?$unique_ptr@VCompoundTag@@U?$default_delete@VCompoundTag@@@std@@@std@@XZ",
    CompoundTag.ref(),
    { this: ComponentItem, structureReturn: true },
);
ComponentItem.prototype.initializeFromNetwork = procHacker.jsv(
    "??_7ComponentItem@@6B@",
    "?initializeFromNetwork@ComponentItem@@UEAAXAEBVCompoundTag@@@Z",
    void_t,
    { this: ComponentItem },
    CompoundTag,
);
(ComponentItem.prototype as any)._getComponent = makefunc.js(
    [24 * 8], // ComponentItem::getComponent at vtable +0xc0 (verified in 0x1f8105a)
    ItemComponent,
    { this: ComponentItem },
    HashedString,
);

Container.prototype.addItem = procHacker.js("?addItem@Container@@UEAA_NAEAVItemStack@@@Z", void_t, { this: Container }, ItemStack);
Container.prototype.addItemToFirstEmptySlot = procHacker.js("?addItemToFirstEmptySlot@Container@@UEAA_NAEBVItemStack@@@Z", bool_t, { this: Container }, ItemStack);
Container.prototype.getSlots = procHacker.js(
    "?getSlots@Container@@UEBA?BV?$vector@PEBVItemStack@@V?$allocator@PEBVItemStack@@@std@@@std@@XZ",
    CxxVector.make(ItemStack.ref()),
    { this: Container, structureReturn: true },
);
Container.prototype.getItem = procHacker.jsv(
    "??_7SimpleContainer@@6B@",
    "?getItem@SimpleContainer@@UEBAAEBVItemStack@@H@Z",
    ItemStack,
    { this: Container },
    uint8_t,
);
Container.prototype.getItemCount = procHacker.js("?getItemCount@Container@@UEBAHAEBVItemStack@@@Z", int32_t, { this: Container }, ItemStack);
Container.prototype.getContainerType = function () {
    return (this as any as StaticPointer).getUint8(0x08);
};
Container.prototype.hasRoomForItem = procHacker.js("?hasRoomForItem@Container@@UEAA_NAEBVItemStack@@@Z", bool_t, { this: Container }, ItemStack);
Container.prototype.isEmpty = procHacker.js("?isEmpty@Container@@UEBA_NXZ", bool_t, { this: Container });
Container.prototype.removeAllItems = procHacker.js("?removeAllItems@Container@@UEAAXXZ", void_t, { this: Container });
Container.prototype.removeItem = procHacker.js("?removeItem@Container@@UEAAXHH@Z", void_t, { this: Container }, int32_t, int32_t);
/**
 * Calls back with a temporary Bedrock::Safety::RedactableString (0x48 bytes): the plain string
 * at 0x00 and an empty optional redacted string at 0x20 (engaged flag at 0x40).
 */
function withRedactableString<T>(text: string, callback: (redactable: StaticPointer) => T): T {
    const redactable = new AllocatedPointer(0x48);
    redactable.fill(0, 0x48);
    CxxString[NativeType.ctor](redactable);
    try {
        redactable.setCxxString(text);
        return callback(redactable);
    } finally {
        CxxString[NativeType.dtor](redactable);
    }
}
const Container$setCustomName = procHacker.js("?setCustomName@Container@@UEAAXAEBVRedactableString@Safety@Bedrock@@@Z", void_t, { this: Container }, StaticPointer);
Container.prototype.setCustomName = function (name: string): void {
    withRedactableString(name, redactable => Container$setCustomName.call(this, redactable));
};

FillingContainer.prototype.canAdd = procHacker.jsv(
    "??_7FillingContainer@@6B@",
    "?canAdd@FillingContainer@@UEBA_NAEBVItemStack@@@Z",
    bool_t,
    { this: FillingContainer },
    ItemStack,
);

if ("?dropSlot@Inventory@@QEAAXH_N00@Z" in proc) {
    Inventory.prototype.dropSlot = procHacker.js("?dropSlot@Inventory@@QEAAXH_N00@Z", void_t, { this: Inventory }, int32_t, bool_t, bool_t, bool_t);
} else {
    Inventory.prototype.dropSlot = function (): void {
        throw Error("Inventory.dropSlot is unavailable on this server build");
    };
}

// PlayerInventory::getSlotWithItem is inlined in BDS 1.26 and only forwards to the inventory container.
const FillingContainer$getSlotWithItem = procHacker.js(
    "?getSlotWithItem@FillingContainer@@QEBAHAEBVItemStack@@_N1@Z",
    int32_t,
    null,
    FillingContainer,
    ItemStack,
    bool_t,
    bool_t,
);
PlayerInventory.prototype.getSlotWithItem = function (itemStack: ItemStack, checkAux: boolean, checkData: boolean): number {
    return FillingContainer$getSlotWithItem(this.container, itemStack, checkAux, checkData);
};
PlayerInventory.prototype.addItem = function (item: ItemStack, _linkEmptySlot: boolean): boolean {
    return this.container.addItemToFirstEmptySlot(item);
};
// FillingContainer::clearSlot(int), slot 48 of the Inventory vtable. PlayerInventory::clearSlot is inlined in
// BDS 1.26: it clears the slot only for ContainerID 0 (the inventory). clearSlot itself accepts slot == size
// and would then read past the item array, so the range is checked here.
const Inventory$clearSlot = makefunc.js([48 * 8], void_t, { this: Inventory }, int32_t);
PlayerInventory.prototype.clearSlot = function (slot: number, containerId: number): void {
    if (containerId !== 0) return;
    if (!Number.isInteger(slot) || slot < 0 || slot >= this.getContainerSize(containerId)) return;
    Inventory$clearSlot.call(this.container, slot);
};
PlayerInventory.prototype.getContainerSize = function (_containerId: number): number {
    const slots = this.container.getSlots();
    const sz = slots.size();
    slots.destruct();
    return sz;
};
PlayerInventory.prototype.getFirstEmptySlot = function (): number {
    const slots = this.container.getSlots();
    const sz = slots.size();
    let res = -1;
    for (let i = 0; i < sz; i++) {
        if (slots.get(i).isNull()) {
            res = i;
            break;
        }
    }
    slots.destruct();
    return res;
};
PlayerInventory.prototype.getHotbarSize = function (): number {
    return 9;
};
PlayerInventory.prototype.getItem = function (slot: number, _containerId: number): ItemStack {
    return this.container.getItem(slot);
};
PlayerInventory.prototype.getSelectedItem = function (): ItemStack {
    return this.container.getItem(this.getSelectedSlot());
};
PlayerInventory.prototype.selectSlot = procHacker.js("?selectSlot@PlayerInventory@@QEAA_NHW4ContainerID@@@Z", void_t, { this: PlayerInventory }, int32_t, int32_t);
PlayerInventory.prototype.setItem = function (slot: number, item: ItemStack, _containerId: number, _linkEmptySlot: boolean): void {
    SimpleContainer$setItem.call(this.container, slot, item);
};
PlayerInventory.prototype.setSelectedItem = function (item: ItemStack): void {
    SimpleContainer$setItem.call(this.container, this.getSelectedSlot(), item);
};
PlayerInventory.prototype.swapSlots = function (primarySlot: number, secondarySlot: number): void {
    const a = this.container.getItem(primarySlot).clone();
    const b = this.container.getItem(secondarySlot).clone();
    SimpleContainer$setItem.call(this.container, primarySlot, b);
    SimpleContainer$setItem.call(this.container, secondarySlot, a);
    a.destruct();
    b.destruct();
};
const FillingContainer$removeResource = procHacker.js(
    "?removeResource@FillingContainer@@QEAAHAEBVItemStack@@_N1H@Z",
    int32_t,
    null,
    FillingContainer,
    ItemStack,
    bool_t,
    bool_t,
    int32_t,
);
PlayerInventory.prototype.removeResource = function (item: ItemStack, requireExactAux: boolean = true, requireExactData: boolean = false, maxCount?: int32_t) {
    const container = this.container;
    maxCount ??= container.getItemCount(item);
    return FillingContainer$removeResource(container, item, requireExactAux, requireExactData, maxCount);
};
PlayerInventory.prototype.canAdd = function (item: ItemStack): boolean {
    return this.container.canAdd(item);
};
if ("?dropAllOnDeath@PlayerInventory@@QEAAX_N@Z" in proc) {
    PlayerInventory.prototype.dropAllOnDeath = procHacker.js("?dropAllOnDeath@PlayerInventory@@QEAAX_N@Z", void_t, { this: PlayerInventory }, bool_t);
} else {
    PlayerInventory.prototype.dropAllOnDeath = function (): void {
        throw Error("PlayerInventory.dropAllOnDeath is unavailable on this server build");
    };
}

// BaseDescriptor::clone writes a unique_ptr into its caller-provided return storage.
const ItemDescriptorImpl$clone = makefunc.js([0], void_t, { this: StaticPointer }, StaticPointer);
const ItemDescriptorImpl$deletingDestructor = makefunc.js([0x88], void_t, { this: StaticPointer }, uint32_t);

ItemDescriptor.prototype[NativeType.ctor] = function () {
    const raw = this.as(StaticPointer);
    raw.setPointer(proc["??_7ItemDescriptor@@6B@"]);
    raw.setPointer(null, 8);
};
ItemDescriptor.prototype[NativeType.dtor] = function () {
    const raw = this.as(StaticPointer);
    const implementation = raw.getNullablePointer(8);
    if (implementation !== null) {
        raw.setPointer(null, 8);
        ItemDescriptorImpl$deletingDestructor.call(implementation, 1);
    }
};
ItemDescriptor.prototype[NativeType.ctor_copy] = function (other: ItemDescriptor) {
    const implementation = other.as(StaticPointer).getNullablePointer(8);
    this[NativeType.ctor]();
    if (implementation !== null) ItemDescriptorImpl$clone.call(implementation, this.add(8));
};

InventoryTransaction.prototype.addItemToContent = function (_item: ItemStack, _count: number): void {
    // inlined in BDS 1.26
};
const CxxVector$InventoryAction = CxxVector.make(InventoryAction);
(InventoryTransaction.prototype as any)._getActions = function (source: InventorySource) {
    // InventoryTransaction::getActions is not in the server as a function any more, so this reads
    // InventoryTransaction::mActions at +0x00: std::unordered_map<InventorySource, std::vector<InventoryAction>>.
    // Its elements are the nodes of the list at +0x08 of the map (head node, then the count): a node holds the next
    // node, the previous one, the key (type, one byte of container id, flags) and, at +0x20, the vector.
    const map = this as any as StaticPointer;
    const key = source as any as StaticPointer;
    const type = key.getInt32(0);
    const container = key.getUint8(4);
    const flags = key.getInt32(8);
    const head = map.getPointer(0x08);
    const count = map.getInt32(0x10);
    let node = head.getPointer();
    for (let i = 0; i < count && !node.equalsptr(head); i++) {
        if (node.getInt32(0x10) === type && node.getUint8(0x14) === container && node.getInt32(0x18) === flags) {
            return node.addAs(CxxVector$InventoryAction, 0x20);
        }
        node = node.getPointer();
    }
    return CxxVector$InventoryAction.construct();
};
InventoryTransactionItemGroup.prototype.getItemStack = procHacker.js("?getItemInstance@InventoryTransactionItemGroup@@QEBA?AVItemStack@@XZ", ItemStack, {
    this: InventoryTransactionItemGroup,
    structureReturn: true,
});

const BlockTypeRegistry$_lookupByNameImpl = procHacker.js(
    "BlockTypeRegistry::_lookupByNameImpl (Block resolution)",
    void_t,
    null,
    StaticPointer,
    StaticPointer,
    HashedString,
    int32_t,
    int32_t,
);

BlockLegacy.prototype.getCommandNames = function () {
    const vec = CxxVector$CxxStringWith8Bytes.construct();
    const full = (this as any as StaticPointer).addAs(HashedString, 0xe8).str;
    if (full.length > 0) vec.push(full);
    return vec;
};
BlockLegacy.prototype.getCommandNames2 = function () {
    const vec = CxxVector$CommandName.construct();
    const full = (this as any as StaticPointer).addAs(HashedString, 0xe8).str;
    if (full.length > 0) {
        const cn = vec.prepare();
        cn.construct();
        cn.name = full;
    }
    return vec;
};
BlockLegacy.prototype.getCreativeCategory = function () {
    return (this as any as StaticPointer).getUint8(0x170); // BlockType::mCreativeCategory
};
BlockLegacy.prototype.setDestroyTime = function (_time: number): void {
    // moved to BlockDestructibleByMiningComponent in BDS 1.26
};
BlockLegacy.prototype.getBlockEntityType = function () {
    return (this as any as StaticPointer).getUint8(0x171); // BlockType::mBlockEntityType
};
BlockLegacy.prototype.getBlockItemId = function () {
    return (this as any as StaticPointer).getInt16(0x17e); // BlockType::mID
};
BlockLegacy.prototype.getRenderBlock = procHacker.js("?getRenderBlock@BlockLegacy@@UEBAAEBVBlock@@XZ", Block, { this: BlockLegacy });
const BlockType$tryGetStateFromLegacyData = procHacker.js("?tryGetStateFromLegacyData@BlockType@@QEBAPEBVBlock@@G@Z", Block, { this: BlockLegacy }, uint16_t);
BlockLegacy.prototype.tryGetStateFromLegacyData = function (data: number): Block {
    if (!Number.isInteger(data) || data < 0 || data > 0xffff) return this.getDefaultState();
    return BlockType$tryGetStateFromLegacyData.call(this, data) ?? this.getDefaultState();
};
BlockLegacy.prototype.getStateFromLegacyData = function (data: number): Block {
    return this.tryGetStateFromLegacyData(data);
};
BlockLegacy.prototype.use = function (_player: Player, _blockPos: BlockPos, _face: number): boolean {
    return false;
};
// BlockType::asItemInstance(Block const&, BlockActor const*) const is slot 78 of every block type vtable.
BlockLegacy.prototype.asItemInstance = makefunc.js([78 * 8], ItemStackBase, { this: BlockLegacy, structureReturn: true }, Block, BlockActor);
BlockLegacy.prototype.getSilkTouchedItemInstance = function (_block) {
    return this.asItemInstance(this.getRenderBlock());
};

const BlockLegacy$buildDescriptionId = makefunc.js([98 * 8], CxxString, { this: BlockLegacy, structureReturn: true }, Block);
const BlockLegacy$isSignalSource = makefunc.js([35 * 8], bool_t, { this: BlockLegacy });
const BlockLegacy$getDirectSignal = makefunc.js([43 * 8], int32_t, { this: BlockLegacy }, BlockSource, BlockPos, int32_t);
const BlockLegacy$getComparatorSignal = makefunc.js([92 * 8], int32_t, { this: BlockLegacy }, BlockSource, BlockPos, uint8_t);

(Block.prototype as any)._getName = function () {
    return (this.blockLegacy as any as StaticPointer).addAs(HashedString, 0xe8); // BlockType::mNameInfo.mFullName
};
Block.create = function (blockName: string, data: number = 0): Block | null {
    data |= 0;
    const wildcard = data === 0x7fff;
    if (data < 0 || data >= 0x7fff) data = 0;
    const registry = proc["?mInstance@BlockTypeRegistry@@0V1@A"];
    const result = new AllocatedPointer(0x10);
    const blockNameHashed = HashedString.constructWith(blockName);
    try {
        // Block resolution applies legacy data to both registered block types and split block aliases.
        BlockTypeRegistry$_lookupByNameImpl(registry, result, blockNameHashed, data, wildcard ? 0 /* BlockType */ : 1 /* Block */);
        const state = wildcard ? null : result.getNullablePointerAs(Block, 0x08);
        return state ?? result.getNullablePointerAs(BlockLegacy, 0)?.getDefaultState() ?? null;
    } finally {
        blockNameHashed.destruct();
    }
};
Block.prototype.buildDescriptionId = function (): string {
    return BlockLegacy$buildDescriptionId.call(this.blockLegacy, this);
};
Block.prototype.getDescriptionId = function (): string {
    return this.blockLegacy.descriptionId;
};
Block.prototype.getRuntimeId = function (): number {
    return (this as any as StaticPointer).getUint32(0x11c); // Block::mNetworkId
};
Block.prototype.getBlockEntityType = function (): number {
    return this.blockLegacy.getBlockEntityType();
};
Block.prototype.hasBlockEntity = function (): boolean {
    return this.getBlockEntityType() !== 0;
};
const Block$use = procHacker.js(
    "?use@Block@@QEBA_NAEAVPlayer@@AEBVBlockPos@@EW4HandSlot@@V?$optional@VVec3@@@std@@@Z",
    bool_t,
    { this: Block },
    Player,
    BlockPos,
    uint8_t,
    uint8_t,
    CxxOptionalToUndefUnion.make(Vec3),
);
Block.prototype.use = function (player: Player, blockPos: BlockPos, face: number): boolean {
    return Block$use.call(this, player, blockPos, face, HandSlot.Mainhand, undefined);
};
Block.prototype.getVariant = function (): number {
    return (this as any as StaticPointer).getUint16(0x128); // Block::mData
};
Block.prototype.getSerializationId = function (): CompoundTag {
    return (this as any as StaticPointer).addAs(CompoundTag, 0xf8); // Block::mSerializationId
};
(Block.prototype as any)._asItemInstance1 = function (_region: BlockSource, _pos: BlockPos): ItemStackBase {
    return this.blockLegacy.asItemInstance(this, null);
};
(Block.prototype as any)._asItemInstance2 = function (region: BlockSource, pos: BlockPos, copyWholeData: bool_t): ItemStackBase {
    return this.blockLegacy.asItemInstance(this, copyWholeData ? region.getBlockEntity(pos) : null);
};
Block.prototype.getSilkTouchItemInstance = function () {
    return this.blockLegacy.asItemInstance(this);
};
Block.prototype.isUnbreakable = function (): boolean {
    return this.getDestroySpeed() < 0;
};
Block.prototype.isCropBlock = procHacker.js("?isCropBlock@Block@@QEBA_NXZ", bool_t, { this: Block });
Block.prototype.popResource = function (region: BlockSource, pos: BlockPos, item: ItemStack): ItemActor {
    return bedrockServer.level.getSpawner().spawnItem(region, item, Vec3.create(pos.x + 0.5, pos.y + 0.5, pos.z + 0.5), 10);
};
Block.prototype.canHurtAndBreakItem = function (): boolean {
    return this.getDestroySpeed() > 0;
};
Block.prototype.getThickness = function (): number {
    return (this.blockLegacy as any as StaticPointer).getFloat32(0x168); // BlockType::mThickness
};
Block.prototype.hasComparatorSignal = function (): boolean {
    return false;
};
Block.prototype.getTranslucency = function (): number {
    return (this.blockLegacy as any as StaticPointer).getFloat32(0x16c); // BlockType::mTranslucency
};
Block.prototype.getExplosionResistance = function (_actor: Actor | null = null): number {
    return 0;
};
Block.prototype.getComparatorSignal = function (region: BlockSource, pos: BlockPos, face: number): number {
    return BlockLegacy$getComparatorSignal.call(this.blockLegacy, region, pos, face);
};
Block.prototype.getDirectSignal = function (region: BlockSource, pos: BlockPos, face: number): number {
    return BlockLegacy$getDirectSignal.call(this.blockLegacy, region, pos, face);
};
Block.prototype.isSignalSource = function (): boolean {
    return BlockLegacy$isSignalSource.call(this.blockLegacy);
};
Block.prototype.getDestroySpeed = function (): number {
    return 0;
};

// BDS 1.26: the virtual BlockSource::setBlock takes a BlockChangeContext where it used to take the acting Actor.
const BlockSource$setBlockPos = procHacker.jsv(
    "??_7BlockSource@@6B@",
    "?setBlock@BlockSource@@UEAA_NAEBVBlockPos@@AEBVBlock@@HPEBUActorBlockSyncMessage@@AEBVBlockChangeContext@@@Z",
    bool_t,
    { this: BlockSource },
    BlockPos,
    Block,
    int32_t,
    VoidPointer,
    StaticPointer,
);
(BlockSource.prototype as any)._setBlock = function (x: number, y: number, z: number, block: Block, updateFlags: number, _actor: Actor | null): boolean {
    return BlockSource$setBlockPos.call(this, BlockPos.create(x, y, z), block, updateFlags, null, makeBlockChangeContext());
};
BlockSource.prototype.setBlock = function (blockPos: BlockPos, block: Block, updateFlags: number = 3): boolean {
    if (block == null) throw Error("Block is null");
    return BlockSource$setBlockPos.call(this, blockPos, block, updateFlags, null, makeBlockChangeContext());
};

BlockSource.prototype.getBlock = procHacker.js("?getBlock@BlockSource@@UEBAAEBVBlock@@AEBVBlockPos@@@Z", Block, { this: BlockSource }, BlockPos);
BlockSource.prototype.getBlockEntity = procHacker.js(
    "?getBlockEntity@BlockSource@@QEAAPEAVBlockActor@@AEBVBlockPos@@@Z",
    BlockActor,
    { this: BlockSource },
    BlockPos,
);
BlockSource.prototype.removeBlockEntity = function (_pos: BlockPos): void {
    // removed/inlined in BDS 1.26
};
BlockSource.prototype.getDimension = procHacker.js("?getDimension@BlockSource@@UEAAAEAVDimension@@XZ", Dimension, { this: BlockSource });
BlockSource.prototype.getDimensionId = procHacker.js("?getDimensionId@BlockSource@@UEBA?AV?$AutomaticID@VDimension@@H@@XZ", int32_t, {
    this: BlockSource,
    structureReturn: true,
});
BlockSource.prototype.getBrightness = procHacker.jsv(
    "??_7BlockSource@@6B@",
    "?getBrightness@BlockSource@@UEBAMAEBVBlockPos@@@Z",
    float32_t,
    { this: BlockSource },
    BlockPos,
);

BlockActor.setResolver(ptr => {
    if (ptr === null) return null;
    const vftable = ptr.getPointer();
    if (vftable.equalsptr(proc["??_7ChestBlockActor@@6BRandomizableBlockActorContainerBase@@@"])) {
        return ptr.as(ChestBlockActor);
    }
    return ptr.as(BlockActor);
});

// BlockActor::load(ILevel&, CompoundTag const&, DataLoadHelper&) and
// BlockActor::save(CompoundTag&, SaveContext const&) const are slots 1 and 2 of every block actor vtable.
const BlockActor$load = makefunc.js([1 * 8], void_t, { this: BlockActor }, Level, CompoundTag, DefaultDataLoaderHelper);
const BlockActor$save = makefunc.js([2 * 8], bool_t, { this: BlockActor }, CompoundTag, StaticPointer);

BlockActor.prototype.save = function (tag?: CompoundTag): any {
    if (tag != null) {
        return BlockActor$save.call(this, tag, defaultSaveContext);
    }
    tag = CompoundTag.allocate();
    if (!BlockActor$save.call(this, tag, defaultSaveContext)) {
        tag.dispose();
        return null;
    }
    const res = tag.value();
    tag.dispose();
    return res;
};
BlockActor.prototype.load = function (tag) {
    const level = bedrockServer.level;
    if (tag instanceof Tag) {
        BlockActor$load.call(this, level, tag, DefaultDataLoaderHelper.create());
    } else {
        const allocated = NBT.allocate(tag);
        BlockActor$load.call(this, level, allocated as CompoundTag, DefaultDataLoaderHelper.create());
        allocated.dispose();
    }
};
// BDS 1.26 moved the container, the custom name and the changed flag behind the block actor's
// main component: BlockActor::_getMainComponent() is vtable slot 25, and on that
// IVanillaMainBlockActorComponent slot 3 is getContainer(), 9 getCustomName(),
// 10 setCustomName(RedactableString const&) and 22 setChanged().
const BlockActor$getMainComponent = makefunc.js([25 * 8], StaticPointer, { this: BlockActor });
const BlockActorMainComponent$getContainer = makefunc.js([3 * 8], Container, { this: StaticPointer });
const BlockActorMainComponent$getCustomName = makefunc.js([9 * 8], StaticPointer, { this: StaticPointer });
const BlockActorMainComponent$setCustomName = makefunc.js([10 * 8], void_t, { this: StaticPointer }, StaticPointer);
const BlockActorMainComponent$setChanged = makefunc.js([22 * 8], void_t, { this: StaticPointer });
BlockActor.prototype.setChanged = function (): void {
    const main = BlockActor$getMainComponent.call(this);
    if (main !== null) BlockActorMainComponent$setChanged.call(main);
};
BlockActor.prototype.setCustomName = function (name: string): void {
    const main = BlockActor$getMainComponent.call(this);
    if (main === null) return;
    withRedactableString(name, redactable => BlockActorMainComponent$setCustomName.call(main, redactable));
};
BlockActor.prototype.getContainer = function (): Container | null {
    const main = BlockActor$getMainComponent.call(this);
    return main !== null ? BlockActorMainComponent$getContainer.call(main) : null;
};
BlockActor.prototype.getType = function (): number {
    return (this as any as StaticPointer).getUint8(0x14); // BlockActor::mType (verified in ChestBlockActor::_pairWith 0x1e5b9b0)
};
BlockActor.prototype.getPosition = function (): BlockPos {
    return (this as any as StaticPointer).addAs(BlockPos, 0x08); // BlockActor::mPosition (verified in 0x1e5b9b6)
};
BlockActor.prototype.getServerUpdatePacket = function (_region: BlockSource): BlockActorDataPacket {
    const pk = BlockActorDataPacket.allocate();
    const nbtData = this.allocateAndSave();
    pk.pos.set(this.getPosition());
    pk.data.destruct();
    pk.data[NativeType.ctor_move](nbtData);
    nbtData.dispose();
    return pk;
};
BlockActor.prototype.updateClientSide = function (player: ServerPlayer): void {
    const pk = this.getServerUpdatePacket(player.getRegion());
    player.sendNetworkPacket(pk);
    pk.dispose();
};
BlockActor.prototype.getCustomName = function (): string {
    const main = BlockActor$getMainComponent.call(this);
    if (main === null) return "";
    const name = BlockActorMainComponent$getCustomName.call(main);
    return name !== null ? name.getCxxString() : "";
};

ChestBlockActor.prototype.isLargeChest = function (): boolean {
    const p = this as any as StaticPointer;
    // Check paired chest pointer via saved NBT or field
    const saved = this.save();
    return saved != null && (saved.pairx !== undefined || saved.pairz !== undefined);
};
ChestBlockActor.prototype.openBy = procHacker.js("?openBy@ChestBlockActor@@UEAAXAEAVPlayer@@@Z", void_t, { this: ChestBlockActor }, Player);
ChestBlockActor.prototype.getPairedChestPosition = function (): BlockPos {
    const saved = this.save();
    if (saved != null && saved.pairx !== undefined && saved.pairz !== undefined) {
        return BlockPos.create(saved.pairx | 0, this.getPosition().y, saved.pairz | 0);
    }
    return BlockPos.create(0, 0, 0);
};

PistonBlockActor.prototype.getPosition = function (): BlockPos {
    return (this as any as StaticPointer).addAs(BlockPos, 0x08);
};
// PistonBlockActor::mAttachedBlocks: std::vector<BlockPos> at 0x118 (0x110 before BDS 1.26.70), filled by
// PistonBlockActor::_attachedBlockWalker.
PistonBlockActor.prototype.getAttachedBlocks = function (): BlockPos[] {
    const attached = (this as any as StaticPointer).addAs(CxxVector.make(BlockPos), 0x118);
    return attached.toArray().map(pos => BlockPos.create(pos));
};
// Returns a reference into the static facing-direction table.
const PistonBlockActor$getFacingDir = procHacker.js(
    "?getFacingDir@PistonBlockActor@@QEBAAEBVBlockPos@@AEBVIConstBlockSource@@@Z",
    BlockPos,
    { this: PistonBlockActor },
    BlockSource,
);
PistonBlockActor.prototype.getFacingDir = function (region): BlockPos {
    return BlockPos.create(PistonBlockActor$getFacingDir.call(this, region));
};

BlockSource.prototype.getChunk = procHacker.js("?getChunk@BlockSource@@UEBAPEAVLevelChunk@@AEBVChunkPos@@@Z", LevelChunk, { this: BlockSource }, ChunkPos);
BlockSource.prototype.getChunkAt = procHacker.js("?getChunkAt@BlockSource@@UEBAPEAVLevelChunk@@AEBVBlockPos@@@Z", LevelChunk, { this: BlockSource }, BlockPos);
BlockSource.prototype.getChunkSource = procHacker.js("?getChunkSource@BlockSource@@UEAAAEAVChunkSource@@XZ", ChunkSource, { this: BlockSource });
BlockSource.prototype.checkBlockDestroyPermission = procHacker.js(
    "?checkBlockDestroyPermissions@BlockSource@@QEAA_NAEAVActor@@AEBVBlockPos@@AEBVItemStackBase@@_N@Z",
    bool_t,
    { this: BlockSource },
    Actor,
    BlockPos,
    ItemStackBase,
    bool_t,
);

BlockUtils.isBeehiveBlock = function (legacy: BlockLegacy): boolean {
    const n = (legacy as any as StaticPointer).addAs(HashedString, 0xe8).str;
    return n === "minecraft:beehive" || n === "minecraft:bee_nest";
};
BlockUtils.allowsNetherVegetation = function (legacy: BlockLegacy): boolean {
    const n = (legacy as any as StaticPointer).addAs(HashedString, 0xe8).str;
    return n === "minecraft:crimson_nylium" || n === "minecraft:warped_nylium" || n === "minecraft:soul_soil";
};
BlockUtils.isThinFenceOrWallBlock = function (block: Block): boolean {
    const n = block.getName();
    return n.includes("iron_bars") || n.includes("glass_pane") || n.includes("wall") || n.includes("fence");
};
BlockUtils.canGrowTreeWithBeehive = function (block: Block): boolean {
    const n = block.getName();
    return n.includes("oak") || n.includes("birch") || n.includes("cherry");
};

// abilities.ts
LayeredAbilities.prototype.setPlayerPermissions = procHacker.js(
    "?setPlayerPermissions@LayeredAbilities@@QEAAXW4PlayerPermissionLevel@@@Z",
    void_t,
    { this: LayeredAbilities },
    int8_t,
);

LayeredAbilities.prototype["_getEffectiveAbility"] = procHacker.js(
    "?getAbility@LayeredAbilities@@QEBAAEBVAbility@@W4AbilitiesIndex@@@Z",
    Ability,
    { this: LayeredAbilities },
    int8_t,
);
// BDS 1.26 inlines LayeredAbilities::setAbility. The inlined copies write the Base layer, and an
// Unset ability takes the type of the value while a set one keeps its type.
LayeredAbilities.prototype["_setAbility"] = function (abilityIndex, value) {
    const ability = this.getLayer(AbilitiesLayer.Base).getAbility(abilityIndex);
    switch (typeof value) {
        case "boolean":
            if (ability.type === Ability.Type.Unset) ability.type = Ability.Type.Bool;
            ability.value.boolVal = value;
            break;
        case "number":
            if (ability.type === Ability.Type.Unset) ability.type = Ability.Type.Float;
            ability.value.floatVal = value;
            break;
    }
};

// LayeredAbilities::getFloatWithLayer is gone in BDS 1.26. Like getAbility, the highest layer
// whose ability is not Unset wins; (0, AbilitiesLayer.Count) when no layer sets it.
const LayeredAbilities$FloatWithLayer = CxxPair.make(float32_t, uint16_t);
LayeredAbilities.prototype["_getFloatWithLayer"] = function (abilityIndex) {
    const result = new LayeredAbilities$FloatWithLayer(true);
    result.first = 0;
    result.second = AbilitiesLayer.Count;
    if (!Number.isInteger(abilityIndex) || abilityIndex < 0 || abilityIndex >= AbilitiesIndex.AbilityCount) return result;
    for (let layer = AbilitiesLayer.Count - 1; layer >= 0; layer--) {
        const ability = this.getLayer(layer).getAbility(abilityIndex);
        if (ability.type !== Ability.Type.Unset) {
            result.first = ability.value.floatVal;
            result.second = layer;
            break;
        }
    }
    return result;
};

// Abilities::ABILITY_NAMES of BDS 1.26.66.1 and 1.26.70.3, in AbilitiesIndex order. getAbilityName and
// nameToAbilityIndex are inlined everywhere in this version and only read that table.
const Abilities$ABILITY_NAMES: readonly string[] = [
    "build",
    "mine",
    "doorsandswitches",
    "opencontainers",
    "attackplayers",
    "attackmobs",
    "op",
    "teleport",
    "invulnerable",
    "flying",
    "mayfly",
    "instabuild",
    "lightning",
    "flySpeed",
    "walkSpeed",
    "mute",
    "worldbuilder",
    "noclip",
    "privilegedBuilder",
    "verticalFlySpeed",
];
Abilities.getAbilityName = function (abilityIndex): string {
    if (!Number.isInteger(abilityIndex) || abilityIndex < 0 || abilityIndex >= AbilitiesIndex.AbilityCount) {
        throw RangeError(`Invalid ability index: ${abilityIndex}`);
    }
    return Abilities$ABILITY_NAMES[abilityIndex];
};
Abilities.nameToAbilityIndex = function (name: string): AbilitiesIndex {
    // Case-insensitive, so the camelCase names (flySpeed, walkSpeed, ...) are found as well.
    const lower = name.toLowerCase();
    return Abilities$ABILITY_NAMES.findIndex(abilityName => abilityName.toLowerCase() === lower);
};

// gamerules.ts
// The game inlines GameRules::getRule and nameToGameRuleIndex. Both index mGameRules, the std::vector<GameRule>
// at +0x18 (begin) / +0x20 (end), whose 0x118-byte elements are in GameRuleId order with the name at +0x10.
const GameRule$SIZE = 0x118;
function GameRules$getRuleCount(rules: GameRules): number {
    const ptr = rules as any as StaticPointer;
    return ptr.getPointer(0x20).subptr(ptr.getPointer(0x18)) / GameRule$SIZE;
}
function GameRules$foldAsciiCase(name: string): string {
    return name.replace(/[A-Z]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x20));
}
GameRules.prototype.getRule = function (id: GameRuleId): GameRule | null {
    if (!Number.isInteger(id) || id < 0 || id >= GameRules$getRuleCount(this)) return null;
    return (this as any as StaticPointer).getPointer(0x18).addAs(GameRule, id * GameRule$SIZE);
};

GameRules.prototype.nameToGameRuleIndex = function (name: string): int32_t {
    // The game compares names ignoring the case of ASCII letters and returns -1 when none matches.
    const wanted = GameRules$foldAsciiCase(name);
    const rules = (this as any as StaticPointer).getPointer(0x18);
    const count = GameRules$getRuleCount(this);
    for (let i = 0; i < count; i++) {
        if (GameRules$foldAsciiCase(rules.getCxxString(i * GameRule$SIZE + 0x10)) === wanted) return i;
    }
    return -1;
};

GameRules.nameToGameRuleIndex = function (name: string): int32_t {
    return bedrockServer.gameRules.nameToGameRuleIndex(name);
};

// scoreboard.ts
Scoreboard.prototype.clearDisplayObjective = procHacker.js(
    "?clearDisplayObjective@ServerScoreboard@@UEAAPEAVObjective@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    Objective,
    { this: Scoreboard },
    CxxString,
);
Scoreboard.prototype.setDisplayObjective = procHacker.js(
    "?setDisplayObjective@ServerScoreboard@@UEAAPEBVDisplayObjective@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEBVObjective@@W4ObjectiveSortOrder@@@Z",
    DisplayObjective,
    { this: Scoreboard },
    CxxString,
    Objective,
    uint8_t,
);
Scoreboard.prototype.addObjective = procHacker.js(
    "?addObjective@Scoreboard@@QEAAPEAVObjective@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@0AEBVObjectiveCriteria@@@Z",
    Objective,
    { this: Scoreboard },
    CxxString,
    CxxString,
    ObjectiveCriteria,
);
Scoreboard.prototype.createScoreboardId = procHacker.js(
    "?createScoreboardId@ServerScoreboard@@UEAAAEBUScoreboardId@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    ScoreboardId,
    { this: Scoreboard },
    CxxString,
);
Scoreboard.prototype.getCriteria = procHacker.js(
    "?getCriteria@Scoreboard@@QEBAPEAVObjectiveCriteria@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    ObjectiveCriteria,
    { this: Scoreboard },
    CxxString,
);
Scoreboard.prototype.getDisplayObjective = procHacker.js(
    "?getDisplayObjective@Scoreboard@@QEBAPEBVDisplayObjective@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    DisplayObjective,
    { this: Scoreboard },
    CxxString,
);
Scoreboard.prototype.getObjective = procHacker.js(
    "?getObjective@Scoreboard@@QEBAPEAVObjective@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    Objective,
    { this: Scoreboard },
    CxxString,
);
// Scoreboard::mObjectives (+0x198, name -> unique_ptr<Objective>), Scoreboard::mIdentityRefs (+0x150, ScoreboardId ->
// ScoreboardIdentityRef) and Objective::mScores (+0x18, ScoreboardId -> int) are MSVC std::unordered_maps. Their
// entries form a std::list whose head node is stored at map+8; a node links the next node at +0 and keeps the key
// at +0x10, followed by the mapped value (+0x30 after a string key, +0x20 after a ScoreboardId).
function Scoreboard$forEachNode(map: StaticPointer, visit: (node: StaticPointer) => void): void {
    const head = map.getPointer(8);
    for (let node = head.getPointer(); !node.equalsptr(head); node = node.getPointer()) {
        visit(node);
    }
}
// The maps keyed by ScoreboardId share one find(map, iterator* out, ScoreboardId const&), which compares the raw id.
// It stores the matching node, or the head node when the id is absent.
const ScoreboardIdMap$find = procHacker.js("std::unordered_map<ScoreboardId,T>::find", void_t, null, StaticPointer, StaticPointer, ScoreboardId);
function Scoreboard$findNode(map: StaticPointer, id: ScoreboardId): StaticPointer | null {
    const iterator = new AllocatedPointer(8);
    ScoreboardIdMap$find(map, iterator, id);
    const node = iterator.getPointer();
    return node.equalsptr(map.getPointer(8)) ? null : node;
}

Scoreboard.prototype.getObjectiveNames = function () {
    const names: string[] = [];
    Scoreboard$forEachNode((this as any as StaticPointer).add(0x198), node => names.push(node.getCxxString(0x10)));
    return names;
};
Scoreboard.prototype.getObjectives = function () {
    const objectives: Objective[] = [];
    Scoreboard$forEachNode((this as any as StaticPointer).add(0x198), node => objectives.push(node.getPointerAs(Objective, 0x30)));
    return objectives;
};
// Scoreboard::getScoreboardId(Actor const&) also finds players: it looks them up by their unique id.
const Scoreboard$getActorScoreboardId = procHacker.js("?getScoreboardId@Scoreboard@@QEBAAEBUScoreboardId@@AEBVActor@@@Z", ScoreboardId, null, Scoreboard, Actor);
const Scoreboard$getFakePlayerScoreboardId = procHacker.js(
    "?getScoreboardId@Scoreboard@@QEBAAEBUScoreboardId@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    ScoreboardId,
    null,
    Scoreboard,
    CxxString,
);

const Scoreboard$createActorScoreboardId = procHacker.jsv(
    "??_7ServerScoreboard@@6B@",
    "?createScoreboardId@ServerScoreboard@@UEAAAEBUScoreboardId@@AEBVActor@@@Z",
    ScoreboardId,
    { this: Scoreboard },
    Actor,
);
const Scoreboard$createPlayerScoreboardId = procHacker.jsv(
    "??_7ServerScoreboard@@6B@",
    "?createScoreboardId@ServerScoreboard@@UEAAAEBUScoreboardId@@AEBVPlayer@@@Z",
    ScoreboardId,
    { this: Scoreboard },
    Player,
);

Scoreboard.prototype.getActorScoreboardId = function (target) {
    const id = Scoreboard$getActorScoreboardId(this, target);
    if (id.id === bin64_t.minus_one) {
        return Scoreboard$createActorScoreboardId.call(this, target);
    }
    return id;
};
Scoreboard.prototype.getPlayerScoreboardId = function (target) {
    const id = Scoreboard$getActorScoreboardId(this, target);
    if (id.id === bin64_t.minus_one) {
        return Scoreboard$createPlayerScoreboardId.call(this, target);
    }
    return id;
};
Scoreboard.prototype.getFakePlayerScoreboardId = function (target) {
    const id = Scoreboard$getFakePlayerScoreboardId(this, target);
    if (id.id === bin64_t.minus_one) {
        return this.createScoreboardId(target);
    }
    return id;
};

Scoreboard.prototype.getScoreboardIdentityRef = function (id) {
    const node = Scoreboard$findNode((this as any as StaticPointer).add(0x150), id);
    return node !== null ? node.addAs(ScoreboardIdentityRef, 0x20) : null;
};
(Scoreboard.prototype as any)._getScoreboardIdentityRefs = function (this: Scoreboard, out: CxxVector<ScoreboardIdentityRef>) {
    Scoreboard$forEachNode((this as any as StaticPointer).add(0x150), node => out.push(node.addAs(ScoreboardIdentityRef, 0x20)));
    return out;
};
(Scoreboard.prototype as any)._getTrackedIds = procHacker.js(
    "?getTrackedIds@Scoreboard@@QEBA?AV?$vector@UScoreboardId@@V?$allocator@UScoreboardId@@@std@@@std@@XZ",
    CxxVector$ScoreboardId,
    { this: Scoreboard },
    CxxVector$ScoreboardId,
);
Scoreboard.prototype.removeObjective = procHacker.js("?removeObjective@Scoreboard@@QEAA_NPEAVObjective@@@Z", bool_t, { this: Scoreboard }, Objective);
Scoreboard.prototype.resetPlayerScore = procHacker.js(
    "?resetPlayerScore@Scoreboard@@QEAA_NAEBUScoreboardId@@AEAVObjective@@@Z",
    bool_t,
    { this: Scoreboard },
    ScoreboardId,
    Objective,
);
Scoreboard.prototype.sync = procHacker.js(
    "?onScoreChanged@ServerScoreboard@@UEAAXAEBUScoreboardId@@AEBVObjective@@@Z",
    void_t,
    { this: Scoreboard },
    ScoreboardId,
    Objective,
);

Objective.prototype.getPlayers = function () {
    const ids: ScoreboardId[] = [];
    Scoreboard$forEachNode((this as any as StaticPointer).add(0x18), node => ids.push(ScoreboardId.construct(node.addAs(ScoreboardId, 0x10))));
    return ids;
};
Objective.prototype.getPlayerScore = function (id) {
    const node = Scoreboard$findNode((this as any as StaticPointer).add(0x18), id);
    const info = ScoreInfo.construct();
    info.objective = node !== null ? this : null;
    info.valid = node !== null;
    info.value = node !== null ? node.getInt32(0x20) : 0;
    return info;
};

// BDS 1.26.70 inlines ScoreboardIdentityRef::modifyScoreInObjective into its callers. They look the id up in
// Objective::mScores, call this function of the objective, and add a reference to the identity when the call made a
// new score. It returns a ScoreboardOperationResult (0 on success) and stores the new score in the first argument.
const Objective$modifyPlayerScore = procHacker.js(
    "Objective::modifyPlayerScore (Objective*, int&, ScoreboardId const&, int, PlayerScoreSetFunction)",
    uint8_t,
    { this: Objective },
    StaticPointer,
    ScoreboardId,
    int32_t,
    uint8_t,
);
(ScoreboardIdentityRef.prototype as any)._modifyScoreInObjective = function (
    this: ScoreboardIdentityRef,
    result: StaticPointer,
    objective: Objective,
    score: number,
    action: number,
): number {
    const id = this.scoreboardId;
    const hadScore = Scoreboard$findNode((objective as any as StaticPointer).add(0x18), id) !== null;
    const res = Objective$modifyPlayerScore.call(objective, result, id, score, action);
    if (res === 0 && !hadScore) this.objectiveReferences++;
    return res;
};

// effects.ts
// MobEffect::getById is inlined in 1.26. It indexes MobEffect::mMobEffects, a static array of
// 39 std::unique_ptr<MobEffect> by effect id (the MobEffectInstance constructor checks id <= 0x26 first).
const MOB_EFFECT_COUNT = 39;
MobEffect.create = function (id) {
    if (!Number.isInteger(id) || id < 0 || id >= MOB_EFFECT_COUNT) return null as any as MobEffect; // unknown ids give null, as getById did
    return proc["MobEffect::mMobEffects"].getNullablePointerAs(MobEffect, id * 8) as MobEffect;
};

let destroyMobEffectInstance: ((this: MobEffectInstance) => void) | undefined;
function getMobEffectInstanceDestructor(): (this: MobEffectInstance) => void {
    return (destroyMobEffectInstance ??= makefunc.js(proc["??1MobEffectInstance@@QEAA@XZ"], void_t, { this: MobEffectInstance }));
}
MobEffectInstance.prototype[NativeType.dtor] = function () {
    getMobEffectInstanceDestructor().call(this);
};
const MobEffectInstance$create = procHacker.js("??0MobEffectInstance@@QEAA@IUEffectDuration@@@Z", void_t, { this: MobEffectInstance }, uint32_t, int32_t);
MobEffectInstance.prototype["_create"] = function (id, duration) {
    getMobEffectInstanceDestructor();
    MobEffectInstance$create.call(this, id, duration);
};
MobEffectInstance.prototype.allocateAndSave = procHacker.js(
    "?save@MobEffectInstance@@QEBA?AV?$unique_ptr@VCompoundTag@@U?$default_delete@VCompoundTag@@@std@@@std@@XZ",
    CompoundTag.ref(),
    { this: MobEffectInstance, structureReturn: true },
);
const MobEffectInstance$load = procHacker.js("?load@MobEffectInstance@@SA?AV1@AEBVCompoundTag@@@Z", MobEffectInstance, { structureReturn: true }, CompoundTag);
MobEffectInstance.load = function (tag) {
    getMobEffectInstanceDestructor();
    const allocated = tag instanceof Tag ? null : NBT.allocate(tag);
    const input = allocated ?? tag;
    try {
        if (!(input instanceof CompoundTag)) throw TypeError("MobEffectInstance.load requires a compound tag");
        return MobEffectInstance$load(input);
    } finally {
        allocated?.dispose();
    }
};
let moveAssignMobEffectInstance: ((this: MobEffectInstance, from: MobEffectInstance) => MobEffectInstance) | undefined;
MobEffectInstance.prototype.load = function (tag) {
    moveAssignMobEffectInstance ??= makefunc.js(
        proc["??4MobEffectInstance@@QEAAAEAV0@$$QEAV0@@Z"],
        MobEffectInstance,
        { this: MobEffectInstance },
        MobEffectInstance,
    );
    const loaded = MobEffectInstance.load(tag);
    try {
        moveAssignMobEffectInstance.call(this, loaded);
    } finally {
        loaded.destruct();
    }
};

// enchants.ts
const applyEnchantmentInstance = procHacker.js(
    "?applyEnchant@EnchantUtils@@YA_NAEAVItemStackBase@@AEBVEnchantmentInstance@@_N@Z",
    bool_t,
    null,
    ItemStackBase,
    EnchantmentInstance,
    bool_t,
);
EnchantUtils.applyEnchant = function (itemStack, enchant, level, allowUnsafe) {
    const instance = new EnchantmentInstance(true);
    instance.type = enchant;
    instance.level = level;
    return applyEnchantmentInstance(itemStack, instance, allowUnsafe);
};
EnchantUtils.getEnchantLevel = procHacker.js("?getEnchantLevel@EnchantUtils@@YAHW4Type@Enchant@@AEBVItemStackBase@@@Z", int32_t, null, uint8_t, ItemStackBase);
EnchantUtils.hasEnchant = procHacker.js("?hasEnchant@EnchantUtils@@YA_NW4Type@Enchant@@AEBVItemStackBase@@@Z", bool_t, null, uint8_t, ItemStackBase);
// EnchantUtils::hasCurse is inlined into its callers: true when either curse enchantment is present.
EnchantUtils.hasCurse = function (itemStack) {
    return EnchantUtils.hasEnchant(Enchant.Type.CurseBinding, itemStack) || EnchantUtils.hasEnchant(Enchant.Type.CurseVanishing, itemStack);
};

// nbt.ts
const tagTypes: NativeClassType<Tag>[] = [
    EndTag,
    ByteTag,
    ShortTag,
    IntTag,
    Int64Tag,
    FloatTag,
    DoubleTag,
    ByteArrayTag,
    StringTag,
    ListTag,
    CompoundTag,
    IntArrayTag,
];
Tag.setResolver(ptr => {
    if (ptr === null) return null;
    const typeId = Tag.prototype.getId.call(ptr);
    const type = tagTypes[typeId];
    if (type == null) {
        throw Error(`Invalid Tag.getId(): ${typeId}`);
    }
    return ptr.as(type);
});

Tag.prototype.toString = procHacker.jsv(
    "??_7CompoundTag@@6B@",
    "?toString@CompoundTag@@UEBA?AV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@XZ",
    CxxString,
    { this: Tag, structureReturn: true },
);
Tag.prototype.getId = procHacker.jsv("??_7CompoundTag@@6B@", "?getId@CompoundTag@@UEBA?AW4Type@Tag@@XZ", uint8_t, { this: Tag });
Tag.prototype.equals = procHacker.jsv("??_7CompoundTag@@6B@", "?equals@CompoundTag@@UEBA_NAEBVTag@@@Z", bool_t, { this: Tag }, Tag);

EndTag.prototype[NativeType.ctor] = function () {
    this.vftable = proc["??_7EndTag@@6B@"];
};
ByteTag.prototype[NativeType.ctor] = function () {
    this.vftable = proc["??_7ByteTag@@6B@"];
};
ShortTag.prototype[NativeType.ctor] = function () {
    this.vftable = proc["??_7ShortTag@@6B@"];
};
IntTag.prototype[NativeType.ctor] = function () {
    this.vftable = proc["??_7IntTag@@6B@"];
};
Int64Tag.prototype[NativeType.ctor] = function () {
    this.vftable = proc["??_7Int64Tag@@6B@"];
};
FloatTag.prototype[NativeType.ctor] = function () {
    this.vftable = proc["??_7FloatTag@@6B@"];
};
DoubleTag.prototype[NativeType.ctor] = function () {
    this.vftable = proc["??_7DoubleTag@@6B@"];
};
ByteArrayTag.prototype[NativeType.ctor] = function () {
    this.vftable = proc["??_7ByteArrayTag@@6B@"];
    this.data.construct();
};
ByteArrayTag.prototype.constructWith = function (data: Uint8Array): void {
    this.vftable = proc["??_7ByteArrayTag@@6B@"];
    this.data.construct();
    this.set(data);
};
const StringTagDataOffset = StringTag.offsetOf("data");
StringTag.prototype[NativeType.ctor] = function () {
    this.vftable = proc["??_7StringTag@@6B@"];
    CxxString[NativeType.ctor](this.add(StringTagDataOffset));
};
ListTag.prototype[NativeType.ctor] = function () {
    this.vftable = proc["??_7ListTag@@6B@"];
    this.data.construct();
    this.type = Tag.Type.End;
};
ListTag.prototype[NativeType.dtor] = procHacker.js("??1ListTag@@UEAA@XZ", void_t, { this: ListTag });
const ListTag$add = procHacker.js("?add@ListTag@@QEAAXV?$unique_ptr@VTag@@U?$default_delete@VTag@@@std@@@std@@@Z", void_t, null, ListTag, TagPointer);
ListTag.prototype.pushAllocated = function (tag: Tag): void_t {
    ListTag$add(this, TagPointer.create(tag));
};

CompoundTag.prototype[NativeType.ctor] = procHacker.js("??0CompoundTag@@QEAA@XZ", void_t, { this: CompoundTag });
CompoundTag.prototype[NativeType.dtor] = procHacker.js("??1CompoundTag@@UEAA@XZ", void_t, { this: CompoundTag });
// The move constructor is inlined in 1.26. Like std::map's move constructor, build an empty compound with the native
// constructor and swap the map header (head node pointer at +0x08, size at +0x10) with the source, which keeps a valid empty map.
CompoundTag.prototype[NativeType.ctor_move] = function (this: CompoundTag, from: CompoundTag): void {
    this[NativeType.ctor]();
    const to = this as any as StaticPointer;
    const source = from as any as StaticPointer;
    const emptyMap = to.getBin(8, 8);
    to.setBin(source.getBin(8, 8), 8);
    source.setBin(emptyMap, 8);
};
CompoundTag.prototype.get = procHacker.js(
    "?get@CompoundTag@@QEAAPEAVTag@@V?$basic_string_view@DU?$char_traits@D@std@@@std@@@Z",
    Tag,
    { this: CompoundTag },
    CxxStringView,
) as any;
const CompoundTag$put = procHacker.js(
    "?put@CompoundTag@@QEAAPEAVTag@@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$unique_ptr@VTag@@U?$default_delete@VTag@@@std@@@4@@Z",
    void_t,
    null,
    CompoundTag,
    CxxStringWrapper,
    TagPointer,
);
CompoundTag.prototype.setAllocated = function (key, value) {
    CompoundTag$put(this, CxxStringWrapper.constructWith(key), TagPointer.create(value)); // `key` and `value` will be moved into the CompoundTag. no need to destruct them
};
CompoundTag.prototype.delete = procHacker.js(
    "?remove@CompoundTag@@QEAA_NV?$basic_string_view@DU?$char_traits@D@std@@@std@@@Z",
    bool_t,
    { this: CompoundTag },
    CxxStringView,
);
// contains() is inlined in 1.26: an entry exists when get() finds it.
CompoundTag.prototype.has = function (this: CompoundTag, key: string): boolean {
    return this.get(key) !== null;
};
// clear() is inlined in 1.26: the native destructor erases every entry and frees the head node, and the native
// constructor installs a new empty map. Both allocate through the game allocator.
CompoundTag.prototype.clear = function (this: CompoundTag): void {
    this[NativeType.dtor]();
    this[NativeType.ctor]();
};

CompoundTagVariant.prototype[NativeType.ctor] = function (): void {
    // init as a EndTag

    const ptr = this as any as StaticPointer;
    ptr.setPointer(proc["??_7EndTag@@6B@"], 0); // set the value as a EndTag
    ptr.setUint8(0, 0x28); // the type index of the std::variant<...>, 0 is the EndTag
};
// The destructor is inlined in 1.26. The variant index byte at +0x28 is 0xff when it is valueless; otherwise the tag
// stored at +0 is destroyed through vtable slot 0 with flags 0, as the map erase (0x26cf480) does.
CompoundTagVariant.prototype[NativeType.dtor] = function (this: CompoundTagVariant): void {
    if ((this as any as StaticPointer).getUint8(0x28) !== 0xff) vectorDeletingDestructor.call(this);
};
CompoundTagVariant.prototype.emplace = procHacker.js("?emplace@CompoundTagVariant@@QEAAAEAVTag@@$$QEAV2@@Z", void_t, { this: CompoundTagVariant }, Tag);

// structure.ts
// The StructureSettings constructor, destructor and accessors are inlined in 1.26; structure.ts implements them with field offsets.
StructureSettings.constructWith = function (size: BlockPos, ignoreEntities: boolean = false, ignoreBlocks: boolean = false): StructureSettings {
    const settings = StructureSettings.construct();
    settings.setStructureSize(size);
    settings.setStructureOffset(BlockPos.create(0, 0, 0));
    settings.setIgnoreEntities(ignoreEntities);
    settings.setIgnoreBlocks(ignoreBlocks);
    return settings;
};
// deleted
// StructureSettings.prototype.getIgnoreBlocks = procHacker.js("?getIgnoreBlocks@StructureSettings@@QEBA_NXZ", bool_t, { this: StructureSettings });
// StructureSettings.prototype.getIgnoreEntities = procHacker.js("?getIgnoreEntities@StructureSettings@@QEBA_NXZ", bool_t, { this: StructureSettings });
// StructureSettings.prototype.getStructureOffset = procHacker.js("?getStructureOffset@StructureSettings@@QEBAAEBVBlockPos@@XZ", BlockPos, { this: StructureSettings });
// StructureSettings.prototype.getStructureSize = procHacker.js("?getStructureSize@StructureSettings@@QEBAAEBVBlockPos@@XZ", BlockPos, { this: StructureSettings });
// StructureSettings.prototype.getPivot = procHacker.js("?getPivot@StructureSettings@@QEBAAEBVVec3@@XZ", Vec3, { this: StructureSettings });
// StructureSettings.prototype.getAnimationMode = procHacker.js("?getAnimationMode@StructureSettings@@QEBA?AW4AnimationMode@@XZ", uint8_t, { this: StructureSettings });
// StructureSettings.prototype.getMirror = procHacker.js("?getMirror@StructureSettings@@QEBA?AW4Mirror@@XZ", uint32_t, { this: StructureSettings });
// StructureSettings.prototype.getRotation = procHacker.js("?getRotation@StructureSettings@@QEBA?AW4Rotation@@XZ", uint32_t, { this: StructureSettings });
// StructureSettings.prototype.getAnimationSeconds = procHacker.js("?getAnimationSeconds@StructureSettings@@QEBAMXZ", float32_t, { this: StructureSettings });
// StructureSettings.prototype.getIntegrityValue = procHacker.js("?getIntegrityValue@StructureSettings@@QEBAMXZ", float32_t, { this: StructureSettings });
// StructureSettings.prototype.getIntegritySeed = procHacker.js("?getIntegritySeed@StructureSettings@@QEBAIXZ", float32_t, { this: StructureSettings });
// StructureSettings.prototype.setAnimationMode = procHacker.js(
//     "?setAnimationMode@StructureSettings@@QEAAXW4AnimationMode@@@Z",
//     void_t,
//     { this: StructureSettings },
//     uint8_t,
// );
// StructureSettings.prototype.setAnimationSeconds = procHacker.js("?setAnimationSeconds@StructureSettings@@QEAAXM@Z", void_t, { this: StructureSettings }, float32_t);
// StructureSettings.prototype.setIntegrityValue = procHacker.js("?setIntegrityValue@StructureSettings@@QEAAXM@Z", void_t, { this: StructureSettings }, float32_t);
// StructureSettings.prototype.setPaletteName = procHacker.js(
//     "?setPaletteName@StructureSettings@@QEAAXV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
//     void_t,
//     { this: StructureSettings },
//     CxxString,
// );
// StructureSettings.prototype.setPivot = procHacker.js("?setPivot@StructureSettings@@QEAAXAEBVVec3@@@Z", void_t, { this: StructureSettings }, Vec3);
// save() takes a StructureCompression in 1.26; 0 (None) is what StructureTemplate::save passes.
const StructureTemplateData$save = procHacker.js(
    "?save@StructureTemplateData@@QEBA?AV?$unique_ptr@VCompoundTag@@U?$default_delete@VCompoundTag@@@std@@@std@@W4StructureCompression@@@Z",
    CompoundTag.ref(),
    { this: StructureTemplateData, structureReturn: true },
    int32_t,
);
StructureTemplateData.prototype.allocateAndSave = function () {
    return StructureTemplateData$save.call(this, 0);
};
const StructureTemplateData$load = procHacker.js("?load@StructureTemplateData@@QEAA_NAEBVCompoundTag@@@Z", bool_t, { this: StructureTemplateData }, CompoundTag);
StructureTemplateData.prototype.load = function (tag) {
    const allocated = tag instanceof Tag ? null : NBT.allocate(tag);
    const input = allocated ?? tag;
    try {
        if (!(input instanceof CompoundTag)) throw TypeError("StructureTemplateData.load requires a compound tag");
        return StructureTemplateData$load.call(this, input);
    } finally {
        allocated?.dispose();
    }
};
StructureTemplate.prototype.fillFromWorld = procHacker.js(
    "?fillFromWorld@StructureTemplate@@QEAAXAEAVBlockSource@@AEBVBlockPos@@AEBVStructureSettings@@@Z",
    void_t,
    { this: StructureTemplate },
    BlockSource,
    BlockPos,
    StructureSettings,
);
const StructureTemplate$placeInWorld = procHacker.js(
    "?placeInWorld@StructureTemplate@@QEBAXAEAVBlockSource@@AEBVBlockPalette@@AEBVBlockPos@@AEBVStructureSettings@@PEAVStructureTelemetryServerData@@_N@Z",
    void_t,
    { this: StructureTemplate },
    BlockSource,
    BlockPalette,
    BlockPos,
    StructureSettings,
    VoidPointer,
    bool_t,
);
StructureTemplate.prototype.placeInWorld = function (region, palette, pos, settings) {
    StructureTemplate$placeInWorld.call(this, region, palette, pos, settings, null, true);
};
@nativeClass(null)
class IUnknownBlockTypeRegistry extends AbstractClass {}
const UnknownBlockTypeRegistryPointer = Bedrock.NonOwnerPointer.make(IUnknownBlockTypeRegistry);
// tryGetBlockAtPos is static in 1.26 and takes the template data and the template's block registry
// (StructureTemplate::mUnknownBlockRegistry, a NonOwnerPointer at +0xe8) by value. The callee destroys the copy, so it gets
// its own reference, as the script API caller does (lock inc on the control block before the call).
const StructureTemplate$tryGetBlockAtPos = procHacker.js(
    "?tryGetBlockAtPos@StructureTemplate@@SAPEBVBlock@@AEBVBlockPos@@AEBVStructureTemplateData@@V?$NonOwnerPointer@VIUnknownBlockTypeRegistry@@@Bedrock@@@Z",
    Block,
    null,
    BlockPos,
    StructureTemplateData,
    UnknownBlockTypeRegistryPointer,
);
StructureTemplate.prototype.tryGetBlockAtPos = function (pos) {
    const registry = UnknownBlockTypeRegistryPointer.construct();
    registry.assign(this.addAs(UnknownBlockTypeRegistryPointer, 0xe8));
    return StructureTemplate$tryGetBlockAtPos(pos, this.data, registry);
};
StructureTemplate.prototype.allocateAndSave = procHacker.js(
    "?save@StructureTemplate@@QEBA?AV?$unique_ptr@VCompoundTag@@U?$default_delete@VCompoundTag@@@std@@@std@@XZ",
    CompoundTag.ref(),
    { this: StructureTemplate, structureReturn: true },
);
StructureManager.prototype.getOrCreate = procHacker.js(
    "?getOrCreate@StructureManager@@QEAAAEAVStructureTemplate@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    StructureTemplate,
    { this: StructureManager },
    CxxString,
);
// components.ts
// The on-hit subcomponent table is dtor, initFromDefinition, writetoJSON, doOnHitEffect, getName: the game builds
// subcomponents from their definitions and has no readfromJSON.
OnHitSubcomponent.prototype.readfromJSON = function () {
    throw Error("OnHitSubcomponent.readfromJSON is not available: the game has no OnHitSubcomponent::readfromJSON");
};
OnHitSubcomponent.prototype.writetoJSON = procHacker.jsv(
    "??_7FreezeOnHitSubcomponent@@6B@",
    "?writetoJSON@FreezeOnHitSubcomponent@@UEBAXAEAVValue@Json@@@Z",
    void_t,
    { this: OnHitSubcomponent },
    JsonValue,
);
(OnHitSubcomponent.prototype as any)._getName = procHacker.jsv("??_7FreezeOnHitSubcomponent@@6B@", "?getName@FreezeOnHitSubcomponent@@UEAAPEBDXZ", StaticPointer, {
    this: OnHitSubcomponent,
});

HitResult.prototype.getEntity = procHacker.js("?getEntity@HitResult@@QEBAPEAVActor@@XZ", Actor, { this: HitResult });

// chunk.ts
LevelChunk.prototype.getBiome = procHacker.js("?getBiome@LevelChunk@@QEBAAEBVBiome@@AEBVChunkBlockPos@@@Z", Biome, { this: LevelChunk }, ChunkBlockPos);
// The game inlines these LevelChunk accessors; they read mLevel 0x50, mMin 0x60, mMax 0x6c, mPosition 0x78,
// mLoadState 0xf0, mIsRedstoneLoaded 0x11e9, mIsEmptyClientChunk 0x164e and mEntities (std::vector<WeakEntityRef>) 0x1488
// (BDS 1.26.70; the last three were 0x1159, 0x15c6 and 0x13f8 before).
LevelChunk.prototype.getLevel = function (): Level {
    return (this as any as StaticPointer).getPointerAs(Level, 0x50);
};
LevelChunk.prototype.getPosition = function (): ChunkPos {
    return (this as any as StaticPointer).addAs(ChunkPos, 0x78);
};
LevelChunk.prototype.getMin = function (): BlockPos {
    return (this as any as StaticPointer).addAs(BlockPos, 0x60);
};
LevelChunk.prototype.getMax = function (): BlockPos {
    return (this as any as StaticPointer).addAs(BlockPos, 0x6c);
};
// The check BlockSource::areChunksFullyLoaded makes for each chunk; 11 is ChunkState::Loaded.
LevelChunk.prototype.isFullyLoaded = function (): boolean {
    const p = this as any as StaticPointer;
    return p.getUint8(0xf0) < 11 || p.getUint8(0x164e) !== 0 || p.getUint8(0x11e9) !== 0;
};
LevelChunk.prototype.toWorldPos = function (pos: ChunkBlockPos): BlockPos {
    const min = this.getMin();
    // ChunkBlockPos::y is a signed 16-bit height above the chunk minimum.
    return BlockPos.create(min.x + pos.x, min.y + ((pos.y << 16) >> 16), min.z + pos.z);
};
LevelChunk.prototype.getEntity = function (actorId: ActorUniqueID): Actor | null {
    for (const ref of this.getChunkEntities()) {
        const actor = ref.tryUnwrapActor();
        if (actor !== null && actor.getUniqueIdBin() === actorId) return actor;
    }
    return null;
};
LevelChunk.prototype.getChunkEntities = function (): WeakEntityRef[] {
    return (this as any as StaticPointer).addAs(CxxVector.make(WeakEntityRef), 0x1488).toArray();
};

// ChunkSource::mLevel at 0x20 (ChunkSource::getOrLoadChunk calls ILevel::getTearingDown through it).
ChunkSource.prototype.getLevel = function (): Level {
    return (this as any as StaticPointer).getPointerAs(Level, 0x20);
};
ChunkSource.prototype.isChunkKnown = procHacker.jsv(
    "??_7ChunkSource@@6B@",
    "?isChunkKnown@ChunkSource@@UEAA_NAEBVChunkPos@@@Z",
    bool_t,
    { this: ChunkSource },
    ChunkPos,
);
ChunkSource.prototype.isChunkSaved = procHacker.js("?isChunkSaved@ChunkSource@@UEAA_NAEBVChunkPos@@@Z", bool_t, { this: ChunkSource }, ChunkPos);
ChunkSource.prototype.isWithinWorldLimit = procHacker.jsv(
    "??_7WorldLimitChunkSource@@6B@",
    "?isWithinWorldLimit@WorldLimitChunkSource@@UEBA_NAEBVChunkPos@@@Z",
    bool_t,
    { this: ChunkSource },
    ChunkPos,
);
ChunkSource.prototype.isShutdownDone = procHacker.js("?isShutdownDone@ChunkSource@@UEAA_NXZ", bool_t, { this: ChunkSource });

// origin.ts
VirtualCommandOrigin.allocateWith = function (origin: CommandOrigin, actor: Actor, cmdPos: CommandPositionFloat): VirtualCommandOrigin {
    const out = capi.malloc(VirtualCommandOrigin[NativeType.size]).as(VirtualCommandOrigin);
    VirtualCommandOrigin$VirtualCommandOrigin(out, origin, actor, cmdPos, CommandVersion.CurrentVersion);
    return out;
};
VirtualCommandOrigin.constructWith = function (origin: CommandOrigin, actor: Actor, cmdPos: CommandPositionFloat): VirtualCommandOrigin {
    const out = new VirtualCommandOrigin(true);
    VirtualCommandOrigin$VirtualCommandOrigin(out, origin, actor, cmdPos, CommandVersion.CurrentVersion);
    return out;
};

// biome.ts
// Biome::getBiomeType as inlined in FilterTestBiome::evaluate: the component storage at 0x170 is a std::vector of
// { uint16 component type id, BiomeComponentBase* } (stride 0x10), and VanillaBiomeTypeAttributes keeps mBiomeType
// at +8. The type id is assigned on first use under a thread-safe static guard; while the guard is 0 (unassigned)
// or -1 (being assigned) no biome holds the component.
Biome.prototype.getBiomeType = function (): VanillaBiomeTypes {
    const guard = proc["type_id<VanillaBiomeTypeAttributes>::id guard"].getInt32(0);
    if (guard === 0 || guard === -1) return VanillaBiomeTypes.DataDriven;
    const typeId = proc["type_id<VanillaBiomeTypeAttributes>::id"].getUint16(0);
    const p = this as any as StaticPointer;
    const beg = p.getPointer(0x170);
    const count = p.getPointer(0x178).subptr(beg) >>> 4;
    for (let i = 0; i < count; i++) {
        if (beg.getUint16(i * 0x10) !== typeId) continue;
        const component = beg.getNullablePointer(i * 0x10 + 8);
        return component !== null ? component.getInt32(8) : VanillaBiomeTypes.DataDriven;
    }
    return VanillaBiomeTypes.DataDriven;
};

// item_component.ts
let itemComponents: Map<bin64_t, new () => ItemComponent>;
ItemComponent.setResolver(ptr => {
    if (ptr === null) return null;
    if (!itemComponents) {
        itemComponents = new Map<bin64_t, new () => ItemComponent>();
        if ("??_7CooldownItemComponent@@6B@" in proc) itemComponents.set(proc["??_7CooldownItemComponent@@6B@"].getAddressBin(), CooldownItemComponent);
        if ("??_7ArmorItemComponent@@6B@" in proc) itemComponents.set(proc["??_7ArmorItemComponent@@6B@"].getAddressBin(), ArmorItemComponent);
        if ("??_7DurabilityItemComponent@@6B@" in proc) itemComponents.set(proc["??_7DurabilityItemComponent@@6B@"].getAddressBin(), DurabilityItemComponent);
        if ("??_7DiggerItemComponent@@6B@" in proc) itemComponents.set(proc["??_7DiggerItemComponent@@6B@"].getAddressBin(), DiggerItemComponent);
        if ("??_7DisplayNameItemComponent@@6B@" in proc) itemComponents.set(proc["??_7DisplayNameItemComponent@@6B@"].getAddressBin(), DisplayNameItemComponent);
        // XXX: removed
        // if ("??_7DyePowderItemComponent@@6B@" in proc) itemComponents.set(proc["??_7DyePowderItemComponent@@6B@"].getAddressBin(), DyePowderItemComponent);
        if ("??_7EntityPlacerItemComponent@@6B@" in proc) itemComponents.set(proc["??_7EntityPlacerItemComponent@@6B@"].getAddressBin(), EntityPlacerItemComponent);
        if ("??_7FoodItemComponent@@6B?$NetworkedItemComponent@VFoodItemComponent@@@@@" in proc)
            itemComponents.set(proc["??_7FoodItemComponent@@6B?$NetworkedItemComponent@VFoodItemComponent@@@@@"].getAddressBin(), FoodItemComponent);
        if ("??_7FuelItemComponent@@6B@" in proc) itemComponents.set(proc["??_7FuelItemComponent@@6B@"].getAddressBin(), FuelItemComponent);
        if ("??_7IconItemComponent@@6B@" in proc) itemComponents.set(proc["??_7IconItemComponent@@6B@"].getAddressBin(), IconItemComponent);
        // XXX: removed
        // if ("??_7KnockbackResistanceItemComponent@@6B@" in proc) itemComponents.set(proc["??_7KnockbackResistanceItemComponent@@6B@"].getAddressBin(), KnockbackResistanceItemComponent);
        // XXX: no longer an ItemComponent subclass (inherits IItemComponentLegacyFactoryData)
        // if ("??_7OnUseItemComponent@@6B@" in proc) itemComponents.set(proc["??_7OnUseItemComponent@@6B@"].getAddressBin(), OnUseItemComponent);
        if ("??_7PlanterItemComponent@@6B@" in proc) itemComponents.set(proc["??_7PlanterItemComponent@@6B@"].getAddressBin(), PlanterItemComponent);
        if ("??_7ProjectileItemComponent@@6B@" in proc) itemComponents.set(proc["??_7ProjectileItemComponent@@6B@"].getAddressBin(), ProjectileItemComponent);
        if ("??_7RecordItemComponent@@6B@" in proc) itemComponents.set(proc["??_7RecordItemComponent@@6B@"].getAddressBin(), RecordItemComponent);
        if ("??_7RenderOffsetsItemComponent@@6B@" in proc)
            itemComponents.set(proc["??_7RenderOffsetsItemComponent@@6B@"].getAddressBin(), RenderOffsetsItemComponent);
        if ("??_7RepairableItemComponent@@6B@" in proc) itemComponents.set(proc["??_7RepairableItemComponent@@6B@"].getAddressBin(), RepairableItemComponent);
        if ("??_7ShooterItemComponent@@6B@" in proc) itemComponents.set(proc["??_7ShooterItemComponent@@6B@"].getAddressBin(), ShooterItemComponent);
        if ("??_7ThrowableItemComponent@@6B@" in proc) itemComponents.set(proc["??_7ThrowableItemComponent@@6B@"].getAddressBin(), ThrowableItemComponent);
        // XXX: no longer an ItemComponent subclass (inherits IItemComponentLegacyFactoryData)
        // if ("??_7WeaponItemComponent@@6B@" in proc) itemComponents.set(proc["??_7WeaponItemComponent@@6B@"].getAddressBin(), WeaponItemComponent);
        if ("??_7WearableItemComponent@@6B@" in proc) itemComponents.set(proc["??_7WearableItemComponent@@6B@"].getAddressBin(), WearableItemComponent);
    }
    const cls = itemComponents.get(ptr.getBin64());
    return ptr.as(cls || ItemComponent);
});

const ItemComponent$buildNetworkTag = procHacker.jsv(
    "??_7ItemComponent@@6B@",
    "?buildNetworkTag@ItemComponent@@UEBA?AV?$unique_ptr@VCompoundTag@@U?$default_delete@VCompoundTag@@@std@@@std@@AEBUReflectionCtx@cereal@@@Z",
    CompoundTag.ref(),
    { this: ItemComponent, structureReturn: true },
    cereal.ReflectionCtx,
);
ItemComponent.prototype.buildNetworkTag = function (context) {
    if (context == null) throw TypeError("A server-owned cereal.ReflectionCtx is required");
    return ItemComponent$buildNetworkTag.call(this, context);
};
const ItemComponent$initializeFromNetwork = procHacker.jsv(
    "??_7InteractButtonItemComponent@@6B@",
    "?initializeFromNetwork@InteractButtonItemComponent@@UEAA_NAEBVCompoundTag@@AEBUReflectionCtx@cereal@@@Z",
    bool_t,
    { this: ItemComponent },
    CompoundTag,
    cereal.ReflectionCtx,
);
ItemComponent.prototype.initializeFromNetwork = function (tag, context) {
    if (context == null) throw TypeError("A server-owned cereal.ReflectionCtx is required");
    return ItemComponent$initializeFromNetwork.call(this, tag, context);
};

// Only Durability, Repairable and Wearable still have a getIdentifier function. The game builds
// the other identifiers as function-local static HashedStrings inline at each use, so these
// getters build the same HashedString once from the component name. OnUse and Weapon have no
// ItemComponent class any more, so getComponent finds nothing under their names.
function staticItemComponentIdentifier(name: string): () => HashedString {
    let identifier: HashedString | null = null;
    return () => (identifier ??= HashedString.constructWith(name));
}
CooldownItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:cooldown");
ArmorItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:armor");
DurabilityItemComponent.getIdentifier = procHacker.js("?getIdentifier@DurabilityItemComponent@@SAAEBVHashedString@@XZ", HashedString, null);
DiggerItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:digger");
DisplayNameItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:display_name");
// XXX: removed
// DyePowderItemComponent.getIdentifier = procHacker.js("?getIdentifier@DyePowderItemComponent@@SAAEBVHashedString@@XZ", HashedString, null);
EntityPlacerItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:entity_placer");
FoodItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:food");
FuelItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:fuel");
IconItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:icon");
// XXX: removed
// KnockbackResistanceItemComponent.getIdentifier = procHacker.js("?getIdentifier@KnockbackResistanceItemComponent@@SAAEBVHashedString@@XZ", HashedString, null);
OnUseItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:on_use");
PlanterItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:block_placer");
ProjectileItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:projectile");
RecordItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:record");
RenderOffsetsItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:render_offsets");
RepairableItemComponent.getIdentifier = procHacker.js("?getIdentifier@RepairableItemComponent@@SAAEBVHashedString@@XZ", HashedString, null);
ShooterItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:shooter");
ThrowableItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:throwable");
WeaponItemComponent.getIdentifier = staticItemComponentIdentifier("minecraft:weapon");
WearableItemComponent.getIdentifier = procHacker.js("?getIdentifier@WearableItemComponent@@SAAEBVHashedString@@XZ", HashedString, null);

// XXX: removed
// DiggerItemComponent.prototype.mineBlock = procHacker.js(
//     "?mineBlock@DiggerItemComponent@@QEAA_NAEAVItemStack@@AEBVBlock@@HHHPEAVActor@@@Z",
//     bool_t,
//     { this: DiggerItemComponent },
//     ItemStack,
//     Block,
//     int32_t,
//     int32_t,
//     int32_t,
//     Actor,
// );
// TODO: removed method, need to implement
// EntityPlacerItemComponent.prototype.positionAndRotateActor = procHacker.js(
//     "?_positionAndRotateActor@EntityPlacerItemComponent@@AEBAXAEAVActor@@VVec3@@EAEBV3@PEBVBlockLegacy@@@Z",
//     void_t,
//     { this: EntityPlacerItemComponent },
//     Actor,
//     Vec3,
//     int8_t,
//     Vec3,
//     BlockLegacy,
// );
// The game's helper is a private static function, so the component itself is not passed.
EntityPlacerItemComponent.prototype.setActorCustomName = procHacker.js(
    "?_setActorCustomName@EntityPlacerItemComponent@@CAXAEAVActor@@AEBVItemStack@@@Z",
    void_t,
    null,
    Actor,
    ItemStack,
);
FoodItemComponent.prototype.canAlwaysEat = function () {
    // IFoodItemComponent is a secondary base at +0x10; its canAlwaysEat reads subobject+0x20 (FoodItemComponent::mCanAlwaysEat at +0x30).
    return (this as any as StaticPointer).getBoolean(0x30);
};
FoodItemComponent.prototype.getUsingConvertsToItemDescriptor = function () {
    // The getter is inlined; it copies FoodItemComponent::mUsingConvertsTo at +0x20.
    return ItemDescriptor.construct((this as any as StaticPointer).addAs(ItemDescriptor, 0x20));
};
// XXX: removed
// KnockbackResistanceItemComponent.prototype.getProtectionValue = procHacker.js("?getProtectionValue@KnockbackResistanceItemComponent@@QEBAMXZ", float32_t, {
//     this: KnockbackResistanceItemComponent,
// });
const Actor$getVehicle = procHacker.js("?getVehicle@Actor@@QEBAPEAV1@XZ", Actor, { this: Actor });
const Actor$getPassengerYRotation = makefunc.js([113 * 8], float32_t, { this: Actor }, Actor);
const Vec3$directionFromRotation = procHacker.js("?directionFromRotation@Vec3@@SA?AV1@AEBVVec2@@@Z", Vec3, { structureReturn: true }, Vec2);
const DEGREES_TO_RADIANS_F = Math.fround(Math.PI / 180);
ProjectileItemComponent.prototype.getShootDir = function (player: Player, angleOffset: number): Vec3 {
    // The getter is inlined into ThrowableItemComponent::_doThrow; these are its steps in float math.
    const rotation = Vec2.create(player.getRotation());
    const vehicle = Actor$getVehicle.call(player);
    if (vehicle !== null) rotation.y = Actor$getPassengerYRotation.call(vehicle, player);
    const dir = Vec3$directionFromRotation(rotation);
    const angle = Math.fround(angleOffset * DEGREES_TO_RADIANS_F);
    const sin = Math.fround(Math.sin(angle));
    const cos = Math.fround(Math.cos(angle));
    const x = dir.x;
    const z = dir.z;
    dir.x = Math.fround(Math.fround(x * cos) + Math.fround(z * sin));
    dir.z = Math.fround(Math.fround(z * cos) - Math.fround(x * sin));
    return dir;
};
ProjectileItemComponent.prototype.shootProjectile = procHacker.js(
    "?shootProjectile@ProjectileItemComponent@@QEBAPEAVActor@@AEAVBlockSource@@AEBVVec3@@1MPEAVPlayer@@@Z",
    Actor,
    { this: ProjectileItemComponent },
    BlockSource,
    Vec3,
    Vec3,
    float32_t,
    Player,
);
// TODO: removed, reimplement
// RecordItemComponent.prototype.getAlias = procHacker.js(
//     "?getAlias@RecordItemComponent@@QEBA?AV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@XZ",
//     CxxString,
//     { this: RecordItemComponent },
// );
RepairableItemComponent.prototype.handleItemRepair = procHacker.js(
    "?handleItemRepair@RepairableItemComponent@@QEBA?AURepairItemResult@@AEAVItemStack@@0_N@Z",
    RepairItemResult,
    { this: RepairableItemComponent, structureReturn: true },
    ItemStack,
    ItemStack,
    bool_t,
);
ThrowableItemComponent.prototype.getLaunchPower = function (durationLeft: number, drawTicks: number, maxUseDuration: number): number {
    // Inlined into the throwable use handlers: mScalePowerByDrawDuration (+0x24), mLaunchPowerScale
    // (+0x1c) and mMaxLaunchPower (+0x20), in float math with minss operand order.
    const ptr = this as any as StaticPointer;
    let power = 1;
    if (ptr.getUint8(0x24) !== 0) {
        const t = Math.fround(Math.fround((maxUseDuration - durationLeft) | 0) / Math.fround(drawTicks | 0));
        const p = Math.fround(Math.fround(Math.fround(t + t) + Math.fround(t * t)) / 3);
        power = 1 < p ? 1 : p;
    }
    const scaled = Math.fround(power * ptr.getFloat32(0x1c));
    const max = ptr.getFloat32(0x20);
    return scaled < max ? scaled : max;
};

// command.ts
CommandRegistry.getParser = function <T>(type: Type<T>): VoidPointer {
    return commandParser.get(type);
};

CommandRegistry.hasParser = function <T>(type: Type<T>): boolean {
    return commandParser.has(type);
};

CommandRegistry.loadParser = function (symbols: CommandSymbols): void {
    return commandParser.load(symbols);
};

CommandRegistry.setParser = function (type: Type<any>, parserFnPointer: VoidPointer): void {
    return commandParser.set(type, parserFnPointer);
};

/**
 * @deprecated no need to use
 */
CommandRegistry.setEnumParser = function (parserFnPointer: VoidPointer): void {
    return commandParser.setEnumParser(parserFnPointer);
};
command.MinecraftCommands.prototype.getRegistry = function () {
    return bedrockServer.commandRegistry;
};
Object.defineProperties(command.MinecraftCommands.prototype, {
    sender: {
        get() {
            return bedrockServer.commandOutputSender;
        },
    },
});

// launcher.ts
bedrockServer.executeCommand = function (
    command: string,
    mute: CommandResultType = null,
    permissionLevel: CommandPermissionLevel | null = null,
    dimension: Dimension | null = null,
): CommandResult<any> {
    const origin = ServerCommandOrigin.constructWith(
        "Server",
        bedrockServer.level, // assume it's always ServerLevel
        permissionLevel ?? CommandPermissionLevel.Admin,
        dimension,
    );
    try {
        return executeCommandWithOutput(command, origin, mute);
    } finally {
        origin.destruct();
    }
};

function executeCommandWithOutput(command: string, origin: CommandOrigin, mute: CommandResultType = null): CommandResult<CommandResult.Any> {
    // fire `events.command` manually. because it does not pass MinecraftCommands::executeCommand
    if (!events.command.isEmpty()) {
        const ctx = CommandContext.construct();
        try {
            ctx.command = command;
            ctx.origin = origin;
            const resv = events.command.fire(command, origin.getName(), ctx);
            if (typeof resv === "number") {
                const res = new MCRESULT(true) as CommandResult<CommandResult.Any>;
                res.result = resv;
                return res;
            }
        } finally {
            ctx.releaseOrigin(); // The caller owns the origin for the rest of this command.
            ctx.destruct();
            decay(ctx);
        }
    }

    // modified MinecraftCommands::executeCommand
    const commands = bedrockServer.minecraftCommands;
    const registry = bedrockServer.commandRegistry;

    if (mute === true || mute == null) mute = CommandResultType.Mute;
    else if (mute === false) mute = CommandResultType.Output;

    const outputType =
        mute === CommandResultType.Mute ? CommandOutputType.None : mute === CommandResultType.Output ? CommandOutputType.AllOutput : CommandOutputType.DataSet;
    const output = CommandOutput.constructWith(outputType);
    let cmdparser: CommandRegistry.Parser | undefined;
    try {
        cmdparser = CommandRegistry.Parser.constructWith(registry, CommandVersion.CurrentVersion);
        let cmd: Command | null;
        const res = new MCRESULT(true) as CommandResult<CommandResult.Any>;
        if (cmdparser.parseCommand(command) && (cmd = cmdparser.createCommand(origin)) !== null) {
            try {
                cmd.run(origin, output);
            } finally {
                vectorDeletingDestructor.deleteIt.call(cmd);
            }

            const successCount = output.getSuccessCount();
            if (successCount > 0) {
                res.result = 1; // MCRESULT_Success
            } else {
                res.result = 0x200; // MCRESULT_ExecutionFail
            }
        } else {
            output.error(cmdparser.getErrorMessage(), cmdparser.getErrorParams());
            res.result = 0; // MCRESULT_FailedToParseCommand;
        }

        const statusCode = res.getFullCode();
        output.set_int("statusCode", statusCode);

        if ((mute & CommandResultType.Output) !== 0 && !output.empty()) {
            commands.handleOutput(origin, output);
        }
        if ((mute & CommandResultType.Data) !== 0) {
            const statusMessage = getStatusMessage(output);
            res.data = Object.assign({ statusCode, statusMessage }, output.propertyBag.json.value());
        }
        return res;
    } finally {
        try {
            cmdparser?.destruct();
        } finally {
            output.destruct();
        }
    }
}

function bindStatusMessageFormatter(): (output: CommandOutput) => string {
    if ("CommandOutputSender::formatOutputMessages" in proc) {
        const format = procHacker.js("CommandOutputSender::formatOutputMessages", CxxString, { structureReturn: true }, CommandOutput);
        // BDS appends a newline after each translated message. The API joins messages with a newline.
        return output => format(output).slice(0, -1);
    }

    @nativeClass(0x30) // Allocation size in CommandUtils::displayLocalizableMessage on the legacy ABI.
    class TextObjectLocalizedTextWithParams extends NativeClass {}

    const constructText = procHacker.js(
        "??0TextObjectLocalizedTextWithParams@@QEAA@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AEBV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@2@@Z",
        void_t,
        { this: TextObjectLocalizedTextWithParams },
        CxxStringWrapper,
        CxxVector$string,
    );
    const asString = procHacker.js(
        "?asString@TextObjectLocalizedTextWithParams@@UEBA?AV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@XZ",
        CxxString,
        { this: TextObjectLocalizedTextWithParams, structureReturn: true },
    );
    return output => {
        const messages: string[] = [];
        for (const message of output.messages) {
            const text = new TextObjectLocalizedTextWithParams(true);
            // The native constructor consumes the string passed by value and borrows the parameter vector.
            constructText.call(text, CxxStringWrapper.constructWith(message.messageId), message.params);
            try {
                messages.push(asString.call(text));
            } finally {
                vectorDeletingDestructor.call(text);
            }
        }
        return messages.join("\n");
    };
}

const getStatusMessage = bindStatusMessageFormatter();

CommandOutputSender.prototype._toJson = function (output) {
    const value = Object.assign({ statusCode: output.getSuccessCount() > 0 ? 0 : -1, statusMessage: getStatusMessage(output) }, output.propertyBag?.json.value());
    return JsonValue.constructWith(value);
};
