import { deepStrictEqual, notStrictEqual, ok, strictEqual } from "assert";
import { DimensionId } from "bdsx/bds/actor";
import { Block } from "bdsx/bds/block";
import { BlockPos, Vec3 } from "bdsx/bds/blockpos";
import { Difficulty, Level } from "bdsx/bds/level";
import { CommandResultType } from "bdsx/commandresult";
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

    // LevelData holds the difficulty and the weather; the weather command writes the times as they are given.
    const data = level.getLevelData();
    strictEqual(data.getGameDifficulty(), difficulty);
    data.setGameDifficulty(otherDifficulty);
    strictEqual(level.getDifficulty(), otherDifficulty);
    data.setGameDifficulty(difficulty);
    const command = (text: string): boolean => bedrockServer.executeCommand(text, CommandResultType.Data).isSuccess();
    ok(command("weather rain 5000"));
    ok(data.getRainTime() > 4900 && data.getRainTime() <= 5000, `rain time ${data.getRainTime()}`);
    ok(command("weather thunder 3000"));
    ok(data.getLightningTime() > 2900 && data.getLightningTime() <= 3000, `lightning time ${data.getLightningTime()}`);
    ok(data.getRainLevel() >= 0 && data.getRainLevel() <= 1, `rain level ${data.getRainLevel()}`);
    ok(data.getLightningLevel() >= 0 && data.getLightningLevel() <= 1, `lightning level ${data.getLightningLevel()}`);
    data.setRainLevel(0.25);
    strictEqual(data.getRainLevel(), 0.25);
    ok(command("weather clear"));

    // The height range of each dimension, and the player limit that the list command reports.
    const heights = [DimensionId.Overworld, DimensionId.Nether, DimensionId.TheEnd].map(id => {
        const dimension = level.getDimension(id);
        return dimension === null ? null : [dimension.getMinHeight(), dimension.getHeight()];
    });
    deepStrictEqual(heights[0], [-64, 320]);
    if (heights[1] !== null) deepStrictEqual(heights[1], [0, 128]);
    if (heights[2] !== null) deepStrictEqual(heights[2], [0, 256]);
    const maxPlayers = (): number => bedrockServer.executeCommand("list", CommandResultType.Data).data.maxPlayerCount;
    const limit = maxPlayers();
    bedrockServer.serverNetworkHandler.setMaxNumPlayers(limit + 3);
    strictEqual(maxPlayers(), limit + 3);
    bedrockServer.serverNetworkHandler.setMaxNumPlayers(limit);
    strictEqual(maxPlayers(), limit);

    // Numeric block ids and block entity types, which BlockType keeps as plain members.
    const stone = Block.create("minecraft:stone")!.blockLegacy;
    const chest = Block.create("minecraft:chest")!.blockLegacy;
    deepStrictEqual([stone.getBlockItemId(), stone.getBlockEntityType()], [1, 0]);
    deepStrictEqual([chest.getBlockItemId(), chest.getBlockEntityType()], [54, 2]);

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
