import { deepStrictEqual, ok, strictEqual } from "assert";
import { Actor, ActorType, DimensionId } from "bdsx/bds/actor";
import { BlockPos, Vec3 } from "bdsx/bds/blockpos";
import {
    ActorWildcardCommandSelector,
    Command,
    CommandMessage,
    CommandOutput,
    CommandOutputType,
    CommandPosition,
    CommandPositionFloat,
    CommandSelectorBase,
    PlayerCommandSelector,
    WildcardCommandSelector,
} from "bdsx/bds/command";
import { CommandAreaFactory } from "bdsx/bds/commandarea";
import { CommandName } from "bdsx/bds/commandname";
import { CommandOrigin } from "bdsx/bds/commandorigin";
import { command } from "bdsx/command";
import { CommandResultType } from "bdsx/commandresult";
import { StaticPointer } from "bdsx/core";
import { bedrockServer } from "bdsx/launcher";
import { NativeType } from "bdsx/nativetype";
import { section, waitTicks } from "./harness";

const FLT_MAX = 3.4028234663852886e38;

function run(line: string): boolean {
    return bedrockServer.executeCommand(line, CommandResultType.Data).isSuccess();
}

// A stone platform at -88 199 -88 (all in chunk -6, -6), inside a temporary ticking area, gives the
// playerless server a loaded place for a named pig and for command areas. The name differs per
// process so that a pig left behind by an interrupted run is not selected.
const PIG = `bdsxpig${process.pid}`;
const PLATFORM = "-90 199 -90 -86 199 -86";
const NEAR = "x=-88,y=200,z=-88,r=6";
let areaCount = 0;

async function withPlatform(test: () => Promise<void>): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxcommand${areaCount++}`;
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${area}`)) await waitTicks(2);
    ok(run(`tickingarea add circle -88 200 -88 1 ${area}`), "ticking area was not created");
    try {
        let placed = false;
        for (let attempt = 0; attempt < 20 && !placed; attempt++) {
            await waitTicks(10);
            // Clearing first makes the stone fill change blocks even if an interrupted run left the platform.
            run(`fill ${PLATFORM} air`);
            placed = run(`fill ${PLATFORM} stone`);
        }
        ok(placed, "the platform chunk never loaded");
        await test();
    } finally {
        run(`kill @e[type=!player,${NEAR}]`);
        run(`kill @e[type=item,${NEAR}]`);
        run(`fill ${PLATFORM} air`);
        run(`tickingarea remove ${area}`);
    }
}

function selectorState(selector: CommandSelectorBase): Record<string, unknown> {
    return {
        relative: [selector.position.isXRelative, selector.position.isYRelative, selector.position.isZRelative],
        count: selector.count,
        radiusMaxSquared: selector.radiusMaxSquared,
        isPositionBound: selector.isPositionBound,
        distanceFiltered: selector.distanceFiltered,
        positionFiltered: selector.positionFiltered,
    };
}

/** What the inlined CommandSelectorBase(bool) constructor leaves: a `~ ~ ~` position and no limits. */
const SELECTOR_DEFAULTS = {
    relative: [true, true, true],
    count: 0xffffffff,
    radiusMaxSquared: FLT_MAX,
    isPositionBound: false,
    distanceFiltered: false,
    positionFiltered: false,
};

function positionState(pos: CommandPosition): Record<string, unknown> {
    return { x: pos.x, y: pos.y, z: pos.z, relative: [pos.isXRelative, pos.isYRelative, pos.isZRelative], local: pos.local };
}

function xyz(v: { x: number; y: number; z: number }): number[] {
    return [v.x, v.y, v.z];
}

function generated(message: CommandMessage, origin: CommandOrigin, maxLength: number): [string, boolean] {
    const result = message.generateMessage(origin, maxLength);
    try {
        return [result.message, result.untouched];
    } finally {
        result.destruct();
    }
}

interface CommandParams {
    target: WildcardCommandSelector<Actor>;
    position: CommandPositionFloat;
    block: CommandPosition;
    message: CommandMessage;
}

interface Parsed {
    wildcard: boolean;
    found: Actor[];
    foundMatches: boolean[];
    probeMatches: boolean[];
    selector: Record<string, unknown>;
    position: Record<string, unknown>;
    positionAt: number[];
    positionAtOffset: number[];
    block: Record<string, unknown>;
    blockAt: number[];
    blockAtOffset: number[];
    message: string;
    /** generateMessage with a maximum length of 2, 8 and 12 */
    limited: [string, boolean][];
    /** generateMessage on an empty message, without and with allowEmptyMessages */
    emptyMessage: [string, boolean][];
}

// Only plain values leave the callback: the command, its parameters and the origin are destroyed after it.
let probes: Actor[] = [];
function capture(params: CommandParams, origin: CommandOrigin): Parsed {
    const { target, position, block, message } = params;
    const found = target.newResults(origin);
    const offset = Vec3.create(0, 4, 0);

    const empty = CommandMessage.construct();
    const emptyMessage: [string, boolean][] = [];
    try {
        emptyMessage.push(generated(empty, origin, 128));
        empty.allowEmptyMessages = true;
        emptyMessage.push(generated(empty, origin, 128));
    } finally {
        empty.destruct();
    }

    return {
        wildcard: Command.isWildcard(target),
        found,
        foundMatches: found.map(actor => target.filter(origin, actor)),
        probeMatches: probes.map(actor => target.filter(origin, actor)),
        selector: selectorState(target),
        position: positionState(position),
        positionAt: xyz(position.getPosition(origin)),
        positionAtOffset: xyz(position.getPosition(origin, offset)),
        block: positionState(block),
        blockAt: xyz(block.getBlockPosition(origin)),
        blockAtOffset: xyz(block.getBlockPosition(origin, offset)),
        message: message.getMessage(origin),
        limited: [2, 8, 12].map(maxLength => generated(message, origin, maxLength)),
        emptyMessage,
    };
}

const COMMAND = "bdsxcommandsymbols";
let registered = false;
let pending: { resolve(parsed: Parsed): void; reject(err: unknown): void } | null = null;

/** Runs the test command from the server console and returns what its callback saw. */
function runOnConsole(line: string, probeActors: Actor[] = []): Promise<Parsed> {
    if (!registered) {
        registered = true;
        command.register(COMMAND, "BDSX command symbol check").overload(
            (params, origin, output) => {
                const waiter = pending;
                pending = null;
                if (waiter === null) return;
                try {
                    waiter.resolve(capture(params, origin));
                    output.success();
                } catch (err) {
                    waiter.reject(err);
                }
            },
            {
                target: ActorWildcardCommandSelector,
                position: CommandPositionFloat,
                block: CommandPosition,
                message: CommandMessage,
            },
        );
    }
    probes = probeActors;
    return new Promise<Parsed>((resolve, reject) => {
        const timeout = setTimeout(() => {
            pending = null;
            reject(Error(`the command callback did not run for: ${line}`));
        }, 5000);
        pending = {
            resolve(parsed) {
                clearTimeout(timeout);
                resolve(parsed);
            },
            reject(err) {
                clearTimeout(timeout);
                reject(err);
            },
        };
        bedrockServer.executeCommandOnConsole(line);
    });
}

section("command output properties", () => {
    // CommandOutput::set<T> only stores values in a DataSet output.
    const output = CommandOutput.constructWith(CommandOutputType.DataSet);
    try {
        output.set_bool("enabled", true);
        output.set_bool("disabled", false);
        output.set_BlockPos("position", BlockPos.create(12, -64, -34));
        output.set_int("count", 7);
        output.set("flag", true);
        output.set("spawn", BlockPos.create(-1, 320, 2147483647));
        deepStrictEqual(output.propertyBag.json.value(), {
            enabled: true,
            disabled: false,
            position: { x: 12, y: -64, z: -34 },
            count: 7,
            flag: true,
            spawn: { x: -1, y: 320, z: 2147483647 },
        });
    } finally {
        output.destruct();
    }
});

function wildcardOf(names: [string, boolean][]): boolean {
    const selector = ActorWildcardCommandSelector.construct();
    try {
        for (const [text, inverted] of names) {
            const name = CommandName.construct();
            name.name = text;
            name.inverted = inverted;
            selector.nameFilters.push(name);
            name.destruct();
        }
        return Command.isWildcard(selector);
    } finally {
        // ~CommandSelectorBase releases the copied name filters.
        selector.destruct();
    }
}

section("command selector construction", () => {
    const actors = ActorWildcardCommandSelector.construct();
    try {
        deepStrictEqual(selectorState(actors), SELECTOR_DEFAULTS);
        strictEqual(actors.forcePlayer, false);
        strictEqual(actors.nameFilters.size(), 0);
    } finally {
        actors.destruct();
    }
    const players = PlayerCommandSelector.construct();
    try {
        deepStrictEqual(selectorState(players), SELECTOR_DEFAULTS);
        strictEqual(players.forcePlayer, true);
    } finally {
        players.destruct();
    }

    // Command::isWildcard compares the first name filter that is not inverted with "*".
    strictEqual(wildcardOf([]), false);
    strictEqual(wildcardOf([["*", false]]), true);
    strictEqual(wildcardOf([["*", true]]), false);
    strictEqual(wildcardOf([["bdsx", true], ["*", false]]), true);
    strictEqual(wildcardOf([["bdsx", false], ["*", false]]), false);
});

section("command position construction", () => {
    // Custom command parameters live in memory from malloc, and parsing never clears `local`,
    // so the constructor must leave the native `~ ~ ~` default whatever the memory held.
    const pos = new CommandPositionFloat(true);
    pos.as(StaticPointer).fill(0xff, CommandPositionFloat[NativeType.size]);
    pos[NativeType.ctor]();
    deepStrictEqual(positionState(pos), { x: 0, y: 0, z: 0, relative: [true, true, true], local: false });
});

section("command parameters", () =>
    withPlatform(async () => {
        ok(run(`summon minecraft:pig ${PIG} -88 200 -88`), "summon failed");

        // ^ makes a position local: every axis is relative and `local` is set. This runs first so that the next
        // command object may reuse its memory, where both `local` bytes were set.
        const local = await runOnConsole(`${COMMAND} @e[type=pig,name=${PIG}] ^ ^1 ^-2 ^-1 ^ ^0.5 local`);
        deepStrictEqual(local.position, { x: 0, y: 1, z: -2, relative: [true, true, true], local: true });
        deepStrictEqual(local.block, { x: -1, y: 0, z: 0.5, relative: [true, true, true], local: true });
        // The console origin has no entity and no rotation, so getPosition treats local coordinates like ~.
        deepStrictEqual(local.positionAt, [0, 1, -2]);
        deepStrictEqual(local.positionAtOffset, [0, 5, -2]);
        deepStrictEqual(local.blockAt, [-1, 0, 0]);
        deepStrictEqual(local.blockAtOffset, [-1, 4, 0]);

        const first = await runOnConsole(`${COMMAND} @e[type=pig,name=${PIG}] 1.25 ~2 ~-3 2.9995 ~1 -88 hello @e[type=pig,name=${PIG}]`);
        strictEqual(first.found.length, 1, `the selector found ${first.found.length} actors`);
        const pig = first.found[0];
        strictEqual(pig.getNameTag(), PIG);
        strictEqual(pig.getEntityTypeId(), ActorType.Pig);
        deepStrictEqual(first.foundMatches, [true]);
        strictEqual(first.wildcard, false);
        // Arguments that are absent keep the constructor's values.
        deepStrictEqual(first.selector, SELECTOR_DEFAULTS);

        // Parsing moves integer x and z to the block centre; y and relative values stay as written. `local` keeps
        // the constructor's false.
        deepStrictEqual(first.position, { x: 1.25, y: 2, z: -3, relative: [false, true, true], local: false });
        // The console origin is at 0 0 0, and the offset only moves relative axes.
        deepStrictEqual(first.positionAt, [1.25, 2, -3]);
        deepStrictEqual(first.positionAtOffset, [1.25, 6, -3]);
        deepStrictEqual(first.block, { x: Math.fround(2.9995), y: 1, z: -87.5, relative: [false, true, false], local: false });
        // The block position adds 0.001 before flooring, so 2.9995 lands in block 3.
        deepStrictEqual(first.blockAt, [3, 1, -88]);
        deepStrictEqual(first.blockAtOffset, [3, 5, -88]);

        strictEqual(first.message, `hello ${PIG}`);
        deepStrictEqual(first.limited[0], ["", false]);
        // An empty message is only valid when the command allows empty messages.
        deepStrictEqual(first.emptyMessage, [
            ["", false],
            ["", true],
        ]);

        const second = await runOnConsole(`${COMMAND} @e[type=pig,name=!${PIG},r=3] -1 64 7 ~ ~ ~ abcdefghijkl`, [pig]);
        strictEqual(second.wildcard, false);
        deepStrictEqual(second.probeMatches, [false]);
        // r sets the squared radius but keeps the default position relative to the origin.
        deepStrictEqual(second.selector, { ...SELECTOR_DEFAULTS, radiusMaxSquared: 9, isPositionBound: true, distanceFiltered: true });
        deepStrictEqual(second.position, { x: -0.5, y: 64, z: 7.5, relative: [false, false, false], local: false });
        deepStrictEqual(second.positionAt, [-0.5, 64, 7.5]);
        deepStrictEqual(second.positionAtOffset, [-0.5, 64, 7.5]);
        deepStrictEqual(second.block, { x: 0, y: 0, z: 0, relative: [true, true, true], local: false });
        deepStrictEqual(second.blockAt, [0, 0, 0]);
        deepStrictEqual(second.blockAtOffset, [0, 4, 0]);
        strictEqual(second.message, "abcdefghijkl");
        // Below 3 characters there is no message; a longer one is cut to maxLength - 3 plus "...".
        deepStrictEqual(second.limited, [
            ["", false],
            ["abcde...", false],
            ["abcdefghijkl", true],
        ]);
    }),
);

section("command area", () =>
    withPlatform(async () => {
        const dimension = bedrockServer.level.getDimension(DimensionId.Overworld)!;
        const factory = CommandAreaFactory.create(dimension);
        const min = BlockPos.create(-90, 199, -90);
        const max = BlockPos.create(-86, 199, -86);
        let area = factory.findArea(min, max, false, false, false);
        for (let attempt = 0; attempt < 20 && area === null; attempt++) {
            await waitTicks(5);
            area = factory.findArea(min, max, false, false, false);
        }
        ok(area !== null, "findArea found no area in the ticking area");
        try {
            const region = area.getDimensionBlockSource();
            strictEqual(region.getDimensionId(), DimensionId.Overworld);
            strictEqual(region.getBlock(BlockPos.create(-88, 199, -88)).getName(), "minecraft:stone");
        } finally {
            area.dispose();
        }

        // Nothing keeps this chunk loaded, and the flags do not allow unloaded chunks.
        const far = BlockPos.create(400000, 0, 400000);
        strictEqual(factory.findArea(far, far, false, false, false), null);
    }),
);
