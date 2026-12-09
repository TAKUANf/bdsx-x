// A checklist for the BDSX features that only a real Minecraft client can exercise.
//
// The plugin stays silent until an operator (or the console) runs `clienttest start`. From then on it watches one
// player, the subject, and marks each check when the matching event fires for that player. See README.md.

import { Actor, DimensionId } from "bdsx/bds/actor";
import { BlockPos } from "bdsx/bds/blockpos";
import { CommandPermissionLevel, PlayerCommandSelector } from "bdsx/bds/command";
import { Form } from "bdsx/bds/form";
import { NetworkIdentifier } from "bdsx/bds/networkidentifier";
import { MinecraftPacketIds } from "bdsx/bds/packetids";
import { TextPacket } from "bdsx/bds/packets";
import { ServerPlayer, SimulatedPlayer } from "bdsx/bds/player";
import { command } from "bdsx/command";
import { BuildPlatform } from "bdsx/common";
import { events } from "bdsx/event";
import { fsutil } from "bdsx/fsutil";
import { bedrockServer } from "bdsx/launcher";
import * as fs from "fs";
import * as path from "path";

const TAG = "[clienttest]";
const REPORT_FILE = "clienttest-report.json";

type Status = "pending" | "pass" | "fail" | "skip";
type Group = "network" | "action" | "display" | "leave";

interface Check {
    id: string;
    group: Group;
    /** The BDSX feature the check proves. */
    feature: string;
    /** What the player does to trigger it; empty when the player does nothing. */
    todo: string;
    optional: boolean;
    status: Status;
    detail: string;
    at: string | null;
}

// id, group, feature, what the player does, optional
const DEFINITIONS: [string, Group, string, string, boolean][] = [
    ["login-packet", "network", "Login packet with its connection request", "", false],
    ["login-identity", "network", "identity of the login from getCertificate()", "", false],
    ["address", "network", "NetworkIdentifier.getAddress()", "", false],
    ["player-identity", "network", "Player.getXuid() and Player.getCertificate()", "", false],
    ["player-join", "network", "playerJoin event", "", false],
    ["packet-raw", "network", "packetRaw hook on an incoming packet (PlayerAuthInput)", "", false],
    ["packet-after", "network", "packetAfter hook on an incoming packet (PlayerAuthInput)", "", false],
    ["packet-send", "network", "packetSend hook on an outgoing packet (Text)", "", false],
    ["packet-send-raw", "network", "packetSendRaw hook on an outgoing packet (Text)", "", false],

    ["chat", "action", "packetBefore hook on a chat message", "チャットで何か発言する / Say something in chat", false],
    ["command", "action", "command event with the player as origin", "コマンドを1つ打つ (例: /clienttest todo) / Run any command", false],
    ["jump", "action", "playerJump event", "ジャンプする / Jump", false],
    ["sneak", "action", "entitySneak event", "スニークする / Sneak", false],
    ["block-destruction-start", "action", "blockDestructionStart event", "サバイバルでブロックを叩き始める / Start mining a block in survival", false],
    ["attack-block", "action", "attackBlock event", "(叩き始めと同時に判定 / checked together with the start of mining)", false],
    ["block-destroy", "action", "blockDestroy event", "ブロックを壊す / Break a block", false],
    ["block-place", "action", "blockPlace event", "ブロックを置く / Place a block", false],
    ["item-use-on-block", "action", "itemUseOnBlock event", "(ブロックを置くと同時に判定 / checked together with placing a block)", false],
    ["block-interact", "action", "blockInteractedWith event", "チェスト・ドア・レバーなどを使う / Use a chest, a door or a lever", false],
    ["item-use", "action", "itemUse event", "雪玉を投げる / Throw a snowball", false],
    ["drop-item", "action", "playerDropItem event", "持っているアイテムを Q で捨てる（戻されたらもう一度） / Drop the held item (again if it comes back)", false],
    ["pickup-item", "action", "playerPickupItem event", "落ちているアイテムを拾う / Pick an item up", false],
    ["inventory-change", "action", "playerInventoryChange event", "(持ち物が変わると判定 / checked when your inventory changes)", false],
    ["attack-entity", "action", "playerAttack event", "動物などを殴る / Hit a mob", false],
    ["chest-open", "action", "chestOpen event", "チェストを開ける / Open a chest", true],
    ["hurt", "action", "entityHurt event for the player", "ダメージを受ける / Take damage", true],
    ["respawn", "action", "playerRespawn event", "死んでリスポーンする / Die and respawn", true],

    ["form", "display", "form request and response", "「clienttest ui」のフォームに答える / Answer the form of `clienttest ui`", false],
    ["display-chat", "display", "Player.sendMessage is shown", "(フォームで回答 / answered in the form)", false],
    ["display-title", "display", "Player.sendTitle title is shown", "(フォームで回答 / answered in the form)", false],
    ["display-subtitle", "display", "Player.sendTitle subtitle is shown", "(フォームで回答 / answered in the form)", false],
    ["display-actionbar", "display", "Player.sendActionbar is shown", "(フォームで回答 / answered in the form)", false],
    ["display-toast", "display", "Player.sendToastRequest is shown", "(フォームで回答 / answered in the form)", false],
    ["display-sidebar", "display", "Player.setFakeScoreboard is shown", "(フォームで回答 / answered in the form)", false],
    ["display-bossbar", "display", "Player.setBossBar is shown", "(フォームで回答 / answered in the form)", false],

    ["disconnect-client", "leave", "ServerInstance.disconnectClient", "「clienttest kick」で切断される / Get disconnected by `clienttest kick`", false],
    ["network-disconnected", "leave", "networkDisconnected event", "(退出時に判定 / checked when you leave)", false],
    ["player-left", "leave", "playerLeft event", "(退出時に判定 / checked when you leave)", false],
];

/** The display checks in the order of the toggles of the form. */
const DISPLAY_CHECKS: [string, string][] = [
    ["display-chat", "チャット欄の「DISPLAY CHAT」 / the chat line"],
    ["display-title", "画面中央の「TITLE」 / the title"],
    ["display-subtitle", "その下の「SUBTITLE」 / the subtitle"],
    ["display-actionbar", "ホットバー上の「ACTIONBAR」 / the action bar"],
    ["display-toast", "画面上部の通知「TOAST」 / the toast"],
    ["display-sidebar", "右側のスコアボード「SIDEBAR」 / the sidebar"],
    ["display-bossbar", "上部のボスバー「BOSSBAR」 / the boss bar"],
];

/** What a Login packet showed. The two parts fail separately. */
interface LoginInfo {
    ni: NetworkIdentifier;
    hasRequest: boolean;
    platform: string;
    requestError: string;
    hasIdentity: boolean;
    xuid: string;
    name: string;
    uuid: string;
    identityError: string;
}

interface Session {
    name: string;
    simulated: boolean;
    player: ServerPlayer | null;
    ni: NetworkIdentifier | null;
    xuid: string;
    platform: string;
    startedAt: string;
    online: boolean;
    kickAt: number | null;
    checks: Map<string, Check>;
    /** Removes the one-shot packet listeners that are still waiting. */
    disarm: (() => void)[];
}

/** The Login packets of the connections that are open. */
const logins: LoginInfo[] = [];
/** playerJoin events of the players that are online, by name. */
const joins = new Map<string, { simulated: boolean; at: string }>();
let session: Session | null = null;
let listenersInstalled = false;

function now(): string {
    return new Date().toISOString();
}

function errorText(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

function sameConnection(a: NetworkIdentifier, b: NetworkIdentifier): boolean {
    return a === b || a.equals(b);
}

function forgetLogin(ni: NetworkIdentifier): void {
    const index = logins.findIndex(item => sameConnection(item.ni, ni));
    if (index !== -1) logins.splice(index, 1);
}

const outbox: string[] = [];
let outboxTimer: NodeJS.Timeout | null = null;

function flushOutbox(): void {
    outboxTimer = null;
    const lines = outbox.splice(0);
    const s = session;
    if (s === null || s.player === null || !s.online || s.simulated) return;
    for (const line of lines) s.player.sendMessage(line);
}

/**
 * Chat for the subject. It leaves from a timer and not from the caller: a check can pass inside a packet hook,
 * and a message sent there would be a packet inside the hook of another packet.
 */
function tell(text: string): void {
    const s = session;
    if (s === null || s.player === null || !s.online || s.simulated) return;
    outbox.push(text);
    if (outboxTimer === null) outboxTimer = setTimeout(flushOutbox, 0);
}

function mark(id: string, status: Status, detail: string): void {
    const s = session;
    if (s === null) return;
    const check = s.checks.get(id);
    if (check === undefined) throw Error(`${TAG} unknown check ${id}`);
    // A check that passed stays passed; a failure can still turn into a pass.
    if (check.status === "pass" || (check.status === status && check.detail === detail)) return;
    check.status = status;
    check.detail = detail;
    check.at = now();
    const label = status.toUpperCase();
    console.log(`${TAG} ${label} ${id}: ${check.feature}${detail !== "" ? ` (${detail})` : ""}`);
    const color = status === "pass" ? "§a" : status === "fail" ? "§c" : "§7";
    tell(`${color}${TAG} ${label} ${id}§r${detail !== "" ? ` §7${detail}` : ""}`);
    if (status === "pass" && required(s, "pending").length === 0 && required(s, "fail").length === 0) {
        tell(`§a${TAG} 必須項目はすべて合格しました / every required check passed`);
    }
}

function pass(id: string, detail: string = ""): void {
    mark(id, "pass", detail);
}

function fail(id: string, detail: string): void {
    mark(id, "fail", detail);
}

function required(s: Session, status: Status): Check[] {
    return Array.from(s.checks.values()).filter(check => !check.optional && check.status === status);
}

function isSubject(actor: Actor | null): boolean {
    const s = session;
    if (s === null || !s.online || actor === null) return false;
    return actor.isPlayer(true) && actor.getName() === s.name;
}

/** Marks `id` when `event` fires for the subject. */
function watch<EV>(event: { on(listener: (ev: EV) => void): void }, id: string, who: (ev: EV) => Actor | null, describe: (ev: EV) => string): void {
    event.on(ev => {
        const s = session;
        if (s === null || s.checks.get(id)!.status === "pass") return;
        if (!isSubject(who(ev))) return;
        let detail: string;
        try {
            detail = describe(ev);
        } catch (err) {
            detail = `no detail: ${errorText(err)}`;
        }
        pass(id, detail);
    });
}

/** The gameplay listeners are installed on the first start, so an unused plugin hooks nothing. */
function installListeners(): void {
    if (listenersInstalled) return;
    listenersInstalled = true;

    events.packetBefore(MinecraftPacketIds.Text).on((packet, ni) => {
        const s = session;
        if (s === null || s.ni === null || !sameConnection(ni, s.ni)) return;
        if (packet.type === TextPacket.Types.Chat) pass("chat", `"${packet.message}"`);
    });
    events.command.on((text, originName) => {
        const s = session;
        if (s !== null && s.online && originName === s.name) pass("command", text);
    });
    watch(
        events.playerJump,
        "jump",
        ev => ev.player,
        () => "",
    );
    watch(
        events.entitySneak,
        "sneak",
        ev => (ev.isSneaking ? ev.entity : null),
        () => "",
    );
    watch(
        events.blockDestructionStart,
        "block-destruction-start",
        ev => ev.player,
        ev => `${ev.blockPos.x} ${ev.blockPos.y} ${ev.blockPos.z}`,
    );
    watch(
        events.attackBlock,
        "attack-block",
        ev => ev.player,
        ev => `${ev.block.getName()} at ${ev.blockPos.x} ${ev.blockPos.y} ${ev.blockPos.z}`,
    );
    watch(
        events.blockDestroy,
        "block-destroy",
        ev => ev.player,
        ev => `${ev.blockSource.getBlock(ev.blockPos).getName()} at ${ev.blockPos.x} ${ev.blockPos.y} ${ev.blockPos.z}`,
    );
    watch(
        events.blockPlace,
        "block-place",
        ev => ev.player,
        ev => `${ev.block.getName()} at ${ev.blockPos.x} ${ev.blockPos.y} ${ev.blockPos.z}`,
    );
    watch(
        events.itemUseOnBlock,
        "item-use-on-block",
        ev => ev.actor,
        ev => `${ev.itemStack.getName()} at ${ev.x} ${ev.y} ${ev.z}`,
    );
    watch(
        events.blockInteractedWith,
        "block-interact",
        ev => ev.player,
        ev => `${ev.blockPos.x} ${ev.blockPos.y} ${ev.blockPos.z}`,
    );
    watch(
        events.chestOpen,
        "chest-open",
        ev => ev.player,
        ev => `${ev.blockPos.x} ${ev.blockPos.y} ${ev.blockPos.z}`,
    );
    watch(
        events.itemUse,
        "item-use",
        ev => ev.player,
        ev => ev.itemStack.getName(),
    );
    watch(
        events.playerDropItem,
        "drop-item",
        ev => ev.player,
        ev => `${ev.itemStack.getName()}, inContainer=${ev.inContainer}${ev.hotbarSlot !== undefined ? `, hotbarSlot=${ev.hotbarSlot}` : ""}`,
    );
    watch(
        events.playerPickupItem,
        "pickup-item",
        ev => ev.player,
        () => "",
    );
    watch(
        events.playerInventoryChange,
        "inventory-change",
        ev => ev.player,
        ev => `slot ${ev.slot}: ${ev.oldItemStack.getName()} -> ${ev.newItemStack.getName()}`,
    );
    watch(
        events.playerAttack,
        "attack-entity",
        ev => ev.player,
        ev => ev.victim.getIdentifier(),
    );
    watch(
        events.entityHurt,
        "hurt",
        ev => ev.entity,
        ev => `damage ${ev.damage}`,
    );
    watch(
        events.playerRespawn,
        "respawn",
        ev => ev.player,
        () => "",
    );
}

/** One-shot listeners for the packet hooks; each removes itself once it has seen the subject. */
function armPacketChecks(s: Session, ni: NetworkIdentifier): void {
    const incoming = MinecraftPacketIds.PlayerAuthInput;
    const outgoing = MinecraftPacketIds.Text;
    const add = (id: string, register: (listener: (...args: any[]) => void) => void, unregister: (listener: (...args: any[]) => void) => void): void => {
        let done = false;
        const listener = (first: unknown, second: unknown, third: unknown): void => {
            // Typed hooks pass (packet, networkIdentifier); raw hooks pass (pointer, size, networkIdentifier).
            const from = (typeof second === "number" ? third : second) as NetworkIdentifier;
            if (done || !sameConnection(from, ni)) return;
            done = true;
            unregister(listener);
            pass(id, typeof second === "number" ? `${second} bytes` : "");
        };
        register(listener);
        s.disarm.push(() => {
            if (!done) unregister(listener);
            done = true;
        });
    };
    add(
        "packet-raw",
        listener => events.packetRaw(incoming).on(listener),
        listener => events.packetRaw(incoming).remove(listener),
    );
    add(
        "packet-after",
        listener => events.packetAfter(incoming).on(listener),
        listener => events.packetAfter(incoming).remove(listener),
    );
    add(
        "packet-send",
        listener => events.packetSend(outgoing).on(listener),
        listener => events.packetSend(outgoing).remove(listener),
    );
    add(
        "packet-send-raw",
        listener => events.packetSendRaw(outgoing).on(listener),
        listener => events.packetSendRaw(outgoing).remove(listener),
    );
}

function start(player: ServerPlayer): string {
    stop();
    installListeners();
    const simulated = player.isSimulated();
    const name = player.getName();
    const ni = simulated ? null : player.getNetworkIdentifier();
    const s: Session = {
        name,
        simulated,
        player,
        ni,
        xuid: "",
        platform: "",
        startedAt: now(),
        online: true,
        kickAt: null,
        checks: new Map(),
        disarm: [],
    };
    for (const [id, group, feature, todo, optional] of DEFINITIONS) {
        s.checks.set(id, { id, group, feature, todo, optional, status: "pending", detail: "", at: null });
    }
    session = s;
    console.log(`${TAG} started for ${name}${simulated ? " (simulated player)" : ""}`);

    const join = joins.get(name);
    if (join !== undefined) pass("player-join", `at ${join.at}${join.simulated ? ", simulated" : ""}`);
    else fail("player-join", "no playerJoin event was seen for this player");

    if (ni === null) {
        // A simulated player has no connection: nothing is sent to it and nothing arrives from it.
        for (const check of s.checks.values()) {
            const needsClient = check.group === "display" || (check.group === "network" && check.id !== "player-join");
            if (needsClient || check.id === "chat" || check.id === "disconnect-client" || check.id === "network-disconnected") {
                mark(check.id, "skip", "needs a real client");
            }
        }
        return `started for the simulated player ${name}`;
    }

    // The details below say whether values are present and agree, never the values themselves.
    try {
        s.platform = BuildPlatform[player.getPlatform()] || "UNKNOWN";
    } catch (err) {
        console.error(`${TAG} could not read the player's platform: ${errorText(err)}`);
    }
    try {
        s.xuid = player.getXuid();
        const certificate = player.getCertificate();
        if (certificate.getId() !== name) fail("player-identity", "the certificate's name differs from the player's name");
        else if (certificate.getXuid() !== s.xuid) fail("player-identity", "the certificate's XUID differs from Player.getXuid()");
        else pass("player-identity", `name matches, xuid ${s.xuid !== "" ? "present" : "empty"}`);
    } catch (err) {
        fail("player-identity", errorText(err));
    }
    try {
        const address = ni.getAddress();
        if (address === "") fail("address", "empty");
        else pass("address", address.startsWith("nethernet:") ? "NetherNet id: this transport has no IP address" : "IP address");
    } catch (err) {
        fail("address", errorText(err));
    }
    const login = logins.find(item => sameConnection(item.ni, ni));
    if (login === undefined) {
        fail("login-packet", "no Login packet was seen for this connection");
        fail("login-identity", "no Login packet was seen for this connection");
    } else {
        if (login.requestError !== "") fail("login-packet", login.requestError);
        else if (!login.hasRequest) fail("login-packet", "the packet has no connection request");
        else pass("login-packet", `platform=${login.platform}`);

        if (login.identityError !== "") fail("login-identity", login.identityError);
        else if (!login.hasIdentity) fail("login-identity", "getCertificate() returned null after the server accepted the login");
        else if (login.name !== name) fail("login-identity", "the name of the login differs from the player's name");
        else if (login.xuid !== s.xuid) fail("login-identity", "the XUID of the login differs from Player.getXuid()");
        else if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(login.uuid)) fail("login-identity", "the identity is not a UUID");
        else pass("login-identity", `name matches, xuid ${login.xuid !== "" ? "present" : "empty"}, uuid present`);
    }

    armPacketChecks(s, ni);
    tell(`§e${TAG} 開始しました。下の操作をしてください / Started. Please do the following.`);
    for (const item of ["snowball 8", "dirt 16", "chest 1"]) {
        bedrockServer.executeCommand(`give "${name}" ${item}`);
    }
    tellTodo();
    return `started for ${name}`;
}

function stop(): void {
    const s = session;
    if (s === null) return;
    for (const disarm of s.disarm) disarm();
    s.disarm.length = 0;
    session = null;
}

function todoLines(s: Session): string[] {
    const lines: string[] = [];
    for (const check of s.checks.values()) {
        if (check.status !== "pending" || check.todo === "" || check.todo.startsWith("(")) continue;
        lines.push(`${check.optional ? "§7(任意 / optional) " : "§f"}${check.todo}`);
    }
    return lines;
}

function tellTodo(): void {
    const s = session;
    if (s === null) return;
    const lines = todoLines(s);
    if (lines.length === 0) tell(`§a${TAG} やることは残っていません / nothing is left to do`);
    for (const line of lines) tell(`§e- ${line}`);
}

function statusLines(s: Session): string[] {
    const lines: string[] = [];
    const count = (status: Status): number => Array.from(s.checks.values()).filter(check => check.status === status).length;
    lines.push(
        `${TAG} ${s.name}${s.simulated ? " (simulated)" : ""}: ${count("pass")} pass, ${count("fail")} fail, ${count("pending")} pending, ${count("skip")} skipped`,
    );
    for (const check of s.checks.values()) {
        const label = check.status === "pending" ? "----" : check.status.toUpperCase();
        lines.push(
            `  ${label.padEnd(4)} ${check.id.padEnd(24)} ${check.feature}${check.optional ? " [optional]" : ""}${check.detail !== "" ? ` (${check.detail})` : ""}`,
        );
    }
    return lines;
}

function writeReport(): string | null {
    const s = session;
    if (s === null) return null;
    const checks = Array.from(s.checks.values());
    const count = (status: Status): number => checks.filter(check => check.status === status).length;
    const report = {
        plugin: "@bdsx/clienttest",
        generatedAt: now(),
        bdsVersion: require("bdsx/version-bds.json"),
        bdsxVersion: require("bdsx/version-bdsx.json"),
        subject: {
            // The player's name, address and XUID stay out of the file so that it can be shared.
            simulated: s.simulated,
            platform: s.platform,
            hasXuid: s.xuid !== "",
            startedAt: s.startedAt,
        },
        summary: {
            pass: count("pass"),
            fail: count("fail"),
            pending: count("pending"),
            skipped: count("skip"),
            requiredPending: required(s, "pending").map(check => check.id),
            requiredFailed: required(s, "fail").map(check => check.id),
        },
        checks: checks.map(check => ({
            id: check.id,
            group: check.group,
            feature: check.feature,
            optional: check.optional,
            status: check.status,
            // Chat text and commands may hold anything the player typed.
            detail: check.id === "chat" || check.id === "command" ? "" : check.detail,
            at: check.at,
        })),
    };
    const file = path.join(fsutil.projectPath, REPORT_FILE);
    fs.writeFileSync(file, JSON.stringify(report, null, 4) + "\n", "utf8");
    return file;
}

function finish(reason: string): void {
    const s = session;
    if (s === null) return;
    for (const line of statusLines(s)) console.log(line);
    try {
        console.log(`${TAG} ${reason}; report written to ${writeReport()}`);
    } catch (err) {
        console.error(`${TAG} could not write the report: ${errorText(err)}`);
    }
}

/** Sends every kind of on-screen text, then asks the player which of them were visible. */
async function displayTest(s: Session): Promise<void> {
    const player = s.player;
    const ni = s.ni;
    if (player === null || ni === null) return;
    player.sendMessage("§b[clienttest] DISPLAY CHAT");
    player.setTitleDuration(10, 70, 10);
    player.sendTitle("TITLE", "SUBTITLE");
    player.sendActionbar("ACTIONBAR");
    player.sendToastRequest("TOAST", "clienttest");
    player.setFakeScoreboard("SIDEBAR", ["clienttest", ["line", 1]]);
    player.setBossBar("BOSSBAR", 0.5);
    await new Promise(resolve => setTimeout(resolve, 4000));
    if (session !== s || !s.online) return;
    try {
        const answers = await Form.sendTo(ni, {
            type: "custom_form",
            title: "clienttest",
            content: [
                { type: "label", text: "見えたものをオンにして送信してください。\nTurn on what you saw, then submit." },
                ...DISPLAY_CHECKS.map(([, text]) => ({ type: "toggle" as const, text, default: false })),
            ],
        });
        if (session !== s) return;
        if (answers === null) {
            pass("form", "closed without an answer");
            tell(`§e${TAG} フォームが閉じられました。もう一度: clienttest ui / the form was closed, run it again`);
        } else {
            pass("form", `${answers.length} values returned`);
            DISPLAY_CHECKS.forEach(([id], index) => {
                // The label is the first value.
                if (answers[index + 1] === true) pass(id, "confirmed by the player");
                else fail(id, "the player did not see it");
            });
        }
    } catch (err) {
        fail("form", errorText(err));
    } finally {
        if (session === s && s.online && s.player !== null) {
            s.player.removeFakeScoreboard();
            s.player.removeBossBar();
        }
    }
}

function kick(s: Session): string {
    if (s.ni === null || !s.online) return "the subject has no connection";
    s.kickAt = Date.now();
    bedrockServer.serverInstance.disconnectClient(s.ni, "clienttest: 切断テスト / disconnect test");
    setTimeout(() => {
        if (session === s && s.online) fail("disconnect-client", "the player was still online 5 seconds after disconnectClient");
    }, 5000);
    return `disconnecting ${s.name}`;
}

/** Runs the checklist against a simulated player: it proves the plugin's wiring, not the client features. */
async function selfTest(): Promise<void> {
    const name = "clienttest_sim";
    const spawn = bedrockServer.level.getDefaultSpawn();
    const player = SimulatedPlayer.create(name, BlockPos.create(spawn.x, 200, spawn.z), DimensionId.Overworld);
    const wait = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));
    try {
        await wait(500);
        start(player);
        // Not a snowball: nothing is loaded around this player, and BDS 1.26.70 reads the projectile it has just shot
        // without checking that there is one, which is an access violation where none can spawn.
        bedrockServer.executeCommand(`give ${name} stick 1`);
        await wait(250);
        player.simulateUseItemInSlot(0);
        await wait(250);
    } finally {
        player.simulateDisconnect();
    }
    await wait(500);
    const s = session;
    const passed = s !== null ? ["player-join", "item-use", "inventory-change", "player-left"].filter(id => s.checks.get(id)!.status === "pass") : [];
    console.log(`${TAG} self-test ${passed.length === 4 ? "passed" : "FAILED"}: ${passed.join(", ")}`);
}

// What the plugin records while it is idle: logins, joins and leaves.
events.packetAfter(MinecraftPacketIds.Login).on((packet, ni) => {
    const info: LoginInfo = { ni, hasRequest: false, platform: "", requestError: "", hasIdentity: false, xuid: "", name: "", uuid: "", identityError: "" };
    const request = packet.connreq;
    if (request !== null) {
        info.hasRequest = true;
        try {
            info.platform = BuildPlatform[request.getDeviceOS()] || "UNKNOWN";
        } catch (err) {
            info.requestError = errorText(err);
        }
        try {
            const certificate = request.getCertificate();
            if (certificate !== null) {
                info.hasIdentity = true;
                info.xuid = certificate.getXuid();
                info.name = certificate.getId();
                info.uuid = certificate.getIdentityString();
            }
        } catch (err) {
            info.identityError = errorText(err);
        }
    }
    forgetLogin(ni);
    logins.push(info);
});

events.playerJoin.on(ev => {
    joins.set(ev.player.getName(), { simulated: ev.isSimulated, at: now() });
});

events.playerLeft.on(ev => {
    const name = ev.player.getName();
    joins.delete(name);
    const s = session;
    if (s === null || s.name !== name || !s.online) return;
    s.online = false;
    s.player = null;
    pass("player-left", `skipMessage=${ev.skipMessage}`);
    if (s.kickAt !== null) pass("disconnect-client", `left ${Date.now() - s.kickAt} ms after the call`);
    // The connection event can arrive after the player event.
    setTimeout(() => {
        if (session === s) finish(`${name} left`);
    }, 1000);
});

events.networkDisconnected.on(ni => {
    forgetLogin(ni);
    const s = session;
    if (s !== null && s.ni !== null && sameConnection(ni, s.ni)) pass("network-disconnected");
});

events.serverClose.on(() => {
    if (session !== null) finish("the server closed");
});

// Commands can be registered only once the server is open; plugins are loaded before that.
events.serverOpen.on(() => {
    const actions = command.enum("ClientTestAction", "start", "status", "todo", "ui", "kick", "report", "stop", "selftest");
    command.register("clienttest", "Checks the BDSX features that need a real client", CommandPermissionLevel.Operator).overload(
        (params, origin, output) => {
            const action = params.action;
            if (action === "start") {
                let target: ServerPlayer | null = null;
                if (params.target !== undefined) {
                    target = params.target.newResults(origin)[0] || null;
                } else {
                    const entity = origin.getEntity();
                    if (entity !== null && entity.isPlayer()) target = entity;
                    // From the console: the first real player that is online.
                    else target = bedrockServer.level.getPlayers().find(player => !player.isSimulated()) || null;
                }
                if (target === null) output.error("no player to test: join first, or name the player");
                else output.success(`${TAG} ${start(target)}`);
                return;
            }
            if (action === "selftest") {
                selfTest().catch(err => console.error(`${TAG} self-test failed: ${errorText(err)}`));
                output.success(`${TAG} self-test started`);
                return;
            }
            const s = session;
            if (s === null) {
                output.error("not started: run `clienttest start` first");
                return;
            }
            switch (action) {
                case "status":
                    output.success(statusLines(s).join("\n"));
                    break;
                case "todo":
                    output.success([`${TAG} to do:`, ...todoLines(s).map(line => `- ${line.replace(/§./g, "")}`)].join("\n"));
                    tellTodo();
                    break;
                case "ui":
                    if (s.ni === null || !s.online) {
                        output.error("the subject has no connection");
                    } else {
                        displayTest(s).catch(err => console.error(`${TAG} display test failed: ${errorText(err)}`));
                        output.success(`${TAG} display test sent to ${s.name}`);
                    }
                    break;
                case "kick":
                    output.success(`${TAG} ${kick(s)}`);
                    break;
                case "report":
                    finish("report requested");
                    output.success(`${TAG} report written to ${REPORT_FILE}`);
                    break;
                case "stop":
                    finish("stopped");
                    stop();
                    output.success(`${TAG} stopped`);
                    break;
            }
        },
        { action: actions, target: [PlayerCommandSelector, true] },
    );
});

console.log(`${TAG} loaded. Run \`clienttest start\` after a player has joined.`);
