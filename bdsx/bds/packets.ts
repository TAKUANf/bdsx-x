import { abstract, BuildPlatform } from "../common";
import { StaticPointer, VoidPointer } from "../core";
import { CxxPair } from "../cxxpair";
import { CxxVector } from "../cxxvector";
import { makefunc } from "../makefunc";
import { mce } from "../mce";
import { AbstractClass, MantleClass, nativeClass, NativeClass, nativeField, NativeStruct } from "../nativeclass";
import {
    bin64_t,
    bool_t,
    CxxString,
    CxxStringWith8Bytes,
    float32_t,
    int16_t,
    int32_t,
    int64_as_float_t,
    int8_t,
    NativeType,
    uint16_t,
    uint32_t,
    uint64_as_float_t,
    uint8_t,
} from "../nativetype";
import { procHacker } from "../prochacker";
import { ActorDefinitionIdentifier, ActorLink, ActorRuntimeID, ActorUniqueID } from "./actor";
import { AttributeInstanceHandle } from "./attribute";
import type { HudElement, HudVisibility } from "./behaviors";
import { BlockPos, ChunkPos, Vec2, Vec3 } from "./blockpos";
import { ConnectionRequest, JsonValue } from "./connreq";
import { CxxOptional } from "./cxxoptional";
import type { Form } from "./form";
import { HashedString } from "./hashedstring";
import { ComplexInventoryTransaction, ContainerId, ContainerType, ItemStackNetIdVariant, NetworkItemStackDescriptor } from "./inventory";
import { Difficulty } from "./level";
import { MolangVariableMap } from "./molangvariablemap";
import { CompoundTag } from "./nbt";
import { Packet } from "./packet";
import type { GameType, Player } from "./player";
import { DisplaySlot, ObjectiveSortOrder, ScoreboardId } from "./scoreboard";
import { SerializedSkin } from "./skin";

const CxxVector$string = CxxVector.make(CxxString);

@nativeClass(null)
export class LoginPacket extends Packet {
    @nativeField(int32_t)
    protocol: int32_t;
    /**
     * it can be null if the wrong client version
     */
    @nativeField(ConnectionRequest.ref())
    connreq: ConnectionRequest | null;
}

@nativeClass(null)
export class PlayStatusPacket extends Packet {
    @nativeField(int32_t)
    status: int32_t;
}

@nativeClass(null)
export class ServerToClientHandshakePacket extends Packet {
    // 1.26.66.1 WebToken payload at +0x30 (0x80 bytes):
    // +0x30 mHeader, +0x50 mHeaderInfo, +0x60 mData, +0x80 mDataInfo, +0x90 mSignature
    @nativeField(CxxString, 0x30)
    header: CxxString;
    @nativeField(JsonValue, 0x50)
    readonly headerInfo: JsonValue;
    @nativeField(CxxString, 0x60)
    data: CxxString;
    @nativeField(JsonValue, 0x80)
    readonly dataInfo: JsonValue;
    @nativeField(CxxString, 0x90)
    signature: CxxString;

    get jwt(): CxxString {
        const h = this.header;
        const d = this.data;
        const s = this.signature;
        if (h.length === 0 && d.length === 0 && s.length === 0) return "";
        return `${h}.${d}.${s}`;
    }
    set jwt(v: CxxString) {
        const parts = v.split(".");
        this.header = parts[0] || "";
        this.data = parts[1] || "";
        this.signature = parts[2] || "";
    }
}

@nativeClass(null)
export class ClientToServerHandshakePacket extends Packet {
    // no data
}

@nativeClass(null)
export class DisconnectPacket extends Packet {
    @nativeField(int32_t, 0x30)
    reason: int32_t;
    @nativeField(int8_t, 0x78)
    _messagesIndex: int8_t;

    get skipMessage(): bool_t {
        return this._messagesIndex !== 0;
    }
    set skipMessage(v: bool_t) {
        const wantIdx = v ? 1 : 0;
        if (this._messagesIndex === wantIdx) return;
        if (this._messagesIndex === 0) {
            CxxString[NativeType.dtor](this.add(0x38));
            CxxString[NativeType.dtor](this.add(0x58));
        } else if (wantIdx === 0) {
            CxxString[NativeType.ctor](this.add(0x38));
            CxxString[NativeType.ctor](this.add(0x58));
        }
        this._messagesIndex = wantIdx;
    }
    get message(): CxxString {
        if (this._messagesIndex !== 0) return "";
        return this.getCxxString(0x38);
    }
    set message(v: CxxString) {
        if (this._messagesIndex !== 0) {
            CxxString[NativeType.ctor](this.add(0x38));
            CxxString[NativeType.ctor](this.add(0x58));
            this._messagesIndex = 0;
        }
        this.setCxxString(v, 0x38);
    }
}

export enum PackType {
    Invalid,
    Addon,
    Cached,
    CopyProtected,
    Behavior,
    PersonaPiece,
    Resources,
    Skins,
    WorldTemplate,
    Count,
}

// @nativeClass(0x88)
// export class PackIdVersion extends AbstractClass {
//     @nativeField(mce.UUID)
//     uuid:mce.UUID
//     @nativeField(SemVersion, 0x10)
//     version:SemVersion
//     @nativeField(uint8_t)
//     packType:PackType
// }

// @nativeClass(0xA8)
// export class PackInstanceId extends AbstractClass {
//     @nativeField(PackIdVersion)
//     packId:PackIdVersion;
//     @nativeField(CxxString)
//     subpackName:CxxString;
// }

// @nativeClass(0x18)
// export class ContentIdentity extends AbstractClass {
//     @nativeField(mce.UUID)
//     uuid:mce.UUID
//     @nativeField(bool_t, 0x10)
//     valid:bool_t
// }

// @nativeClass(0xF0)
// export class ResourcePackInfoData extends AbstractClass {
//     @nativeField(PackIdVersion)
//     packId:PackIdVersion;
//     @nativeField(bin64_t)
//     packSize:bin64_t;
//     @nativeField(CxxString)
//     contentKey:CxxString;
//     @nativeField(CxxString)
//     subpackName:CxxString;
//     @nativeField(ContentIdentity)
//     contentIdentity:ContentIdentity;
//     @nativeField(bool_t)
//     hasScripts:bool_t;
//     @nativeField(bool_t)
//     hasExceptions:bool_t;
// }

// @nativeClass(null)
// export class ResourcePacksInfoData extends AbstractClass {
//     @nativeField(bool_t)
//     texturePackRequired:bool_t;
//     @nativeField(bool_t)
//     hasScripts:bool_t;
//     @nativeField(bool_t)
//     hasExceptions:bool_t;
//     @nativeField(CxxVector.make(ResourcePackInfoData), 0x08)
//     addOnPacks:CxxVector<ResourcePackInfoData>;
//     @nativeField(CxxVector.make(ResourcePackInfoData), 0x20)
//     texturePacks:CxxVector<ResourcePackInfoData>;
// }

@nativeClass(null)
export class ResourcePacksInfoPacket extends Packet {
    // @nativeField(ResourcePacksInfoData)
    // data:ResourcePacksInfoData;
}

@nativeClass(null)
export class ResourcePackStackPacket extends Packet {
    // @nativeField(CxxVector.make(PackInstanceId))
    // addOnPacks:CxxVector<PackInstanceId>;
    // @nativeField(CxxVector.make(PackInstanceId))
    // texturePacks:CxxVector<PackInstanceId>;
    // @nativeField(BaseGameVersion)
    // baseGameVersion:BaseGameVersion;
    // @nativeField(bool_t)
    // texturePackRequired:bool_t;
    // @nativeField(bool_t)
    // experimental:bool_t;
}

/** @deprecated Use ResourcePackStackPacket, follow the real class name */
export const ResourcePackStacksPacket = ResourcePackStackPacket;
/** @deprecated use ResourcePackStackPacket, follow the real class name */
export type ResourcePackStacksPacket = ResourcePackStackPacket;

export enum ResourcePackResponse {
    Cancel = 1,
    Downloading,
    DownloadingFinished,
    ResourcePackStackFinished,
}

@nativeClass(null)
export class ResourcePackClientResponsePacket extends Packet {
    // @nativeField(uint8_t, 0x40)
    // response: ResourcePackResponse;
}

function textPacketVariantIndexForType(type: TextPacket.Types): number {
    switch (type) {
        case TextPacket.Types.Chat:
        case TextPacket.Types.Whisper:
        case TextPacket.Types.Announcement:
            return 1; // AuthorAndMessage
        case TextPacket.Types.Translate:
        case TextPacket.Types.Popup:
        case TextPacket.Types.JukeboxPopup:
            return 2; // MessageAndParams
        default:
            return 0; // MessageOnly
    }
}

@nativeClass(null)
export class TextPacket extends Packet {
    @nativeField(bool_t, 0x30)
    needsTranslation: bool_t;
    @nativeField(CxxString, 0x38)
    xboxUserId: CxxString;
    @nativeField(CxxString, 0x58)
    platformChatId: CxxString;
    @nativeField(uint8_t, 0xa0)
    _bodyType: uint8_t;
    @nativeField(int8_t, 0xe8)
    _bodyIndex: int8_t;

    private _switchBodyIndex(targetIdx: number): void {
        const curIdx = this._bodyIndex;
        if (curIdx === targetIdx) return;
        const savedMsg = this.message;
        const savedName = curIdx === 1 ? this.getCxxString(0xa8) : "";
        if (curIdx === 0) {
            CxxString[NativeType.dtor](this.add(0xa8));
        } else if (curIdx === 1) {
            CxxString[NativeType.dtor](this.add(0xa8));
            CxxString[NativeType.dtor](this.add(0xc8));
        } else if (curIdx === 2) {
            CxxString[NativeType.dtor](this.add(0xa8));
            CxxVector$string[NativeType.dtor](this.add(0xc8));
        }
        if (targetIdx === 0) {
            CxxString[NativeType.ctor](this.add(0xa8));
            if (savedMsg) this.setCxxString(savedMsg, 0xa8);
        } else if (targetIdx === 1) {
            CxxString[NativeType.ctor](this.add(0xa8));
            CxxString[NativeType.ctor](this.add(0xc8));
            if (savedName) this.setCxxString(savedName, 0xa8);
            if (savedMsg) this.setCxxString(savedMsg, 0xc8);
        } else if (targetIdx === 2) {
            CxxString[NativeType.ctor](this.add(0xa8));
            CxxVector$string[NativeType.ctor](this.add(0xc8));
            if (savedMsg) this.setCxxString(savedMsg, 0xa8);
        }
        this._bodyIndex = targetIdx;
    }

    get type(): TextPacket.Types {
        return this._bodyType;
    }
    set type(v: TextPacket.Types) {
        this._switchBodyIndex(textPacketVariantIndexForType(v));
        this._bodyType = v;
    }
    get name(): CxxString {
        return this._bodyIndex === 1 ? this.getCxxString(0xa8) : "";
    }
    set name(v: CxxString) {
        if (this._bodyIndex !== 1) {
            if (v.length === 0) return;
            this._switchBodyIndex(1);
        }
        this.setCxxString(v, 0xa8);
    }
    get message(): CxxString {
        if (this._bodyIndex === 1) return this.getCxxString(0xc8);
        if (this._bodyIndex === 0 || this._bodyIndex === 2) return this.getCxxString(0xa8);
        return "";
    }
    set message(v: CxxString) {
        if (this._bodyIndex === 1) {
            this.setCxxString(v, 0xc8);
        } else {
            if (this._bodyIndex !== 0 && this._bodyIndex !== 2) {
                this._switchBodyIndex(0);
            }
            this.setCxxString(v, 0xa8);
        }
    }
    get params(): CxxVector<CxxString> {
        if (this._bodyIndex !== 2) {
            this._switchBodyIndex(2);
        }
        return this.addAs(CxxVector$string, 0xc8);
    }
}
export namespace TextPacket {
    export enum Types {
        Raw,
        Chat,
        Translate,
        /** @deprecated **/
        Translated = 2,
        Popup,
        JukeboxPopup,
        Tip,
        SystemMessage,
        /** @deprecated **/
        Sytem = 6,
        Whisper,
        // /say command
        Announcement,
        TextObject,
        /** @deprecated **/
        ObjectWhisper = 9,
    }
}

@nativeClass(null)
export class SetTimePacket extends Packet {
    @nativeField(int32_t)
    time: int32_t;
}

@nativeClass(null)
export class LevelSettings extends MantleClass {
    @nativeField(int64_as_float_t)
    seed: int64_as_float_t;
    @nativeField(int32_t, 0x8)
    gameType: GameType;
    @nativeField(int32_t, 0x10)
    difficulty: Difficulty;
    @nativeField(bool_t, 0xa0)
    commandsEnabled: bool_t;
    @nativeField(bool_t, 0xa1)
    texturePacksRequired: bool_t;
    @nativeField(bool_t, 0xb4)
    customSkinsDisabled: bool_t;
}

@nativeClass(null)
export class StartGamePacket extends Packet {
    @nativeField(LevelSettings, 0x30)
    readonly settings: LevelSettings;
    @nativeField(Vec2, 0x590)
    readonly rot: Vec2;
}
@nativeClass(null)
export class AddPlayerPacket extends Packet {
    @nativeField(mce.UUID, 0x30)
    uuid: mce.UUID;
    @nativeField(CxxString, 0x40)
    name: CxxString;
    @nativeField(ActorRuntimeID, 0x60)
    runtimeId: ActorRuntimeID;
    @nativeField(CxxString, 0x68)
    platformChatId: CxxString;
    @nativeField(Vec3, 0x88)
    readonly pos: Vec3;
    @nativeField(Vec3, 0x94)
    readonly velocity: Vec3;
    @nativeField(Vec2, 0xa0)
    readonly rot: Vec2;
    @nativeField(float32_t, 0xa8)
    headYaw: float32_t;
    @nativeField(NetworkItemStackDescriptor, 0xb0)
    readonly carriedItem: NetworkItemStackDescriptor;
    @nativeField(int32_t, 0x110)
    playerGameType: GameType;
    // +0x118: std::vector<std::unique_ptr<DataItem>> (0x18 bytes)
    // +0x130: PropertySyncData (0x30 bytes)
    // +0x160: SerializedAbilitiesData (0x28 bytes)
    @nativeField(CxxVector.make(ActorLink), 0x188)
    readonly links: CxxVector<ActorLink>;
    // +0x1a0: PassengerBlockData (0x48 bytes since BDS 1.26.70)
    @nativeField(CxxString, 0x1e8)
    deviceId: CxxString;
    @nativeField(int32_t, 0x208)
    buildPlatform: BuildPlatform;
}

@nativeClass(null)
export class AddActorPacket extends Packet {
    @nativeField(ActorUniqueID, 0x30)
    entityId: ActorUniqueID;
    @nativeField(ActorRuntimeID, 0x38)
    runtimeId: ActorRuntimeID;
    @nativeField(CxxString, 0x40)
    actorType: CxxString;
    @nativeField(Vec3, 0x60)
    readonly pos: Vec3;
    @nativeField(Vec3, 0x6c)
    readonly velocity: Vec3;
    @nativeField(Vec2, 0x78)
    readonly rot: Vec2;
    @nativeField(float32_t, 0x80)
    headYaw: float32_t;
    @nativeField(float32_t, 0x84)
    bodyYaw: float32_t;
    // +0x88: std::vector<SyncedAttribute> (0x18 bytes)
    // +0xa0: std::vector<std::unique_ptr<DataItem>> (0x18 bytes)
    // +0xb8: PropertySyncData (0x30 bytes)
    @nativeField(CxxVector.make(ActorLink), 0xe8)
    readonly links: CxxVector<ActorLink>;
    // +0x100: PassengerBlockData (0x28 bytes)
}

@nativeClass(0x40)
export class RemoveActorPacket extends Packet {
    @nativeField(ActorUniqueID)
    actorId: ActorUniqueID;
}

@nativeClass(null)
export class AddItemActorPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class TakeItemActorPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class MoveActorAbsolutePacket extends Packet {
    @nativeField(ActorRuntimeID)
    actorId: ActorRuntimeID;
    @nativeField(uint8_t)
    flags: uint8_t;
    @nativeField(Vec3)
    pos: Vec3;

    /** Byte of x-rotation(pitch), to convert to normal pitch value divide it by 0.71
     * @see https://wiki.vg/Bedrock_Protocol#Data_types PlayerLocation */
    @nativeField(uint8_t)
    xRot: uint8_t;

    /** Byte of y-rotation(yaw), to convert to normal yaw value divide it by 0.71
     * @see https://wiki.vg/Bedrock_Protocol#Data_types PlayerLocation */
    @nativeField(uint8_t)
    yRot: uint8_t;

    /** Byte of z-rotation(head yaw), to convert to normal yaw value divide it by 0.71
     * @see https://wiki.vg/Bedrock_Protocol#Data_types PlayerLocation */
    @nativeField(uint8_t)
    zRot: uint8_t;
}

export namespace MoveActorAbsolutePacket {
    export enum Flags {
        hasX = 0x1,
        hasY = 0x2,
        hasZ = 0x4,
        hasPitch = 0x8,
        hasYaw = 0x10,
        hasHeadYaw = 0x20,
        onGround = 0x40,
        teleported = 0x80,
    }
}

@nativeClass(null)
export class MovePlayerPacket extends Packet {
    @nativeField(ActorRuntimeID, 0x30)
    actorId: ActorRuntimeID;
    @nativeField(Vec3, 0x38)
    readonly pos: Vec3;
    @nativeField(float32_t, 0x44)
    pitch: float32_t;
    @nativeField(float32_t, 0x48)
    yaw: float32_t;
    @nativeField(float32_t, 0x4c)
    headYaw: float32_t;
    @nativeField(uint8_t, 0x50)
    mode: uint8_t;
    @nativeField(bool_t, 0x51)
    onGround: bool_t;
    @nativeField(ActorRuntimeID, 0x58)
    ridingActorId: ActorRuntimeID;
    // +0x60..+0x68: std::optional<MovePlayerTeleportData>
    @nativeField(int32_t, 0x60)
    teleportCause: int32_t;
    @nativeField(int32_t, 0x64)
    teleportItem: int32_t;
    @nativeField(bool_t, 0x68)
    hasTeleportData: bool_t;
    @nativeField(bin64_t, 0x70)
    tick: bin64_t;
}
export namespace MovePlayerPacket {
    export enum Modes {
        Normal,
        Reset,
        Teleport,
        Pitch,
    }
}

/** @deprecated Removed from the 1.26.66 packet factory. */
@nativeClass(null)
export class PassengerJumpPacket extends Packet {
    // unknown
}

/** @deprecated use PassengerJumpPacket */
export const RiderJumpPacket = PassengerJumpPacket;
/** @deprecated use PassengerJumpPacket */
export type RiderJumpPacket = PassengerJumpPacket;

@nativeClass(null)
export class UpdateBlockPacket extends Packet {
    @nativeField(BlockPos)
    readonly blockPos: BlockPos;
    @nativeField(uint32_t)
    dataLayerId: UpdateBlockPacket.DataLayerIds;
    @nativeField(uint8_t)
    flags: UpdateBlockPacket.Flags;
    @nativeField(uint32_t)
    blockRuntimeId: uint32_t;
}
export namespace UpdateBlockPacket {
    export enum Flags {
        None,
        Neighbors,
        Network,
        All,
        NoGraphic,
        Priority = 8,
        AllPriority = 11,
    }
    export enum DataLayerIds {
        Normal,
        Liquid,
    }
}

@nativeClass(null)
export class AddPaintingPacket extends Packet {
    // unknown
}

/** @deprecated removed */
@nativeClass(null)
export class TickSyncPacket extends Packet {
    // unknown
}

/** @deprecated Removed packet, use LevelSoundEventPacket instead. */
@nativeClass(null)
export class LevelSoundEventPacketV1 extends Packet {
    // unknown
}

@nativeClass(null)
export class LevelEventPacket extends Packet {
    @nativeField(int32_t)
    eventId: int32_t;
    @nativeField(Vec3)
    readonly pos: Vec3;
    @nativeField(int32_t)
    data: int32_t;
}

@nativeClass(null)
export class BlockEventPacket extends Packet {
    @nativeField(BlockPos)
    readonly pos: BlockPos;
    @nativeField(int32_t)
    type: int32_t;
    @nativeField(int32_t)
    data: int32_t;
}

@nativeClass(null)
export class ActorEventPacket extends Packet {
    @nativeField(ActorRuntimeID, 0x30)
    actorId: ActorRuntimeID;
    @nativeField(uint8_t, 0x38)
    event: uint8_t;
    @nativeField(int32_t, 0x3c)
    data: int32_t;
    // +0x40..+0x4c: std::optional<Vec3> (engaged bool at +0x4c)
}
export namespace ActorEventPacket {
    export enum Events {
        Jump = 1,
        HurtAnimation,
        DeathAnimation,
        /** @deprecated following the official name */
        ArmSwing = 4,
        StartAttack = 4,
        StopAttack,
        TameFail,
        TameSuccess,
        ShakeWet,
        UseItem,
        EatGrassAnimation,
        FishHookBubble,
        FishHookPosition,
        FishHookHook,
        FishHookTease,
        SquidInkCloud,
        ZombieVillagerCure,
        AmbientSound,
        Respawn,
        IronGolemOfferFlower,
        IronGolemWithdrawFlower,
        LoveParticles,
        VillagerAngry,
        VillagerHappy,
        WitchSpellParticles,
        FireworkParticles,
        InLoveParticles,
        SilverfishSpawnAnimation,
        GuardianAttack,
        WitchDrinkPotion,
        WitchThrowPotion,
        MinecartTntPrimeFuse,
        CreeperPrimeFuse,
        AirSupplyExpired,
        PlayerAddXpLevels,
        ElderGuardianCurse,
        AgentArmSwing,
        EnderDragonDeath,
        DustParticles,
        ArrowShake,
        EatingItem = 57,
        BabyAnimalFeed = 60,
        DeathSmokeCloud,
        CompleteTrade,
        RemoveLeash,
        ConsumeTotem = 65,
        /** @deprecated following the official name */
        PlayerCheckTreasureHunterAchievement = 66,
        UpdateStructureFeature = 66,
        EntitySpawn, // by player
        DragonPuke,
        ItemEntityMerge,
        StartSwim,
        BalloonPop,
        TreasureHunt,
        AgentSummon,
        ChargedCrossbow,
        Fall,
        ActorGrowUp,
        VibrationDetected,
        DrinkMilk,
    }
}

@nativeClass(null)
export class MobEffectPacket extends Packet {
    // unknown
}

@nativeClass(null)
class AttributeModifier extends AbstractClass {}

@nativeClass(0x68) // BDS 1.26.70: the HashedString grew to 0x38 bytes
export class AttributeData extends NativeClass {
    @nativeField(float32_t, 0x00)
    current: number;
    @nativeField(float32_t, 0x04)
    min: number;
    @nativeField(float32_t, 0x08)
    max: number;
    @nativeField(float32_t, 0x0c)
    default: number;
    @nativeField(float32_t, 0x10)
    defaultMin: number;
    @nativeField(float32_t, 0x14)
    defaultMax: number;
    @nativeField(HashedString, 0x18)
    readonly name: HashedString;
    // TODO: clarify dummy, it seems CxxVector
    @nativeField(AttributeModifier.ref(), 0x50)
    _dummy1: AttributeModifier | null;
    @nativeField(AttributeModifier.ref(), 0x58)
    _dummy2: AttributeModifier | null;
    @nativeField(AttributeModifier.ref(), 0x60)
    _dummy3: AttributeModifier | null;

    [NativeType.ctor](): void {
        this.min = 0;
        this.max = 0;
        this.current = 0;
        this.default = 0;
        this.defaultMin = 0;
        this.defaultMax = 0;
        this._dummy1 = null;
        this._dummy2 = null;
        this._dummy3 = null;
    }
}

@nativeClass(null)
export class UpdateAttributesPacket extends Packet {
    @nativeField(ActorRuntimeID, 0x30)
    actorId: ActorRuntimeID;
    @nativeField(CxxVector.make<AttributeData>(AttributeData), 0x38)
    readonly attributes: CxxVector<AttributeData>;
    @nativeField(uint64_as_float_t, 0x50)
    tick: uint64_as_float_t;
}

@nativeClass(null)
export class InventoryTransactionPacket extends Packet {
    @nativeField(uint32_t, 0x38)
    legacyRequestId: uint32_t; // mLegacyRequestId.mRawId at 0x38
    @nativeField(ComplexInventoryTransaction.ref(), 0x170)
    transaction: ComplexInventoryTransaction | null;
}

@nativeClass(null)
export class MobEquipmentPacket extends Packet {
    @nativeField(ActorRuntimeID, 0x30)
    runtimeId: ActorRuntimeID;
    @nativeField(NetworkItemStackDescriptor, 0x38)
    readonly item: NetworkItemStackDescriptor;
    @nativeField(int32_t, 0x98)
    slot: int32_t;
    @nativeField(int32_t, 0x9c)
    selectedSlot: int32_t;
    @nativeField(uint8_t, 0xa0)
    containerId: ContainerId;
}

@nativeClass(null)
export class MobArmorEquipmentPacket extends Packet {
    // I need some tests, I do not know when this packet is sent
    // @nativeField(NetworkItemStackDescriptor)
    // head:NetworkItemStackDescriptor;
    // @nativeField(NetworkItemStackDescriptor, {ghost: true})
    // chest:NetworkItemStackDescriptor;
    // @nativeField(NetworkItemStackDescriptor)
    // torso:NetworkItemStackDescriptor; // Found 'torso' instead of 'chest' in IDA
    // @nativeField(NetworkItemStackDescriptor)
    // legs:NetworkItemStackDescriptor;
    // @nativeField(NetworkItemStackDescriptor)
    // feet:NetworkItemStackDescriptor;
    // @nativeField(ActorRuntimeID)
    // runtimeId:ActorRuntimeID;
}

@nativeClass(null)
export class InteractPacket extends Packet {
    @nativeField(uint8_t, 0x30)
    action: uint8_t;
    @nativeField(ActorRuntimeID, 0x38)
    actorId: ActorRuntimeID;
    // +0x40..+0x4c: std::optional<Vec3> (engaged bool at +0x4c)
    @nativeField(Vec3, 0x40)
    readonly pos: Vec3;
    @nativeField(bool_t, 0x4c)
    hasPos: bool_t;
}
export namespace InteractPacket {
    export enum Actions {
        LeaveVehicle = 3,
        Mouseover,
        OpenNPC,
        OpenInventory,
    }
}

@nativeClass(null)
export class BlockPickRequestPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ActorPickRequestPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class PlayerActionPacket extends Packet {
    @nativeField(BlockPos)
    readonly pos: BlockPos;
    @nativeField(BlockPos)
    readonly resultPos: BlockPos;
    @nativeField(int32_t)
    face: int32_t;
    @nativeField(int32_t)
    action: PlayerActionPacket.Actions;
    @nativeField(ActorRuntimeID)
    actorId: ActorRuntimeID;
}
export namespace PlayerActionPacket {
    export enum Actions {
        /** @deprecated */
        StartBreak,
        /** @deprecated */
        AbortBreak,
        /** @deprecated */
        StopBreak,
        GetUpdatedBlock,
        /** @deprecated */
        DropItem,
        StartSleeping,
        StopSleeping,
        Respawn,
        /** @deprecated */
        Jump,
        /** @deprecated */
        StartSprint,
        /** @deprecated */
        StopSprint,
        /** @deprecated */
        StartSneak,
        /** @deprecated */
        StopSneak,
        CreativePlayerDestroyBlock,
        DimensionChangeAck,
        /** @deprecated */
        StartGlide,
        /** @deprecated */
        StopGlide,
        /** @deprecated */
        BuildDenied,
        CrackBreak,
        /** @deprecated */
        ChangeSkin,
        /** @deprecated */
        SetEnchantmentSeed,
        /** @deprecated */
        StartSwimming,
        /** @deprecated */
        StopSwimming,
        StartSpinAttack,
        StopSpinAttack,
        InteractBlock,
        PredictDestroyBlock,
        ContinueDestroyBlock,
        StartItemUseOn,
        StopItemUseOn,
    }
}

@nativeClass(null)
export class EntityFallPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class HurtArmorPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SetActorDataPacket extends Packet {
    @nativeField(ActorRuntimeID, 0x30)
    runtimeId: ActorRuntimeID;
    // +0x38: std::vector<std::unique_ptr<DataItem>> (0x18 bytes)
    // +0x50: PropertySyncData (0x30 bytes)
    @nativeField(uint64_as_float_t, 0x80)
    tick: uint64_as_float_t;
}

@nativeClass(null)
export class SetActorMotionPacket extends Packet {
    @nativeField(ActorRuntimeID, 0x30)
    runtimeId: ActorRuntimeID;
    @nativeField(Vec3, 0x38)
    motion: Vec3;
    @nativeField(uint64_as_float_t, 0x48)
    tick: uint64_as_float_t;
}

@nativeClass(null)
export class SetActorLinkPacket extends Packet {
    @nativeField(ActorLink)
    link: ActorLink;
}

@nativeClass(null)
export class SetHealthPacket extends Packet {
    @nativeField(int32_t, 0x30)
    health: int32_t;
}

@nativeClass(null)
export class SetSpawnPositionPacket extends Packet {
    @nativeField(BlockPos)
    pos: BlockPos;
    @nativeField(int32_t)
    spawnType: int32_t;
    @nativeField(int32_t)
    dimension: int32_t;
    @nativeField(BlockPos)
    causingBlockPos: BlockPos;
}

@nativeClass(null)
export class AnimatePacket extends Packet {
    @nativeField(ActorRuntimeID, 0x30)
    actorId: ActorRuntimeID;
    @nativeField(uint8_t, 0x38)
    action: uint8_t;
    @nativeField(float32_t, 0x3c)
    rowingTime: float32_t;
}
export namespace AnimatePacket {
    export enum Actions {
        SwingArm = 1,
        WakeUp = 3,
        CriticalHit,
        MagicCriticalHit,
        RowRight = 128,
        RowLeft,
    }
}

@nativeClass(null)
export class RespawnPacket extends Packet {
    @nativeField(Vec3)
    pos: Vec3;
    @nativeField(uint8_t)
    state: uint8_t;
    @nativeField(ActorRuntimeID)
    runtimeId: ActorRuntimeID | null;
}

@nativeClass(null)
export class ContainerOpenPacket extends Packet {
    /** @deprecated */
    @nativeField(uint8_t, { ghost: true })
    windowId: uint8_t;
    @nativeField(uint8_t)
    containerId: ContainerId;
    @nativeField(int8_t)
    type: ContainerType;
    @nativeField(BlockPos)
    readonly pos: BlockPos;
    @nativeField(int64_as_float_t, { ghost: true })
    entityUniqueIdAsNumber: int64_as_float_t;
    @nativeField(bin64_t)
    entityUniqueId: bin64_t;
}

@nativeClass(null)
export class ContainerClosePacket extends Packet {
    /** @deprecated */
    @nativeField(uint8_t, { offset: 0x30, ghost: true })
    windowId: uint8_t;
    @nativeField(uint8_t, 0x30)
    containerId: ContainerId;
    @nativeField(int8_t, 0x31)
    containerType: ContainerType;
    @nativeField(bool_t, 0x32)
    server: bool_t;
}

@nativeClass(null)
export class PlayerHotbarPacket extends Packet {
    @nativeField(uint32_t)
    selectedSlot: uint32_t;
    @nativeField(bool_t)
    selectHotbarSlot: bool_t;
    /** @deprecated */
    @nativeField(uint8_t, { ghost: true })
    windowId: uint8_t;
    @nativeField(uint8_t)
    containerId: ContainerId;
}

@nativeClass(null)
export class InventoryContentPacket extends Packet {
    @nativeField(uint8_t, 0x30)
    containerId: ContainerId;
    @nativeField(CxxVector.make(NetworkItemStackDescriptor), 0xa0)
    readonly slots: CxxVector<NetworkItemStackDescriptor>;
}

@nativeClass(0x118)
export class InventorySlotPacket extends Packet {
    @nativeField(uint8_t, 0x30)
    containerId: ContainerId;
    @nativeField(uint32_t, 0x34)
    slot: uint32_t;
    @nativeField(NetworkItemStackDescriptor, 0xb0)
    descriptor: NetworkItemStackDescriptor;
}

@nativeClass(null)
export class ContainerSetDataPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class CraftingDataPacket extends Packet {
    // unknown
}

/** @deprecated removed */
@nativeClass(null)
export class CraftingEventPacket extends Packet {
    @nativeField(uint8_t)
    containerId: ContainerId;
    @nativeField(int32_t, 0x34)
    containerType: ContainerType;
    @nativeField(mce.UUID)
    recipeId: mce.UUID;
    @nativeField(CxxVector.make(NetworkItemStackDescriptor))
    readonly inputItems: CxxVector<NetworkItemStackDescriptor>;
    @nativeField(CxxVector.make(NetworkItemStackDescriptor))
    readonly outputItems: CxxVector<NetworkItemStackDescriptor>;
}

@nativeClass(null)
export class GuiDataPickItemPacket extends Packet {
    // unknown
}

/**
 * @deprecated removed
 */
@nativeClass()
export class AdventureSettingsPacket extends Packet {
    @nativeField(uint32_t)
    flag1: uint32_t;
    @nativeField(uint32_t)
    commandPermission: uint32_t;
    @nativeField(uint32_t, 0x38)
    flag2: uint32_t;
    @nativeField(uint32_t)
    playerPermission: uint32_t;
    @nativeField(ActorUniqueID)
    actorId: ActorUniqueID;
    @nativeField(uint32_t, 0x4c)
    customFlag: uint32_t;
}

@nativeClass(null)
export class BlockActorDataPacket extends Packet {
    @nativeField(BlockPos)
    readonly pos: BlockPos;
    @nativeField(CompoundTag, 0x40)
    readonly data: CompoundTag;
}

/** @deprecated Removed from the 1.26.66 packet factory. */
@nativeClass(null)
export class PlayerInputPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class LevelChunkPacket extends Packet {
    // accessed from LevelChunkPacket::write
    @nativeField(ChunkPos, 0x30)
    readonly pos: ChunkPos;
    @nativeField(int32_t, 0x38)
    dimensionId: int32_t;
    @nativeField(uint32_t, 0x3c)
    subChunksCount: uint32_t;
    @nativeField(bool_t, 0x48)
    cacheEnabled: bool_t;
    @nativeField(CxxString, 0x68)
    serializedChunk: CxxString;
}

@nativeClass(null)
export class SetCommandsEnabledPacket extends Packet {
    @nativeField(bool_t)
    commandsEnabled: bool_t;
}

@nativeClass(null)
export class SetDifficultyPacket extends Packet {
    @nativeField(uint32_t)
    difficulty: Difficulty;
}

@nativeClass(null)
export class ChangeDimensionPacket extends Packet {
    @nativeField(uint32_t)
    dimensionId: uint32_t;
    @nativeField(float32_t)
    x: float32_t;
    @nativeField(float32_t)
    y: float32_t;
    @nativeField(float32_t)
    z: float32_t;
    @nativeField(bool_t)
    respawn: bool_t;
}

@nativeClass(null)
export class SetPlayerGameTypePacket extends Packet {
    @nativeField(int32_t)
    playerGameType: GameType;
}

@nativeClass(0xc8)
export class PlayerListEntry extends AbstractClass {
    @nativeField(ActorUniqueID, 0x00)
    id: ActorUniqueID;
    @nativeField(mce.UUID, 0x08)
    uuid: mce.UUID;
    @nativeField(CxxString, 0x18)
    name: CxxString;
    @nativeField(CxxString, 0x38)
    xuid: CxxString;
    @nativeField(CxxString, 0x58)
    playFabId: CxxString;
    @nativeField(CxxString, 0x78)
    platformOnlineId: CxxString;
    @nativeField(int32_t, 0x98)
    buildPlatform: BuildPlatform;
    @nativeField(SerializedSkin.ref(), 0xa0)
    readonly skin: SerializedSkin;

    static constructWith(player: Player): PlayerListEntry {
        abstract();
    }
    /** @deprecated Use {@link constructWith()} instead  */
    static create(player: Player): PlayerListEntry {
        return PlayerListEntry.constructWith(player);
    }
}
PlayerListEntry.prototype[NativeType.dtor] = procHacker.js("??1PlayerListEntry@@QEAA@XZ", VoidPointer, { this: PlayerListEntry });
PlayerListEntry.prototype[NativeType.ctor] = procHacker.js("??0PlayerListEntry@@QEAA@XZ", VoidPointer, { this: PlayerListEntry });
PlayerListEntry.prototype[NativeType.ctor_copy] = function (from) {
    this[NativeType.ctor]();
    this.uuid = from.uuid;
};

@nativeClass(null)
export class PlayerListPacket extends Packet {
    /**
     * @deprecated In BDS 1.26, +0x30 is `std::vector<std::variant<RemoveEntry, AddEntry>>`
     * (element stride 0xd8), not `CxxVector<PlayerListEntry>` (stride 0xc8).
     */
    @nativeField(CxxVector.make(PlayerListEntry), 0x30)
    readonly entries: CxxVector<PlayerListEntry>;

    /**
     * @deprecated In BDS 1.26, action is stored per-entry inside the variant at +0x30;
     * +0x48 is `mSerializationMode` (int32) and must not be overwritten.
     */
    get action(): uint8_t {
        const begin = this.getPointer(0x30);
        const end = this.getPointer(0x38);
        if (!begin.equalsptr(end)) {
            return begin.getUint8(0);
        }
        return 0;
    }
    set action(_v: uint8_t) {
        // no-op in 1.26: action is encoded per entry in std::variant<RemoveEntry, AddEntry>
    }
}

@nativeClass(null)
export class SimpleEventPacket extends Packet {
    @nativeField(uint16_t)
    subtype: uint16_t;
}

@nativeClass(null)
export class LegacyTelemetryEventPacket extends Packet {
    // unknown
}

/** @deprecated Use LegacyTelemetryEventPacket instead, to match the official class name*/
export const EventPacket = LegacyTelemetryEventPacket;
/** @deprecated Use LegacyTelemetryEventPacket instead, to match the official class name*/
export type EventPacket = LegacyTelemetryEventPacket;
/** @deprecated Use EventPacket instead, to match the official class name*/
export const TelemetryEventPacket = EventPacket;
/** @deprecated Use EventPacket instead, to match the official class name*/
export type TelemetryEventPacket = EventPacket;

@nativeClass(null)
export class SpawnExperienceOrbPacket extends Packet {
    @nativeField(Vec3)
    readonly pos: Vec3;
    @nativeField(int32_t)
    amount: int32_t;
}

@nativeClass(null)
export class ClientboundMapItemDataPacket extends Packet {
    // unknown
}

/** @deprecated Use ClientboundMapItemDataPacket instead, to match the official class name*/
export const MapItemDataPacket = ClientboundMapItemDataPacket;
/** @deprecated Use ClientboundMapItemDataPacket instead, to match the official class name*/
export type MapItemDataPacket = ClientboundMapItemDataPacket;
/** @deprecated Use ClientboundMapItemDataPacket instead, to match the official class name*/
export const ClientboundMapItemData = ClientboundMapItemDataPacket;
/** @deprecated Use ClientboundMapItemDataPacket instead, to match the official class name*/
export type ClientboundMapItemData = ClientboundMapItemDataPacket;

@nativeClass(null)
export class MapInfoRequestPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class RequestChunkRadiusPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ChunkRadiusUpdatedPacket extends Packet {
    // unknown
}

/**
 * @deprecated removed
 */
@nativeClass(null)
export class ItemFrameDropItemPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class GameRulesChangedPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class CameraPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class BossEventPacket extends Packet {
    /** Unique ID of the boss */
    @nativeField(bin64_t, 0x30)
    entityUniqueId: bin64_t;
    @nativeField(uint8_t, 0x38)
    type: uint8_t;
    @nativeField(CxxString, 0x40)
    title: CxxString;
    @nativeField(float32_t, 0x88)
    healthPercent: float32_t;
    @nativeField(uint8_t, 0x8c)
    color: BossEventPacket.Colors;
    @nativeField(uint8_t, 0x8d)
    overlay: BossEventPacket.Overlay;
    /** @deprecated removed in 1.26 */
    get playerUniqueId(): bin64_t {
        return this.entityUniqueId;
    }
    set playerUniqueId(_v: bin64_t) {
        // no-op in 1.26
    }
}
export namespace BossEventPacket {
    export enum Types {
        Show,
        RegisterPlayer,
        Hide,
        UnregisterPlayer,
        HealthPercent,
        Title,
        Properties,
        Style,
    }

    export enum Colors {
        Pink,
        Blue,
        Red,
        Green,
        Yellow,
        Purple,
        White,
    }

    export enum Overlay {
        Progress,
        Notched6,
        Notched10,
        Notched12,
        Notched20,
    }
}

@nativeClass(null)
export class ShowCreditsPacket extends Packet {
    @nativeField(ActorRuntimeID)
    runtimeId: ActorRuntimeID;
    @nativeField(uint32_t)
    state: ShowCreditsPacket.CreditsState;
}

export namespace ShowCreditsPacket {
    export enum CreditsState {
        StartCredits,
        EndCredits,
    }
}

@nativeClass()
class AvailableCommandsParamData extends NativeClass {
    @nativeField(CxxString)
    paramName: CxxString;
    @nativeField(int32_t)
    paramType: int32_t;
    @nativeField(bool_t)
    isOptional: bool_t;
    @nativeField(uint8_t)
    flags: uint8_t;
}

@nativeClass(0x20)
class AvailableCommandsOverloadData extends NativeClass {
    @nativeField(CxxVector.make(AvailableCommandsParamData))
    readonly parameters: CxxVector<AvailableCommandsParamData>;
    @nativeField(bool_t)
    isChaining: bool_t;
}

@nativeClass(0x80)
class AvailableCommandsCommandData extends AbstractClass {
    @nativeField(CxxString)
    name: CxxString;
    @nativeField(CxxString)
    description: CxxString;
    @nativeField(uint16_t) // 40
    flags: uint16_t;
    @nativeField(uint8_t) // 42
    permission: uint8_t;
    /** @deprecated use overloads */
    @nativeField(CxxVector.make(CxxVector.make(CxxStringWith8Bytes)), {
        ghost: true,
    })
    readonly parameters: CxxVector<CxxVector<CxxString>>;
    @nativeField(CxxVector.make(AvailableCommandsOverloadData))
    readonly overloads: CxxVector<AvailableCommandsOverloadData>; // 48

    // @nativeField(CxxVector.make(unknown))
    // readonly unknown vector: CxxVector<unknown>; // 60

    @nativeField(int32_t, 0x78) // 78
    aliases: int32_t;
}

@nativeClass(0x38)
class AvailableCommandsEnumData extends AbstractClass {}

@nativeClass(null)
export class AvailableCommandsPacket extends Packet {
    @nativeField(CxxVector$string)
    readonly enumValues: CxxVector<CxxString>;
    @nativeField(CxxVector$string)
    readonly postfixes: CxxVector<CxxString>;
    @nativeField(CxxVector.make(AvailableCommandsEnumData))
    readonly enums: CxxVector<AvailableCommandsEnumData>;

    // unknown vectors

    @nativeField(CxxVector.make(AvailableCommandsCommandData), 0xa8)
    readonly commands: CxxVector<AvailableCommandsCommandData>;
}
export namespace AvailableCommandsPacket {
    export type CommandData = AvailableCommandsCommandData;
    export const CommandData = AvailableCommandsCommandData;
    export type EnumData = AvailableCommandsEnumData;
    export const EnumData = AvailableCommandsEnumData;
}

@nativeClass(null)
export class CommandRequestPacket extends Packet {
    @nativeField(CxxString)
    command: CxxString;
}

@nativeClass(null)
export class CommandBlockUpdatePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class CommandOutputPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class UpdateTradePacket extends Packet {
    @nativeField(uint8_t, 0x30)
    containerId: ContainerId;
    @nativeField(uint8_t, 0x31)
    containerType: ContainerType;
    @nativeField(CxxString, 0x38)
    displayName: CxxString;
    @nativeField(int32_t, 0x58)
    size: int32_t;
    @nativeField(int32_t, 0x5c)
    traderTier: int32_t;
    @nativeField(ActorUniqueID, 0x60)
    entityId: ActorUniqueID;
    @nativeField(ActorUniqueID, 0x68)
    lastTradingPlayer: ActorUniqueID;
    @nativeField(CompoundTag, 0x70)
    data: CompoundTag;
    @nativeField(bool_t, 0x88)
    useNewTradeScreen: bool_t;
    @nativeField(bool_t, 0x89)
    usingEconomyTrade: bool_t;
}

@nativeClass(null)
export class UpdateEquipPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ResourcePackDataInfoPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ResourcePackChunkDataPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ResourcePackChunkRequestPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class TransferPacket extends Packet {
    @nativeField(CxxString, 0x30)
    address: CxxString;
    @nativeField(uint16_t, 0x50)
    port: uint16_t;
    @nativeField(bool_t, 0x52)
    reloadWorld: bool_t;
    // +0x58..+0x150: std::optional<GatheringsConfigurationJoinInfo> (engaged bool at +0x150)
}

@nativeClass(null)
export class PlaySoundPacket extends Packet {
    @nativeField(CxxString, 0x30)
    soundName: CxxString;
    /**
     * coordinates that are 8 times larger.
     * packet.pos.x = pos.x * 8
     */
    @nativeField(BlockPos, 0x50)
    readonly pos: BlockPos;
    @nativeField(float32_t, 0x5c)
    volume: float32_t;
    @nativeField(float32_t, 0x60)
    pitch: float32_t;
    @nativeField(int32_t, 0x64)
    loopCount: int32_t;
    // +0x68..+0x70: std::optional<uint64> serverSoundHandle (engaged bool at +0x70)
    @nativeField(bool_t, 0x78)
    bypassListenerRangeCheck: bool_t;
    // +0x7c..+0x80: std::optional<float> (engaged bool at +0x80)
}

@nativeClass(null)
export class StopSoundPacket extends Packet {
    @nativeField(CxxString, 0x30)
    soundName: CxxString;
    @nativeField(bool_t, 0x50)
    stopAll: bool_t;
    @nativeField(bool_t, 0x51)
    stopMusicLegacy: bool_t;
}

/**
 * @remark use ServerPlayer.sendTitle instead of sending it.
 */
@nativeClass(null)
export class SetTitlePacket extends Packet {
    @nativeField(int32_t, 0x30)
    type: int32_t;
    @nativeField(CxxString, 0x38)
    text: CxxString;
    @nativeField(CxxString, 0x58)
    filteredText: CxxString;
    @nativeField(int32_t, 0x78)
    fadeInTime: int32_t;
    @nativeField(int32_t, 0x7c)
    stayTime: int32_t;
    @nativeField(int32_t, 0x80)
    fadeOutTime: int32_t;
    @nativeField(CxxString, 0x88)
    xuid: CxxString;
    @nativeField(CxxString, 0xa8)
    platformOnlineId: CxxString;
}
export namespace SetTitlePacket {
    export enum Types {
        Clear,
        Reset,
        Title,
        Subtitle,
        Actionbar,
        AnimationTimes,
    }
}

@nativeClass(null)
export class AddBehaviorTreePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class StructureBlockUpdatePacket extends Packet {
    // unknown
}

/** @deprecated This packet only works on partnered servers.*/
@nativeClass(null)
export class ShowStoreOfferPacket extends Packet {
    // unknown
}

/** @deprecated This packet only works on partnered servers.*/
@nativeClass(null)
export class PurchaseReceiptPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class PlayerSkinPacket extends Packet {
    @nativeField(mce.UUID, 0x30)
    uuid: mce.UUID;
    @nativeField(SerializedSkin.ref(), 0x40)
    readonly skin: SerializedSkin;
    @nativeField(CxxString, 0x50)
    localizedNewSkinName: CxxString;
    @nativeField(CxxString, 0x70)
    localizedOldSkinName: CxxString;
}

@nativeClass(null)
export class SubClientLoginPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class AutomationClientConnectPacket extends Packet {
    // unknown
}

/** @deprecated Use AutomationClientConnectPacket instead, to match the official class name*/
export const WSConnectPacket = AutomationClientConnectPacket;
/** @deprecated Use AutomationClientConnectPacket instead, to match the official class name*/
export type WSConnectPacket = AutomationClientConnectPacket;

@nativeClass(null)
export class SetLastHurtByPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class BookEditPacket extends Packet {
    // 1.26.66.1 BookEditPacketPayload (size 0xa8):
    // +0x30: int32 mBookSlot
    // +0x38..+0x98: std::variant<ReplacePage, AddPage, DeletePage, SwapPages, Finalize> (index at +0x98)
    //   0/1 ReplacePage/AddPage: +0x38 int32 pageIndex, +0x40 CxxString text, +0x60 CxxString photoName
    //   2 DeletePage: +0x38 int32 pageIndex
    //   3 SwapPages: +0x38 int32 pageIndex, +0x3c int32 secondaryPageIndex
    //   4 Finalize (SignBook): +0x38 CxxString title, +0x58 CxxString author, +0x78 CxxString xuid
    @nativeField(int32_t, 0x30)
    inventorySlot: int32_t;
    @nativeField(int8_t, 0x98)
    _opIndex: int8_t;

    private _switchOpIndex(targetIdx: number): void {
        const curIdx = this._opIndex;
        if (curIdx === targetIdx) return;
        if (curIdx === 0 || curIdx === 1) {
            CxxString[NativeType.dtor](this.add(0x40));
            CxxString[NativeType.dtor](this.add(0x60));
        } else if (curIdx === 4) {
            CxxString[NativeType.dtor](this.add(0x38));
            CxxString[NativeType.dtor](this.add(0x58));
            CxxString[NativeType.dtor](this.add(0x78));
        }
        if (targetIdx === 0 || targetIdx === 1) {
            this.setInt32(0, 0x38);
            CxxString[NativeType.ctor](this.add(0x40));
            CxxString[NativeType.ctor](this.add(0x60));
        } else if (targetIdx === 2) {
            this.setInt32(0, 0x38);
        } else if (targetIdx === 3) {
            this.setInt32(0, 0x38);
            this.setInt32(0, 0x3c);
        } else if (targetIdx === 4) {
            CxxString[NativeType.ctor](this.add(0x38));
            CxxString[NativeType.ctor](this.add(0x58));
            CxxString[NativeType.ctor](this.add(0x78));
        }
        this._opIndex = targetIdx;
    }

    get type(): BookEditPacket.Types {
        return this._opIndex;
    }
    set type(v: BookEditPacket.Types) {
        if (v >= 0 && v <= 4) {
            this._switchOpIndex(v);
        }
    }
    get pageNumber(): int32_t {
        return this._opIndex >= 0 && this._opIndex <= 3 ? this.getInt32(0x38) : 0;
    }
    set pageNumber(v: int32_t) {
        if (this._opIndex >= 0 && this._opIndex <= 3) {
            this.setInt32(v, 0x38);
        }
    }
    get secondaryPageNumber(): int32_t {
        return this._opIndex === 3 ? this.getInt32(0x3c) : 0;
    }
    set secondaryPageNumber(v: int32_t) {
        if (this._opIndex !== 3) {
            this._switchOpIndex(3);
        }
        this.setInt32(v, 0x3c);
    }
    get text(): CxxString {
        if (this._opIndex === 0 || this._opIndex === 1) return this.getCxxString(0x40);
        if (this._opIndex === 4) return this.getCxxString(0x38);
        return "";
    }
    set text(v: CxxString) {
        if (this._opIndex === 0 || this._opIndex === 1) {
            this.setCxxString(v, 0x40);
        } else if (this._opIndex === 4) {
            this.setCxxString(v, 0x38);
        } else {
            this._switchOpIndex(0);
            this.setCxxString(v, 0x40);
        }
    }
    get photoName(): CxxString {
        return this._opIndex === 0 || this._opIndex === 1 ? this.getCxxString(0x60) : "";
    }
    set photoName(v: CxxString) {
        if (this._opIndex !== 0 && this._opIndex !== 1) {
            this._switchOpIndex(0);
        }
        this.setCxxString(v, 0x60);
    }
    get title(): CxxString {
        return this._opIndex === 4 ? this.getCxxString(0x38) : "";
    }
    set title(v: CxxString) {
        if (this._opIndex !== 4) {
            this._switchOpIndex(4);
        }
        this.setCxxString(v, 0x38);
    }
    get author(): CxxString {
        return this._opIndex === 4 ? this.getCxxString(0x58) : "";
    }
    set author(v: CxxString) {
        if (this._opIndex !== 4) {
            if (v.length === 0) return;
            this._switchOpIndex(4);
        }
        this.setCxxString(v, 0x58);
    }
    get xuid(): CxxString {
        return this._opIndex === 4 ? this.getCxxString(0x78) : "";
    }
    set xuid(v: CxxString) {
        if (this._opIndex !== 4) {
            if (v.length === 0) return;
            this._switchOpIndex(4);
        }
        this.setCxxString(v, 0x78);
    }
}
export namespace BookEditPacket {
    export enum Types {
        ReplacePage,
        AddPage,
        DeletePage,
        SwapPages,
        SignBook,
    }
}

@nativeClass(null)
export class NpcRequestPacket extends Packet {
    @nativeField(ActorRuntimeID)
    runtimeId: ActorRuntimeID;
    @nativeField(uint8_t)
    requestType: NpcRequestPacket.RequestType;
    @nativeField(CxxString)
    command: CxxString;
    @nativeField(uint8_t)
    actionType: NpcRequestPacket.ActionType;
    @nativeField(CxxString)
    sceneName: CxxString;
}

export namespace NpcRequestPacket {
    export enum RequestType {
        SetActions,
        ExecuteAction,
        ExecuteClosingCommands,
        SetName,
        SetAction,
        SetSkin,
        SetInteractionText,
    }
    export enum ActionType {
        SetActions,
        ExecuteAction,
        ExecuteClosingCommands,
        SetName,
        SetAction,
        SetSkin,
        SetInteractionText,
        ExecuteOpeningCommands,
    }
}

/** @deprecated Only usable in Education Edition, Bedrock will not display the photo. */
@nativeClass(null)
export class PhotoTransferPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ModalFormRequestPacket extends Packet {
    @nativeField(uint32_t)
    id: uint32_t;
    @nativeField(CxxString)
    content: CxxString;
}

/** @deprecated use ModalFormRequestPacket, follow the real class name */
export const ShowModalFormPacket = ModalFormRequestPacket;
/** @deprecated use ModalFormRequestPacket, follow the real class name */
export type ShowModalFormPacket = ModalFormRequestPacket;

@nativeClass(null)
export class ModalFormResponsePacket extends Packet {
    @nativeField(uint32_t)
    id: uint32_t;
    @nativeField(CxxOptional.make(JsonValue))
    response: CxxOptional<JsonValue>;
    @nativeField(CxxOptional.make(uint8_t))
    cancelationReason: CxxOptional<Form.CancelationReason>;
}

@nativeClass(null)
export class ServerSettingsRequestPacket extends Packet {
    // no data
}

@nativeClass(null)
export class ServerSettingsResponsePacket extends Packet {
    @nativeField(uint32_t)
    id: uint32_t;
    @nativeField(CxxString)
    content: CxxString;
}

@nativeClass(null)
export class ShowProfilePacket extends Packet {
    @nativeField(CxxString)
    xuid: CxxString;
}

@nativeClass(null)
export class SetDefaultGameTypePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class RemoveObjectivePacket extends Packet {
    @nativeField(CxxString)
    objectiveName: CxxString;
}

@nativeClass(null)
export class SetDisplayObjectivePacket extends Packet {
    @nativeField(CxxString)
    displaySlot: "list" | "sidebar" | "belowname" | "" | DisplaySlot;
    @nativeField(CxxString)
    objectiveName: CxxString;
    @nativeField(CxxString)
    displayName: CxxString;
    @nativeField(CxxString)
    criteriaName: "dummy" | "";
    @nativeField(uint8_t)
    sortOrder: ObjectiveSortOrder;
}

@nativeClass(0x60)
export class ScorePacketInfo extends NativeClass {
    @nativeField(ScoreboardId, 0x00)
    scoreboardId: ScoreboardId;
    @nativeField(CxxString, 0x10)
    objectiveName: CxxString;
    @nativeField(int32_t, 0x30)
    score: int32_t;
    @nativeField(bin64_t, { offset: 0x38, ghost: true })
    playerEntityUniqueId: bin64_t;
    @nativeField(bin64_t, { offset: 0x38, ghost: true })
    entityUniqueId: bin64_t;
    @nativeField(int8_t, 0x58)
    _variantIndex: int8_t;

    [NativeType.ctor](): void {
        CxxString[NativeType.ctor](this.add(0x38));
        this._variantIndex = ScorePacketInfo.Type.FAKE_PLAYER;
    }
    [NativeType.dtor](): void {
        if (this._variantIndex === ScorePacketInfo.Type.FAKE_PLAYER) {
            CxxString[NativeType.dtor](this.add(0x38));
        }
    }
    [NativeType.ctor_copy](from: ScorePacketInfo): void {
        this.copyFrom(from, 0x10, 0x00, 0x00);
        CxxString[NativeType.ctor_copy](this.add(0x10), from.add(0x10));
        this.score = from.score;
        this._variantIndex = from._variantIndex;
        if (from._variantIndex === ScorePacketInfo.Type.FAKE_PLAYER) {
            CxxString[NativeType.ctor_copy](this.add(0x38), from.add(0x38));
        } else {
            this.copyFrom(from, 0x20, 0x38, 0x38);
        }
    }

    get type(): ScorePacketInfo.Type {
        return this._variantIndex;
    }
    set type(v: ScorePacketInfo.Type) {
        if (this._variantIndex === v) return;
        if (this._variantIndex === ScorePacketInfo.Type.FAKE_PLAYER) {
            CxxString[NativeType.dtor](this.add(0x38));
        } else if (v === ScorePacketInfo.Type.FAKE_PLAYER) {
            CxxString[NativeType.ctor](this.add(0x38));
        }
        this._variantIndex = v;
    }
    get customName(): CxxString {
        return this._variantIndex === ScorePacketInfo.Type.FAKE_PLAYER ? this.getCxxString(0x38) : "";
    }
    set customName(v: CxxString) {
        if (this._variantIndex !== ScorePacketInfo.Type.FAKE_PLAYER) {
            this.type = ScorePacketInfo.Type.FAKE_PLAYER;
        }
        this.setCxxString(v, 0x38);
    }
}

export namespace ScorePacketInfo {
    export enum Type {
        PLAYER = 1,
        ENTITY = 2,
        FAKE_PLAYER = 3,
    }
}

@nativeClass(null)
export class SetScorePacket extends Packet {
    @nativeField(CxxVector.make(ScorePacketInfo), 0x30)
    readonly entries: CxxVector<ScorePacketInfo>;

    get type(): uint8_t {
        if (this.entries.size() > 0 && this.entries.get(0)._variantIndex === 0) {
            return SetScorePacket.Type.REMOVE;
        }
        return SetScorePacket.Type.CHANGE;
    }
    set type(_v: uint8_t) {
        // In 1.26, change/remove is encoded per entry in std::variant
    }
}

export namespace SetScorePacket {
    export enum Type {
        CHANGE = 0,
        REMOVE = 1,
    }
}

@nativeClass(null)
export class LabTablePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class UpdateBlockSyncedPacket extends Packet {
    // unknown
}
/** @deprecated Use UpdateBlockSyncedPacket instead, to match the official class name*/
export const UpdateBlockPacketSynced = UpdateBlockSyncedPacket;
/** @deprecated Use UpdateBlockSyncedPacket instead, to match the official class name*/
export type UpdateBlockPacketSynced = UpdateBlockSyncedPacket;

@nativeClass(null)
export class MoveActorDeltaPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SetScoreboardIdentityPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SetLocalPlayerAsInitializedPacket extends Packet {
    @nativeField(ActorRuntimeID)
    actorId: ActorRuntimeID;
}

@nativeClass(null)
export class UpdateSoftEnumPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class NetworkStackLatencyPacket extends Packet {
    // unknown
}

/** @deprecated removed */
@nativeClass(null)
export class ScriptCustomEventPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SpawnParticleEffectPacket extends Packet {
    @nativeField(uint8_t, 0x30)
    dimensionId: uint8_t;
    @nativeField(ActorUniqueID, 0x38)
    actorId: ActorUniqueID;
    @nativeField(Vec3, 0x40)
    readonly pos: Vec3;
    @nativeField(CxxString, 0x50)
    particleName: CxxString;
    // +0x70..+0xa8: std::optional<MolangVariableMap> (sizeof(MolangVariableMap) == 0x38, engaged bool at +0xa8)
    @nativeField(MolangVariableMap, 0x70)
    molangVariablesJson: MolangVariableMap;
    @nativeField(bool_t, 0xa8)
    hasMolangVariables: bool_t;
}

/** @deprecated use SpawnParticleEffectPacket, follow real class name */
export const SpawnParticleEffect = SpawnParticleEffectPacket;
/** @deprecated use SpawnParticleEffectPacket, follow real class name */
export type SpawnParticleEffect = SpawnParticleEffectPacket;

@nativeClass(null)
export class AvailableActorIdentifiersPacket extends Packet {
    // unknown
}

/** @deprecated Removed packet, use LevelSoundEventPacket instead. */
@nativeClass(null)
export class LevelSoundEventPacketV2 extends Packet {
    // unknown
}

@nativeClass(null)
export class NetworkChunkPublisherUpdatePacket extends Packet {
    @nativeField(BlockPos, 0x30)
    position: BlockPos;
    @nativeField(uint32_t, 0x3c)
    radius: uint32_t;
    @nativeField(CxxVector.make(ChunkPos), 0x40)
    readonly savedChunks: CxxVector<ChunkPos>;
}

@nativeClass(null)
export class BiomeDefinitionListPacket extends Packet {
    /**
     * @deprecated In BDS 1.26, BiomeDefinitionListPacket no longer stores a CompoundTag.
     * +0x30 is `std::map<uint16, BiomeDefinitionData>` (0x10 bytes) and +0x40 is `BiomeStringList` (0x58 bytes).
     */
    @nativeField(CompoundTag, 0x30)
    nbt: CompoundTag;
}
/** @deprecated Use BiomeDefinitionListPacket instead, to match the official class name*/
export const BiomeDefinitionList = BiomeDefinitionListPacket;
/** @deprecated Use BiomeDefinitionListPacket instead, to match the official class name*/
export type BiomeDefinitionList = BiomeDefinitionListPacket;

@nativeClass(null)
export class LevelSoundEventPacket extends Packet {
    @nativeField(CxxString, 0x30)
    entityType: CxxString;
    @nativeField(ActorUniqueID, 0x50)
    actorId: ActorUniqueID;
    // +0x58..+0x78: SoundEventIdentifier = std::variant<std::monostate, LevelSoundEvent(uint32), std::string>
    // discriminator byte at +0x78 (0=monostate/Undefined, 1=uint32 sound ID, 2=std::string sound name)
    @nativeField(int8_t, 0x78)
    _soundIndex: int8_t;
    @nativeField(Vec3, 0x80)
    readonly pos: Vec3;
    @nativeField(int32_t, 0x8c)
    extraData: int32_t;
    @nativeField(bool_t, 0x90)
    disableRelativeVolume: bool_t;
    @nativeField(bool_t, 0x91)
    isBabyMob: bool_t;
    // +0x94..+0xa0: std::optional<Vec3> fireAtPosition (engaged bool at +0xa0)

    get sound(): uint32_t {
        return this._soundIndex === 1 ? this.getUint32(0x58) : 0x267;
    }
    set sound(v: uint32_t) {
        if (this._soundIndex === 2) {
            CxxString[NativeType.dtor](this.add(0x58));
        }
        this.setUint32(v, 0x58);
        this._soundIndex = 1;
    }
    get soundName(): CxxString {
        return this._soundIndex === 2 ? this.getCxxString(0x58) : "";
    }
    set soundName(v: CxxString) {
        if (this._soundIndex !== 2) {
            CxxString[NativeType.ctor](this.add(0x58));
            this._soundIndex = 2;
        }
        this.setCxxString(v, 0x58);
    }
}

@nativeClass(null)
export class LevelEventGenericPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class LecternUpdatePacket extends Packet {
    @nativeField(int32_t, 0x30)
    page: int32_t;
    @nativeField(int32_t, 0x34)
    pageCount: int32_t;
    @nativeField(BlockPos, 0x38)
    position: BlockPos;
}

/** @deprecated removed */
@nativeClass(null)
export class RemoveEntityPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientCacheStatusPacket extends Packet {
    @nativeField(bool_t)
    enabled: bool_t;
}

@nativeClass(null)
export class OnScreenTextureAnimationPacket extends Packet {
    @nativeField(int32_t)
    animationType: int32_t;
}

@nativeClass(null)
export class MapCreateLockedCopyPacket extends Packet {
    @nativeField(uint64_as_float_t)
    original: uint64_as_float_t;
    @nativeField(uint64_as_float_t)
    new: uint64_as_float_t;
}
/** @deprecated Use MapCreateLockedCopyPacket instead, to match the official class name*/
export const MapCreateLockedCopy = MapCreateLockedCopyPacket;
/** @deprecated Use MapCreateLockedCopyPacket instead, to match the official class name*/
export type MapCreateLockedCopy = MapCreateLockedCopyPacket;

@nativeClass(null)
export class StructureTemplateDataRequestPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class StructureTemplateDataResponsePacket extends Packet {
    // unknown
}

/** @deprecated Use StructureTemplateDataResponsePacket instead, to match the official class name*/
export const StructureTemplateDataExportPacket = StructureTemplateDataResponsePacket;
/** @deprecated Use StructureTemplateDataResponsePacket instead, to match the official class name*/
export type StructureTemplateDataExportPacket = StructureTemplateDataResponsePacket;

@nativeClass(null)
export class ClientCacheBlobStatusPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientCacheMissResponsePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class EducationSettingsPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class EmotePacket extends Packet {
    @nativeField(ActorRuntimeID, 0x30)
    runtimeId: ActorRuntimeID;
    @nativeField(CxxString, 0x38)
    emoteId: CxxString;
    @nativeField(uint32_t, 0x58)
    emoteTicks: uint32_t;
    @nativeField(CxxString, 0x60)
    xuid: CxxString;
    @nativeField(CxxString, 0x80)
    platformId: CxxString;
    @nativeField(uint8_t, 0xa0)
    flag: EmotePacket.Flags;
}

export namespace EmotePacket {
    export enum Flags {
        ServerSide = 1,
        MuteChat,
    }
}

/** @deprecated Minecraft Education Edition exclusive */
@nativeClass(null)
export class MultiplayerSettingsPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SettingsCommandPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class AnvilDamagePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class CompletedUsingItemPacket extends Packet {
    @nativeField(int16_t)
    itemId: int16_t;
    @nativeField(int32_t)
    action: CompletedUsingItemPacket.Actions;
}

export namespace CompletedUsingItemPacket {
    export enum Actions {
        EquipArmor,
        Eat,
        Attack,
        Consume,
        Throw,
        Shoot,
        Place,
        FillBottle,
        FillBucket,
        PourBucket,
        UseTool,
        Interact,
        Retrieved,
        Dyed,
        Traded,
    }
}

@nativeClass(null)
export class NetworkSettingsPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class PlayerAuthInputPacket extends Packet {
    getInput(inputData: PlayerAuthInputPacket.InputData): boolean {
        abstract();
    }

    @nativeField(float32_t)
    pitch: float32_t;
    @nativeField(float32_t)
    yaw: float32_t;
    @nativeField(Vec3)
    readonly pos: Vec3;
    @nativeField(float32_t)
    headYaw: float32_t;
    /** @deprecated */
    get heaYaw(): float32_t {
        return this.headYaw;
    }

    @nativeField(Vec3, 0x48)
    readonly delta: Vec3;
    /** @deprecated use delta */
    @nativeField(float32_t, { offset: 0x48, ghost: true })
    moveX: float32_t;
    /** @deprecated use delta */
    @nativeField(float32_t, { offset: 0x4c, ghost: true })
    moveY: float32_t;
    /** @deprecated use delta */
    @nativeField(float32_t, { offset: 0x50, ghost: true })
    moveZ: float32_t;
    @nativeField(Vec3, 0x74)
    readonly vrGazeDirection: Vec3;
    @nativeField(uint64_as_float_t, 0x88)
    inputFlags: uint64_as_float_t; // bitset, InputData (EnumSet<66> at 0x88..0x98)
    @nativeField(int32_t, 0x98)
    inputMode: int32_t;
    @nativeField(uint32_t, 0x9c)
    playMode: uint32_t;
    @nativeField(uint64_as_float_t, 0xa8)
    tick: uint64_as_float_t;
}

export namespace PlayerAuthInputPacket {
    export enum InputData {
        Ascend,
        Descend,
        /** @deprecated removed */
        NorthJump,
        JumpDown,
        SprintDown,
        ChangeHeight,
        Jumping,
        AutoJumpingInWater,
        Sneaking,
        SneakDown,
        Up,
        Down,
        Left,
        Right,
        UpLeft,
        UpRight,
        WantUp,
        WantDown,
        WantDownSlow,
        WantUpSlow,
        Sprinting,
        AscendScaffolding,
        DescendScaffolding,
        SneakToggleDown,
        PersistSneak,
        StartSprinting,
        StopSprinting,
        StartSneaking,
        StopSneaking,
        StartSwimming,
        StopSwimming,
        StartJumping,
        StartGliding,
        StopGliding,
        PerformItemInteraction,
        PerformBlockActions,
        PerformItemStackRequest,
        HandledTeleport,
        Emoting,
        MissedSwing,
        StartCrawling,
        StopCrawling,
        StartFlying,
        StopFlying,
        AckActorData, // DOC: ClientAckServerData
        IsInClientPredictedVehicle,
        PaddingLeft,
        PaddingRight,
        BlockBreakingDelayEnabled,
        INPUT_NUM = 49,
    }
}

@nativeClass(null)
export class CreativeContentPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class PlayerEnchantOptionsPacket extends Packet {
    // unknown
}

@nativeClass(0x28)
export class ItemStackRequestSlotInfo extends NativeStruct {
    @nativeField(uint8_t, 0x00)
    openContainerNetId: uint8_t;
    @nativeField(uint8_t, 0x0c)
    slot: uint8_t;
    @nativeField(ItemStackNetIdVariant, 0x10)
    readonly netIdVariant: ItemStackNetIdVariant;
}

export enum ItemStackRequestActionType {
    Take,
    Place,
    Swap,
    Drop,
    Destroy,
    Consume,
    Create,
    PlaceInItemContainer,
    TakeFromItemContainer,
    ScreenLabTableCombine,
    ScreenBeaconPayment,
    ScreenHUDMineBlock,
    CraftRecipe,
    CraftRecipeAuto,
    CraftCreative,
    CraftRecipeOptional,
    CraftRepairAndDisenchant,
    CraftLoom,
    /** @deprecated Deprecated in BDS */
    CraftNonImplemented_DEPRECATEDASKTYLAING,
    /** @deprecated Deprecated in BDS */
    CraftResults_DEPRECATEDASKTYLAING,
}

@nativeClass()
export class ItemStackRequestAction extends AbstractClass {
    @nativeField(VoidPointer)
    vftable: VoidPointer;
    @nativeField(uint8_t)
    type: ItemStackRequestActionType;
}

ItemStackRequestAction.setResolver(ptr => {
    if (ptr === null) return null;
    const action = ptr.as(ItemStackRequestAction);
    switch (action.type) {
        case ItemStackRequestActionType.Take:
        case ItemStackRequestActionType.Place:
        case ItemStackRequestActionType.Swap:
        case ItemStackRequestActionType.Destroy:
        case ItemStackRequestActionType.Consume:
        case ItemStackRequestActionType.PlaceInItemContainer:
        case ItemStackRequestActionType.TakeFromItemContainer:
            return ptr.as(ItemStackRequestActionTransferBase);
        default:
            return action;
    }
});

@nativeClass(null)
export class ItemStackRequestActionTransferBase extends ItemStackRequestAction {
    getSrc(): ItemStackRequestSlotInfo {
        return this.addAs(ItemStackRequestSlotInfo, 0x18);
    }
}

@nativeClass(null)
export class ItemStackRequestData extends AbstractClass {
    @nativeField(int32_t, 0x08)
    clientRequestId: int32_t;
    get stringsToFilter(): CxxVector<CxxString> {
        return this.getStringsToFilter();
    }
    /** @deprecated use getActions */
    get actions(): CxxVector<ItemStackRequestAction> {
        return this.getActions();
    }
    getStringsToFilter(): CxxVector<CxxString> {
        abstract();
    }
    getActions(): CxxVector<ItemStackRequestAction> {
        abstract();
    }
    tryFindAction(action: ItemStackRequestActionType): ItemStackRequestAction | null {
        abstract();
    }
}

@nativeClass()
export class ItemStackRequestBatch extends AbstractClass {
    @nativeField(CxxVector.make(ItemStackRequestData.ref()))
    data: CxxVector<ItemStackRequestData>;
}

@nativeClass(null)
export class ItemStackRequestPacket extends Packet {
    /**
     * @remark In BDS 1.26.66.1 (`obj_size = 0x50`), +0x30 stores
     * `std::vector<ItemStackRequestDataPayload>` by value (element stride 0x48:
     * +0x00 clientRequestId 0x10, +0x10 actions vector<variant> stride 0x60,
     * +0x28 stringsToFilter, +0x40 stringsToFilterOrigin), rather than
     * `std::vector<std::unique_ptr<ItemStackRequestData>>`.
     */
    getRequestBatch(): ItemStackRequestBatch {
        return ItemStackRequestBatch[makefunc.getFromParam](this.add(), 0x30);
    }
}

/** @deprecated use ItemStackRequestPacket, follow the real class name */
export const ItemStackRequest = ItemStackRequestPacket;
/** @deprecated use ItemStackRequestPacket, follow the real class name */
export type ItemStackRequest = ItemStackRequestPacket;

@nativeClass(null)
export class ItemStackResponsePacket extends Packet {
    // unknown
}

/** @deprecated use ItemStackResponsePacket, follow the real class name */
export const ItemStackResponse = ItemStackResponsePacket;
/** @deprecated use ItemStackResponsePacket, follow the real class name */
export type ItemStackResponse = ItemStackResponsePacket;

@nativeClass(null)
export class PlayerArmorDamagePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class CodeBuilderPacket extends Packet {
    // unknown
}

@nativeClass(0x50)
export class UpdatePlayerGameTypePacket extends Packet {
    @nativeField(int32_t, 0x30)
    gameType: GameType;
    @nativeField(ActorUniqueID, 0x38)
    playerId: ActorUniqueID;
    @nativeField(uint64_as_float_t, 0x40)
    tick: uint64_as_float_t;
}

@nativeClass(null)
export class EmoteListPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class PositionTrackingDBServerBroadcastPacket extends Packet {
    @nativeField(uint8_t)
    action: PositionTrackingDBServerBroadcastPacket.Actions;
    @nativeField(int32_t)
    trackingId: int32_t;
    // TODO: little endian encoded NBT compound tag
}

export namespace PositionTrackingDBServerBroadcastPacket {
    export enum Actions {
        Update,
        Destroy,
        NotFound,
    }
}

/** @deprecated use PositionTrackingDBServerBroadcastPacket, follow the real class name */
export const PositionTrackingDBServerBroadcast = PositionTrackingDBServerBroadcastPacket;
/** @deprecated use PositionTrackingDBServerBroadcastPacket, follow the real class name */
export type PositionTrackingDBServerBroadcast = PositionTrackingDBServerBroadcastPacket;

@nativeClass(null)
export class PositionTrackingDBClientRequestPacket extends Packet {
    @nativeField(uint8_t)
    action: PositionTrackingDBClientRequestPacket.Actions;
    @nativeField(int32_t)
    trackingId: int32_t;
}

export namespace PositionTrackingDBClientRequestPacket {
    export enum Actions {
        Query,
    }
}

/** @deprecated Use PositionTrackingDBClientRequestPacket, follow the real class name */
export const PositionTrackingDBClientRequest = PositionTrackingDBClientRequestPacket;
/** @deprecated Use PositionTrackingDBClientRequestPacket, follow the real class name */
export type PositionTrackingDBClientRequest = PositionTrackingDBClientRequestPacket;

@nativeClass(null)
export class DebugInfoPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class PacketViolationWarningPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class MotionPredictionHintsPacket extends Packet {
    // unknown
}

/** https://mojang.github.io/bedrock-protocol-docs/html/AnimateEntityPacket.html */
@nativeClass(null)
export class AnimateEntityPacket extends Packet {
    @nativeField(CxxVector.make(ActorRuntimeID), 0x30)
    runtimeIds: CxxVector<ActorRuntimeID>;
    @nativeField(CxxString, 0x48)
    animation: CxxString;
    @nativeField(CxxString, 0x68)
    nextState: CxxString;
    @nativeField(CxxString, 0x88)
    stopExpression: CxxString;
    /** Molang version */
    @nativeField(int16_t, 0xa8)
    stopExpressionVersion: int16_t;
    @nativeField(CxxString, 0xb0)
    controller: CxxString;
    @nativeField(float32_t, 0xd0)
    blendOutTime: float32_t;
}

@nativeClass(null)
export class CameraShakePacket extends Packet {
    @nativeField(float32_t)
    intensity: float32_t;
    @nativeField(float32_t)
    duration: float32_t;
    @nativeField(uint8_t)
    shakeType: uint8_t;
    @nativeField(uint8_t)
    shakeAction: uint8_t;
}
export namespace CameraShakePacket {
    export enum ShakeType {
        Positional,
        Rotational,
    }
    export enum ShakeAction {
        Add,
        Stop,
    }
}

@nativeClass(null)
export class PlayerFogPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class CorrectPlayerMovePredictionPacket extends Packet {
    // unknown
}

@nativeClass(0x58) // BDS 1.26.70: the HashedString grew to 0x38 bytes
export class ItemRegistryItemData extends AbstractClass {
    @nativeField(HashedString, 0x00)
    readonly name: HashedString;
    @nativeField(int16_t, 0x38)
    id: int16_t;
    @nativeField(bool_t, 0x3a)
    isComponentBased: bool_t;
    @nativeField(int32_t, 0x3c)
    itemVersion: int32_t;
    @nativeField(CompoundTag, 0x40)
    readonly componentData: CompoundTag;
}

@nativeClass(null)
export class ItemComponentPacket extends Packet {
    @nativeField(CxxVector.make(ItemRegistryItemData), 0x30)
    readonly items: CxxVector<ItemRegistryItemData>;
    /**
     * @deprecated In BDS 1.26, +0x30 is `std::vector<ItemData>` (stride 0x58), not
     * `std::vector<std::pair<std::string, CompoundTag>>` (stride 0x38). Use `items` instead.
     */
    @nativeField(CxxVector.make(CxxPair.make(CxxString, CompoundTag)), { offset: 0x30, ghost: true })
    entries: CxxVector<CxxPair<CxxString, CompoundTag>>;
}

/**
 * @deprecated removed.
 */
export class FilterTextPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundDebugRendererPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SyncActorPropertyPacket extends Packet {
    // unknown
}

/** @deprecated Removed from the 1.26.70 packet factory. */
@nativeClass(null)
export class AddVolumeEntityPacket extends Packet {
    // unknown
}

/** @deprecated Removed from the 1.26.70 packet factory. */
@nativeClass(null)
export class RemoveVolumeEntityPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SimulationTypePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class NpcDialoguePacket extends Packet {
    /** ActorUniqueID of the Npc */
    @nativeField(ActorUniqueID, 0x30)
    actorId: ActorUniqueID;
    @nativeField(int64_as_float_t, { offset: 0x30, ghost: true })
    actorIdAsNumber: int64_as_float_t;
    @nativeField(int32_t, 0x38)
    action: NpcDialoguePacket.Actions;
    @nativeField(CxxString, 0x40)
    dialogue: CxxString;
    @nativeField(CxxString, 0x60)
    sceneName: CxxString;
    @nativeField(CxxString, 0x80)
    npcName: CxxString;
    @nativeField(CxxString, 0xa0)
    actionJson: CxxString;
}
export namespace NpcDialoguePacket {
    export enum Actions {
        Open,
        Close,
    }
}

// export class ActorFall extends Packet {
//     // unknown
// }

/** @deprecated not available */
export class BlockPalette extends Packet {
    // unknown
}

/** @deprecated not available */
export class VideoStreamConnect_DEPRECATED extends Packet {
    // unknown
}

/** @deprecated removed */
export class AddEntityPacket extends Packet {
    // unknown
}
/** @deprecated Use AddEntityPacket instead, to match the official class name*/
export const AddEntity = AddEntityPacket;
/** @deprecated Use AddEntityPacket instead, to match the official class name*/
export type AddEntity = AddEntityPacket;

// export class UpdateBlockProperties extends Packet {
//     // unknown
// }

export class EduUriResourcePacket extends Packet {
    // unknown
}

export class CreatePhotoPacket extends Packet {
    // unknown
}

export class UpdateSubChunkBlocksPacket extends Packet {
    // unknown
}

/** @deprecated use UpdateSubChunkBlocksPacket, follow the real class name */
export const UpdateSubChunkBlocks = UpdateSubChunkBlocksPacket;
/** @deprecated use UpdateSubChunkBlocksPacket, follow the real class name */
export type UpdateSubChunkBlocks = UpdateSubChunkBlocksPacket;

// export class PhotoInfoRequest extends Packet {
//     // unknown
// }

@nativeClass(null)
export class PlayerStartItemCooldownPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ScriptMessagePacket extends Packet {
    @nativeField(CxxString, 0x30)
    messageId: CxxString;
    @nativeField(CxxString, 0x50)
    messageValue: CxxString;
}

@nativeClass(null)
export class CodeBuilderSourcePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class TickingAreasLoadStatusPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class DimensionDataPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class AgentActionEventPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ChangeMobPropertyPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class LessonProgressPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class RequestAbilityPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class RequestPermissionsPacket extends Packet {
    // unknown
}

@nativeClass(0x78)
export class ToastRequestPacket extends Packet {
    @nativeField(CxxString)
    title: CxxString;
    @nativeField(CxxString)
    body: CxxString;
}

@nativeClass(0x60)
export class UpdateAbilitiesPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class UpdateAdventureSettingsPacket extends Packet {
    // unknown
}

@nativeClass(0x70)
export class DeathInfoPacket extends Packet {
    /**
     * First: text
     * Second: params for translating
     */
    @nativeField(CxxPair.make(CxxString, CxxVector$string))
    info: CxxPair<CxxString, CxxVector<CxxString>>;
}

@nativeClass(null)
export class EditorNetworkPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class FeatureRegistryPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerStatsPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class RequestNetworkSettingsPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class GameTestRequestPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class GameTestResultsPacket extends Packet {
    // unknown
}
@nativeClass(null)
export class UpdateClientInputLocksPacket extends Packet {
    // unknown
}

/** @deprecated removed */
@nativeClass(null)
export class ClientCheatAbilityPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class CameraPresetsPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class UnlockedRecipesPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class CameraInstructionPacket extends Packet {
    // unknown
}

/** @deprecated Removed from the 1.26.66 packet factory. */
@nativeClass(null)
export class CompressedBiomeDefinitionListPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class TrimDataPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class OpenSignPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class AgentAnimationPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class RefreshEntitlementsPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class PlayerToggleCrafterSlotRequestPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SetPlayerInventoryOptionsPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SetHudPacket extends Packet {
    @nativeField(CxxVector.make(int32_t))
    elements: CxxVector<HudElement>;
    @nativeField(int32_t)
    visibility: HudVisibility;
}

@nativeClass(null)
export class AwardAchievementPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerPlayerPostMovePositionPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SubChunkPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SubChunkRequestPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundCloseFormPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerboundLoadingScreenPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class JigsawStructureDataPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class CurrentStructureFeaturePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerboundDiagnosticsPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class CameraAimAssistPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ContainerRegistryCleanupPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class MovementEffectPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class CameraAimAssistPresetsPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientCameraAimAssistPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientMovementPredictionSyncPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class UpdateClientOptionsPacket extends Packet {
    // unknown
}

/** @deprecated Removed from the 1.26.66 packet factory. */
@nativeClass(null)
export class PlayerVideoCapturePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class PlayerUpdateEntityOverridesPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class PlayerLocationPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundControlSchemeSetPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class PrimitiveShapesPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerboundPackSettingChangePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundDataStorePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class GraphicsOverrideParameterPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerboundDataStorePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundDataDrivenUIShowScreenPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundDataDrivenUICloseScreenPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundDataDrivenUIReloadPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundTextureShiftPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class VoxelShapesPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class CameraSplinePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class CameraAimAssistActorPriorityPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ResourcePacksReadyForValidationPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class LocatorBarPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class PartyChangedPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerboundDataDrivenScreenClosedPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SyncWorldClocksPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundAttributeLayerSyncPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerStoreInfoPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerPresenceInfoPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundUpdateSoundDataPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SendPartyDestinationCookiePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class PartyDestinationCookieResponsePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SetPlayerFurnaceOptionsPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class RecordStartedPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundMatchmakingStatePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerboundStonecutterSetRecipePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundStonecutterSetRecipePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerboundMatchmakingCancelPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class SetPassengerOfBlockPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerboundCursorItemDragPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundPlayAudioContentPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerboundRegisterAudioContentPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ChatPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ServerboundRequestOnlineMusicPlaybackPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundOnlineMusicPlaybackResponsePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class PlayerToggleArmorVisibilityRequestPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class ClientboundMusicPlaybackFailurePacket extends Packet {
    // unknown
}

@nativeClass(null)
export class VirtualContainerOpenPacket extends Packet {
    // unknown
}

@nativeClass(null)
export class VirtualContainerClosePacket extends Packet {
    // unknown
}

export const ItemRegistryPacket = ItemComponentPacket;
export type ItemRegistryPacket = ItemComponentPacket;

export const PacketIdToType = {
    0x01: LoginPacket,
    0x02: PlayStatusPacket,
    0x03: ServerToClientHandshakePacket,
    0x04: ClientToServerHandshakePacket,
    0x05: DisconnectPacket,
    0x06: ResourcePacksInfoPacket,
    0x07: ResourcePackStackPacket,
    0x08: ResourcePackClientResponsePacket,
    0x09: TextPacket,
    0x0a: SetTimePacket,
    0x0b: StartGamePacket,
    0x0c: AddPlayerPacket,
    0x0d: AddActorPacket,
    0x0e: RemoveActorPacket,
    0x0f: AddItemActorPacket,
    0x10: ServerPlayerPostMovePositionPacket,
    0x11: TakeItemActorPacket,
    0x12: MoveActorAbsolutePacket,
    0x13: MovePlayerPacket,
    0x14: PassengerJumpPacket,
    0x15: UpdateBlockPacket,
    0x16: AddPaintingPacket,
    0x17: TickSyncPacket,
    0x18: LevelSoundEventPacketV1,
    0x19: LevelEventPacket,
    0x1a: BlockEventPacket,
    0x1b: ActorEventPacket,
    0x1c: MobEffectPacket,
    0x1d: UpdateAttributesPacket,
    0x1e: InventoryTransactionPacket,
    0x1f: MobEquipmentPacket,
    0x20: MobArmorEquipmentPacket,
    0x21: InteractPacket,
    0x22: BlockPickRequestPacket,
    0x23: ActorPickRequestPacket,
    0x24: PlayerActionPacket,
    // 0x25: ActorFall, // DEPRECATED
    0x26: HurtArmorPacket,
    0x27: SetActorDataPacket,
    0x28: SetActorMotionPacket,
    0x29: SetActorLinkPacket,
    0x2a: SetHealthPacket,
    0x2b: SetSpawnPositionPacket,
    0x2c: AnimatePacket,
    0x2d: RespawnPacket,
    0x2e: ContainerOpenPacket,
    0x2f: ContainerClosePacket,
    0x30: PlayerHotbarPacket,
    0x31: InventoryContentPacket,
    0x32: InventorySlotPacket,
    0x33: ContainerSetDataPacket,
    0x34: CraftingDataPacket,
    0x35: CraftingEventPacket,
    0x36: GuiDataPickItemPacket,
    0x37: AdventureSettingsPacket,
    0x38: BlockActorDataPacket,
    0x39: PlayerInputPacket,
    0x3a: LevelChunkPacket,
    0x3b: SetCommandsEnabledPacket,
    0x3c: SetDifficultyPacket,
    0x3d: ChangeDimensionPacket,
    0x3e: SetPlayerGameTypePacket,
    0x3f: PlayerListPacket,
    0x40: SimpleEventPacket,
    0x41: EventPacket,
    0x42: SpawnExperienceOrbPacket,
    0x43: ClientboundMapItemData,
    0x44: MapInfoRequestPacket,
    0x45: RequestChunkRadiusPacket,
    0x46: ChunkRadiusUpdatedPacket,
    0x47: ItemFrameDropItemPacket,
    0x48: GameRulesChangedPacket,
    0x49: CameraPacket,
    0x4a: BossEventPacket,
    0x4b: ShowCreditsPacket,
    0x4c: AvailableCommandsPacket,
    0x4d: CommandRequestPacket,
    0x4e: CommandBlockUpdatePacket,
    0x4f: CommandOutputPacket,
    0x50: UpdateTradePacket,
    0x51: UpdateEquipPacket,
    0x52: ResourcePackDataInfoPacket,
    0x53: ResourcePackChunkDataPacket,
    0x54: ResourcePackChunkRequestPacket,
    0x55: TransferPacket,
    0x56: PlaySoundPacket,
    0x57: StopSoundPacket,
    0x58: SetTitlePacket,
    0x59: AddBehaviorTreePacket,
    0x5a: StructureBlockUpdatePacket,
    0x5b: ShowStoreOfferPacket,
    0x5c: PurchaseReceiptPacket,
    0x5d: PlayerSkinPacket,
    0x5e: SubClientLoginPacket,
    0x5f: AutomationClientConnectPacket,
    0x60: SetLastHurtByPacket,
    0x61: BookEditPacket,
    0x62: NpcRequestPacket,
    0x63: PhotoTransferPacket,
    0x64: ModalFormRequestPacket,
    0x65: ModalFormResponsePacket,
    0x66: ServerSettingsRequestPacket,
    0x67: ServerSettingsResponsePacket,
    0x68: ShowProfilePacket,
    0x69: SetDefaultGameTypePacket,
    0x6a: RemoveObjectivePacket,
    0x6b: SetDisplayObjectivePacket,
    0x6c: SetScorePacket,
    0x6d: LabTablePacket,
    0x6e: UpdateBlockPacketSynced,
    0x6f: MoveActorDeltaPacket,
    0x70: SetScoreboardIdentityPacket,
    0x71: SetLocalPlayerAsInitializedPacket,
    0x72: UpdateSoftEnumPacket,
    0x73: NetworkStackLatencyPacket,
    // 0x74: BlockPalette, // DEPRECATED
    // 0x75: ScriptCustomEventPacket, // removed
    0x76: SpawnParticleEffectPacket,
    0x77: AvailableActorIdentifiersPacket,
    0x78: LevelSoundEventPacketV2,
    0x79: NetworkChunkPublisherUpdatePacket,
    0x7a: BiomeDefinitionList,
    0x7b: LevelSoundEventPacket,
    0x7c: LevelEventGenericPacket,
    0x7d: LecternUpdatePacket,
    // 0x7e: VideoStreamConnect_DEPRECATED,
    0x81: ClientCacheStatusPacket,
    0x82: OnScreenTextureAnimationPacket,
    0x83: MapCreateLockedCopy,
    0x84: StructureTemplateDataRequestPacket,
    0x85: StructureTemplateDataResponsePacket,
    // 0x86: UpdateBlockProperties, // DEPRECATED
    0x87: ClientCacheBlobStatusPacket,
    0x88: ClientCacheMissResponsePacket,
    0x89: EducationSettingsPacket,
    0x8a: EmotePacket,
    0x8b: MultiplayerSettingsPacket,
    0x8c: SettingsCommandPacket,
    0x8d: AnvilDamagePacket,
    0x8e: CompletedUsingItemPacket,
    0x8f: NetworkSettingsPacket,
    0x90: PlayerAuthInputPacket,
    0x91: CreativeContentPacket,
    0x92: PlayerEnchantOptionsPacket,
    0x93: ItemStackRequestPacket,
    0x94: ItemStackResponsePacket,
    0x95: PlayerArmorDamagePacket,
    0x96: CodeBuilderPacket,
    0x97: UpdatePlayerGameTypePacket,
    0x98: EmoteListPacket,
    0x99: PositionTrackingDBServerBroadcastPacket,
    0x9a: PositionTrackingDBClientRequestPacket,
    0x9b: DebugInfoPacket,
    0x9c: PacketViolationWarningPacket,
    0x9d: MotionPredictionHintsPacket,
    0x9e: AnimateEntityPacket,
    0x9f: CameraShakePacket,
    0xa0: PlayerFogPacket,
    0xa1: CorrectPlayerMovePredictionPacket,
    0xa2: ItemComponentPacket,
    0xa3: FilterTextPacket,
    0xa4: ClientboundDebugRendererPacket,
    0xa5: SyncActorPropertyPacket,
    0xa6: AddVolumeEntityPacket,
    0xa7: RemoveVolumeEntityPacket,
    0xa8: SimulationTypePacket,
    0xa9: NpcDialoguePacket,
    0xaa: EduUriResourcePacket,
    0xab: CreatePhotoPacket,
    0xac: UpdateSubChunkBlocksPacket,
    // 0xad: PhotoInfoRequest
    0xae: SubChunkPacket,
    0xaf: SubChunkRequestPacket,
    0xb0: PlayerStartItemCooldownPacket,
    0xb1: ScriptMessagePacket,
    0xb2: CodeBuilderSourcePacket,
    0xb3: TickingAreasLoadStatusPacket,
    0xb4: DimensionDataPacket,
    0xb5: AgentActionEventPacket,
    0xb6: ChangeMobPropertyPacket,
    0xb7: LessonProgressPacket,
    0xb8: RequestAbilityPacket,
    0xb9: RequestPermissionsPacket,
    0xba: ToastRequestPacket,
    0xbb: UpdateAbilitiesPacket,
    0xbc: UpdateAdventureSettingsPacket,
    0xbd: DeathInfoPacket,
    0xbe: EditorNetworkPacket,
    0xbf: FeatureRegistryPacket,
    0xc0: ServerStatsPacket,
    0xc1: RequestNetworkSettingsPacket,
    0xc2: GameTestRequestPacket,
    0xc3: GameTestResultsPacket,
    0xc4: UpdateClientInputLocksPacket,
    // 0xc5: ClientCheatAbilityPacket, // removed
    0xc6: CameraPresetsPacket,
    0xc7: UnlockedRecipesPacket,
    0x12c: CameraInstructionPacket,
    0x12d: CompressedBiomeDefinitionListPacket,
    0x12e: TrimDataPacket,
    0x12f: OpenSignPacket,
    0x130: AgentAnimationPacket,
    0x131: RefreshEntitlementsPacket,
    0x132: PlayerToggleCrafterSlotRequestPacket,
    0x133: SetPlayerInventoryOptionsPacket,
    0x134: SetHudPacket,
    0x135: AwardAchievementPacket,
    0x136: ClientboundCloseFormPacket,
    0x138: ServerboundLoadingScreenPacket,
    0x139: JigsawStructureDataPacket,
    0x13a: CurrentStructureFeaturePacket,
    0x13b: ServerboundDiagnosticsPacket,
    0x13c: CameraAimAssistPacket,
    0x13d: ContainerRegistryCleanupPacket,
    0x13e: MovementEffectPacket,
    0x140: CameraAimAssistPresetsPacket,
    0x141: ClientCameraAimAssistPacket,
    0x142: ClientMovementPredictionSyncPacket,
    0x143: UpdateClientOptionsPacket,
    0x144: PlayerVideoCapturePacket,
    0x145: PlayerUpdateEntityOverridesPacket,
    0x146: PlayerLocationPacket,
    0x147: ClientboundControlSchemeSetPacket,
    0x148: PrimitiveShapesPacket,
    0x149: ServerboundPackSettingChangePacket,
    0x14a: ClientboundDataStorePacket,
    0x14b: GraphicsOverrideParameterPacket,
    0x14c: ServerboundDataStorePacket,
    0x14d: ClientboundDataDrivenUIShowScreenPacket,
    0x14e: ClientboundDataDrivenUICloseScreenPacket,
    0x14f: ClientboundDataDrivenUIReloadPacket,
    0x150: ClientboundTextureShiftPacket,
    0x151: VoxelShapesPacket,
    0x152: CameraSplinePacket,
    0x153: CameraAimAssistActorPriorityPacket,
    0x154: ResourcePacksReadyForValidationPacket,
    0x155: LocatorBarPacket,
    0x156: PartyChangedPacket,
    0x157: ServerboundDataDrivenScreenClosedPacket,
    0x158: SyncWorldClocksPacket,
    0x159: ClientboundAttributeLayerSyncPacket,
    0x15a: ServerStoreInfoPacket,
    0x15b: ServerPresenceInfoPacket,
    0x15c: ClientboundUpdateSoundDataPacket,
    0x15d: SendPartyDestinationCookiePacket,
    0x15e: PartyDestinationCookieResponsePacket,
    0x15f: SetPlayerFurnaceOptionsPacket,
    0x160: RecordStartedPacket,
    0x161: ClientboundMatchmakingStatePacket,
    0x162: ServerboundStonecutterSetRecipePacket,
    0x163: ClientboundStonecutterSetRecipePacket,
    0x164: ServerboundMatchmakingCancelPacket,
    0x165: SetPassengerOfBlockPacket,
    0x166: ServerboundCursorItemDragPacket,
    0x167: ClientboundPlayAudioContentPacket,
    0x168: ServerboundRegisterAudioContentPacket,
    0x169: ChatPacket,
    0x16a: ServerboundRequestOnlineMusicPlaybackPacket,
    0x16b: ClientboundOnlineMusicPlaybackResponsePacket,
    0x16c: PlayerToggleArmorVisibilityRequestPacket,
    0x16d: ClientboundMusicPlaybackFailurePacket,
    0x16e: VirtualContainerOpenPacket,
    0x16f: VirtualContainerClosePacket,
};
export type PacketIdToType = {
    [key in keyof typeof PacketIdToType]: InstanceType<(typeof PacketIdToType)[key]>;
};

for (const [packetId, type] of Object.entries(PacketIdToType)) {
    type.ID = +packetId;
}
