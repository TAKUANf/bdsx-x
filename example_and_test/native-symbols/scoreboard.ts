import { deepStrictEqual, ok, strictEqual } from "assert";
import { GameRule, GameRuleId, GameRules } from "bdsx/bds/gamerules";
import { MinecraftPacketIds } from "bdsx/bds/packetids";
import { GameRulesChangedPacket } from "bdsx/bds/packets";
import { DisplaySlot, IdentityDefinition, ObjectiveSortOrder, ScoreboardId } from "bdsx/bds/scoreboard";
import { CANCEL } from "bdsx/common";
import { CommandResultType } from "bdsx/commandresult";
import { StaticPointer } from "bdsx/core";
import { events } from "bdsx/event";
import { ScoreResetEvent, ScoreSetEvent } from "bdsx/event_impl/miscevent";
import { bedrockServer } from "bdsx/launcher";
import { vectorDeletingDestructor } from "bdsx/nativeclass";
import { Wrapper } from "bdsx/pointer";
import { procHacker } from "bdsx/prochacker";
import { isLive, section } from "./harness";

// Objective and fake player names are unique per run, so leftovers of an aborted run cannot collide.
const PREFIX = `bdsx${Date.now().toString(36)}`;

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

/** Ids returned by the scoreboard point into its maps and are freed with the identity, so tests keep copies. */
function copyId(id: ScoreboardId): ScoreboardId {
    return ScoreboardId.construct(id);
}

section("scoreboard objectives and scores", () => {
    const scoreboard = bedrockServer.level.getScoreboard();
    const name = `${PREFIX}_obj`;
    const fakeName = `${PREFIX}_fake`;
    strictEqual(scoreboard.getObjective(name), null);
    ok(!scoreboard.getObjectiveNames().includes(name));

    const criteria = scoreboard.getCriteria("dummy");
    ok(isLive(criteria), "the dummy criteria must exist");
    strictEqual(criteria.name, "dummy");
    strictEqual(criteria.readOnly, false);
    strictEqual(scoreboard.getCriteria(`${PREFIX}_criteria`), null);
    strictEqual(scoreboard.getDisplayObjective(`${PREFIX}_slot` as DisplaySlot), null);

    const objective = scoreboard.addObjective(name, "BDSX test", criteria);
    ok(isLive(objective), "addObjective failed");
    let removed = false;
    try {
        strictEqual(objective.getName(), name);
        strictEqual(objective.getDisplayName(), "BDSX test");
        ok(objective.criteria.equalsptr(criteria));
        ok(scoreboard.getObjective(name)?.equalsptr(objective));
        strictEqual(scoreboard.addObjective(name, "duplicate", criteria), null);
        ok(scoreboard.getObjectiveNames().includes(name));
        ok(scoreboard.getObjectives().some(listed => listed.equalsptr(objective)));
        deepStrictEqual(objective.getPlayers(), []);

        // The first call creates the fake player, the second finds it by name.
        const id = copyId(scoreboard.getFakePlayerScoreboardId(fakeName));
        ok(id.isValid(), "no id for the fake player");
        strictEqual(copyId(scoreboard.getFakePlayerScoreboardId(fakeName)).id, id.id);
        strictEqual(scoreboard.getPlayerScore(id, objective), null);

        strictEqual(scoreboard.setPlayerScore(id, objective, 40), 40);
        strictEqual(scoreboard.addPlayerScore(id, objective, 5), 45);
        strictEqual(scoreboard.removePlayerScore(id, objective, 3), 42);
        strictEqual(scoreboard.getPlayerScore(id, objective), 42);
        // An addition past the int32 range is refused and reports the unchanged score.
        strictEqual(scoreboard.addPlayerScore(id, objective, 0x7fffffff), 42);
        strictEqual(scoreboard.getPlayerScore(id, objective), 42);
        const info = objective.getPlayerScore(id);
        try {
            strictEqual(info.valid, true);
            strictEqual(info.value, 42);
            ok(info.objective?.equalsptr(objective));
        } finally {
            info.destruct();
        }

        deepStrictEqual(
            objective.getPlayers().map(player => player.id),
            [id.id],
        );
        ok(scoreboard.getTrackedIds().some(tracked => tracked.id === id.id), "the fake player is not tracked");
        const ref = scoreboard.getScoreboardIdentityRef(id);
        ok(ref !== null, "no identity ref for the fake player");
        strictEqual(ref.objectiveReferences, 1);
        strictEqual(ref.getScoreboardId().id, id.id);
        strictEqual(ref.getIdentityType(), IdentityDefinition.Type.FakePlayer);
        strictEqual(ref.getFakePlayerName(), fakeName);
        const refCopies = scoreboard.getScoreboardIdentityRefs().filter(copy => copy.scoreboardId.id === id.id);
        strictEqual(refCopies.length, 1);
        strictEqual(refCopies[0].objectiveReferences, 1);

        strictEqual(scoreboard.resetPlayerScore(id, objective), true);
        strictEqual(scoreboard.getPlayerScore(id, objective), null);
        strictEqual(scoreboard.resetPlayerScore(id, objective), false);
        // With its last score gone the fake player is forgotten.
        strictEqual(scoreboard.getScoreboardIdentityRef(id), null);
        ok(!scoreboard.getTrackedIds().some(tracked => tracked.id === id.id), "the fake player is still tracked");
        deepStrictEqual(objective.getPlayers(), []);

        removed = scoreboard.removeObjective(objective);
        strictEqual(removed, true);
        strictEqual(scoreboard.getObjective(name), null);
        ok(!scoreboard.getObjectiveNames().includes(name));
    } finally {
        if (!removed) scoreboard.removeObjective(objective);
    }
});

section("scoreboard events", () => {
    const scoreboard = bedrockServer.level.getScoreboard();
    const name = `${PREFIX}_ev`;
    const objective = scoreboard.addObjective(name, name, scoreboard.getCriteria("dummy"));
    ok(isLive(objective), "addObjective failed");
    const records: string[] = [];
    let cancel = false;
    const onSet = (ev: ScoreSetEvent): void | CANCEL => {
        if (!ev.objective.equalsptr(objective)) return;
        records.push(`set ${ev.score} ${ev.identityRef.getFakePlayerName()}`);
        if (cancel) return CANCEL;
    };
    const onAdd = (ev: ScoreSetEvent): void | CANCEL => {
        if (!ev.objective.equalsptr(objective)) return;
        records.push(`add ${ev.score} ${ev.identityRef.getFakePlayerName()}`);
        if (cancel) return CANCEL;
    };
    const onReset = (ev: ScoreResetEvent): void | CANCEL => {
        if (!ev.objective.equalsptr(objective)) return;
        records.push(`reset ${ev.identityRef.getFakePlayerName()}`);
        if (cancel) return CANCEL;
    };
    events.scoreSet.on(onSet);
    events.scoreAdd.on(onAdd);
    events.scoreReset.on(onReset);
    try {
        const fakeName = `${PREFIX}_evfake`;
        const id = copyId(scoreboard.getFakePlayerScoreboardId(fakeName));
        strictEqual(scoreboard.setPlayerScore(id, objective, 7), 7);
        strictEqual(scoreboard.addPlayerScore(id, objective, 2), 9);
        cancel = true;
        // A canceled change is refused like a read-only objective: the result is 0 and the score stays.
        strictEqual(scoreboard.setPlayerScore(id, objective, 100), 0);
        strictEqual(scoreboard.getPlayerScore(id, objective), 9);
        strictEqual(scoreboard.resetPlayerScore(id, objective), false);
        strictEqual(scoreboard.getPlayerScore(id, objective), 9);
        cancel = false;
        strictEqual(scoreboard.resetPlayerScore(id, objective), true);
        strictEqual(scoreboard.getPlayerScore(id, objective), null);
        deepStrictEqual(records, [`set 7 ${fakeName}`, `add 2 ${fakeName}`, `set 100 ${fakeName}`, `reset ${fakeName}`, `reset ${fakeName}`]);

        // A listener can send the reset to another objective: that one loses its score, the original keeps it.
        const otherName = `${PREFIX}_ev2`;
        const other = scoreboard.addObjective(otherName, otherName, scoreboard.getCriteria("dummy"));
        ok(isLive(other), "addObjective failed");
        const redirect = (ev: ScoreResetEvent): void => {
            if (ev.objective.equalsptr(objective)) ev.objective = other;
        };
        try {
            // The reset above removed the first identity together with its last score.
            const redirectedId = copyId(scoreboard.getFakePlayerScoreboardId(`${PREFIX}_evfake2`));
            strictEqual(scoreboard.setPlayerScore(redirectedId, objective, 5), 5);
            strictEqual(scoreboard.setPlayerScore(redirectedId, other, 6), 6);
            events.scoreReset.on(redirect);
            strictEqual(scoreboard.resetPlayerScore(redirectedId, objective), true);
            strictEqual(scoreboard.getPlayerScore(redirectedId, objective), 5);
            strictEqual(scoreboard.getPlayerScore(redirectedId, other), null);
            // With nothing left in the other objective, the redirected reset removes nothing.
            strictEqual(scoreboard.resetPlayerScore(redirectedId, objective), false);
            strictEqual(scoreboard.getPlayerScore(redirectedId, objective), 5);
        } finally {
            events.scoreReset.remove(redirect);
            scoreboard.removeObjective(other);
        }
    } finally {
        events.scoreSet.remove(onSet);
        events.scoreAdd.remove(onAdd);
        events.scoreReset.remove(onReset);
        scoreboard.removeObjective(objective);
    }
});

section("scoreboard commands", () => {
    // The game's own /scoreboard command writes the state that the bindings read back.
    const scoreboard = bedrockServer.level.getScoreboard();
    const name = `${PREFIX}_cmd`;
    const fakeName = `${PREFIX}_cmdfake`;
    ok(run(`scoreboard objectives add ${name} dummy "BDSX command"`), "objectives add failed");
    try {
        const objective = scoreboard.getObjective(name);
        ok(objective !== null, "the command did not create the objective");
        strictEqual(objective.getDisplayName(), "BDSX command");

        ok(run(`scoreboard players set ${fakeName} ${name} 42`), "players set failed");
        const id = copyId(scoreboard.getFakePlayerScoreboardId(fakeName));
        strictEqual(scoreboard.getPlayerScore(id, objective), 42);
        strictEqual(scoreboard.getScoreboardIdentityRef(id)?.objectiveReferences, 1);
        ok(run(`scoreboard players add ${fakeName} ${name} 8`), "players add failed");
        strictEqual(scoreboard.getPlayerScore(id, objective), 50);

        const previous = scoreboard.getDisplayObjective(DisplaySlot.Sidebar);
        const previousName = previous?.objective?.getName();
        const previousOrder = previous?.order === ObjectiveSortOrder.Descending ? "descending" : "ascending";
        ok(run(`scoreboard objectives setdisplay sidebar ${name} descending`), "setdisplay failed");
        try {
            const display = scoreboard.getDisplayObjective(DisplaySlot.Sidebar);
            ok(display !== null && display.objective !== null && display.objective.equalsptr(objective), "the sidebar does not show the objective");
            strictEqual(display.order, ObjectiveSortOrder.Descending);
        } finally {
            run(previousName !== undefined ? `scoreboard objectives setdisplay sidebar "${previousName}" ${previousOrder}` : "scoreboard objectives setdisplay sidebar");
        }

        ok(run(`scoreboard players reset ${fakeName} ${name}`), "players reset failed");
        strictEqual(scoreboard.getPlayerScore(id, objective), null);
        strictEqual(scoreboard.getScoreboardIdentityRef(id), null);
    } finally {
        run(`scoreboard objectives remove ${name}`);
    }
    strictEqual(scoreboard.getObjective(name), null);
});

const GameRulesChangedPacketHolder = Wrapper.make(GameRulesChangedPacket.ref());
const createAllGameRulesPacket = procHacker.js(
    "?createAllGameRulesPacket@GameRules@@QEBA?AV?$unique_ptr@VGameRulesChangedPacket@@U?$default_delete@VGameRulesChangedPacket@@@std@@@std@@XZ",
    GameRulesChangedPacketHolder,
    { this: GameRules },
    GameRulesChangedPacketHolder,
);

section("game rules", () => {
    const rules = bedrockServer.level.getGameRules();
    // Rule names are matched ignoring the case of ASCII letters; the game's own name is "doDayLightCycle".
    strictEqual(GameRules.nameToGameRuleIndex("keepInventory"), GameRuleId.KeepInventory);
    strictEqual(rules.nameToGameRuleIndex("KEEPINVENTORY"), GameRuleId.KeepInventory);
    strictEqual(rules.nameToGameRuleIndex("doDaylightCycle"), GameRuleId.DoDaylightCycle);
    strictEqual(rules.nameToGameRuleIndex("randomtickspeed"), GameRuleId.RandomTickSpeed);
    strictEqual(rules.nameToGameRuleIndex(`${PREFIX}_rule`), -1);
    strictEqual(rules.nameToGameRuleIndex(""), -1);

    const daylight = rules.getRule(GameRuleId.DoDaylightCycle);
    ok(daylight !== null, "no doDaylightCycle rule");
    strictEqual(daylight.type, GameRule.Type.Bool);
    strictEqual(typeof daylight.getValue(), "boolean");
    const tickSpeed = rules.getRule(GameRuleId.RandomTickSpeed);
    ok(tickSpeed !== null, "no randomTickSpeed rule");
    strictEqual(tickSpeed.type, GameRule.Type.Int);
    const speed = tickSpeed.getValue();
    ok(typeof speed === "number" && Number.isInteger(speed) && speed >= 0, `randomTickSpeed ${speed}`);
    strictEqual(rules.getRule(GameRuleId.Invalid), null);
    strictEqual(rules.getRule(0x7fffffff as GameRuleId), null);
    strictEqual(rules.getRule(1.5 as GameRuleId), null);

    const keepInventory = rules.getRule(GameRuleId.KeepInventory);
    ok(keepInventory !== null, "no keepInventory rule");
    strictEqual(keepInventory.type, GameRule.Type.Bool);
    const original = keepInventory.getBool();
    rules.setRule(GameRuleId.KeepInventory, !original);
    try {
        strictEqual(rules.getRule(GameRuleId.KeepInventory)!.getValue(), !original);

        // The packet copies every rule with its current value; GameRulesChangedPacket keeps them in a
        // std::vector<GameRule> at +0x30 (begin) / +0x38 (end) with 0x118-byte elements named at +0x10.
        const holder = new GameRulesChangedPacketHolder(true);
        createAllGameRulesPacket.call(rules, holder);
        const packet = holder.value;
        try {
            strictEqual(packet.getId(), MinecraftPacketIds.GameRulesChanged);
            strictEqual(packet.getName(), "GameRulesChangedPacket");
            const raw = packet as any as StaticPointer;
            const begin = raw.getPointer(0x30);
            const count = raw.getPointer(0x38).subptr(begin) / 0x118;
            ok(count > GameRuleId.RandomTickSpeed, `${count} rules in the packet`);
            const sent: (boolean | number | undefined)[] = [];
            for (let i = 0; i < count; i++) {
                if (begin.getCxxString(i * 0x118 + 0x10) === "keepInventory") sent.push(begin.addAs(GameRule, i * 0x118).getValue());
            }
            deepStrictEqual(sent, [!original]);
        } finally {
            vectorDeletingDestructor.deleteIt.call(packet);
        }
        // Without players this only builds and frees the packet.
        bedrockServer.level.syncGameRules();
    } finally {
        rules.setRule(GameRuleId.KeepInventory, original);
    }
    strictEqual(rules.getRule(GameRuleId.KeepInventory)!.getBool(), original);
});
