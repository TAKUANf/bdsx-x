import { Objective, ObjectiveCriteria, PlayerScoreSetFunction, Scoreboard, ScoreboardIdentityRef } from "../bds/scoreboard";
import { CANCEL } from "../common";
import { StaticPointer, VoidPointer } from "../core";
import { decay } from "../decay";
import { events } from "../event";
import { bedrockServer } from "../launcher";
import { NativeClass, nativeClass, nativeField } from "../nativeclass";
import { CxxString, bool_t, int32_t, uint8_t, void_t } from "../nativetype";
import { procHacker } from "../prochacker";

export class QueryRegenerateEvent {
    constructor(
        public motd: string,
        public levelname: string,
        public currentPlayers: number,
        public maxPlayers: number,
        public isJoinableThroughServerScreen: boolean,
    ) {}
}

@nativeClass()
class AnnounceServerData extends NativeClass {
    @nativeField(CxxString)
    motd: CxxString;
    @nativeField(CxxString)
    levelname: CxxString;
    @nativeField(int32_t, { relative: true, offset: 4 })
    currentPlayers: int32_t;
    @nativeField(int32_t)
    maxPlayers: int32_t;
    @nativeField(bool_t)
    isJoinableThroughServerScreen: bool_t;
}

// CxxStringWrapper, CxxStringWrapper, VoidPointer, int32_t, int32_t, bool_t
//  motd: CxxStringWrapper, levelname: CxxStringWrapper, gameType: VoidPointer, currentPlayers: number, maxPlayers: number, isJoinableThroughServerScreen: boolean
events.queryRegenerate.setInstaller(() => {
    const _onQueryRegenerate = procHacker.hooking(
        "?_announceServer@RakNetServerLocator@@AEAAXAEBUAnnounceServerData@1@@Z",
        void_t,
        null,
        VoidPointer,
        AnnounceServerData,
    )(onQueryRegenerate);
    function onQueryRegenerate(rakNetServerLocator: VoidPointer, data: AnnounceServerData): void {
        const event = new QueryRegenerateEvent(data.motd, data.levelname, data.currentPlayers, data.maxPlayers, data.isJoinableThroughServerScreen);
        events.queryRegenerate.fire(event);
        data.motd = event.motd;
        data.levelname = event.levelname;
        data.maxPlayers = event.maxPlayers;
        data.currentPlayers = event.currentPlayers;
        return _onQueryRegenerate(rakNetServerLocator, data);
    }
});
bedrockServer.afterOpen().then(() => bedrockServer.serverNetworkHandler.updateServerAnnouncement());

export class ScoreResetEvent {
    constructor(public identityRef: ScoreboardIdentityRef, public objective: Objective) {}
}

events.scoreReset.setInstaller(() => {
    // Every reset path (Scoreboard::resetPlayerScore for one or all objectives, the /scoreboard players reset
    // command, objective removal) first calls onPlayerScoreRemoved and then this function to drop the score.
    const _onScoreReset = procHacker.hooking(
        "?removeFromObjective@ScoreboardIdentityRef@@QEAA_NAEAVScoreboard@@AEAVObjective@@@Z",
        bool_t,
        null,
        ScoreboardIdentityRef,
        Scoreboard,
        Objective,
    )(onScoreReset);
    let redirecting = false;
    function onScoreReset(idRef: ScoreboardIdentityRef, scoreboard: Scoreboard, objective: Objective): boolean {
        // The removal that belongs to a reset this hook sent to another objective.
        if (redirecting) return _onScoreReset(idRef, scoreboard, objective);
        const event = new ScoreResetEvent(idRef, objective);
        const canceled = events.scoreReset.fire(event) === CANCEL;
        const target = event.objective;
        const redirected = !canceled && !target.equalsptr(objective);
        if (canceled || redirected) {
            // onPlayerScoreRemoved already told the clients that this score is gone; send it again.
            scoreboard.sync(idRef.scoreboardId, objective);
        }
        let removed = false;
        if (redirected) {
            // The listener chose another objective. The game's own reset tells the clients about that one and
            // comes back here for the removal.
            redirecting = true;
            try {
                removed = scoreboard.resetPlayerScore(idRef.scoreboardId, target);
            } finally {
                redirecting = false;
            }
        }
        decay(idRef);
        decay(objective);
        if (canceled || redirected) return removed;
        return _onScoreReset(idRef, scoreboard, target);
    }
});

export class ScoreSetEvent {
    constructor(
        public identityRef: ScoreboardIdentityRef,
        public objective: Objective,
        /** The score to be set */
        public score: number,
    ) {}
}
export class ScoreAddEvent extends ScoreSetEvent {
    constructor(
        public identityRef: ScoreboardIdentityRef,
        public objective: Objective,
        /** The score to be added */
        public score: number,
    ) {
        super(identityRef, objective, score);
    }
}
export class ScoreRemoveEvent extends ScoreSetEvent {
    constructor(
        public identityRef: ScoreboardIdentityRef,
        public objective: Objective,
        /** The score to be removed */
        public score: number,
    ) {
        super(identityRef, objective, score);
    }
}

let __ScoreModifyEvInstalled = false;
const installScoreModifyEv = function (): void {
    if (__ScoreModifyEvInstalled) return;
    __ScoreModifyEvInstalled = true;
    // Returns a ScoreboardOperationResult; callers apply the change only for 0 (success).
    const _onScoreModify = procHacker.hooking(
        "?modifyScoreInObjective@ScoreboardIdentityRef@@QEAA?AW4ScoreboardOperationResult@@AEAHAEAVObjective@@HW4PlayerScoreSetFunction@@@Z",
        uint8_t,
        null,
        ScoreboardIdentityRef,
        StaticPointer,
        Objective,
        int32_t,
        uint8_t,
    )(onScoreModify);
    function onScoreModify(identityRef: ScoreboardIdentityRef, result: StaticPointer, objective: Objective, score: int32_t, mode: PlayerScoreSetFunction): uint8_t {
        let event: ScoreSetEvent;
        let canceled: boolean;
        switch (mode) {
            case PlayerScoreSetFunction.Set:
                event = new ScoreSetEvent(identityRef, objective, score);
                canceled = events.scoreSet.fire(event) === CANCEL;
                break;
            case PlayerScoreSetFunction.Add:
                event = new ScoreAddEvent(identityRef, objective, score);
                canceled = events.scoreAdd.fire(event) === CANCEL;
                break;
            case PlayerScoreSetFunction.Subtract:
                event = new ScoreRemoveEvent(identityRef, objective, score);
                canceled = events.scoreRemove.fire(event) === CANCEL;
                break;
        }
        decay(identityRef);
        decay(objective);
        if (canceled) {
            // Refuse the change the way the game refuses a read-only objective: score 0, ReadOnlyCriteria (2).
            result.setInt32(0);
            return 2;
        }
        return _onScoreModify(event.identityRef, result, event.objective, event.score, mode);
    }
};
events.scoreSet.setInstaller(installScoreModifyEv);
events.scoreAdd.setInstaller(installScoreModifyEv);
events.scoreRemove.setInstaller(installScoreModifyEv);

export class ObjectiveCreateEvent {
    constructor(public name: string, public displayName: string, public criteria: ObjectiveCriteria) {}
}
events.objectiveCreate.setInstaller(() => {
    const _onObjectiveCreate = procHacker.hooking(
        "?addObjective@Scoreboard@@QEAAPEAVObjective@@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@0AEBVObjectiveCriteria@@@Z",
        Objective,
        null,
        Scoreboard,
        CxxString,
        CxxString,
        ObjectiveCriteria,
    )(onObjectiveCreate);
    function onObjectiveCreate(scoreboard: Scoreboard, name: CxxString, displayName: CxxString, criteria: ObjectiveCriteria): Objective | null {
        const event = new ObjectiveCreateEvent(name, displayName, criteria);
        const canceled = events.objectiveCreate.fire(event) === CANCEL;
        decay(criteria);
        if (canceled) {
            return null;
        }
        return _onObjectiveCreate(scoreboard, event.name, event.displayName, event.criteria);
    }
});
