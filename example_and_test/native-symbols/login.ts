import { ok, strictEqual } from "assert";
import { ConnectionRequest } from "bdsx/bds/connreq";
import { rememberLoginIdentity } from "bdsx/bds/implements";
import { NetworkIdentifier } from "bdsx/bds/networkidentifier";
import { proc } from "bdsx/bds/symbols";
import { bin } from "bdsx/bin";
import { AllocatedPointer, StaticPointer } from "bdsx/core";
import { bedrockServer } from "bdsx/launcher";
import { mce } from "bdsx/mce";
import { CxxString, NativeType } from "bdsx/nativetype";
import { section } from "./harness";

// What a login gives a script without a certificate chain: the identity the server's validator accepted, and an
// address for connections of the NetherNet transport. A real login needs a client; these sections build the
// native structures the hook reads.

const VALIDATE =
    "?_validateBase@ServerConnectionAuthValidator@@QEBA?AV?$variant@UPlayerAuthenticationInfo@@W4DisconnectFailReason@Connection@@@std@@AEBVBaseConnectionRequest@@@Z";

const TOKEN = 0x90; // BaseConnectionRequest::mUnverifiedGameServerToken
const XUID = 0x00; // PlayerAuthenticationInfo::Xuid
const NAME = 0x120; // PlayerAuthenticationInfo::BestDisplayName
const UUID = 0x168; // PlayerAuthenticationInfo::AuthenticatedUuid
const INDEX = 0x180; // index of std::variant<PlayerAuthenticationInfo, Connection::DisconnectFailReason>

/** Zeroed memory with constructed strings at the given offsets, destroyed after the test. */
function withStrings<T>(size: number, offsets: number[], test: (memory: StaticPointer) => T): T {
    const memory = new AllocatedPointer(size);
    memory.fill(0, size);
    for (const offset of offsets) CxxString[NativeType.ctor](memory.add(offset));
    try {
        return test(memory);
    } finally {
        for (const offset of offsets) CxxString[NativeType.dtor](memory.add(offset));
    }
}

function withRequest<T>(token: string, test: (request: ConnectionRequest) => T): T {
    return withStrings(0xb8, [TOKEN], memory => {
        memory.setCxxString(token, TOKEN);
        return test(memory.as(ConnectionRequest));
    });
}

/** Passes a validation result for the token to the hook's recorder, like the server's validator would. */
function validate(token: string, identity: { xuid: string; name: string; uuid: string } | null): void {
    withStrings(0x188, [XUID, NAME], result => {
        if (identity === null) {
            result.setInt32(0x8f, 0); // a Connection::DisconnectFailReason
            result.setUint8(1, INDEX);
        } else {
            result.setCxxString(identity.xuid, XUID);
            result.setCxxString(identity.name, NAME);
            result.setBin(identity.uuid, UUID);
        }
        withRequest(token, request => rememberLoginIdentity(result, request as any as StaticPointer));
    });
}

section("login identity from the validated token", () => {
    // The validator is hooked: its first instruction is no longer `push rbp`.
    ok(proc[VALIDATE].getUint8() !== 0x55, "ServerConnectionAuthValidator::_validateBase is not hooked");

    const token = `bdsx.test.token.${process.pid}`;
    const uuid = bin.make64(0x89abcdef, 0x01234567) + bin.make64(0x76543210, 0xfedcba98);
    // Both strings are longer than the inline capacity of std::string: the identity must own its copy.
    const identity = { xuid: "2535400000000001", name: "Bdsx Login Test Name", uuid };

    withRequest(token, request => strictEqual(request.getCertificate(), null, "identity before the validation"));

    validate(token, identity);
    const cert = withRequest(token, request => request.getCertificate());
    ok(cert !== null, "no identity after an accepted validation");
    // The request and the validator's result are gone by now.
    strictEqual(cert.getXuid(), identity.xuid);
    strictEqual(cert.getIdentityName(), identity.name);
    strictEqual(cert.getId(), identity.name);
    strictEqual(cert.getIdentity(), uuid);
    strictEqual(cert.getIdentityString(), mce.UUID.toString(uuid));
    ok(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(cert.getIdentityString()), cert.getIdentityString());

    // Another request has another token.
    withRequest(`${token}.other`, request => strictEqual(request.getCertificate(), null, "identity of another token"));

    // A later rejection of the same token withdraws the identity.
    validate(token, null);
    withRequest(token, request => strictEqual(request.getCertificate(), null, "identity after a rejection"));

    // Only the most recent logins are kept.
    for (let i = 0; i < 70; i++) validate(`${token}.${i}`, { xuid: String(i), name: `n${i}`, uuid });
    withRequest(`${token}.0`, request => strictEqual(request.getCertificate(), null, "the oldest identity is still kept"));
    const last = withRequest(`${token}.69`, request => request.getCertificate());
    ok(last !== null, "the newest identity is gone");
    strictEqual(last.getXuid(), "69");
    strictEqual(last.getIdentityName(), "n69");
});

section("address of a NetherNet connection", () => {
    const make = (kind: number, low: string, high: string): string => {
        const ni = new AllocatedPointer(0xb0);
        ni.fill(0, 0xb0);
        ni.setBin(low, 0x00);
        ni.setBin(high, 0x08);
        ni.setUint8(kind, 0x10);
        ni.setInt32(3, 0xa8); // NetworkIdentifier::Type::NetherNet
        return ni.as(NetworkIdentifier).getAddress();
    };
    // BDS 1.26.70 has no RakNet transport: an identifier of any other type has no address.
    const other = new AllocatedPointer(0xb0);
    other.fill(0, 0xb0);
    other.setInt32(4, 0xa8);
    strictEqual(other.as(NetworkIdentifier).getAddress(), "UNASSIGNED_SYSTEM_ADDRESS");
    const zero = bin.make64(0, 0);
    // A 64-bit id is printed in decimal.
    strictEqual(make(1, bin.make64(0x55667788, 0x11223344), zero), "nethernet:1234605616436508552");
    strictEqual(make(1, bin.make64(1, 0), bin.make64(0xffffffff, 0xffffffff)), "nethernet:1", "the 64-bit id read past its 8 bytes");
    // A 128-bit id is printed as 32 hex digits, and both halves count.
    const wide = make(2, bin.make64(0x55667788, 0x11223344), bin.make64(1, 0));
    ok(/^nethernet:[0-9a-f]{32}$/i.test(wide), wide);
    ok(wide !== make(2, bin.make64(0x55667788, 0x11223344), bin.make64(2, 0)), "the high half of a 128-bit id is ignored");
    strictEqual(make(0, zero, zero), "nethernet:");
});

section("connection request of a client", () => {
    // A handler whose client map holds two clients, laid out like ServerNetworkHandler::mClients at +0x58.
    const block = (size: number): AllocatedPointer => {
        const memory = new AllocatedPointer(size);
        memory.fill(0, size);
        return memory;
    };
    const key = (id: number): NetworkIdentifier => {
        const ni = block(0xb0);
        ni.setBin(bin.make64(id, 0), 0x00);
        ni.setUint8(1, 0x10);
        ni.setInt32(3, 0xa8); // NetherNet
        return ni.as(NetworkIdentifier);
    };
    const handler = block(0x98);
    const head = block(0xc8);
    const requests = [block(0xb8), block(0xb8)];
    const clients = requests.map(request => {
        const client = block(0x10);
        client.setPointer(request, 0); // Client::mPrimaryRequest
        return client;
    });
    const nodes = clients.map((client, index) => {
        const node = block(0xc8);
        node.add(0x10).copyFrom(key(index + 1) as any as StaticPointer, 0xb0);
        node.setPointer(client, 0xc0);
        return node;
    });
    // head -> node 0 -> node 1 -> head
    head.setPointer(nodes[0], 0);
    nodes[0].setPointer(nodes[1], 0);
    nodes[1].setPointer(head, 0);
    handler.setPointer(head, 0x58 + 0x08);
    handler.setInt32(2, 0x58 + 0x10);

    const fetch = (id: number): ConnectionRequest | null => bedrockServer.serverNetworkHandler.fetchConnectionRequest.call(handler, key(id));
    for (let i = 0; i < 2; i++) {
        const found = fetch(i + 1);
        ok(found !== null, `client ${i + 1} was not found`);
        ok(found.equalsptr(requests[i]), `client ${i + 1} gave another request`);
    }
    strictEqual(fetch(3), null, "an unknown connection has a request");
    // A client that is being removed has no request any more.
    clients[1].setPointer(null, 0);
    strictEqual(fetch(2), null);

    // The real map: an empty std::unordered_map while no client is connected, and a simulated player is not in it.
    const real = (bedrockServer.serverNetworkHandler as any as StaticPointer).add(0x58);
    strictEqual(real.getFloat32(0), 1, "mClients has no load factor of 1");
    const realHead = real.getPointer(0x08);
    const count = real.getInt32(0x10);
    ok(count >= 0 && count < 1000, `mClients holds ${count} clients`);
    if (count === 0) ok(realHead.getPointer().equalsptr(realHead), "the empty client list does not point at itself");
});
