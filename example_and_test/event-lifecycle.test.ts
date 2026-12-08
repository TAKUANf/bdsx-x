import * as assert from "assert";
import Module = require("module");
import { PACKET_ID_COUNT } from "bdsx/const";
import { Event } from "bdsx/eventtarget";

export async function testEventLifecycle(): Promise<void> {
    for (const register of ["on", "once", "onFirst", "onLast"] as const) {
        const event = new Event<(value: string) => void>();
        const calls: string[] = [];
        event.setInstaller(
            () => calls.push("installed"),
            () => calls.push("removed"),
        );
        event[register](value => {
            calls.push(value);
        });
        event.on(value => {
            calls.push(value);
        });
        for (const listener of event.allListeners()) listener("first");
        event.clear();
        event.clear();
        const completion = event.promise();
        event.fire("second");
        assert.strictEqual(await completion, "second");
        assert.deepStrictEqual(calls, ["installed", "first", "first", "removed", "installed", "removed"], register);
    }

    const nested = new Event<() => void>();
    let calls = 0;
    nested.once(() => {
        nested.fire();
    });
    nested.once(() => {
        calls++;
    });
    nested.fire();
    assert.strictEqual(calls, 1);

    const upstream = new Event<() => void>();
    const downstream = new Event<() => void>();
    downstream.pipe(upstream, () => downstream.fire());
    downstream.onFirst(() => {});
    assert(!upstream.isEmpty());
    downstream.clear();
    assert(upstream.isEmpty());
}

async function testPacketFilters(): Promise<void> {
    // This entry runs in an ordinary Node process. Only the native registration byte array is substituted.
    const asmPath = require.resolve("bdsx/asm/asmcode");
    assert.strictEqual(require.cache[asmPath], undefined);
    const mask = Buffer.alloc(PACKET_ID_COUNT);
    const fixture = new Module(asmPath);
    fixture.exports = {
        asmcode: {
            addressof_enabledPacket: {
                fill: (value: number, bytes: number) => mask.fill(value, 0, bytes),
                getUint8: (id: number) => mask.readUInt8(id),
                setUint8: (value: number, id: number) => mask.writeUInt8(value, id),
            },
        },
    };
    fixture.loaded = true;
    require.cache[asmPath] = fixture;
    try {
        const { events } = await import("bdsx/event");
        const phases = [events.packetRaw, events.packetBefore, events.packetAfter, events.packetSend, events.packetSendRaw];
        for (const id of [0, 0x68, 0x168, PACKET_ID_COUNT - 1]) {
            for (const [phase, select] of phases.entries()) {
                const target = select(id);
                assert.strictEqual(events.packetEvent(phase, id), target);
                const listener = () => {};
                target.once(listener);
                target.on(listener);
                assert.strictEqual(mask[id], 1 << phase);
                assert(target.remove(listener));
                assert.strictEqual(mask[id], 1 << phase);
                target.clear();
                assert.strictEqual(mask[id], 0);
            }
        }
        const before = events.packetBefore(0x168);
        const send = events.packetSend(0x168);
        const low = events.packetBefore(0x68);
        for (const target of [before, send, low]) target.onLast(() => {});
        before.clear();
        assert.strictEqual(mask[0x168], 1 << events.PacketEventType.Send);
        assert.strictEqual(mask[0x68], 1 << events.PacketEventType.Before);
        send.clear();
        low.clear();
        assert(mask.every(value => value === 0));
        for (const id of [-1, 1.5, Infinity, NaN, 2 ** 32, PACKET_ID_COUNT]) {
            assert.throws(() => events.packetRaw(id), RangeError);
        }
    } finally {
        delete require.cache[asmPath];
    }
}

if (require.main === module) {
    testEventLifecycle()
        .then(testPacketFilters)
        .then(
            () => console.log("Event lifecycle and packet filter fixtures passed."),
            err => {
                console.error(err);
                process.exitCode = 1;
            },
        );
}
