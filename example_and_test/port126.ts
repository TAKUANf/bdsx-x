import { deepStrictEqual, strictEqual } from "assert";
import { Abilities, AbilitiesIndex, Ability } from "bdsx/bds/abilities";
import { JsonValue, JsonValueType } from "bdsx/bds/connreq";
import { MobEffectIds, MobEffectInstance } from "bdsx/bds/effects";
import { EnchantmentNames } from "bdsx/bds/enchants";
import { GameRule, GameRuleId } from "bdsx/bds/gamerules";
import { HashedString } from "bdsx/bds/hashedstring";
import { ListTag } from "bdsx/bds/nbt";
import { IdentityDefinition, Scoreboard, ScoreboardId, ScoreboardIdentityRef } from "bdsx/bds/scoreboard";
import { StructureSettings } from "bdsx/bds/structure";
import { bin } from "bdsx/bin";
import { AllocatedPointer } from "bdsx/core";
import { CxxVector } from "bdsx/cxxvector";
import { mce } from "bdsx/mce";

/** Exercises native storage in the embedded runtime without requiring a world or a player. */
export function testPort126Fields(): void {
    const abilities = new Abilities(true);
    abilities.setAbility(AbilitiesIndex.Flying, true);
    abilities.setAbility(AbilitiesIndex.VerticalFlySpeed, 0.125);
    strictEqual(abilities.isFlying(), true);
    strictEqual(abilities.getFloat(AbilitiesIndex.VerticalFlySpeed), 0.125);
    for (const invalid of [-1, 20, 0.5, NaN]) {
        abilities.setAbility(invalid, true);
        strictEqual(abilities.getAbility(invalid), Ability.INVALID_ABILITY);
        strictEqual(abilities.getBool(invalid), false);
    }

    // Exercise only the modeled prefix of a GameRule, including the variant discriminator.
    const rule = new AllocatedPointer(12).as(GameRule);
    rule.setValue(11);
    strictEqual(rule.value.activeType, GameRule.Type.Int);
    strictEqual(rule.getValue(), 11);
    rule.setValue(false);
    strictEqual(rule.value.activeType, GameRule.Type.Bool);
    strictEqual(rule.getInt(), 0);
    rule.setValue(0.25);
    strictEqual(rule.getValue(), 0.25);
    strictEqual(GameRuleId.KeepInventory, 13);
    strictEqual(GameRuleId.RandomTickSpeed, 26);

    const jsonStorage = new AllocatedPointer(0x10);
    const json = jsonStorage.as(JsonValue);
    jsonStorage.setUint32(0, 4);
    json.constructWith(-42);
    strictEqual(json.value(), -42);
    jsonStorage.setUint32(0);
    jsonStorage.setUint32(1, 4);
    strictEqual(json.value(), 2 ** 32);
    json.type = JsonValueType.Int64;
    jsonStorage.setUint32(0x80000000, 4);
    strictEqual(json.value(), 2 ** 63);

    const ref = new ScoreboardIdentityRef(true);
    ref.scoreboardId.identityDef = null;
    strictEqual(ref.isPlayerType(), false);
    strictEqual(ref.getIdentityType(), IdentityDefinition.Type.Invalid);
    const player = new IdentityDefinition(true);
    player.identityType = IdentityDefinition.Type.Player;
    ref.scoreboardId.identityDef = player;
    strictEqual(ref.isPlayerType(), true);
    const preciseId = bin.make64(0x12345679, 0x40000000);
    ref.scoreboardId.id = preciseId;
    class ScoreboardFixture extends Scoreboard {
        protected _getTrackedIds(out: CxxVector<ScoreboardId>): CxxVector<ScoreboardId> {
            out.push(ref.scoreboardId);
            return out;
        }
        protected _getScoreboardIdentityRefs(out: CxxVector<ScoreboardIdentityRef>): CxxVector<ScoreboardIdentityRef> {
            out.push(ref);
            return out;
        }
    }
    const board: ScoreboardFixture = Object.create(ScoreboardFixture.prototype);
    const [copy] = board.getTrackedIds();
    const [copyRef] = board.getScoreboardIdentityRefs();
    ref.scoreboardId.id = ScoreboardId.INVALID.id;
    strictEqual(copy.id, preciseId);
    strictEqual(copyRef.getScoreboardId().id, preciseId);
    strictEqual(copy.isValid(), true);
    strictEqual(ref.getScoreboardId().isValid(), false);

    const hash = HashedString.constructWith("minecraft:stone");
    try {
        strictEqual(hash.hash!.getAddressBin(), bin.make64(0x84aa7913, 0x2727739c));
        hash.set("日本語");
        strictEqual(hash.hash!.getAddressBin(), bin.make64(0x1554f953, 0x5dbdb175));
        hash.set("");
        strictEqual(hash.hash, null);
    } finally {
        hash.destruct();
    }

    const instance = new MobEffectInstance(true);
    instance.amplifier = 4;
    strictEqual(instance.getAmplifier(), 4);
    instance.durationEasy = undefined;
    instance.durationNormal = 0;
    instance.durationHard = -1;
    strictEqual(instance.durationEasy, undefined);
    strictEqual(instance.durationNormal, 0);
    strictEqual(instance.durationHard, -1);
    instance.durationNormal = undefined;
    strictEqual(instance.durationNormal, undefined);
    strictEqual(instance.durationHard, -1);
    strictEqual(MobEffectIds.BreathOfTheNautilus, 37);
    strictEqual(EnchantmentNames.Lunge, 41);

    const list = new ListTag(true);
    list.data.construct();
    try {
        strictEqual(list.size(), 0);
        list.data.resize(3);
        strictEqual(list.size(), 3);
    } finally {
        list.data.destruct();
    }
    const settings = new StructureSettings(true);
    settings.setIgnoreJigsawBlocks(true);
    settings.setReloadActorEquipment(false);
    strictEqual(settings.getIgnoreJigsawBlocks(), true);
    strictEqual(settings.getReloadActorEquipment(), false);

    const blob = mce.Blob.construct();
    try {
        blob.setFromArray([1, 2, 3]);
        blob.setFromBuffer(new Uint8Array([4, 5]));
        deepStrictEqual(blob.toArray(), [4, 5]);
        blob.setFromArray([]);
        strictEqual(blob.toBuffer().length, 0);
    } finally {
        blob.destruct();
    }
}

if (require.main === module) {
    testPort126Fields();
    console.log("BDS 1.26 field tests passed");
}
