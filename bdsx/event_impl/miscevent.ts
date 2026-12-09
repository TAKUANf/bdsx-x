import { Objective, ObjectiveCriteria, PlayerScoreSetFunction, Scoreboard, ScoreboardId, ScoreboardIdentityRef } from "../bds/scoreboard";
import { CANCEL } from "../common";
import { StaticPointer, VoidPointer } from "../core";
import { decay } from "../decay";
import { events } from "../event";
import { bedrockServer } from "../launcher";
import { CxxString, bool_t, int32_t, uint16_t, uint8_t, void_t } from "../nativetype";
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

// BDS 1.26.70 removed the RakNet transport and with it RakNetServerLocator::_announceServer. The server has one
// locator left, the NetherNetServerLocator, and ServerNetworkHandler::updateServerAnnouncement calls its virtual
// announceServer with the name of the server, the name of the level, the game type, the player count, the
// player limit and whether the server screen can join it. The four arguments after those pass through unchanged.
events.queryRegenerate.setInstaller(() => {
    const _onQueryRegenerate = procHacker.hooking(
        "NetherNetServerLocator::announceServer",
        void_t,
        null,
        VoidPointer,
        CxxString,
        CxxString,
        int32_t,
        int32_t,
        int32_t,
        bool_t,
        uint8_t,
        uint8_t,
        uint16_t,
        VoidPointer,
    )(onQueryRegenerate);
    function onQueryRegenerate(
        locator: VoidPointer,
        motd: CxxString,
        levelname: CxxString,
        gameType: int32_t,
        currentPlayers: int32_t,
        maxPlayers: int32_t,
        isJoinableThroughServerScreen: bool_t,
        arg7: uint8_t,
        arg8: uint8_t,
        arg9: uint16_t,
        arg10: VoidPointer,
    ): void {
        const event = new QueryRegenerateEvent(motd, levelname, currentPlayers, maxPlayers, isJoinableThroughServerScreen);
        events.queryRegenerate.fire(event);
        return _onQueryRegenerate(
            locator,
            event.motd,
            event.levelname,
            gameType,
            event.currentPlayers,
            event.maxPlayers,
            isJoinableThroughServerScreen,
            arg7,
            arg8,
            arg9,
            arg10,
        );
    }
});
bedrockServer.afterOpen().then(() => bedrockServer.serverNetworkHandler.updateServerAnnouncement());

export class ScoreResetEvent {
    constructor(public identityRef: ScoreboardIdentityRef, public objective: Objective) {}
}

events.scoreReset.setInstaller(() => {
    // BDS 1.26.70 inlines ScoreboardIdentityRef::removeFromObjective. Every reset path (Scoreboard::resetPlayerScore
    // for one or all objectives, the /scoreboard players reset command, objective removal) calls
    // onPlayerScoreRemoved, erases the score from Objective::mScores with this function, then counts the references
    // of the identity down and drops the identity at zero. Nothing else calls this erase.
    const _eraseScore = procHacker.hooking("std::unordered_map<ScoreboardId,int>::erase", void_t, null, StaticPointer, ScoreboardId)(onScoreErase);
    // Scoreboard::resetPlayerScore answers true once it has called the erase. When the hook below keeps the score,
    // the reset answers what the hook did instead, as it did while the removal was a function with a result.
    const _resetPlayerScore = procHacker.hooking(
        "?resetPlayerScore@Scoreboard@@QEAA_NAEBUScoreboardId@@AEAVObjective@@@Z",
        bool_t,
        null,
        Scoreboard,
        ScoreboardId,
        Objective,
    )(onResetPlayerScore);
    let answer: boolean | null = null;
    function onResetPlayerScore(scoreboard: Scoreboard, id: ScoreboardId, objective: Objective): boolean {
        const outer = answer;
        answer = null;
        try {
            const removed = _resetPlayerScore(scoreboard, id, objective);
            return answer !== null ? answer : removed;
        } finally {
            answer = outer;
        }
    }
    let redirecting = false;
    function onScoreErase(scores: StaticPointer, id: ScoreboardId): void {
        // The removal that belongs to a reset this hook sent to another objective.
        if (redirecting) return _eraseScore(scores, id);
        const scoreboard = bedrockServer.level.getScoreboard();
        const idRef = scoreboard.getScoreboardIdentityRef(id);
        if (idRef === null) return _eraseScore(scores, id);
        const objective = scores.subAs(Objective, 0x18); // Objective::mScores
        const event = new ScoreResetEvent(idRef, objective);
        const canceled = events.scoreReset.fire(event) === CANCEL;
        const target = event.objective;
        const redirected = !canceled && !target.equalsptr(objective);
        if (canceled || redirected) {
            // The score stays, so the reference that the caller takes away after this function is given back first.
            idRef.objectiveReferences++;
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
        if (canceled || redirected) {
            answer = removed;
            return;
        }
        return _eraseScore(scores, id);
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
    // BDS 1.26.70 inlines ScoreboardIdentityRef::modifyScoreInObjective. Its callers look the id up in the objective,
    // call this function of the objective, and add a reference to the identity when the call made a new score.
    // It returns a ScoreboardOperationResult; callers apply the change only for 0 (success).
    const _onScoreModify = procHacker.hooking(
        "Objective::modifyPlayerScore (Objective*, int&, ScoreboardId const&, int, PlayerScoreSetFunction)",
        uint8_t,
        null,
        Objective,
        StaticPointer,
        ScoreboardId,
        int32_t,
        uint8_t,
    )(onScoreModify);
    function onScoreModify(objective: Objective, result: StaticPointer, id: ScoreboardId, score: int32_t, mode: PlayerScoreSetFunction): uint8_t {
        const identityRef = bedrockServer.level.getScoreboard().getScoreboardIdentityRef(id);
        if (identityRef === null) return _onScoreModify(objective, result, id, score, mode);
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
        if (canceled) {
            decay(identityRef);
            decay(objective);
            // Refuse the change the way the game refuses a read-only objective: score 0, ReadOnlyCriteria (2).
            result.setInt32(0);
            return 2;
        }
        const targetRef = event.identityRef;
        const target = event.objective;
        let res: uint8_t;
        if (targetRef.equalsptr(identityRef) && target.equalsptr(objective)) {
            res = _onScoreModify(objective, result, id, event.score, mode);
        } else {
            // The listener sent the change to another identity or objective. The caller counts a reference for the
            // identity and objective it looked up itself, so both counts are set right here.
            const hadScore = objective.getPlayerScore(id).valid;
            const targetHadScore = target.getPlayerScore(targetRef.scoreboardId).valid;
            res = _onScoreModify(target, result, targetRef.scoreboardId, event.score, mode);
            if (res === 0) {
                if (!targetHadScore) targetRef.objectiveReferences++;
                if (!hadScore) identityRef.objectiveReferences = (identityRef.objectiveReferences - 1) >>> 0;
            }
        }
        decay(identityRef);
        decay(objective);
        return res;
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
