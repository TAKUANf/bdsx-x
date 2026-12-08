import "bdsx/init";
import { ok, strictEqual } from "assert";
import { Block } from "bdsx/bds/block";
import { bedrockServer } from "bdsx/launcher";
import { testRegisteredBlockPredicates } from "./block-predicates.test";
import { runServerTest } from "./server-lifecycle.test";

function registeredBlock(name: string, data?: number): Block {
    const block = Block.create(name, data);
    ok(block, `Missing registered block ${name} with data ${data ?? 0}`);
    return block;
}

function testBlockRegistry(): void {
    strictEqual(bedrockServer.serverInstance.getPlayers().length, 0, "The isolated server should have no connected players");
    strictEqual(registeredBlock("minecraft:air").getName(), "minecraft:air");
    const dirt = registeredBlock("minecraft:dirt");
    strictEqual(dirt.getName(), "minecraft:dirt");
    ok(registeredBlock("dirt").equalsptr(dirt), "Unqualified dirt must resolve to minecraft:dirt");
    strictEqual(Block.create("minecraft:_no_block_"), null);

    const water = registeredBlock("minecraft:water");
    const waterType = water.blockLegacy;
    ok(waterType.getDefaultState().equalsptr(water), "Default water must be a source block");
    ok(registeredBlock("minecraft:water", 0x7fff).equalsptr(waterType.getDefaultState()), "Wildcard metadata must return the registered default");
    const flowing = registeredBlock("minecraft:water", 7);
    ok(!flowing.equalsptr(water), "Water with depth 7 must differ from its default state");
    ok(waterType.tryGetStateFromLegacyData(7).equalsptr(flowing));
    ok(waterType.getStateFromLegacyData(7).equalsptr(flowing));
    for (const data of [-1, 0x10000, 1.5]) {
        ok(waterType.tryGetStateFromLegacyData(data).equalsptr(water), `Expected default water for invalid metadata ${data}`);
    }

    const plankSpecies = ["oak", "spruce", "birch", "jungle", "acacia", "dark_oak"];
    for (const [data, species] of plankSpecies.entries()) {
        const name = `minecraft:${species}_planks`;
        const canonical = registeredBlock(name);
        strictEqual(canonical.getName(), name);
        ok(registeredBlock("minecraft:planks", data).equalsptr(canonical), `Legacy planks data ${data} must resolve to ${name}`);
    }
    const oak = registeredBlock("minecraft:oak_planks");
    for (const data of [undefined, -1, 0x7fff, 0x8000]) {
        ok(registeredBlock("planks", data).equalsptr(oak), `Expected default oak planks for data ${data}`);
    }
    console.log("BDSX block registry passed");

    testRegisteredBlockPredicates();
    console.log("BDSX registered block predicates passed");
}

if (require.main === module) {
    runServerTest(testBlockRegistry).catch(err => {
        console.error(err);
        process.exitCode = 1;
    });
}
