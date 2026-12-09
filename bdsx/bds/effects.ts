// import { abstract } from "../common";
// import { nativeClass, NativeClass, nativeField } from "../nativeclass";
// import { bool_t, int32_t, NativeType, uint32_t, void_t } from "../nativetype";
// import { procHacker } from "./proc";

import { abstract } from "../common";
import { nativeClass, NativeClass, nativeField } from "../nativeclass";
import { bool_t, CxxString, float32_t, int32_t, uint32_t } from "../nativetype";
import { CxxOptionalToUndefUnion } from "./cxxoptional";
import { HashedString } from "./hashedstring";
import type { CompoundTag, NBT } from "./nbt";

export enum MobEffectIds {
    Empty,
    Speed,
    Slowness,
    Haste,
    MiningFatigue,
    Strength,
    InstantHealth,
    InstantDamage,
    JumpBoost,
    Nausea,
    Regeneration,
    Resistance,
    FireResistant,
    WaterBreathing,
    Invisibility,
    Blindness,
    NightVision,
    Hunger,
    Weakness,
    Poison,
    Wither,
    HealthBoost,
    Absorption,
    Saturation,
    Levitation,
    FatalPoison,
    ConduitPower,
    SlowFalling,
    BadOmen,
    HeroOfTheVillage,
    Darkness,
    TrialOmen,
    WindCharged,
    Weaving,
    Oozing,
    Infested,
    RaidOmen,
    BreathOfTheNautilus,
    Freezing,
}

@nativeClass(null)
export class MobEffect extends NativeClass {
    @nativeField(uint32_t, 0x08)
    id: uint32_t;
    @nativeField(bool_t, 0x0c)
    harmful: bool_t;
    // @nativeField(mce.Color, 0x10)
    // color: mce.Color;
    @nativeField(CxxString, 0x90)
    descriptionId: CxxString;
    @nativeField(int32_t, 0xb0)
    icon: int32_t;
    @nativeField(float32_t, 0xb4)
    durationModifier: float32_t;
    @nativeField(bool_t, 0xb8)
    disabled: bool_t;
    @nativeField(CxxString, 0xc0)
    resourceName: CxxString;
    @nativeField(CxxString, 0xe0)
    iconName: CxxString;
    @nativeField(bool_t, 0x100)
    showParticles: bool_t;
    @nativeField(HashedString, 0x110)
    readonly componentName: HashedString;
    // @nativeField(VoidPointer, 0xF8) // std::vector<std::pair<Attribute const*,std::shared_ptr<AttributeModifier>>>
    // attributeModifiers: CxxVector<CxxPair<Attribute.ref(), CxxSharedPtr<AttributeModifier>>;

    /**
     * @deprecated
     */
    static constructWith(id: MobEffectIds): MobEffect {
        return MobEffect.create(id);
    }

    /**
     * @remark DO NOT DESTRUCT
     */
    static create(id: MobEffectIds): MobEffect {
        abstract();
    }
    getId(): number {
        return this.id;
    }
}

@nativeClass(0xa8)
export class MobEffectInstance extends NativeClass {
    @nativeField(uint32_t, 0x00)
    id: uint32_t;
    @nativeField(int32_t, 0x04)
    duration: int32_t;
    @nativeField(CxxOptionalToUndefUnion.make(int32_t), 0x08)
    durationEasy: int32_t | undefined;
    @nativeField(CxxOptionalToUndefUnion.make(int32_t), 0x10)
    durationNormal: int32_t | undefined;
    @nativeField(CxxOptionalToUndefUnion.make(int32_t), 0x18)
    durationHard: int32_t | undefined;
    @nativeField(int32_t, 0x20)
    amplifier: int32_t;
    @nativeField(bool_t, 0x40)
    displayAnimation: bool_t;
    @nativeField(bool_t, 0x41)
    noCounter: bool_t;
    @nativeField(bool_t, 0x42)
    ambient: bool_t;
    @nativeField(bool_t, 0x43)
    showParticles: bool_t;

    /**
     * Call destruct() on the returned instance after use.
     * @param duration How many ticks will the effect last (one tick = 0.05s)
     */
    static create(
        id: MobEffectIds,
        duration: number = 600,
        amplifier: number = 0,
        ambient: boolean = false,
        showParticles: boolean = true,
        displayAnimation: boolean = false,
    ): MobEffectInstance {
        const effect = new MobEffectInstance(true);
        effect._create(id, duration);
        effect.amplifier = amplifier;
        effect.ambient = ambient;
        effect.showParticles = showParticles;
        effect.displayAnimation = displayAnimation;
        return effect;
    }

    protected _create(id: MobEffectIds, duration: number): void {
        abstract();
    }

    getSplashDuration(): number {
        return this.duration * 0.75;
    }
    getLingerDuration(): number {
        return this.duration * 0.25;
    }
    getAmplifier(): number {
        return this.amplifier;
    }
    protected _getComponentName(): HashedString {
        return MobEffect.create(this.id).componentName;
    }
    getComponentName(): string {
        return this._getComponentName().str;
    }
    save(): Record<string, any> {
        const tag = this.allocateAndSave();
        try {
            return tag.value();
        } finally {
            tag.dispose();
        }
    }
    allocateAndSave(): CompoundTag {
        abstract();
    }
    /** Replaces an initialized, writable effect. Actor.getEffect() returns a borrowed const effect. */
    load(tag: CompoundTag | NBT.Compound): void {
        abstract();
    }
    /** Creates an owned instance. Call destruct() after use. */
    static load(tag: CompoundTag | NBT.Compound): MobEffectInstance {
        abstract();
    }
}
