import { deepStrictEqual, notStrictEqual, ok, strictEqual } from "assert";
import { BlockPos, Vec3 } from "bdsx/bds/blockpos";
import { Difficulty, Level } from "bdsx/bds/level";
import { CANCEL } from "bdsx/common";
import { VoidPointer } from "bdsx/core";
import { events } from "bdsx/event";
import { bedrockServer } from "bdsx/launcher";
import { void_t } from "bdsx/nativetype";
import { procHacker } from "bdsx/prochacker";
import { isLive, section } from "./harness";

section("level state", () => {
    const level = bedrockServer.level;
    const seed = level.getSeed();
    ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, `seed ${seed}`);
    ok(level.getCurrentTick() >= 0);

    const difficulty = level.getDifficulty();
    ok(difficulty >= Difficulty.Peaceful && difficulty <= Difficulty.Hard, `difficulty ${difficulty}`);
    const otherDifficulty = difficulty === Difficulty.Hard ? Difficulty.Normal : Difficulty.Hard;
    level.setDifficulty(otherDifficulty);
    strictEqual(level.getDifficulty(), otherDifficulty);
    level.setDifficulty(difficulty);
    strictEqual(level.getDifficulty(), difficulty);

    const commandsEnabled = level.hasCommandsEnabled();
    level.setCommandsEnabled(!commandsEnabled);
    strictEqual(level.hasCommandsEnabled(), !commandsEnabled);
    level.setCommandsEnabled(commandsEnabled);
    strictEqual(level.hasCommandsEnabled(), commandsEnabled);

    level.setTime(6000);
    strictEqual(level.getTime(), 6000);
    level.setTime(13000);
    strictEqual(level.getTime(), 13000);

    const spawn = level.getDefaultSpawn();
    const original = { x: spawn.x, y: spawn.y, z: spawn.z };
    level.setDefaultSpawn(BlockPos.create(12, 70, -34));
    const moved = level.getDefaultSpawn();
    deepStrictEqual({ x: moved.x, y: moved.y, z: moved.z }, { x: 12, y: 70, z: -34 });
    level.setDefaultSpawn(BlockPos.create(original.x, original.y, original.z));
});

section("level lookups", () => {
    const level = bedrockServer.level;
    for (const name of ["getActorFactory", "getAdventureSettings", "getBlockPalette", "getLevelData", "getScoreboard", "getSpawner", "getTagRegistry"] as const) {
        ok(isLive(level[name]() as VoidPointer), `${name} returned no object`);
    }
    const firstId = level.getNewUniqueID();
    const secondId = level.getNewUniqueID();
    notStrictEqual(firstId, secondId);
    strictEqual(level.fetchEntity(secondId, false), null);
    const firstRuntime = level.getNextRuntimeID();
    const secondRuntime = level.getNextRuntimeID();
    notStrictEqual(firstRuntime, secondRuntime);
    strictEqual(level.getRuntimeEntity(secondRuntime, false), null);
    strictEqual(level.getRuntimePlayer(secondRuntime), null);
    strictEqual(level.getPlayerByXuid("2535400000000000"), null);
});

section("level events", () => {
    const level = bedrockServer.level;

    const weather: number[][] = [];
    const onWeather = (ev: { rainLevel: number; rainTime: number; lightningLevel: number; lightningTime: number }): void => {
        weather.push([ev.rainLevel, ev.rainTime, ev.lightningLevel, ev.lightningTime]);
    };
    events.levelWeatherChange.on(onWeather);
    try {
        level.updateWeather(0.5, 2400, 0.25, 1200);
    } finally {
        events.levelWeatherChange.remove(onWeather);
    }
    deepStrictEqual(weather, [[0.5, 2400, 0.25, 1200]]);

    let saves = 0;
    const onSave = (): void => {
        saves++;
    };
    events.levelSave.on(onSave);
    try {
        procHacker.js("?save@Level@@UEAAXXZ", void_t, null, Level)(level);
    } finally {
        events.levelSave.remove(onSave);
    }
    strictEqual(saves, 1);

    const overworld = level.getDimension(0);
    ok(overworld !== null, "The overworld must exist");
    const explosions: number[] = [];
    const onExplode = (ev: { power: number; position: Vec3 }): CANCEL => {
        explosions.push(ev.power, ev.position.y);
        return CANCEL;
    };
    events.levelExplode.on(onExplode);
    try {
        strictEqual(level.explode(overworld.getBlockSource(), null, Vec3.create(0.5, 200, 0.5), 3, false, false, 3, false), false);
    } finally {
        events.levelExplode.remove(onExplode);
    }
    deepStrictEqual(explosions, [3, 200]);

    level.spawnParticleEffect("minecraft:heart_particle", Vec3.create(0.5, 80, 0.5), overworld);
});
