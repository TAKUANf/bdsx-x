import { abstract } from "../common";
import { CxxPair } from "../cxxpair";
import { makefunc } from "../makefunc";
import { AbstractClass, nativeClass, NativeClass, nativeField, NativeStruct } from "../nativeclass";
import { bool_t, float32_t, uint8_t } from "../nativetype";
import type { CommandPermissionLevel } from "./command";
import type { PlayerPermission } from "./player";

@nativeClass(0xf0)
export class Abilities extends AbstractClass {
    getAbility(abilityIndex: AbilitiesIndex): Ability {
        if (!Number.isInteger(abilityIndex) || abilityIndex < 0 || abilityIndex >= AbilitiesIndex.AbilityCount) {
            return Ability.INVALID_ABILITY;
        }
        return this.addAs(Ability, abilityIndex * Ability[makefunc.size]);
    }
    setAbility(abilityIndex: AbilitiesIndex, value: boolean | number): void {
        const ability = this.getAbility(abilityIndex);
        if (ability !== Ability.INVALID_ABILITY) ability.setValue(value);
    }
    isFlying(): boolean {
        return this.getBool(AbilitiesIndex.Flying);
    }

    getFloat(abilityIndex: AbilitiesIndex): number {
        return this.getAbility(abilityIndex).getFloat();
    }
    getBool(abilityIndex: AbilitiesIndex): boolean {
        return this.getAbility(abilityIndex).getBool();
    }
    static getAbilityName(abilityIndex: AbilitiesIndex): string {
        abstract();
    }
    static nameToAbilityIndex(name: string): AbilitiesIndex {
        abstract();
    }
}

export enum AbilitiesLayer {
    CustomCache,
    Base,
    Spectator,
    Commands,
    Editor,
    LoadingScreen,
    Count,
}

@nativeClass(null)
export class LayeredAbilities extends AbstractClass {
    private static isLayer(value: number): value is AbilitiesLayer {
        return Number.isInteger(value) && value >= 0 && value < AbilitiesLayer.Count;
    }
    private static isIndex(value: number): value is AbilitiesIndex {
        return Number.isInteger(value) && value >= 0 && value < AbilitiesIndex.AbilityCount;
    }

    getLayer(layer: AbilitiesLayer): Abilities {
        if (!LayeredAbilities.isLayer(layer)) throw RangeError(`Invalid abilities layer: ${layer}`);
        // The six Abilities instances follow the 24-byte PermissionsHandler.
        return this.addAs(Abilities, 0x18 + layer * Abilities[makefunc.size]);
    }
    protected _getEffectiveAbility(abilityIndex: AbilitiesIndex): Ability {
        abstract();
    }
    protected _setAbility(abilityIndex: AbilitiesIndex, value: boolean | number): void {
        abstract();
    }
    /**
     * Returns the command permission level of the ability owner
     */
    getCommandPermissions(): CommandPermissionLevel {
        return this.getUint8(0);
    }
    /**
     * Returns the player permission level of the ability owner
     */
    getPlayerPermissions(): PlayerPermission {
        return this.getInt8(1);
    }
    /**
     * Changes the command permission level of the ability owner
     */
    setCommandPermissions(commandPermissionLevel: CommandPermissionLevel): void {
        this.setUint8(commandPermissionLevel, 0);
    }
    /**
     * Changes the player permission level of the ability owner
     */
    setPlayerPermissions(playerPermissionLevel: PlayerPermission): void {
        abstract();
    }
    /**
     * Returns the command permission level of the ability owner
     * @deprecated use getCommandPermissions, use the native function name
     */
    getCommandPermissionLevel(): CommandPermissionLevel {
        return this.getCommandPermissions();
    }
    /**
     * Returns the player permission level of the ability owner
     * @deprecated use getPlayerPermissions, use the native function name
     */
    getPlayerPermissionLevel(): PlayerPermission {
        return this.getPlayerPermissions();
    }
    /**
     * Changes the command permission level of the ability owner
     * @deprecated use setCommandPermissions, use the native function name
     */
    setCommandPermissionLevel(commandPermissionLevel: CommandPermissionLevel): void {
        this.setCommandPermissions(commandPermissionLevel);
    }
    /**
     * Changes the player permission level of the ability owner
     * @deprecated use setPlayerPermissions, use the native function name
     */
    setPlayerPermissionLevel(playerPermissionLevel: PlayerPermission): void {
        this.setPlayerPermissions(playerPermissionLevel);
    }
    getAbility(abilityIndex: AbilitiesIndex): Ability;
    getAbility(abilityLayer: AbilitiesLayer, abilityIndex: AbilitiesIndex): Ability;
    getAbility(layerOrIndex: AbilitiesLayer | AbilitiesIndex, abilityIndex?: AbilitiesIndex): Ability {
        if (abilityIndex === undefined) {
            return LayeredAbilities.isIndex(layerOrIndex) ? this._getEffectiveAbility(layerOrIndex) : Ability.INVALID_ABILITY;
        }
        if (!LayeredAbilities.isLayer(layerOrIndex) || !LayeredAbilities.isIndex(abilityIndex)) return Ability.INVALID_ABILITY;
        return this.getLayer(layerOrIndex).getAbility(abilityIndex);
    }

    setAbility(abilityIndex: AbilitiesIndex, value: boolean | number): void {
        if (LayeredAbilities.isIndex(abilityIndex)) this._setAbility(abilityIndex, value);
    }

    isFlying(): boolean {
        return this.getBool(AbilitiesIndex.Flying);
    }
    getFloat(abilityIndex: AbilitiesIndex): number {
        return this.getAbility(abilityIndex).getFloat();
    }
    protected _getFloatWithLayer(index: AbilitiesIndex): CxxPair<float32_t, AbilitiesLayer> {
        abstract();
    }
    getBool(abilityIndex: AbilitiesIndex): boolean {
        return this.getAbility(abilityIndex).getBool();
    }
}

export enum AbilitiesIndex {
    Invalid = -1,
    Build,
    Mine,
    DoorsAndSwitches,
    OpenContainers,
    AttackPlayers,
    AttackMobs,
    OperatorCommands,
    Teleport,
    /** Both are 8 */
    ExposedAbilityCount,

    Invulnerable = 8,
    Flying,
    MayFly,
    Instabuild,
    Lightning,
    FlySpeed,
    WalkSpeed,
    Muted,
    WorldBuilder,
    NoClip,
    PrivilegedBuilder,
    VerticalFlySpeed,
    AbilityCount = 20,
}

export class Ability extends NativeClass {
    type: Ability.Type;
    value: Ability.Value;
    options: Ability.Options;

    getBool(): boolean {
        return this.type === Ability.Type.Bool && this.value.boolVal;
    }
    getFloat(): number {
        return this.type === Ability.Type.Float ? this.value.floatVal : 0;
    }
    setBool(value: boolean): void {
        this.type = Ability.Type.Bool;
        this.value.boolVal = value;
    }
    setFloat(value: number): void {
        this.type = Ability.Type.Float;
        this.value.floatVal = value;
    }

    getValue(): boolean | number | undefined {
        switch (this.type) {
            case Ability.Type.Unset:
                return undefined;
            case Ability.Type.Bool:
                return this.getBool();
            case Ability.Type.Float:
                return this.getFloat();
            default:
                throw Error(`invalid Ability.type, ${this.type}`);
        }
    }
    setValue(value: boolean | number): void {
        switch (typeof value) {
            case "boolean":
                this.setBool(value);
                break;
            case "number":
                this.setFloat(value);
                break;
        }
    }

    static readonly INVALID_ABILITY: Ability;
}

export namespace Ability {
    export enum Type {
        Invalid,
        Unset,
        Bool,
        Float,
    }

    export enum Options {
        None,
        NoSave,
        CommandExposed = 2,
        PermissionsInterfaceExposed = 4,
        WorldbuilderOverrides = 8,

        NoSaveCommandExposed = 3,
        NoSavePermissionsInterfaceExposed = 5,
        CommandExposedPermissionsInterfaceExposed = 6,
        NoSaveCommandExposedPermissionsInterfaceExposed = 7,
        NoSaveWorldbuilderOverrides = 9,
        CommandExposedWorldbuilderOverrides = 10,
        NoSaveCommandExposedWorldbuilderOverrides = 11,
        PermissionsInterfaceExposedWorldbuilderOverrides = 12,
        NoSavePermissionsInterfaceExposedWorldbuilderOverrides = 13,
        CommandExposedPermissionsInterfaceExposedWorldbuilderOverrides = 14,
        All = 15,
    }

    @nativeClass()
    export class Value extends NativeStruct {
        @nativeField(bool_t, { ghost: true })
        boolVal: bool_t;
        @nativeField(float32_t)
        floatVal: float32_t;
    }
}

Ability.define(
    {
        type: [uint8_t, 0x00],
        value: [Ability.Value, 0x04],
        options: [uint8_t, 0x08],
    },
    0x0c,
);
(Ability as any).INVALID_ABILITY = new Ability(true);
Ability.INVALID_ABILITY.type = Ability.Type.Invalid;
