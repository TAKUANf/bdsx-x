import { asmcode } from "../asm/asmcode";
import { Register } from "../assembler";
import { Bedrock } from "../bds/bedrock";
import { NetworkConnection, NetworkIdentifier, NetworkSystem } from "../bds/networkidentifier";
import { Packet, PacketSharedPtr, createPacketRaw } from "../bds/packet";
import { MinecraftPacketIds } from "../bds/packetids";
import { PacketIdToType } from "../bds/packets";
import { proc } from "../bds/symbols";
import { CANCEL, abstract } from "../common";
import { StaticPointer, VoidPointer } from "../core";
import { decay } from "../decay";
import { events } from "../event";
import { bedrockServer } from "../launcher";
import { makefunc } from "../makefunc";
import { AbstractClass, nativeClass, nativeField } from "../nativeclass";
import { int32_t, int64_as_float_t, void_t } from "../nativetype";
import { nethook } from "../nethook";
import { CxxStringWrapper } from "../pointer";
import { procHacker } from "../prochacker";
import { CxxSharedPtr } from "../sharedpointer";
import { remapAndPrintError } from "../source-map-support";

@nativeClass(null)
class ReadOnlyBinaryStream extends AbstractClass {
    @nativeField(StaticPointer, 0x28)
    viewPtr: StaticPointer;
    @nativeField(int64_as_float_t, 0x30)
    viewLen: int64_as_float_t;

    read(dest: VoidPointer, size: number): Bedrock.VoidErrorCodeResult {
        abstract();
    }
}

ReadOnlyBinaryStream.prototype.read = procHacker.jsv(
    "??_7ReadOnlyBinaryStream@@6B@",
    "?read@ReadOnlyBinaryStream@@EEAA?AV?$Result@XVerror_code@std@@@Bedrock@@PEAX_K@Z",
    Bedrock.VoidErrorCodeResult,
    // The 0x48-byte result comes back through a hidden pointer in rdx; the destination is in r8.
    { this: ReadOnlyBinaryStream, structureReturn: true },
    VoidPointer,
    int64_as_float_t,
);

@nativeClass(null)
class OnPacketRBP extends AbstractClass {
    // NetworkSystem::_sortAndPacketizeEvents (inlined) frame offsets
    @nativeField(ReadOnlyBinaryStream, 0x148)
    stream: ReadOnlyBinaryStream;
    @nativeField(CxxSharedPtr.make(Packet), 0x428)
    packet: CxxSharedPtr<Packet>;
    @nativeField(int32_t, 0x4b0)
    packetId: MinecraftPacketIds;
}

asmcode.createPacketRaw = proc["?createPacket@MinecraftPackets@@SA?AV?$shared_ptr@VPacket@@@std@@W4MinecraftPacketIds@@@Z"];
function onPacketRaw(rbp: OnPacketRBP, conn: NetworkConnection): PacketSharedPtr | null {
    const packetId = rbp.packetId;
    try {
        const target = events.packetRaw(packetId);
        if (target === null || target.isEmpty()) throw Error("no listener but onPacketRaw fired.");
        const ni = (nethook.lastSender = conn.networkIdentifier);
        const s = rbp.stream;
        const rawpacketptr = s.viewPtr;
        const rawpacketlen = s.viewLen;

        for (const listener of target.allListeners()) {
            const ptr = rawpacketptr.add();
            try {
                if (listener(ptr, rawpacketlen, ni, packetId) === CANCEL) {
                    return null;
                }
            } catch (err) {
                events.errorFire(err);
            } finally {
                decay(ptr);
            }
        }
    } catch (err) {
        remapAndPrintError(err);
    }
    return createPacketRaw(rbp.packet, packetId);
}
const packetizeSymbol =
    "?_sortAndPacketizeEvents@NetworkSystem@@AEAA_NAEAVNetworkConnection@@V?$time_point@Usteady_clock@chrono@std@@V?$duration@_JU?$ratio@$00$0DLJKMKAA@@std@@@23@@chrono@std@@@Z";
function onPacketBefore(rbp: OnPacketRBP, conn: NetworkConnection, packetId: MinecraftPacketIds): number {
    try {
        const target = events.packetBefore(packetId);
        if (target === null || target.isEmpty()) throw Error("no listener but onPacketBefore fired.");

        const ni = (nethook.lastSender = conn.networkIdentifier);
        const TypedPacket = PacketIdToType[packetId] || Packet;
        const packet = rbp.packet.p!;
        const typedPacket = packet.as(TypedPacket);
        let cancelled = 0;
        try {
            for (const listener of target.allListeners()) {
                try {
                    if (listener(typedPacket, ni, packetId) === CANCEL) {
                        cancelled = 1;
                    }
                } catch (err) {
                    events.errorFire(err);
                }
            }
        } finally {
            decay(typedPacket);
        }
        return cancelled;
    } catch (err) {
        remapAndPrintError(err);
    }
    return 0;
}
function onPacketAfter(packet: Packet, conn: NetworkConnection, packetId: MinecraftPacketIds): void {
    try {
        const target = events.packetAfter(packetId);
        if (target === null || target.isEmpty()) throw Error("no listener but onPacketAfter fired.");
        const TypedPacket = PacketIdToType[packetId] || Packet;
        const typedPacket = packet.as(TypedPacket);
        try {
            for (const listener of target.allListeners()) {
                try {
                    if (listener(typedPacket, conn.networkIdentifier, packetId) === CANCEL) {
                        break;
                    }
                } catch (err) {
                    events.errorFire(err);
                }
            }
        } finally {
            decay(typedPacket);
        }
    } catch (err) {
        remapAndPrintError(err);
    }
}
function onPacketSend(packetId: MinecraftPacketIds, ni: NetworkIdentifier, packet: Packet): number {
    try {
        const target = events.packetSend(packetId);
        if (target === null || target.isEmpty()) throw Error("no listener but onPacketSend fired.");
        const TypedPacket = PacketIdToType[packetId] || Packet;
        const typedPacket = packet.as(TypedPacket);
        try {
            for (const listener of target.allListeners()) {
                try {
                    if (listener(typedPacket, ni, packetId) === CANCEL) {
                        return 1;
                    }
                } catch (err) {
                    events.errorFire(err);
                }
            }
        } finally {
            decay(typedPacket);
        }
    } catch (err) {
        remapAndPrintError(err);
    }
    return 0;
}
function onPacketSendInternal(handler: NetworkSystem, ni: NetworkIdentifier, packet: Packet, data: CxxStringWrapper): number {
    try {
        const packetId = packet.getId();
        const target = events.packetSendRaw(packetId);
        if (target === null || target.isEmpty()) throw Error("no listener but onPacketSend fired.");
        const dataptr = data.valueptr;
        try {
            for (const listener of target.allListeners()) {
                try {
                    if (listener(dataptr, data.length, ni, packetId) === CANCEL) {
                        return 1;
                    }
                } catch (err) {
                    events.errorFire(err);
                }
            }
        } finally {
            decay(dataptr);
        }
    } catch (err) {
        remapAndPrintError(err);
    }
    return 0;
}

bedrockServer.withLoading().then(() => {
    const sendToClientsSymbol =
        "?sendToClients@LoopbackPacketSender@@UEAAXAEBV?$vector@UNetworkIdentifierWithSubId@@V?$allocator@UNetworkIdentifierWithSubId@@@std@@@std@@AEBVPacket@@@Z";

    // hook raw
    asmcode.onPacketRaw = makefunc.np(onPacketRaw, PacketSharedPtr, null, OnPacketRBP, NetworkConnection);
    procHacker.patching(
        "hook-packet-raw",
        packetizeSymbol,
        0x115a,
        asmcode.packetRawHook, // original code depended
        Register.rax,
        true,
        // prettier-ignore
        [
            0x48, 0x8D, 0x8D, 0x28, 0x04, 0x00, 0x00,  // lea rcx, qword ptr ss:[rbp+428]
            0x8B, 0x95, 0xB0, 0x04, 0x00, 0x00,        // mov edx, dword ptr ss:[rbp+4b0]
            0xE8, null, null, null, null,              // call MinecraftPackets::createPacket
            0x90,                                      // nop
        ],
    );

    // hook before & after (combined around IPacketHandlerDispatcher::handle)
    asmcode.onPacketBefore = makefunc.np(onPacketBefore, int32_t, { name: "onPacketBefore" }, OnPacketRBP, NetworkConnection, int32_t);
    asmcode.onPacketAfter = makefunc.np(onPacketAfter, void_t, { name: "onPacketAfter" }, Packet, NetworkConnection, int32_t);
    asmcode.__guard_dispatch_icall_fptr = proc["__guard_dispatch_icall_fptr"].getPointer();

    procHacker.patching(
        "hook-packet-before-after",
        packetizeSymbol,
        0x19a2,
        asmcode.packetHandleHook, // original code depended
        Register.rax,
        true,
        // prettier-ignore
        [
            0x48, 0x8B, 0x85, 0x28, 0x04, 0x00, 0x00,  // mov rax, qword ptr [rbp+428]
            0x48, 0x8B, 0x48, 0x20,                    // mov rcx, qword ptr [rax+20]
            0x48, 0x85, 0xC9,                          // test rcx, rcx
            0x74, 0x23,                                // je +0x23
            0x48, 0x8B, 0x01,                          // mov rax, qword ptr [rcx]
            0x48, 0x8B, 0x40, 0x08,                    // mov rax, qword ptr [rax+8]
            0x48, 0x8B, 0x95, 0xC0, 0x04, 0x00, 0x00,  // mov rdx, qword ptr [rbp+4c0]
            0x4C, 0x8B, 0x85, 0x40, 0x03, 0x00, 0x00,  // mov r8, qword ptr [rbp+340]
            0x4C, 0x8D, 0x8D, 0x28, 0x04, 0x00, 0x00,  // lea r9, [rbp+428]
            0xFF, 0x15, null, null, null, null,        // call qword ptr [__guard_dispatch_icall_fptr]
            0x90,                                      // nop
        ],
    );

    // hook send
    asmcode.onPacketSend = makefunc.np(onPacketSend, int32_t, null, int32_t, NetworkIdentifier, Packet);
    asmcode.sendOriginal = procHacker.hookingRaw("?send@NetworkSystem@@QEAAXAEBVNetworkIdentifier@@AEBVPacket@@W4SubClientId@@@Z", asmcode.packetSendHook);

    asmcode.packetSendAllCancelPoint = proc[sendToClientsSymbol].add(0x1ef); // add rbx, 0xb8
    asmcode.packetSendAllSendOnlyPoint = proc[sendToClientsSymbol].add(0x1d9); // cached sendInternal

    // hook send all
    procHacker.patching(
        "hook-packet-send-all",
        sendToClientsSymbol,
        0x1fb,
        asmcode.packetSendAllHook, // original code depended
        Register.rax,
        true,
        // prettier-ignore
        [
            0x4D, 0x85, 0xE4,                               // test r12, r12
            0x74, 0x11,                                     // je 0xc04dd1
            0x0F, 0xB6, 0x83, 0xB0, 0x00, 0x00, 0x00,       // movzx eax, byte ptr [rbx+0xb0]
            0x41, 0x3A, 0x84, 0x24, 0xB0, 0x00, 0x00, 0x00, // cmp al, byte ptr [r12+0xb0]
            0x74, 0xC8,                                     // je 0xc04d99
        ],
    );

    // hook send raw
    asmcode.onPacketSendInternal = makefunc.np(onPacketSendInternal, int32_t, null, NetworkSystem, NetworkIdentifier, Packet, CxxStringWrapper);
    asmcode.sendInternalOriginal = procHacker.hookingRaw(
        "?_sendInternal@NetworkSystem@@AEAAXAEBVNetworkIdentifier@@AEBVPacket@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
        asmcode.packetSendInternalHook,
    );
});
