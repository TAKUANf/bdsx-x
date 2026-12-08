import { ok, strictEqual } from "assert";
import { ActorType, DimensionId } from "bdsx/bds/actor";
import { BlockSource } from "bdsx/bds/block";
import { BlockPos } from "bdsx/bds/blockpos";
import { CommandResultType } from "bdsx/commandresult";
import { events } from "bdsx/event";
import { FallOnBlockEvent, LightningHitBlockEvent, ProjectileHitBlockEvent } from "bdsx/event_impl/blockevent";
import { bedrockServer } from "bdsx/launcher";
import { section, waitTicks } from "./harness";

// projectileHitBlock, lightningHitBlock and fallOnBlock. In 1.26 the game calls the block type in place, so
// BDSX rewrites those calls; the tests check the event and that the block still reacts afterwards.
const X = -140;
const Z = -30;
const Y = 250;
const NEAR = `x=${X},y=${Y},z=${Z},r=12`;

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

function region(): BlockSource {
    return bedrockServer.level.getDimension(DimensionId.Overworld)!.getBlockSource();
}

function blockName(x: number, y: number, z: number): string {
    return region().getBlock(BlockPos.create(x, y, z)).getName();
}

async function withFloor(test: () => Promise<void>): Promise<void> {
    ok(run(`fill ${X - 2} ${Y - 1} ${Z - 2} ${X + 2} ${Y - 1} ${Z + 2} end_stone`), "the floor was not placed");
    try {
        await test();
    } finally {
        run(`kill @e[type=!player,${NEAR}]`);
        run(`fill ${X - 2} ${Y - 1} ${Z - 2} ${X + 2} ${Y + 8} ${Z + 2} air`);
    }
}

section("projectile hit block event", () =>
    withFloor(async () => {
        ok(run(`setblock ${X} ${Y} ${Z} chorus_flower`), "the chorus flower was not placed");
        strictEqual(blockName(X, Y, Z), "minecraft:chorus_flower");
        const seen: { block: string; pos: string; projectile: ActorType; sameRegion: boolean }[] = [];
        const onHit = (event: ProjectileHitBlockEvent): void => {
            seen.push({
                block: event.block.getName(),
                pos: `${event.blockPos.x} ${event.blockPos.y} ${event.blockPos.z}`,
                projectile: event.projectile.getEntityTypeId(),
                sameRegion: event.region.getBlock(event.blockPos).equalsptr(event.block),
            });
        };
        events.projectileHitBlock.on(onHit);
        try {
            // A summoned arrow has no speed of its own and falls onto the flower.
            ok(run(`summon minecraft:arrow ${X} ${Y + 4} ${Z}`), "summon failed");
            for (let waited = 0; waited < 100 && seen.length === 0; waited++) await waitTicks(1);
        } finally {
            events.projectileHitBlock.remove(onHit);
        }
        ok(seen.length >= 1, "the projectile hit event did not fire");
        strictEqual(seen[0].block, "minecraft:chorus_flower");
        strictEqual(seen[0].pos, `${X} ${Y} ${Z}`);
        strictEqual(seen[0].projectile, ActorType.Arrow);
        strictEqual(seen[0].sameRegion, true);
        // The block type's own reaction still runs after the event: a chorus flower breaks when it is shot.
        await waitTicks(2);
        strictEqual(blockName(X, Y, Z), "minecraft:air");
    }),
);

section("lightning hit block event", () =>
    withFloor(async () => {
        ok(run(`setblock ${X} ${Y} ${Z} lightning_rod`), "the lightning rod was not placed");
        const rod = region().getBlock(BlockPos.create(X, Y, Z));
        strictEqual(rod.getName(), "minecraft:lightning_rod");
        const idle = rod.getRuntimeId();
        const seen: { block: string; pos: string; sameRegion: boolean }[] = [];
        const onHit = (event: LightningHitBlockEvent): void => {
            seen.push({
                block: event.block.getName(),
                pos: `${event.blockPos.x} ${event.blockPos.y} ${event.blockPos.z}`,
                sameRegion: event.region.getBlock(event.blockPos).equalsptr(event.block),
            });
        };
        events.lightningHitBlock.on(onHit);
        let powered = false;
        try {
            // The bolt strikes the block that contains its position, here the rod.
            ok(run(`summon minecraft:lightning_bolt ${X} ${Y} ${Z}`), "summon failed");
            for (let waited = 0; waited < 60 && !powered; waited++) {
                await waitTicks(1);
                // The rod's own reaction still runs after the event: a struck rod is powered for a moment.
                if (seen.length !== 0) powered = region().getBlock(BlockPos.create(X, Y, Z)).getRuntimeId() !== idle;
            }
        } finally {
            events.lightningHitBlock.remove(onHit);
        }
        ok(seen.length >= 1, "the lightning hit event did not fire");
        strictEqual(seen[0].block, "minecraft:lightning_rod");
        strictEqual(seen[0].pos, `${X} ${Y} ${Z}`);
        strictEqual(seen[0].sameRegion, true);
        ok(powered, "the struck lightning rod did not change its state");
    }),
);

section("fall on block event", () =>
    withFloor(async () => {
        // A slime block has its own reaction to a landing: no fall damage.
        ok(run(`setblock ${X} ${Y - 1} ${Z} slime`), "the slime block was not placed");
        const seen: { block: string; pos: string; entity: ActorType; height: number; sameRegion: boolean }[] = [];
        const onFall = (event: FallOnBlockEvent): void => {
            if (event.entity.getEntityTypeId() !== ActorType.Pig) return;
            seen.push({
                block: event.block.getName(),
                pos: `${event.blockPos.x} ${event.blockPos.y} ${event.blockPos.z}`,
                entity: event.entity.getEntityTypeId(),
                height: event.height,
                sameRegion: event.region.getBlock(event.blockPos).equalsptr(event.block),
            });
        };
        const hurt: number[] = [];
        const onHurt = (event: { entity: { getEntityTypeId(): ActorType }; damage: number }): void => {
            if (event.entity.getEntityTypeId() === ActorType.Pig) hurt.push(event.damage);
        };
        events.fallOnBlock.on(onFall);
        events.entityHurt.on(onHurt);
        try {
            // One pig lands on the slime block, then one on the plain floor beside it.
            ok(run(`summon minecraft:pig ${X} ${Y + 8} ${Z}`), "summon failed");
            for (let waited = 0; waited < 100 && seen.length === 0; waited++) await waitTicks(1);
            ok(seen.length >= 1, "the fall event did not fire");
            const onSlime = seen[0];
            strictEqual(onSlime.block, "minecraft:slime");
            strictEqual(onSlime.pos, [X, Y - 1, Z].join(" "));
            strictEqual(onSlime.sameRegion, true);
            ok(onSlime.height > 6 && onSlime.height < 9, `unexpected fall height ${onSlime.height}`);
            await waitTicks(5);
            // The slime block's own handler still ran after the event: the pig took no fall damage.
            strictEqual(hurt.length, 0);

            seen.length = 0;
            ok(run(`summon minecraft:pig ${X + 2} ${Y + 8} ${Z}`), "summon failed");
            for (let waited = 0; waited < 100 && seen.length === 0; waited++) await waitTicks(1);
            ok(seen.length >= 1, "the fall event did not fire on the plain floor");
            const onFloor = seen[0];
            strictEqual(onFloor.block, "minecraft:end_stone");
            strictEqual(onFloor.pos, [X + 2, Y - 1, Z].join(" "));
            await waitTicks(5);
            // Without the slime block the same fall hurts.
            ok(hurt.length >= 1, "the pig took no fall damage on the plain floor");
        } finally {
            events.fallOnBlock.remove(onFall);
            events.entityHurt.remove(onHurt);
        }
    }),
);
