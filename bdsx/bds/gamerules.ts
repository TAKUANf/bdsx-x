import { abstract } from "../common";
import { nativeClass, NativeClass, nativeField, NativeStruct } from "../nativeclass";
import { bool_t, float32_t, int32_t, uint8_t } from "../nativetype";

export enum GameRuleId {
    Invalid = -1,
    CommandBlockOutput,
    DoDaylightCycle,
    DoEntityDrops,
    DoFireTick,
    RecipesUnlock,
    DoLimitedCrafting,
    DoMobLoot,
    DoMobSpawning,
    DoTileDrops,
    DoWeatherCycle,
    DrowningDamage,
    FallDamage,
    FireDamage,
    KeepInventory,
    MobGriefing,
    Pvp,
    ShowCoordinates,
    PlayerWaypoints,
    LocatorBarDeprecated,
    ShowDaysPlayed,
    NaturalRegeneration,
    TntExplodes,
    SendCommandFeedback,
    MaxCommandChainLength,
    DoInsomnia,
    CommandBlocksEnabled,
    RandomTickSpeed,
    DoImmediateRespawn,
    ShowDeathMessages,
    FunctionCommandLimit,
    SpawnRadius,
    ShowTags,
    FreezeDamage,
    RespawnBlocksExplode,
    ShowBorderEffect,
    ShowRecipeMessages,
    PlayerSleepingPercentage,
    ProjectilesCanBreakBlocks,
    TntExplosionDropDecay,
    GlobalMute,
    AllowDestructiveObjects,
    AllowMobs,
    CodeBuilder,
    EduCloudSave,
}

export class GameRules extends NativeClass {
    getRule(id: GameRuleId): GameRule | null {
        abstract();
    }
    hasRule(id: GameRuleId): boolean {
        return this.getRule(id) !== null;
    }
    setRule(id: GameRuleId, value: boolean | number, type?: GameRule.Type): void {
        const rule = this.getRule(id);
        if (rule === null) throw RangeError(`Unknown game rule ID ${id}`);
        rule.setValue(value, type);
    }
    nameToGameRuleIndex(name: string): number {
        abstract();
    }

    static nameToGameRuleIndex(name: string): number {
        abstract();
    }
}

export class GameRule extends NativeClass {
    shouldSave: bool_t;
    type: GameRule.Type;
    value: GameRule.Value;

    getBool(): boolean {
        return this.value.activeType === GameRule.Type.Bool && this.value.boolVal;
    }
    getInt(): number {
        return this.value.activeType === GameRule.Type.Int ? this.value.intVal : 0;
    }
    getFloat(): number {
        return this.value.activeType === GameRule.Type.Float ? this.value.floatVal : 0;
    }
    setBool(value: boolean): void {
        this.type = GameRule.Type.Bool;
        this.value.boolVal = value;
        this.value.activeType = GameRule.Type.Bool;
    }
    setInt(value: number): void {
        this.type = GameRule.Type.Int;
        this.value.intVal = value;
        this.value.activeType = GameRule.Type.Int;
    }
    setFloat(value: number): void {
        this.type = GameRule.Type.Float;
        this.value.floatVal = value;
        this.value.activeType = GameRule.Type.Float;
    }
    getValue(): boolean | number | undefined {
        switch (this.type) {
            case GameRule.Type.Invalid:
                return undefined;
            case GameRule.Type.Bool:
                return this.getBool();
            case GameRule.Type.Int:
                return this.getInt();
            case GameRule.Type.Float:
                return this.getFloat();
        }
    }
    setValue(value: boolean | number, type?: GameRule.Type): void {
        switch (type) {
            case GameRule.Type.Bool:
                this.setBool(value as boolean);
                break;
            case GameRule.Type.Int:
                this.setInt(value as number);
                break;
            case GameRule.Type.Float:
                this.setFloat(value as number);
                break;
            default:
                switch (typeof value) {
                    case "boolean":
                        this.setBool(value);
                        break;
                    case "number":
                        if (Number.isInteger(value)) {
                            this.setInt(value);
                        } else {
                            this.setFloat(value);
                        }
                        break;
                }
        }
    }
}

export namespace GameRule {
    export enum Type {
        Invalid,
        Bool,
        Int,
        Float,
    }

    @nativeClass(8)
    export class Value extends NativeStruct {
        @nativeField(bool_t, { ghost: true })
        boolVal: bool_t;
        @nativeField(int32_t, { ghost: true })
        intVal: int32_t;
        @nativeField(float32_t)
        floatVal: float32_t;
        @nativeField(uint8_t)
        activeType: Type;
    }
}

GameRule.abstract({
    shouldSave: bool_t,
    type: uint8_t,
    value: [GameRule.Value, 0x04],
});
