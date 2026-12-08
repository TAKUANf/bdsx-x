import { bin } from "../bin";
import { abstract } from "../common";
import { AllocatedPointer, StaticPointer } from "../core";
import { CxxVector } from "../cxxvector";
import { AbstractClass, NativeClass, nativeClass, nativeField } from "../nativeclass";
import { CxxString, bin64_t, bool_t, int32_t, int64_as_float_t, uint32_t, uint8_t } from "../nativetype";
import { Actor, ActorUniqueID } from "./actor";
import type { Player } from "./player";

export class Scoreboard extends AbstractClass {
    /**
     * Resends the scoreboard to all clients
     */
    sync(id: ScoreboardId, objective: Objective): void {
        abstract();
    }

    addObjective(name: string, displayName: string, criteria: ObjectiveCriteria): Objective {
        abstract();
    }

    /**
     * create FakePlayerScoreboardId
     */
    createScoreboardId(name: string): ScoreboardId {
        abstract();
    }

    /**
     *  @param name Currently accepts only 'dummy'
     */
    getCriteria(name: "dummy"): ObjectiveCriteria;
    getCriteria(name: string): ObjectiveCriteria | null;
    getCriteria(name: string): ObjectiveCriteria | null {
        abstract();
    }

    getDisplayObjective(displaySlot: DisplaySlot): DisplayObjective | null {
        abstract();
    }

    getObjectiveNames(): string[] {
        abstract();
    }

    getObjective(name: string): Objective | null {
        abstract();
    }

    getObjectives(): Objective[] {
        abstract();
    }

    getActorScoreboardId(actor: Actor): ScoreboardId {
        abstract();
    }

    getFakePlayerScoreboardId(name: string): ScoreboardId {
        abstract();
    }

    getPlayerScoreboardId(player: Player): ScoreboardId {
        abstract();
    }

    getScoreboardIdentityRef(id: ScoreboardId): ScoreboardIdentityRef | null {
        abstract();
    }

    protected _getScoreboardIdentityRefs(retstr: CxxVector<ScoreboardIdentityRef>): CxxVector<ScoreboardIdentityRef> {
        abstract();
    }

    getScoreboardIdentityRefs(): ScoreboardIdentityRef[] {
        const arr = this._getScoreboardIdentityRefs(CxxVector$ScoreboardIdentityRef.construct());
        try {
            return Array.from(arr, ref => ScoreboardIdentityRef.construct(ref));
        } finally {
            arr.destruct();
        }
    }

    protected _getTrackedIds(retstr: CxxVector<ScoreboardId>): CxxVector<ScoreboardId> {
        abstract();
    }

    getTrackedIds(): ScoreboardId[] {
        const arr = this._getTrackedIds(CxxVector$ScoreboardId.construct());
        try {
            return Array.from(arr, id => ScoreboardId.construct(id));
        } finally {
            arr.destruct();
        }
    }

    removeObjective(objective: Objective): boolean {
        abstract();
    }

    clearDisplayObjective(displaySlotName: "sidebar" | "belowName" | "list"): Objective | null {
        abstract();
    }

    setDisplayObjective(displaySlot: DisplaySlot, objective: Objective, order: ObjectiveSortOrder): DisplayObjective | null {
        abstract();
    }

    getPlayerScore(id: ScoreboardId, objective: Objective): number | null {
        const score = objective.getPlayerScore(id);
        if (score.valid) {
            const retval = score.value;
            score.destruct();
            return retval;
        }
        score.destruct();
        return null;
    }

    resetPlayerScore(id: ScoreboardId, objective: Objective): boolean {
        abstract();
    }

    setPlayerScore(id: ScoreboardId, objective: Objective, value: number): number {
        const retval = this.getScoreboardIdentityRef(id)?.modifyScoreInObjective(objective, value, PlayerScoreSetFunction.Set) || 0;
        this.sync(id, objective);
        return retval;
    }

    addPlayerScore(id: ScoreboardId, objective: Objective, value: number): number {
        const retval = this.getScoreboardIdentityRef(id)?.modifyScoreInObjective(objective, value, PlayerScoreSetFunction.Add) || 0;
        this.sync(id, objective);
        return retval;
    }

    removePlayerScore(id: ScoreboardId, objective: Objective, value: number): number {
        const retval = this.getScoreboardIdentityRef(id)?.modifyScoreInObjective(objective, value, PlayerScoreSetFunction.Subtract) || 0;
        this.sync(id, objective);
        return retval;
    }
}

@nativeClass(null)
export class ObjectiveCriteria extends AbstractClass {
    @nativeField(CxxString)
    name: CxxString;
    @nativeField(bool_t)
    readOnly: bool_t;
    @nativeField(uint8_t)
    renderType: uint8_t;
}

@nativeClass(null)
export class Objective extends AbstractClass {
    @nativeField(CxxString, 0x58) // accessed in Objective::getName()
    name: CxxString;
    @nativeField(CxxString)
    displayName: CxxString;
    @nativeField(ObjectiveCriteria.ref())
    criteria: ObjectiveCriteria;

    getPlayers(): ScoreboardId[] {
        abstract();
    }

    getPlayerScore(id: ScoreboardId): ScoreInfo {
        abstract();
    }

    getName(): string {
        return this.name;
    }

    getDisplayName(): string {
        return this.displayName;
    }
}

@nativeClass(null)
export class DisplayObjective extends AbstractClass {
    @nativeField(Objective.ref())
    objective: Objective | null;
    @nativeField(uint8_t)
    order: ObjectiveSortOrder;
}

@nativeClass(0x50)
export class IdentityDefinition extends AbstractClass {
    @nativeField(bin64_t, 0x00)
    rawScoreboardId: bin64_t;
    @nativeField(bool_t, 0x10)
    isHiddenFakePlayer: bool_t;
    @nativeField(ActorUniqueID, 0x18)
    playerId: ActorUniqueID;
    @nativeField(ActorUniqueID, 0x20)
    entityId: ActorUniqueID;
    @nativeField(CxxString, 0x28)
    playerName: CxxString;
    @nativeField(uint8_t, 0x48)
    identityType: IdentityDefinition.Type;

    getEntityId(): ActorUniqueID {
        return this.entityId;
    }

    getPlayerId(): ActorUniqueID {
        return this.playerId;
    }

    getFakePlayerName(): string {
        return this.playerName;
    }

    getIdentityType(): IdentityDefinition.Type {
        return this.identityType;
    }

    isPlayerType(): boolean {
        return this.identityType === IdentityDefinition.Type.Player;
    }

    getName(): string | null {
        switch (this.getIdentityType()) {
            case IdentityDefinition.Type.Entity: {
                // BDSX reads int64 as uint64, so we have to manually handle it since ActorUniqueID is signed and negative
                const a = bin.sub(bin.make64(4294967295, 4294967295), this.getEntityId());
                const b = bin.add(a, bin.make64(1, 0));
                return "-" + bin.toString(b);
            }
            case IdentityDefinition.Type.Player: {
                const actor = Actor.fromUniqueIdBin(this.getPlayerId());
                if (actor) {
                    return actor.getNameTag();
                } else {
                    // Player Offline
                    return null;
                }
            }
            case IdentityDefinition.Type.FakePlayer:
                return this.getFakePlayerName();
            default:
                return null;
        }
    }
}

export namespace IdentityDefinition {
    export enum Type {
        Invalid,
        Player,
        Entity,
        FakePlayer,
    }
    export const Invalid = new IdentityDefinition(true);
    Invalid.rawScoreboardId = bin.make64(0xffffffff, 0xffffffff);
    Invalid.identityType = Type.Invalid;
}

@nativeClass()
export class ScoreboardId extends NativeClass {
    static readonly INVALID: ScoreboardId;

    @nativeField(bin64_t)
    id: bin64_t;
    @nativeField(int64_as_float_t, { offset: 0, ghost: true })
    idAsNumber: int64_as_float_t;
    @nativeField(IdentityDefinition.ref())
    identityDef: IdentityDefinition | null;

    getIdentityDef(): IdentityDefinition {
        return this.identityDef ?? IdentityDefinition.Invalid;
    }

    isValid(): boolean {
        return this.id !== bin64_t.minus_one;
    }
}
(ScoreboardId as any).INVALID = new ScoreboardId(true);
ScoreboardId.INVALID.id = bin.make64(0xffffffff, 0xffffffff);
ScoreboardId.INVALID.identityDef = IdentityDefinition.Invalid;
const CxxVector$ScoreboardId = CxxVector.make(ScoreboardId);

@nativeClass()
export class ScoreInfo extends NativeClass {
    @nativeField(Objective.ref())
    objective: Objective | null;
    @nativeField(bool_t)
    valid: bool_t;
    @nativeField(int32_t, 0x0c)
    value: int32_t;
}

@nativeClass()
export class ScoreboardIdentityRef extends NativeClass {
    @nativeField(uint32_t)
    objectiveReferences: uint32_t;
    @nativeField(ScoreboardId)
    scoreboardId: ScoreboardId;

    /** @returns ScoreboardOperationResult, 0 on success; `result` receives the new score */
    protected _modifyScoreInObjective(result: StaticPointer, objective: Objective, score: number, action: PlayerScoreSetFunction): number {
        abstract();
    }

    modifyScoreInObjective(objective: Objective, score: number, action: PlayerScoreSetFunction): number {
        const result = new AllocatedPointer(4);
        this._modifyScoreInObjective(result, objective, score, action);
        return result.getInt32();
    }

    getIdentityType(): IdentityDefinition.Type {
        return this.scoreboardId.getIdentityDef().getIdentityType();
    }

    /**
     * Returns INVALID id for players
     */
    getEntityId(): ActorUniqueID {
        return this.scoreboardId.getIdentityDef().getEntityId();
    }

    getPlayerId(): ActorUniqueID {
        return this.scoreboardId.getIdentityDef().getPlayerId();
    }

    getFakePlayerName(): string {
        return this.scoreboardId.getIdentityDef().getFakePlayerName();
    }

    getScoreboardId(): ScoreboardId {
        return this.scoreboardId;
    }

    isPlayerType(): bool_t {
        return this.scoreboardId.getIdentityDef().isPlayerType();
    }
}
const CxxVector$ScoreboardIdentityRef = CxxVector.make(ScoreboardIdentityRef);

export enum DisplaySlot {
    BelowName = "belowname",
    List = "list",
    Sidebar = "sidebar",
}

export enum ObjectiveSortOrder {
    Ascending,
    Descending,
}

export enum PlayerScoreSetFunction {
    Set,
    Add,
    Subtract,
}

export enum ScoreCommandOperator {
    Equals = 1,
    PlusEquals,
    MinusEquals,
    TimesEquals,
    DivideEquals,
    ModEquals,
    MinEquals,
    MaxEquals,
    Swap,
}
