import { ok, strictEqual, throws } from "assert";
import { Block, BlockLegacy, BlockUtils } from "bdsx/bds/block";
import { CompoundTag, IntTag, Tag } from "bdsx/bds/nbt";

function compound(key: string, value: Tag | null): CompoundTag {
    const tag: CompoundTag = Object.create(CompoundTag.prototype);
    tag.get = <T extends Tag>(name: string): T | null => (name === key ? (value as T | null) : null);
    return tag;
}

function blockWithState(name: string, depth: number | undefined, legacyVariant: number): Block {
    const block: Block = Object.create(Block.prototype);
    block.getName = () => name;
    block.getVariant = () => legacyVariant;
    block.getSerializationId = () => {
        const tag = depth === undefined ? null : new IntTag(true);
        if (tag !== null) tag.data = depth!;
        return compound("states", compound("liquid_depth", tag));
    };
    return block;
}

/** Runs in the embedded runtime without creating a world or loading native block methods. */
export function testBlockPredicates(): void {
    for (const name of ["minecraft:waterlily", "minecraft:nether_wart_block", "example:lava_lamp", "example:water"]) {
        const block = blockWithState(name, undefined, 8);
        block.getSerializationId = () => {
            throw Error(`Unexpected liquid state lookup for ${name}`);
        };
        strictEqual(BlockUtils.isDownwardFlowingLiquid(block), false, name);
        strictEqual(BlockUtils.isWaterSource(block), false, name);
        block.getVariant = () => 0;
        strictEqual(BlockUtils.isLiquidSource(block), false, name);
        strictEqual(BlockUtils.isFullFlowingLiquid(block), false, name);
    }

    for (const name of ["minecraft:water", "minecraft:flowing_water", "minecraft:lava", "minecraft:flowing_lava"]) {
        const water = name === "minecraft:water" || name === "minecraft:flowing_water";
        for (const depth of [0, 1, 7, 8, 15]) {
            const block = blockWithState(name, depth, depth === 0 ? 8 : 0);
            strictEqual(BlockUtils.isLiquidSource(block), depth === 0, `${name} depth ${depth}`);
            strictEqual(BlockUtils.isWaterSource(block), water && depth === 0, `${name} depth ${depth}`);
            strictEqual(BlockUtils.isDownwardFlowingLiquid(block), depth >= 8, `${name} depth ${depth}`);
        }
    }
    for (const invalid of [undefined, -1, 16]) {
        throws(() => BlockUtils.isLiquidSource(blockWithState("minecraft:water", invalid, 0)), /liquid_depth/);
    }

    let releases = 0;
    const legacy: BlockLegacy = Object.create(BlockLegacy.prototype);
    const names = { get: () => null, destruct: () => ++releases };
    legacy.getCommandNames2 = () => names as unknown as ReturnType<BlockLegacy["getCommandNames2"]>;
    throws(() => legacy.getCommandName(), /no command names/);
    strictEqual(releases, 1);
}

/** Reads states from registered vanilla blocks and checks the engine's crop predicate. */
export function testRegisteredBlockPredicates(): void {
    const water = Block.create("minecraft:water");
    const lava = Block.create("minecraft:lava");
    const wheat = Block.create("minecraft:wheat");
    const wartBlock = Block.create("minecraft:nether_wart_block");
    ok(water && lava && wheat && wartBlock, "Expected vanilla liquid and crop test blocks in the block registry");
    strictEqual(BlockUtils.isWaterSource(water), true);
    strictEqual(BlockUtils.isLiquidSource(lava), true);
    strictEqual(BlockUtils.isWaterSource(lava), false);
    strictEqual(BlockUtils.isDownwardFlowingLiquid(water), false);
    strictEqual(BlockUtils.isLiquidSource(wheat), false);
    strictEqual(wheat.isCropBlock(), true);
    strictEqual(wartBlock.isCropBlock(), false);
}

if (require.main === module) {
    testBlockPredicates();
    console.log("BDS 1.26 block predicate tests passed");
}
