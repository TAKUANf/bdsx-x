import "bdsx/init";
import { CommandResultType } from "bdsx/commandresult";
import { bedrockServer } from "bdsx/launcher";
import { sections, waitTicks } from "./native-symbols/harness";
import "./native-symbols/actor";
import "./native-symbols/actormisc";
import "./native-symbols/actorvirtual";
import "./native-symbols/blockhits";
import "./native-symbols/packets";
import "./native-symbols/mixed";
import "./native-symbols/hooks";
import "./native-symbols/login";
import "./native-symbols/itemcomp";
import "./native-symbols/leftover";
import "./native-symbols/level";
import "./native-symbols/scoreboard";
import "./native-symbols/world";
import "./native-symbols/misc";
import "./native-symbols/playervirtual";
import "./native-symbols/player";
import "./native-symbols/simplayer";
import "./native-symbols/item";
import "./native-symbols/structure";
import "./native-symbols/command";
import "./native-symbols/block";
import { runServerTest } from "./server-lifecycle.test";

// Chunks beside a ticking area that was removed earlier in the same server session can stay
// unloaded when a later area asks for them: on BDS 1.26.66.1, after areas around the world
// origin were added and removed, an area at 48 48 never loaded. The sections put their small
// areas all over this square, so the runner keeps the whole square loaded while they run.
// Each area is 10 by 10 chunks, the most one ticking area may cover.
const SHARED_AREAS: [number, number, number, number][] = [
    [-160, -160, -1, -1],
    [0, -160, 159, -1],
    [-160, 0, -1, 159],
    [0, 0, 159, 159],
];

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

async function loadSharedAreas(): Promise<void> {
    // A run that crashed leaves its areas in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    let removed = false;
    SHARED_AREAS.forEach((_area, index) => {
        if (run(`tickingarea remove bdsxshared${index}`)) removed = true;
    });
    if (removed) await waitTicks(2);
    SHARED_AREAS.forEach(([x1, z1, x2, z2], index) => {
        if (!run(`tickingarea add ${x1} 0 ${z1} ${x2} 0 ${z2} bdsxshared${index}`)) throw Error(`shared test area ${index} was not created`);
    });
    const loaded = ([x1, z1, x2, z2]: [number, number, number, number]): boolean =>
        [x1, x2, (x1 + x2) >> 1].every(x => [z1, z2, (z1 + z2) >> 1].every(z => run(`testforblock ${x} 319 ${z} air`)));
    for (let waited = 0; waited < 1200; waited += 10) {
        await waitTicks(10);
        if (SHARED_AREAS.every(loaded)) return;
    }
    throw Error("the shared test areas never loaded");
}

// Set BDSX_SYMBOL_SECTIONS to a semicolon-separated list of section names to run a subset.
async function testNativeSymbols(): Promise<void> {
    const only = process.env.BDSX_SYMBOL_SECTIONS ? process.env.BDSX_SYMBOL_SECTIONS.split(";") : undefined;
    const unknown = only !== undefined ? only.filter(name => !sections.some(([known]) => known === name)) : [];
    if (unknown.length !== 0) throw Error(`Unknown sections: ${unknown.join(", ")}`);
    const failed: string[] = [];
    try {
        // Inside the try: an area that was created is removed even when a later one fails or never loads.
        await loadSharedAreas();
        for (const [name, test] of sections) {
            if (only !== undefined && !only.includes(name)) continue;
            try {
                await test();
                console.log(`BDSX symbols: ${name} passed`);
            } catch (err) {
                failed.push(name);
                console.error(`BDSX symbols: ${name} FAILED`);
                console.error(err);
            }
        }
    } finally {
        SHARED_AREAS.forEach((_area, index) => run(`tickingarea remove bdsxshared${index}`));
    }
    if (failed.length !== 0) throw Error(`Failed sections: ${failed.join(", ")}`);
    console.log("BDSX symbols: all sections passed");
}

if (require.main === module) {
    runServerTest(testNativeSymbols).catch(err => {
        console.error(err);
        process.exitCode = 1;
    });
}
