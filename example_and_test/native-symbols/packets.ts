import { deepStrictEqual, ok, strictEqual } from "assert";
import { ActorLinkType, ActorRuntimeID } from "bdsx/bds/actor";
import { Bedrock } from "bdsx/bds/bedrock";
import { ChunkPos } from "bdsx/bds/blockpos";
import { ComplexInventoryTransaction, ContainerId, InventorySource, InventorySourceType } from "bdsx/bds/inventory";
import { Packet } from "bdsx/bds/packet";
import { MinecraftPacketIds } from "bdsx/bds/packetids";
import {
    ActorEventPacket,
    AddActorPacket,
    AddPlayerPacket,
    AnimateEntityPacket,
    AnimatePacket,
    AttributeData,
    AvailableCommandsPacket,
    BiomeDefinitionListPacket,
    BlockActorDataPacket,
    BlockEventPacket,
    BookEditPacket,
    BossEventPacket,
    CameraShakePacket,
    ChangeDimensionPacket,
    ClientCacheStatusPacket,
    ClientToServerHandshakePacket,
    CommandRequestPacket,
    CompletedUsingItemPacket,
    ContainerClosePacket,
    ContainerOpenPacket,
    DeathInfoPacket,
    DisconnectPacket,
    EmotePacket,
    InteractPacket,
    InventoryContentPacket,
    InventorySlotPacket,
    InventoryTransactionPacket,
    ItemComponentPacket,
    ItemRegistryPacket,
    ItemStackRequestPacket,
    LecternUpdatePacket,
    LevelChunkPacket,
    LevelEventPacket,
    LevelSoundEventPacket,
    LoginPacket,
    MapCreateLockedCopyPacket,
    MobEquipmentPacket,
    ModalFormRequestPacket,
    ModalFormResponsePacket,
    MoveActorAbsolutePacket,
    MovePlayerPacket,
    NetworkChunkPublisherUpdatePacket,
    NpcDialoguePacket,
    NpcRequestPacket,
    OnScreenTextureAnimationPacket,
    PacketIdToType,
    PlayerActionPacket,
    PlayerAuthInputPacket,
    PlayerHotbarPacket,
    PlayerListPacket,
    PlayerSkinPacket,
    PlaySoundPacket,
    PlayStatusPacket,
    PositionTrackingDBClientRequestPacket,
    PositionTrackingDBServerBroadcastPacket,
    RemoveActorPacket,
    RemoveObjectivePacket,
    RespawnPacket,
    ScorePacketInfo,
    ScriptMessagePacket,
    ServerSettingsRequestPacket,
    ServerSettingsResponsePacket,
    ServerToClientHandshakePacket,
    SetActorDataPacket,
    SetActorLinkPacket,
    SetActorMotionPacket,
    SetCommandsEnabledPacket,
    SetDifficultyPacket,
    SetDisplayObjectivePacket,
    SetHealthPacket,
    SetHudPacket,
    SetLocalPlayerAsInitializedPacket,
    SetPlayerGameTypePacket,
    SetScorePacket,
    SetSpawnPositionPacket,
    SetTimePacket,
    SetTitlePacket,
    ShowCreditsPacket,
    ShowProfilePacket,
    SimpleEventPacket,
    SpawnExperienceOrbPacket,
    SpawnParticleEffectPacket,
    StartGamePacket,
    StopSoundPacket,
    TextPacket,
    ToastRequestPacket,
    TransferPacket,
    UpdateAttributesPacket,
    UpdateBlockPacket,
    UpdatePlayerGameTypePacket,
    UpdateTradePacket,
} from "bdsx/bds/packets";
import { BinaryStream } from "bdsx/bds/stream";
import { proc } from "bdsx/bds/symbols";
import { bin } from "bdsx/bin";
import { BuildPlatform } from "bdsx/common";
import { AllocatedPointer, StaticPointer, VoidPointer } from "bdsx/core";
import { makefunc } from "bdsx/makefunc";
import { mce } from "bdsx/mce";
import { int32_t, int64_as_float_t, void_t } from "bdsx/nativetype";
import { section } from "./harness";

interface PacketConstructor<T extends Packet> {
    new (...args: any[]): T;
    readonly ID: number;
    readonly name: string;
    allocate<P extends Packet>(this: { new (...args: any[]): P }): P;
}

// Bind Packet::read(ReadOnlyBinaryStream&) at vtable slot 8 (+0x40) with structureReturn: true.
// Slot 8 invokes _read and enforces !mHasOverflowed && mReadPointer === mView.size.
const packetReadSlot8 = makefunc.js([8 * 8], Bedrock.VoidErrorCodeResult, { this: Packet, structureReturn: true }, BinaryStream);

// Bind BinaryStream::~BinaryStream(int deleting) at vtable slot 0 (+0x00) so mOwnedBuffer is
// released with BDS's own operator delete without freeing the JS-owned 0x50-byte backing buffer.
const destroyBinaryStream = makefunc.js([0], void_t, { this: BinaryStream }, int32_t);

function rawPtr(obj: unknown): StaticPointer {
    return obj as StaticPointer;
}

function rid(n: number): ActorRuntimeID {
    return ActorRuntimeID.fromAddress(n, 0);
}

function eqRid(actual: ActorRuntimeID | null, expected: number, msg?: string): void {
    ok(actual !== null, msg || "expected non-null ActorRuntimeID");
    strictEqual(actual!.getAddressLow(), expected, msg);
    strictEqual(actual!.getAddressHigh(), 0, msg);
}

function createNativeBinaryStream(): { raw: AllocatedPointer; stream: BinaryStream } {
    const raw = new AllocatedPointer(0x50);
    raw.fill(0, 0x50);
    raw.setPointer(proc["??_7BinaryStream@@6B@"], 0x00);
    // Empty SSO std::string at +0x08 (size=0 at +0x18, capacity=15 at +0x20)
    raw.setUint64WithFloat(0xf, 0x20);
    const ownedBuf = raw.add(0x08);
    raw.setPointer(ownedBuf, 0x28); // mView.data
    raw.setUint64WithFloat(0, 0x30); // mView.size
    raw.setUint64WithFloat(0, 0x38); // mReadPointer
    raw.setUint8(0, 0x40); // mHasOverflowed
    raw.setPointer(ownedBuf, 0x48); // mBuffer = &mOwnedBuffer
    return { raw, stream: raw.as(BinaryStream) };
}

function roundTrip<T extends Packet>(PacketType: PacketConstructor<T>, setup: (pkt: T) => void, verify: (pkt: T) => void, expectedName?: string): void {
    const label = expectedName || PacketType.name;
    const pkt1 = PacketType.allocate();
    let pkt2: T | null = null;
    const bs = createNativeBinaryStream();
    try {
        strictEqual(pkt1.getId(), PacketType.ID, `${label} pkt1.getId()`);
        strictEqual(pkt1.getName(), label, `${label} pkt1.getName()`);
        setup(pkt1);
        pkt1.write(bs.stream);

        // Reset read cursor and overflow flag before reading back into a fresh packet.
        bs.raw.setUint64WithFloat(0, 0x38);
        bs.raw.setUint8(0, 0x40);

        pkt2 = PacketType.allocate();
        strictEqual(pkt2.getId(), PacketType.ID, `${label} pkt2.getId()`);
        strictEqual(pkt2.getName(), label, `${label} pkt2.getName()`);

        const result = packetReadSlot8.call(pkt2, bs.stream);
        strictEqual(result.getUint8(0x40), 1, `${label} Packet::read returned error`);
        strictEqual(bs.raw.getUint8(0x40), 0, `${label} stream overflowed`);
        strictEqual(bs.raw.getUint64AsFloat(0x38), bs.raw.getUint64AsFloat(0x30), `${label} unread bytes left in stream`);

        verify(pkt2);
    } finally {
        destroyBinaryStream.call(bs.stream, 0);
        if (pkt2 !== null) pkt2.dispose();
        pkt1.dispose();
    }
}

section("packet factory sweep (all 243 active + 13 removed)", () => {
    ok("??_7BinaryStream@@6B@" in proc, "missing ??_7BinaryStream@@6B@");

    const removedIds: Record<number, boolean> = {};
    removedIds[MinecraftPacketIds.PassengerJump] = true;
    removedIds[MinecraftPacketIds.TickSync] = true;
    removedIds[MinecraftPacketIds.LevelSoundEventV1] = true;
    removedIds[MinecraftPacketIds.CraftingEvent] = true;
    removedIds[MinecraftPacketIds.AdventureSettings] = true;
    removedIds[MinecraftPacketIds.PlayerInput] = true;
    removedIds[MinecraftPacketIds.ItemFrameDropItem] = true;
    removedIds[MinecraftPacketIds.LevelSoundEventV2] = true;
    removedIds[MinecraftPacketIds.FilterText] = true;
    removedIds[MinecraftPacketIds.AddVolumeEntity] = true;
    removedIds[MinecraftPacketIds.RemoveVolumeEntity] = true;
    removedIds[MinecraftPacketIds.CompressedBiomeDefinitionList] = true;
    removedIds[MinecraftPacketIds.PlayerVideoCapture] = true;

    let activeCount = 0;
    let removedCount = 0;

    const ids = Object.keys(PacketIdToType);
    for (let i = 0; i < ids.length; i++) {
        const numId = +ids[i];
        const PacketType = PacketIdToType[numId as keyof typeof PacketIdToType] as PacketConstructor<Packet>;
        const expectedName = PacketType === ItemRegistryPacket ? "ItemRegistryPacket" : PacketType.name;
        let pkt: Packet | null = null;
        try {
            pkt = PacketType.allocate();
            ok(!removedIds[numId], `removed packet ${PacketType.name} unexpectedly allocated`);
            strictEqual(pkt.getId(), PacketType.ID, `${PacketType.name} getId mismatch`);
            strictEqual(pkt.getName(), expectedName, `${PacketType.name} getName mismatch`);
            activeCount++;
        } catch (err) {
            if (pkt === null && err && err.message === `${PacketType.name} is not created`) {
                ok(Boolean(removedIds[numId]), `active packet ${PacketType.name} failed to allocate`);
                removedCount++;
            } else {
                throw err;
            }
        } finally {
            if (pkt !== null) pkt.dispose();
        }
    }

    strictEqual(activeCount, 243, "expected 243 active packets in 1.26.70.3");
    strictEqual(removedCount, 13, "expected 13 removed packets in PacketIdToType");

    // Every numeric entry in MinecraftPacketIds must be mapped in PacketIdToType.
    const enumKeys = Object.keys(MinecraftPacketIds);
    for (let i = 0; i < enumKeys.length; i++) {
        const k = enumKeys[i];
        if (!/^\d+$/.test(k)) continue;
        const numId = +k;
        ok(Boolean(PacketIdToType[numId as keyof typeof PacketIdToType]), `missing PacketIdToType[0x${numId.toString(16)}]`);
    }
});

section("packet handshake & lifecycle", () => {
    roundTrip(
        PlayStatusPacket,
        p => {
            p.status = 3;
        },
        p => {
            strictEqual(p.status, 3);
        },
    );

    // Valid 3-part base64url JSON Web Token: {"alg":"ES384"}.{"salt":"a"}.sig
    const testJwt = "eyJhbGciOiJFUzM4NCJ9.eyJzYWx0IjoiYSJ9.c2ln";
    roundTrip(
        ServerToClientHandshakePacket,
        p => {
            p.jwt = testJwt;
        },
        p => {
            strictEqual(p.header, "eyJhbGciOiJFUzM4NCJ9");
            strictEqual(p.data, "eyJzYWx0IjoiYSJ9");
            strictEqual(p.signature, "c2ln");
            strictEqual(p.jwt, testJwt);
        },
    );

    roundTrip(
        ClientToServerHandshakePacket,
        () => {
            // empty payload
        },
        () => {
            // empty payload
        },
    );

    roundTrip(
        DisconnectPacket,
        p => {
            p.reason = 2;
            p.message = "disconnect test message";
        },
        p => {
            strictEqual(p.reason, 2);
            strictEqual(p.skipMessage, false);
            strictEqual(p.message, "disconnect test message");
        },
    );

    roundTrip(
        DisconnectPacket,
        p => {
            p.reason = 2;
            p.skipMessage = true;
        },
        p => {
            strictEqual(p.reason, 2);
            strictEqual(p.skipMessage, true);
            strictEqual(p.message, "");
        },
    );

    roundTrip(
        TransferPacket,
        p => {
            p.address = "play.example.net";
            p.port = 19132;
            p.reloadWorld = true;
        },
        p => {
            strictEqual(p.address, "play.example.net");
            strictEqual(p.port, 19132);
            strictEqual(p.reloadWorld, true);
        },
    );

    roundTrip(
        ClientCacheStatusPacket,
        p => {
            p.enabled = true;
        },
        p => {
            strictEqual(p.enabled, true);
        },
    );

    roundTrip(
        SetLocalPlayerAsInitializedPacket,
        p => {
            p.actorId = rid(12345);
        },
        p => {
            eqRid(p.actorId, 12345);
        },
    );

    roundTrip(
        ServerSettingsRequestPacket,
        () => {
            // empty payload
        },
        () => {
            // empty payload
        },
    );

    roundTrip(
        ServerSettingsResponsePacket,
        p => {
            p.id = 77;
            p.content = '{"type":"custom_form","title":"Settings","content":[]}';
        },
        p => {
            strictEqual(p.id, 77);
            strictEqual(p.content, '{"type":"custom_form","title":"Settings","content":[]}');
        },
    );

    roundTrip(
        ShowProfilePacket,
        p => {
            p.xuid = "2535412345678901";
        },
        p => {
            strictEqual(p.xuid, "2535412345678901");
        },
    );

    roundTrip(
        ShowCreditsPacket,
        p => {
            p.runtimeId = rid(42);
            p.state = ShowCreditsPacket.CreditsState.EndCredits;
        },
        p => {
            eqRid(p.runtimeId, 42);
            strictEqual(p.state, ShowCreditsPacket.CreditsState.EndCredits);
        },
    );

    roundTrip(
        SimpleEventPacket,
        p => {
            p.subtype = 2;
        },
        p => {
            strictEqual(p.subtype, 2);
        },
    );
});

section("packet text, title, toast & forms", () => {
    roundTrip(
        TextPacket,
        p => {
            p.type = TextPacket.Types.Raw;
            p.needsTranslation = false;
            p.message = "raw hello";
            p.xboxUserId = "123456";
            p.platformChatId = "plat-raw";
        },
        p => {
            strictEqual(p.type, TextPacket.Types.Raw);
            strictEqual(p.needsTranslation, false);
            strictEqual(p.message, "raw hello");
            strictEqual(p.xboxUserId, "123456");
            strictEqual(p.platformChatId, "plat-raw");
        },
    );

    roundTrip(
        TextPacket,
        p => {
            p.type = TextPacket.Types.Chat;
            p.needsTranslation = false;
            p.name = "Steve";
            p.message = "hello world";
            p.xboxUserId = "987654";
            p.platformChatId = "plat-chat";
        },
        p => {
            strictEqual(p.type, TextPacket.Types.Chat);
            strictEqual(p.name, "Steve");
            strictEqual(p.message, "hello world");
            strictEqual(p.xboxUserId, "987654");
            strictEqual(p.platformChatId, "plat-chat");
        },
    );

    roundTrip(
        TextPacket,
        p => {
            p.type = TextPacket.Types.Translate;
            p.needsTranslation = true;
            p.message = "chat.type.text";
            p.params.push("Alex");
            p.params.push("hi there");
        },
        p => {
            strictEqual(p.type, TextPacket.Types.Translate);
            strictEqual(p.needsTranslation, true);
            strictEqual(p.message, "chat.type.text");
            strictEqual(p.params.size(), 2);
            strictEqual(p.params.get(0), "Alex");
            strictEqual(p.params.get(1), "hi there");
        },
    );

    roundTrip(
        SetTitlePacket,
        p => {
            p.type = SetTitlePacket.Types.Title;
            p.text = "Big Title";
            p.filteredText = "Big Title";
            p.fadeInTime = 10;
            p.stayTime = 40;
            p.fadeOutTime = 15;
            p.xuid = "112233";
            p.platformOnlineId = "oid-1";
        },
        p => {
            strictEqual(p.type, SetTitlePacket.Types.Title);
            strictEqual(p.text, "Big Title");
            strictEqual(p.filteredText, "Big Title");
            strictEqual(p.fadeInTime, 10);
            strictEqual(p.stayTime, 40);
            strictEqual(p.fadeOutTime, 15);
            strictEqual(p.xuid, "112233");
            strictEqual(p.platformOnlineId, "oid-1");
        },
    );

    roundTrip(
        ToastRequestPacket,
        p => {
            p.title = "Toast Title";
            p.body = "Toast Body Content";
        },
        p => {
            strictEqual(p.title, "Toast Title");
            strictEqual(p.body, "Toast Body Content");
        },
    );

    roundTrip(
        ModalFormRequestPacket,
        p => {
            p.id = 404;
            p.content = '{"type":"form","title":"T","content":"B","buttons":[]}';
        },
        p => {
            strictEqual(p.id, 404);
            strictEqual(p.content, '{"type":"form","title":"T","content":"B","buttons":[]}');
        },
    );

    roundTrip(
        ModalFormResponsePacket,
        p => {
            p.id = 405;
            p.response.initValue();
            p.response.value()!.setValue("hello");
        },
        p => {
            strictEqual(p.id, 405);
            const v = p.response.value();
            ok(v !== undefined, "expected response JsonValue");
            strictEqual(v!.value(), "hello");
            strictEqual(p.cancelationReason.value(), undefined);
        },
    );

    roundTrip(
        ModalFormResponsePacket,
        p => {
            p.id = 406;
            p.cancelationReason.setValue(0);
        },
        p => {
            strictEqual(p.id, 406);
            strictEqual(p.response.value(), undefined);
            strictEqual(p.cancelationReason.value(), 0);
        },
    );

    roundTrip(
        DeathInfoPacket,
        p => {
            p.info.first = "death.attack.player";
            p.info.second.push("Steve");
            p.info.second.push("Alex");
        },
        p => {
            strictEqual(p.info.first, "death.attack.player");
            strictEqual(p.info.second.size(), 2);
            strictEqual(p.info.second.get(0), "Steve");
            strictEqual(p.info.second.get(1), "Alex");
        },
    );

    roundTrip(
        SetHudPacket,
        p => {
            p.elements.push(0);
            p.elements.push(3);
            p.visibility = 0;
        },
        p => {
            strictEqual(p.elements.size(), 2);
            strictEqual(p.elements.get(0), 0);
            strictEqual(p.elements.get(1), 3);
            strictEqual(p.visibility, 0);
        },
    );

    roundTrip(
        OnScreenTextureAnimationPacket,
        p => {
            p.animationType = 19;
        },
        p => {
            strictEqual(p.animationType, 19);
        },
    );
});

section("packet boss, book & npc", () => {
    roundTrip(
        BossEventPacket,
        p => {
            p.entityUniqueId = bin.make64(5001, 0);
            p.type = BossEventPacket.Types.Show;
            p.title = "Ender Dragon";
            p.healthPercent = 0.75;
            p.color = BossEventPacket.Colors.Red;
            p.overlay = BossEventPacket.Overlay.Notched10;
        },
        p => {
            strictEqual(p.entityUniqueId, bin.make64(5001, 0));
            strictEqual(p.type, BossEventPacket.Types.Show);
            strictEqual(p.title, "Ender Dragon");
            strictEqual(p.healthPercent, 0.75);
            strictEqual(p.color, BossEventPacket.Colors.Red);
            strictEqual(p.overlay, BossEventPacket.Overlay.Notched10);
        },
    );

    // BookEditPacket: exercise all 5 variant alternatives.
    roundTrip(
        BookEditPacket,
        p => {
            p.inventorySlot = 2;
            p.type = BookEditPacket.Types.ReplacePage;
            p.pageNumber = 1;
            p.text = "Page 1 text";
            p.photoName = "photo_1";
        },
        p => {
            strictEqual(p.inventorySlot, 2);
            strictEqual(p.type, BookEditPacket.Types.ReplacePage);
            strictEqual(p.pageNumber, 1);
            strictEqual(p.text, "Page 1 text");
            strictEqual(p.photoName, "photo_1");
        },
    );

    roundTrip(
        BookEditPacket,
        p => {
            p.inventorySlot = 3;
            p.type = BookEditPacket.Types.AddPage;
            p.pageNumber = 2;
            p.text = "Added page";
            p.photoName = "photo_2";
        },
        p => {
            strictEqual(p.inventorySlot, 3);
            strictEqual(p.type, BookEditPacket.Types.AddPage);
            strictEqual(p.pageNumber, 2);
            strictEqual(p.text, "Added page");
            strictEqual(p.photoName, "photo_2");
        },
    );

    roundTrip(
        BookEditPacket,
        p => {
            p.inventorySlot = 4;
            p.type = BookEditPacket.Types.DeletePage;
            p.pageNumber = 5;
        },
        p => {
            strictEqual(p.inventorySlot, 4);
            strictEqual(p.type, BookEditPacket.Types.DeletePage);
            strictEqual(p.pageNumber, 5);
        },
    );

    roundTrip(
        BookEditPacket,
        p => {
            p.inventorySlot = 5;
            p.type = BookEditPacket.Types.SwapPages;
            p.pageNumber = 1;
            p.secondaryPageNumber = 4;
        },
        p => {
            strictEqual(p.inventorySlot, 5);
            strictEqual(p.type, BookEditPacket.Types.SwapPages);
            strictEqual(p.pageNumber, 1);
            strictEqual(p.secondaryPageNumber, 4);
        },
    );

    roundTrip(
        BookEditPacket,
        p => {
            p.inventorySlot = 6;
            p.type = BookEditPacket.Types.SignBook;
            p.title = "Chronicle";
            p.author = "Steve";
            p.xuid = "253540001";
        },
        p => {
            strictEqual(p.inventorySlot, 6);
            strictEqual(p.type, BookEditPacket.Types.SignBook);
            strictEqual(p.title, "Chronicle");
            strictEqual(p.text, "Chronicle");
            strictEqual(p.author, "Steve");
            strictEqual(p.xuid, "253540001");
        },
    );

    roundTrip(
        NpcRequestPacket,
        p => {
            p.runtimeId = rid(314);
            p.requestType = NpcRequestPacket.RequestType.ExecuteAction;
            p.command = "say hi";
            p.actionType = NpcRequestPacket.ActionType.ExecuteAction;
            p.sceneName = "intro_scene";
        },
        p => {
            eqRid(p.runtimeId, 314);
            strictEqual(p.requestType, NpcRequestPacket.RequestType.ExecuteAction);
            strictEqual(p.command, "say hi");
            strictEqual(p.actionType, NpcRequestPacket.ActionType.ExecuteAction);
            strictEqual(p.sceneName, "intro_scene");
        },
    );

    roundTrip(
        NpcDialoguePacket,
        p => {
            p.actorId = bin.make64(808, 0);
            p.action = NpcDialoguePacket.Actions.Open;
            p.dialogue = "Welcome traveler";
            p.sceneName = "scene_01";
            p.npcName = "Guide";
            p.actionJson = "[]";
        },
        p => {
            strictEqual(p.actorId, bin.make64(808, 0));
            strictEqual(p.action, NpcDialoguePacket.Actions.Open);
            strictEqual(p.dialogue, "Welcome traveler");
            strictEqual(p.sceneName, "scene_01");
            strictEqual(p.npcName, "Guide");
            strictEqual(p.actionJson, "[]");
        },
    );
});

section("packet movement & player", () => {
    roundTrip(
        MoveActorAbsolutePacket,
        p => {
            p.actorId = rid(701);
            p.flags = MoveActorAbsolutePacket.Flags.onGround | MoveActorAbsolutePacket.Flags.teleported;
            p.pos.set({ x: 12.5, y: 64.25, z: -30.5 });
            p.xRot = 10;
            p.yRot = 20;
            p.zRot = 30;
        },
        p => {
            eqRid(p.actorId, 701);
            strictEqual(p.flags, MoveActorAbsolutePacket.Flags.onGround | MoveActorAbsolutePacket.Flags.teleported);
            strictEqual(p.pos.x, 12.5);
            strictEqual(p.pos.y, 64.25);
            strictEqual(p.pos.z, -30.5);
            strictEqual(p.xRot, 10);
            strictEqual(p.yRot, 20);
            strictEqual(p.zRot, 30);
        },
    );

    roundTrip(
        MovePlayerPacket,
        p => {
            p.actorId = rid(702);
            p.pos.set({ x: 1.5, y: 70.0, z: -2.5 });
            p.pitch = 12.5;
            p.yaw = -90.0;
            p.headYaw = -45.0;
            p.mode = MovePlayerPacket.Modes.Normal;
            p.onGround = true;
            p.ridingActorId = rid(0);
            p.hasTeleportData = false;
            p.tick = bin.make64(999, 0);
        },
        p => {
            eqRid(p.actorId, 702);
            strictEqual(p.pos.x, 1.5);
            strictEqual(p.pos.y, 70.0);
            strictEqual(p.pos.z, -2.5);
            strictEqual(p.pitch, 12.5);
            strictEqual(p.yaw, -90.0);
            strictEqual(p.headYaw, -45.0);
            strictEqual(p.mode, MovePlayerPacket.Modes.Normal);
            strictEqual(p.onGround, true);
            strictEqual(p.hasTeleportData, false);
            strictEqual(p.tick, bin.make64(999, 0));
        },
    );

    roundTrip(
        MovePlayerPacket,
        p => {
            p.actorId = rid(703);
            p.pos.set({ x: 100.0, y: 80.5, z: 200.25 });
            p.pitch = 0.0;
            p.yaw = 180.0;
            p.headYaw = 180.0;
            p.mode = MovePlayerPacket.Modes.Teleport;
            p.onGround = false;
            p.ridingActorId = rid(0);
            p.teleportCause = 3;
            p.teleportItem = 0;
            p.hasTeleportData = true;
            p.tick = bin.make64(1000, 0);
        },
        p => {
            eqRid(p.actorId, 703);
            strictEqual(p.mode, MovePlayerPacket.Modes.Teleport);
            strictEqual(p.hasTeleportData, true);
            strictEqual(p.teleportCause, 3);
            strictEqual(p.teleportItem, 0);
            strictEqual(p.tick, bin.make64(1000, 0));
        },
    );

    roundTrip(
        PlayerActionPacket,
        p => {
            p.pos.set({ x: 10, y: 64, z: -5 });
            p.resultPos.set({ x: 10, y: 65, z: -5 });
            p.face = 1;
            p.action = PlayerActionPacket.Actions.StartSleeping;
            p.actorId = rid(704);
        },
        p => {
            strictEqual(p.pos.x, 10);
            strictEqual(p.pos.y, 64);
            strictEqual(p.pos.z, -5);
            strictEqual(p.resultPos.x, 10);
            strictEqual(p.resultPos.y, 65);
            strictEqual(p.resultPos.z, -5);
            strictEqual(p.face, 1);
            strictEqual(p.action, PlayerActionPacket.Actions.StartSleeping);
            eqRid(p.actorId, 704);
        },
    );

    roundTrip(
        InteractPacket,
        p => {
            p.action = InteractPacket.Actions.Mouseover;
            p.actorId = rid(705);
            p.pos.set({ x: 1.5, y: 2.5, z: -3.5 });
            p.hasPos = true;
        },
        p => {
            strictEqual(p.action, InteractPacket.Actions.Mouseover);
            eqRid(p.actorId, 705);
            strictEqual(p.hasPos, true);
            strictEqual(p.pos.x, 1.5);
            strictEqual(p.pos.y, 2.5);
            strictEqual(p.pos.z, -3.5);
        },
    );

    roundTrip(
        InteractPacket,
        p => {
            p.action = InteractPacket.Actions.OpenInventory;
            p.actorId = rid(706);
            p.hasPos = false;
        },
        p => {
            strictEqual(p.action, InteractPacket.Actions.OpenInventory);
            eqRid(p.actorId, 706);
            strictEqual(p.hasPos, false);
        },
    );

    roundTrip(
        RespawnPacket,
        p => {
            p.pos.set({ x: 0.5, y: 65.0, z: -0.5 });
            p.state = 1;
            p.runtimeId = rid(707);
        },
        p => {
            strictEqual(p.pos.x, 0.5);
            strictEqual(p.pos.y, 65.0);
            strictEqual(p.pos.z, -0.5);
            strictEqual(p.state, 1);
            eqRid(p.runtimeId, 707);
        },
    );

    roundTrip(
        ChangeDimensionPacket,
        p => {
            p.dimensionId = 1;
            p.x = 12.5;
            p.y = 70.0;
            p.z = -8.25;
            p.respawn = true;
        },
        p => {
            strictEqual(p.dimensionId, 1);
            strictEqual(p.x, 12.5);
            strictEqual(p.y, 70.0);
            strictEqual(p.z, -8.25);
            strictEqual(p.respawn, true);
        },
    );

    roundTrip(
        SetPlayerGameTypePacket,
        p => {
            p.playerGameType = 1;
        },
        p => {
            strictEqual(p.playerGameType, 1);
        },
    );

    roundTrip(
        UpdatePlayerGameTypePacket,
        p => {
            p.gameType = 2;
            p.playerId = bin.make64(708, 0);
            p.tick = 12345;
        },
        p => {
            strictEqual(p.gameType, 2);
            strictEqual(p.playerId, bin.make64(708, 0));
            strictEqual(p.tick, 12345);
        },
    );

    roundTrip(
        EmotePacket,
        p => {
            p.runtimeId = rid(709);
            p.emoteId = "00000000-0000-0000-0000-000000000001";
            p.emoteTicks = 60;
            p.xuid = "1234567";
            p.platformId = "plat-emote";
            p.flag = EmotePacket.Flags.ServerSide;
        },
        p => {
            eqRid(p.runtimeId, 709);
            strictEqual(p.emoteId, "00000000-0000-0000-0000-000000000001");
            strictEqual(p.emoteTicks, 60);
            strictEqual(p.xuid, "1234567");
            strictEqual(p.platformId, "plat-emote");
            strictEqual(p.flag, EmotePacket.Flags.ServerSide);
        },
    );

    roundTrip(
        AnimatePacket,
        p => {
            p.actorId = rid(710);
            p.action = AnimatePacket.Actions.SwingArm;
            p.rowingTime = 1.5;
        },
        p => {
            eqRid(p.actorId, 710);
            strictEqual(p.action, AnimatePacket.Actions.SwingArm);
            strictEqual(p.rowingTime, 1.5);
        },
    );

    roundTrip(
        PlayerAuthInputPacket,
        p => {
            p.pitch = 12.5;
            p.yaw = -45.0;
            p.pos.set({ x: 10.5, y: 64.25, z: -5.5 });
            p.headYaw = -45.0;
            p.delta.set({ x: 0.25, y: 0.0, z: -0.5 });
            p.inputMode = 1;
            p.playMode = 0;
            p.tick = 54321;
        },
        p => {
            strictEqual(p.pitch, 12.5);
            strictEqual(p.yaw, -45.0);
            strictEqual(p.pos.x, 10.5);
            strictEqual(p.pos.y, 64.25);
            strictEqual(p.pos.z, -5.5);
            strictEqual(p.headYaw, -45.0);
            strictEqual(p.delta.x, 0.25);
            strictEqual(p.delta.y, 0.0);
            strictEqual(p.delta.z, -0.5);
            strictEqual(p.inputMode, 1);
            strictEqual(p.playMode, 0);
            strictEqual(p.tick, 54321);
        },
    );
});

section("packet actor & attributes", () => {
    roundTrip(
        AddActorPacket,
        p => {
            p.entityId = bin.make64(801, 0);
            p.runtimeId = rid(802);
            p.actorType = "minecraft:zombie";
            p.pos.set({ x: 5.5, y: 64.0, z: -10.25 });
            p.velocity.set({ x: 0.25, y: -0.5, z: 0.75 });
            p.rot.set({ x: 15.0, y: 90.0 });
            p.headYaw = 45.0;
            p.bodyYaw = 30.0;
        },
        p => {
            strictEqual(p.entityId, bin.make64(801, 0));
            eqRid(p.runtimeId, 802);
            strictEqual(p.actorType, "minecraft:zombie");
            strictEqual(p.pos.x, 5.5);
            strictEqual(p.pos.y, 64.0);
            strictEqual(p.pos.z, -10.25);
            strictEqual(p.velocity.x, 0.25);
            strictEqual(p.velocity.y, -0.5);
            strictEqual(p.velocity.z, 0.75);
            strictEqual(p.rot.x, 15.0);
            strictEqual(p.rot.y, 90.0);
            strictEqual(p.headYaw, 45.0);
            strictEqual(p.bodyYaw, 30.0);
        },
    );

    roundTrip(
        RemoveActorPacket,
        p => {
            p.actorId = bin.make64(803, 0);
        },
        p => {
            strictEqual(p.actorId, bin.make64(803, 0));
        },
    );

    roundTrip(
        ActorEventPacket,
        p => {
            p.actorId = rid(804);
            p.event = ActorEventPacket.Events.Jump;
            p.data = 9;
        },
        p => {
            eqRid(p.actorId, 804);
            strictEqual(p.event, ActorEventPacket.Events.Jump);
            strictEqual(p.data, 9);
        },
    );

    roundTrip(
        SetActorDataPacket,
        p => {
            p.runtimeId = rid(805);
            p.tick = 4321;
        },
        p => {
            eqRid(p.runtimeId, 805);
            strictEqual(p.tick, 4321);
        },
    );

    roundTrip(
        SetActorMotionPacket,
        p => {
            p.runtimeId = rid(806);
            p.motion.set({ x: 0.5, y: 1.25, z: -0.75 });
            p.tick = 6789;
        },
        p => {
            eqRid(p.runtimeId, 806);
            strictEqual(p.motion.x, 0.5);
            strictEqual(p.motion.y, 1.25);
            strictEqual(p.motion.z, -0.75);
            strictEqual(p.tick, 6789);
        },
    );

    roundTrip(
        SetActorLinkPacket,
        p => {
            p.link.type = ActorLinkType.Riding;
            p.link.A = bin.make64(11, 0);
            p.link.B = bin.make64(22, 0);
            p.link.immediate = true;
            p.link.causedByRider = false;
        },
        p => {
            strictEqual(p.link.type, ActorLinkType.Riding);
            strictEqual(p.link.A, bin.make64(11, 0));
            strictEqual(p.link.B, bin.make64(22, 0));
            strictEqual(p.link.immediate, true);
            strictEqual(p.link.causedByRider, false);
        },
    );

    roundTrip(
        SetHealthPacket,
        p => {
            p.health = 16;
        },
        p => {
            strictEqual(p.health, 16);
        },
    );

    roundTrip(
        UpdateAttributesPacket,
        p => {
            p.actorId = rid(807);
            p.tick = 9001;
            const attr = AttributeData.construct();
            try {
                attr.min = 0.0;
                attr.max = 20.0;
                attr.current = 18.5;
                attr.defaultMin = 0.0;
                attr.defaultMax = 20.0;
                attr.default = 20.0;
                attr.name.set("minecraft:health");
                p.attributes.push(attr);
            } finally {
                attr.destruct();
            }
        },
        p => {
            eqRid(p.actorId, 807);
            strictEqual(p.tick, 9001);
            strictEqual(p.attributes.size(), 1);
            const a = p.attributes.get(0);
            strictEqual(a.min, 0.0);
            strictEqual(a.max, 20.0);
            strictEqual(a.current, 18.5);
            strictEqual(a.defaultMin, 0.0);
            strictEqual(a.defaultMax, 20.0);
            strictEqual(a.default, 20.0);
            strictEqual(a.name.str, "minecraft:health");
        },
    );

    roundTrip(
        AnimateEntityPacket,
        p => {
            p.runtimeIds.push(rid(808));
            p.animation = "animation.humanoid.riding.arms";
            p.nextState = "default";
            p.stopExpression = "1";
            p.stopExpressionVersion = 1;
            p.controller = "ctrl_test";
            p.blendOutTime = 0.5;
        },
        p => {
            strictEqual(p.runtimeIds.size(), 1);
            eqRid(p.runtimeIds.get(0), 808);
            strictEqual(p.animation, "animation.humanoid.riding.arms");
            strictEqual(p.nextState, "default");
            strictEqual(p.stopExpression, "1");
            strictEqual(p.stopExpressionVersion, 1);
            strictEqual(p.controller, "ctrl_test");
            strictEqual(p.blendOutTime, 0.5);
        },
    );

    roundTrip(
        CameraShakePacket,
        p => {
            p.intensity = 0.5;
            p.duration = 1.5;
            p.shakeType = CameraShakePacket.ShakeType.Positional;
            p.shakeAction = CameraShakePacket.ShakeAction.Add;
        },
        p => {
            strictEqual(p.intensity, 0.5);
            strictEqual(p.duration, 1.5);
            strictEqual(p.shakeType, CameraShakePacket.ShakeType.Positional);
            strictEqual(p.shakeAction, CameraShakePacket.ShakeAction.Add);
        },
    );
});

section("packet world, block & sound", () => {
    roundTrip(
        SetTimePacket,
        p => {
            p.time = 6000;
        },
        p => {
            strictEqual(p.time, 6000);
        },
    );

    roundTrip(
        UpdateBlockPacket,
        p => {
            p.blockPos.set({ x: 12, y: 64, z: -34 });
            p.dataLayerId = UpdateBlockPacket.DataLayerIds.Normal;
            p.flags = UpdateBlockPacket.Flags.All;
            p.blockRuntimeId = 1234;
        },
        p => {
            strictEqual(p.blockPos.x, 12);
            strictEqual(p.blockPos.y, 64);
            strictEqual(p.blockPos.z, -34);
            strictEqual(p.dataLayerId, UpdateBlockPacket.DataLayerIds.Normal);
            strictEqual(p.flags, UpdateBlockPacket.Flags.All);
            strictEqual(p.blockRuntimeId, 1234);
        },
    );

    roundTrip(
        LevelEventPacket,
        p => {
            p.eventId = 1000;
            p.pos.set({ x: 1.5, y: 65.5, z: -2.5 });
            p.data = 42;
        },
        p => {
            strictEqual(p.eventId, 1000);
            strictEqual(p.pos.x, 1.5);
            strictEqual(p.pos.y, 65.5);
            strictEqual(p.pos.z, -2.5);
            strictEqual(p.data, 42);
        },
    );

    roundTrip(
        BlockEventPacket,
        p => {
            p.pos.set({ x: 3, y: 66, z: -7 });
            p.type = 1;
            p.data = 2;
        },
        p => {
            strictEqual(p.pos.x, 3);
            strictEqual(p.pos.y, 66);
            strictEqual(p.pos.z, -7);
            strictEqual(p.type, 1);
            strictEqual(p.data, 2);
        },
    );

    roundTrip(
        BlockActorDataPacket,
        p => {
            p.pos.set({ x: -5, y: 70, z: 15 });
        },
        p => {
            strictEqual(p.pos.x, -5);
            strictEqual(p.pos.y, 70);
            strictEqual(p.pos.z, 15);
        },
    );

    roundTrip(
        SetSpawnPositionPacket,
        p => {
            p.pos.set({ x: 10, y: 65, z: -20 });
            p.spawnType = 1;
            p.dimension = 0;
            p.causingBlockPos.set({ x: 10, y: 64, z: -20 });
        },
        p => {
            strictEqual(p.pos.x, 10);
            strictEqual(p.pos.y, 65);
            strictEqual(p.pos.z, -20);
            strictEqual(p.spawnType, 1);
            strictEqual(p.dimension, 0);
            strictEqual(p.causingBlockPos.x, 10);
            strictEqual(p.causingBlockPos.y, 64);
            strictEqual(p.causingBlockPos.z, -20);
        },
    );

    roundTrip(
        SetCommandsEnabledPacket,
        p => {
            p.commandsEnabled = true;
        },
        p => {
            strictEqual(p.commandsEnabled, true);
        },
    );

    roundTrip(
        SetDifficultyPacket,
        p => {
            p.difficulty = 2;
        },
        p => {
            strictEqual(p.difficulty, 2);
        },
    );

    roundTrip(
        LevelChunkPacket,
        p => {
            p.pos.x = 3;
            p.pos.z = -5;
            p.dimensionId = 0;
            p.subChunksCount = 4;
            p.cacheEnabled = false;
            p.serializedChunk = "chunkpayload";
        },
        p => {
            strictEqual(p.pos.x, 3);
            strictEqual(p.pos.z, -5);
            strictEqual(p.dimensionId, 0);
            strictEqual(p.subChunksCount, 4);
            strictEqual(p.cacheEnabled, false);
            strictEqual(p.serializedChunk, "chunkpayload");
        },
    );

    roundTrip(
        SpawnExperienceOrbPacket,
        p => {
            p.pos.set({ x: 4.5, y: 64.0, z: -8.5 });
            p.amount = 17;
        },
        p => {
            strictEqual(p.pos.x, 4.5);
            strictEqual(p.pos.y, 64.0);
            strictEqual(p.pos.z, -8.5);
            strictEqual(p.amount, 17);
        },
    );

    roundTrip(
        SpawnParticleEffectPacket,
        p => {
            p.dimensionId = 0;
            p.actorId = bin.make64(901, 0);
            p.pos.set({ x: 2.5, y: 68.0, z: -4.5 });
            p.particleName = "minecraft:basic_flame_particle";
            p.hasMolangVariables = false;
        },
        p => {
            strictEqual(p.dimensionId, 0);
            strictEqual(p.actorId, bin.make64(901, 0));
            strictEqual(p.pos.x, 2.5);
            strictEqual(p.pos.y, 68.0);
            strictEqual(p.pos.z, -4.5);
            strictEqual(p.particleName, "minecraft:basic_flame_particle");
            strictEqual(p.hasMolangVariables, false);
        },
    );

    roundTrip(
        NetworkChunkPublisherUpdatePacket,
        p => {
            p.position.set({ x: 16, y: 64, z: -32 });
            p.radius = 512; // > 255 confirms uint32_t layout
            const cp = ChunkPos.create(1, -2);
            p.savedChunks.push(cp);
        },
        p => {
            strictEqual(p.position.x, 16);
            strictEqual(p.position.y, 64);
            strictEqual(p.position.z, -32);
            strictEqual(p.radius, 512);
            strictEqual(p.savedChunks.size(), 1);
            strictEqual(p.savedChunks.get(0).x, 1);
            strictEqual(p.savedChunks.get(0).z, -2);
        },
    );

    roundTrip(
        PlaySoundPacket,
        p => {
            p.soundName = "random.levelup";
            p.pos.set({ x: 80, y: 512, z: -160 });
            p.volume = 1.5;
            p.pitch = 0.75;
            p.loopCount = 2;
            p.bypassListenerRangeCheck = true;
        },
        p => {
            strictEqual(p.soundName, "random.levelup");
            strictEqual(p.pos.x, 80);
            strictEqual(p.pos.y, 512);
            strictEqual(p.pos.z, -160);
            strictEqual(p.volume, 1.5);
            strictEqual(p.pitch, 0.75);
            strictEqual(p.loopCount, 2);
            strictEqual(p.bypassListenerRangeCheck, true);
        },
    );

    roundTrip(
        StopSoundPacket,
        p => {
            p.soundName = "music.game";
            p.stopAll = true;
            p.stopMusicLegacy = true;
        },
        p => {
            strictEqual(p.soundName, "music.game");
            strictEqual(p.stopAll, true);
            strictEqual(p.stopMusicLegacy, true);
        },
    );

    // LevelSoundEventPacket: both numeric sound ID and string sound name variants.
    roundTrip(
        LevelSoundEventPacket,
        p => {
            p.entityType = "minecraft:player";
            p.actorId = bin.make64(77, 0);
            p.sound = 42;
            p.pos.set({ x: 10.5, y: 64.0, z: -20.5 });
            p.extraData = 123;
            p.disableRelativeVolume = true;
            p.isBabyMob = false;
        },
        p => {
            strictEqual(p.entityType, "minecraft:player");
            strictEqual(p.actorId, bin.make64(77, 0));
            strictEqual(p._soundIndex, 1);
            strictEqual(p.sound, 42);
            strictEqual(p.pos.x, 10.5);
            strictEqual(p.pos.y, 64.0);
            strictEqual(p.pos.z, -20.5);
            strictEqual(p.extraData, 123);
            strictEqual(p.disableRelativeVolume, true);
            strictEqual(p.isBabyMob, false);
        },
    );

    roundTrip(
        LevelSoundEventPacket,
        p => {
            p.entityType = "minecraft:cat";
            p.actorId = bin.make64(78, 0);
            p.soundName = "mob.cat.meow";
            p.pos.set({ x: 1.0, y: 64.0, z: 2.0 });
            p.extraData = -1;
            p.disableRelativeVolume = false;
            p.isBabyMob = true;
        },
        p => {
            strictEqual(p.entityType, "minecraft:cat");
            strictEqual(p.actorId, bin.make64(78, 0));
            strictEqual(p._soundIndex, 2);
            strictEqual(p.soundName, "mob.cat.meow");
            strictEqual(p.extraData, -1);
            strictEqual(p.disableRelativeVolume, false);
            strictEqual(p.isBabyMob, true);
        },
    );
});

section("packet scoreboard, command & script", () => {
    roundTrip(
        RemoveObjectivePacket,
        p => {
            p.objectiveName = "test_obj";
        },
        p => {
            strictEqual(p.objectiveName, "test_obj");
        },
    );

    roundTrip(
        SetDisplayObjectivePacket,
        p => {
            p.displaySlot = "sidebar";
            p.objectiveName = "obj_scores";
            p.displayName = "Scores";
            p.criteriaName = "dummy";
            p.sortOrder = 0;
        },
        p => {
            strictEqual(p.displaySlot, "sidebar");
            strictEqual(p.objectiveName, "obj_scores");
            strictEqual(p.displayName, "Scores");
            strictEqual(p.criteriaName, "dummy");
            strictEqual(p.sortOrder, 0);
        },
    );

    roundTrip(
        SetScorePacket,
        p => {
            const entry = ScorePacketInfo.construct();
            try {
                entry.scoreboardId.idAsNumber = 9;
                entry.objectiveName = "obj_scores";
                entry.score = 42;
                entry.type = ScorePacketInfo.Type.FAKE_PLAYER;
                entry.customName = "FakeBot";
                p.entries.push(entry);
            } finally {
                entry.destruct();
            }
        },
        p => {
            strictEqual(p.type, SetScorePacket.Type.CHANGE);
            strictEqual(p.entries.size(), 1);
            const e = p.entries.get(0);
            strictEqual(e.scoreboardId.idAsNumber, 9);
            strictEqual(e.objectiveName, "obj_scores");
            strictEqual(e.score, 42);
            strictEqual(e.type, ScorePacketInfo.Type.FAKE_PLAYER);
            strictEqual(e.customName, "FakeBot");
        },
    );

    roundTrip(
        CommandRequestPacket,
        p => {
            p.command = "/say hello";
        },
        p => {
            strictEqual(p.command, "/say hello");
        },
    );

    roundTrip(
        ScriptMessagePacket,
        p => {
            p.messageId = "bdsx:ping";
            p.messageValue = '{"ok":true}';
        },
        p => {
            strictEqual(p.messageId, "bdsx:ping");
            strictEqual(p.messageValue, '{"ok":true}');
        },
    );

    roundTrip(
        MapCreateLockedCopyPacket,
        p => {
            p.original = 1001;
            p.new = 1002;
        },
        p => {
            strictEqual(p.original, 1001);
            strictEqual(p.new, 1002);
        },
    );

    roundTrip(
        LecternUpdatePacket,
        p => {
            p.page = 2;
            p.pageCount = 10;
            p.position.set({ x: 7, y: 65, z: -9 });
        },
        p => {
            strictEqual(p.page, 2);
            strictEqual(p.pageCount, 10);
            strictEqual(p.position.x, 7);
            strictEqual(p.position.y, 65);
            strictEqual(p.position.z, -9);
        },
    );

    roundTrip(
        PositionTrackingDBServerBroadcastPacket,
        p => {
            p.action = PositionTrackingDBServerBroadcastPacket.Actions.NotFound;
            p.trackingId = 77;
        },
        p => {
            strictEqual(p.action, PositionTrackingDBServerBroadcastPacket.Actions.NotFound);
            strictEqual(p.trackingId, 77);
        },
    );

    roundTrip(
        PositionTrackingDBClientRequestPacket,
        p => {
            p.action = PositionTrackingDBClientRequestPacket.Actions.Query;
            p.trackingId = 88;
        },
        p => {
            strictEqual(p.action, PositionTrackingDBClientRequestPacket.Actions.Query);
            strictEqual(p.trackingId, 88);
        },
    );
});

section("packet inventory & container", () => {
    roundTrip(
        ContainerOpenPacket,
        p => {
            p.containerId = ContainerId.First;
            p.type = 0;
            p.pos.set({ x: 5, y: 64, z: -3 });
            p.entityUniqueId = bin.make64(123, 0);
        },
        p => {
            strictEqual(p.containerId, ContainerId.First);
            strictEqual(p.type, 0);
            strictEqual(p.pos.x, 5);
            strictEqual(p.pos.y, 64);
            strictEqual(p.pos.z, -3);
            strictEqual(p.entityUniqueId, bin.make64(123, 0));
        },
    );

    roundTrip(
        ContainerClosePacket,
        p => {
            p.containerId = ContainerId.First;
            p.containerType = 0;
            p.server = true;
        },
        p => {
            strictEqual(p.containerId, ContainerId.First);
            strictEqual(p.containerType, 0);
            strictEqual(p.server, true);
        },
    );

    roundTrip(
        PlayerHotbarPacket,
        p => {
            p.selectedSlot = 4;
            p.selectHotbarSlot = true;
            p.containerId = 0;
        },
        p => {
            strictEqual(p.selectedSlot, 4);
            strictEqual(p.selectHotbarSlot, true);
            strictEqual(p.containerId, 0);
        },
    );

    roundTrip(
        UpdateTradePacket,
        p => {
            p.containerId = 1;
            p.containerType = 15;
            p.displayName = "Villager";
            p.size = 2;
            p.traderTier = 1;
            p.entityId = bin.make64(500, 0);
            p.lastTradingPlayer = bin.make64(501, 0);
            p.useNewTradeScreen = true;
            p.usingEconomyTrade = true;
        },
        p => {
            strictEqual(p.containerId, 1);
            strictEqual(p.containerType, 15);
            strictEqual(p.displayName, "Villager");
            strictEqual(p.size, 2);
            strictEqual(p.traderTier, 1);
            strictEqual(p.entityId, bin.make64(500, 0));
            strictEqual(p.lastTradingPlayer, bin.make64(501, 0));
            strictEqual(p.useNewTradeScreen, true);
            strictEqual(p.usingEconomyTrade, true);
        },
    );

    roundTrip(
        CompletedUsingItemPacket,
        p => {
            p.itemId = 260;
            p.action = CompletedUsingItemPacket.Actions.Eat;
        },
        p => {
            strictEqual(p.itemId, 260);
            strictEqual(p.action, CompletedUsingItemPacket.Actions.Eat);
        },
    );

    roundTrip(
        MobEquipmentPacket,
        p => {
            p.runtimeId = rid(601);
            p.slot = 3;
            p.selectedSlot = 3;
            p.containerId = 0;
        },
        p => {
            eqRid(p.runtimeId, 601);
            strictEqual(p.slot, 3);
            strictEqual(p.selectedSlot, 3);
            strictEqual(p.containerId, 0);
        },
    );

    roundTrip(
        InventoryContentPacket,
        p => {
            p.containerId = 1;
        },
        p => {
            strictEqual(p.containerId, 1);
            strictEqual(p.slots.size(), 0);
        },
    );

    roundTrip(
        InventorySlotPacket,
        p => {
            p.containerId = 1;
            p.slot = 5;
        },
        p => {
            strictEqual(p.containerId, 1);
            strictEqual(p.slot, 5);
        },
    );
});

section("packet struct smoke checks (non-round-trip)", () => {
    // LoginPacket: default connreq is null, so write() would dereference null.
    {
        const p = LoginPacket.allocate();
        try {
            strictEqual(p.getId(), MinecraftPacketIds.Login);
            strictEqual(p.getName(), "LoginPacket");
            p.protocol = 999;
            strictEqual(p.protocol, 999);
            strictEqual(p.connreq, null);
        } finally {
            p.dispose();
        }
    }

    // StartGamePacket: verify LevelSettings (+0x30) and rot (+0x590) field access.
    {
        const p = StartGamePacket.allocate();
        try {
            strictEqual(p.getId(), MinecraftPacketIds.StartGame);
            strictEqual(p.getName(), "StartGamePacket");
            p.settings.seed = 42;
            p.settings.gameType = 1;
            p.settings.difficulty = 2;
            p.settings.commandsEnabled = true;
            p.settings.texturePacksRequired = true;
            p.settings.customSkinsDisabled = true;
            p.rot.set({ x: 15.0, y: 90.0 });
            strictEqual(p.settings.seed, 42);
            strictEqual(p.settings.gameType, 1);
            strictEqual(p.settings.difficulty, 2);
            strictEqual(p.settings.commandsEnabled, true);
            strictEqual(p.settings.texturePacksRequired, true);
            strictEqual(p.settings.customSkinsDisabled, true);
            strictEqual(p.rot.x, 15.0);
            strictEqual(p.rot.y, 90.0);
        } finally {
            p.dispose();
        }
    }

    // AddPlayerPacket: verify the populated fields.
    {
        const p = AddPlayerPacket.allocate();
        try {
            strictEqual(p.getId(), MinecraftPacketIds.AddPlayer);
            strictEqual(p.getName(), "AddPlayerPacket");
            p.uuid = mce.UUID.generate();
            p.name = "TestPlayer";
            p.runtimeId = rid(55);
            p.platformChatId = "chat-id";
            p.pos.set({ x: 1.5, y: 64.0, z: -2.5 });
            p.velocity.set({ x: 0.0, y: 0.5, z: 0.0 });
            p.rot.set({ x: 10.0, y: 20.0 });
            p.headYaw = 25.0;
            p.playerGameType = 1;
            p.deviceId = "dev-1";
            p.buildPlatform = BuildPlatform.WINDOWS_10;
            strictEqual(p.name, "TestPlayer");
            eqRid(p.runtimeId, 55);
            strictEqual(p.platformChatId, "chat-id");
            strictEqual(p.pos.y, 64.0);
            strictEqual(p.headYaw, 25.0);
            strictEqual(p.playerGameType, 1);
            strictEqual(p.deviceId, "dev-1");
            strictEqual(p.buildPlatform, BuildPlatform.WINDOWS_10);
        } finally {
            p.dispose();
        }
    }

    // InventoryTransactionPacket: default transaction is null.
    {
        const p = InventoryTransactionPacket.allocate();
        try {
            strictEqual(p.getId(), MinecraftPacketIds.InventoryTransaction);
            strictEqual(p.getName(), "InventoryTransactionPacket");
            p.legacyRequestId = 7;
            strictEqual(p.legacyRequestId, 7);
            strictEqual(p.transaction, null);
        } finally {
            p.dispose();
        }
    }

    // PlayerListPacket: verify action setter does NOT corrupt mSerializationMode at +0x48.
    {
        const p = PlayerListPacket.allocate();
        try {
            strictEqual(p.getId(), MinecraftPacketIds.PlayerList);
            strictEqual(p.getName(), "PlayerListPacket");
            const modeBefore = rawPtr(p).getInt32(0x48);
            strictEqual(modeBefore, 5);
            p.action = 1;
            strictEqual(rawPtr(p).getInt32(0x48), 5);
            strictEqual(p.action, 0);
        } finally {
            p.dispose();
        }
    }

    // AvailableCommandsPacket: verify default empty vectors at verified offsets.
    {
        const p = AvailableCommandsPacket.allocate();
        try {
            strictEqual(p.getId(), MinecraftPacketIds.AvailableCommands);
            strictEqual(p.getName(), "AvailableCommandsPacket");
            strictEqual(p.enumValues.size(), 0);
            strictEqual(p.postfixes.size(), 0);
            strictEqual(p.enums.size(), 0);
            strictEqual(p.commands.size(), 0);
        } finally {
            p.dispose();
        }
    }

    // PlayerSkinPacket: verify string fields without invoking full skin serialization.
    {
        const p = PlayerSkinPacket.allocate();
        try {
            strictEqual(p.getId(), MinecraftPacketIds.PlayerSkin);
            strictEqual(p.getName(), "PlayerSkinPacket");
            p.localizedNewSkinName = "new_skin";
            p.localizedOldSkinName = "old_skin";
            strictEqual(p.localizedNewSkinName, "new_skin");
            strictEqual(p.localizedOldSkinName, "old_skin");
        } finally {
            p.dispose();
        }
    }

    // BiomeDefinitionListPacket, ItemRegistryPacket, ItemStackRequestPacket: allocate + empty verify.
    {
        const b = BiomeDefinitionListPacket.allocate();
        try {
            strictEqual(b.getId(), MinecraftPacketIds.BiomeDefinitionList);
            strictEqual(b.getName(), "BiomeDefinitionListPacket");
        } finally {
            b.dispose();
        }

        const ir = ItemComponentPacket.allocate();
        try {
            strictEqual(ir.getId(), MinecraftPacketIds.ItemRegistry);
            strictEqual(ir.getName(), "ItemRegistryPacket");
            strictEqual(ir.items.size(), 0);
        } finally {
            ir.dispose();
        }

        const isr = ItemStackRequestPacket.allocate();
        try {
            strictEqual(isr.getId(), MinecraftPacketIds.ItemStackRequest);
            strictEqual(isr.getName(), "ItemStackRequestPacket");
            // Since 1.26.66.1, +0x30 is std::vector<ItemStackRequestDataPayload> by value (empty => _Myfirst/_Mylast == 0).
            strictEqual(rawPtr(isr).getUint64AsFloat(0x30), 0);
            strictEqual(rawPtr(isr).getUint64AsFloat(0x38), 0);
        } finally {
            isr.dispose();
        }
    }
});

section("inventory transaction packet actions", () => {
    // What a client sends when the held item is dropped from the hotbar: a normal transaction with one action for
    // the world and one for slot 7 of the inventory. The server's own reader builds the transaction, so this
    // checks InventoryTransaction.getActions against the real action map.
    const air = [0, 0, 0, 0, 0, 0, 0, 0]; // an empty item
    const payload = [
        0x00, // no legacy request id
        0x00, // no legacy item slots
        0x00, // ComplexInventoryTransaction::Type::NormalTransaction
        0x02, // two actions
        // source: type, then the container id and the flags, each present or not; slot; old item; new item
        ...[InventorySourceType.WorldInteraction, 0, 0, 0, ...air, ...air],
        ...[InventorySourceType.ContainerInventory, 1, ContainerId.Inventory, 0, 7, ...air, ...air],
    ];
    const packet = InventoryTransactionPacket.allocate();
    const bs = createNativeBinaryStream();
    const bytes = new AllocatedPointer(payload.length);
    try {
        payload.forEach((byte, index) => bytes.setUint8(byte, index));
        // The stream reads from its view (+0x28 data, +0x30 size), which is pointed at the bytes for the read.
        bs.raw.setPointer(bytes, 0x28);
        bs.raw.setUint64WithFloat(payload.length, 0x30);
        const result = packet.read(bs.stream);
        strictEqual(rawPtr(result).getUint8(0x40), 1, "the server did not accept the transaction bytes");
        strictEqual(bs.raw.getUint64AsFloat(0x38), payload.length, "the reader did not use every byte");
        strictEqual(bs.raw.getUint8(0x40), 0, "the reader ran past the bytes");

        const transaction = packet.transaction;
        ok(transaction !== null, "the packet has no transaction");
        strictEqual(transaction.type, ComplexInventoryTransaction.Type.NormalTransaction);
        const slots = (container: ContainerId, type: InventorySourceType): number[] =>
            transaction.data.getActions(InventorySource.create(container, type)).map(action => action.slot);
        deepStrictEqual(slots(ContainerId.Inventory, InventorySourceType.ContainerInventory), [7]);
        deepStrictEqual(slots(ContainerId.None, InventorySourceType.WorldInteraction), [0]);
        deepStrictEqual(slots(ContainerId.Armor, InventorySourceType.ContainerInventory), []);
        deepStrictEqual(slots(ContainerId.Inventory, InventorySourceType.CreativeInventory), []);
        const action = transaction.data.getActions(InventorySource.create(ContainerId.Inventory))[0];
        strictEqual(action.source.type, InventorySourceType.ContainerInventory);
        strictEqual(rawPtr(action.source).getUint8(4), ContainerId.Inventory);
        strictEqual(action.from.getName(), "minecraft:air");
        strictEqual(action.to.getName(), "minecraft:air");
    } finally {
        // Back to the stream's own empty buffer, which is what its destructor expects.
        bs.raw.setPointer(bs.raw.add(0x08), 0x28);
        bs.raw.setUint64WithFloat(0, 0x30);
        destroyBinaryStream.call(bs.stream, 0);
        packet.dispose();
        void bytes.getUint8(0);
    }
});

section("packet public read bindings", () => {
    // Packet.read (the packet's own _read) and ReadOnlyBinaryStream.read return a 0x48-byte result through a
    // hidden pointer. A binding without it passes the stream where the result goes.
    const written = PlayStatusPacket.allocate();
    const readBack = PlayStatusPacket.allocate();
    const bs = createNativeBinaryStream();
    const copy = new AllocatedPointer(0x80);
    try {
        written.status = 3;
        written.write(bs.stream);
        const size = bs.raw.getUint64AsFloat(0x30);
        ok(size > 0 && size <= 0x10, `unexpected payload size ${size}`);
        const view = bs.raw.getPointer(0x28);

        bs.raw.setUint64WithFloat(0, 0x38);
        const result = readBack.read(bs.stream);
        strictEqual(rawPtr(result).getUint8(0x40), 1, "Packet.read reported an error");
        strictEqual(readBack.status, 3);
        // The stream object is intact and fully consumed.
        ok(bs.raw.getPointer(0).equalsptr(proc["??_7BinaryStream@@6B@"]), "the stream lost its vtable");
        ok(bs.raw.getPointer(0x28).equalsptr(view), "the stream's view moved");
        strictEqual(bs.raw.getUint64AsFloat(0x30), size);
        strictEqual(bs.raw.getUint64AsFloat(0x38), size);
        strictEqual(bs.raw.getUint8(0x40), 0);

        // Reading raw bytes copies exactly the requested bytes and nothing else. The class that declares this
        // method is private to bdsx/event_impl/packetevent.ts, so the same virtual (slot 1) is bound here the
        // same way.
        const readBytes = makefunc.js([1 * 8], Bedrock.VoidErrorCodeResult, { this: BinaryStream, structureReturn: true }, VoidPointer, int64_as_float_t);
        bs.raw.setUint64WithFloat(0, 0x38);
        copy.fill(0xcc, 0x80);
        const copied = readBytes.call(bs.stream, copy, size);
        strictEqual(rawPtr(copied).getUint8(0x40), 1, "ReadOnlyBinaryStream.read reported an error");
        for (let i = 0; i < size; i++) strictEqual(copy.getUint8(i), view.getUint8(i), `byte ${i}`);
        for (let i = size; i < 0x80; i++) strictEqual(copy.getUint8(i), 0xcc, `byte ${i} after the copy changed`);
        strictEqual(bs.raw.getUint64AsFloat(0x38), size);
    } finally {
        destroyBinaryStream.call(bs.stream, 0);
        readBack.dispose();
        written.dispose();
    }
});
