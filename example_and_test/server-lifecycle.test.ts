import "bdsx/init";
import { deepStrictEqual, strictEqual } from "assert";
import { command } from "bdsx/command";
import { events } from "bdsx/event";
import { bedrockServer } from "bdsx/launcher";
import { bool_t, int32_t } from "bdsx/nativetype";
import version = require("bdsx/version-bds.json");

// Embedded integration tests exercise the normal launcher and stop the server on failure.
export async function runServerTest(test: () => void | Promise<void>): Promise<void> {
    events.serverClose.on(() => console.log("BDSX lifecycle closed"));
    await bedrockServer.launch();
    try {
        await test();
    } finally {
        bedrockServer.stop();
    }
}

async function testServerLifecycle(): Promise<void> {
    const gameVersion = bedrockServer.serverInstance.getGameVersion();
    strictEqual(gameVersion.fullVersionString, version);
    strictEqual(gameVersion.validVersion, true);
    strictEqual(gameVersion.anyVersion, false);
    strictEqual(bedrockServer.serverInstance.getNetworkProtocolVersion(), 2259);
    console.log("BDSX lifecycle opened");

    let timeout: NodeJS.Timeout | undefined;
    try {
        const choice = command.enum("BdsxMigrationChoice", "First", "Second");
        const args = await new Promise<[number, boolean, string]>((resolve, reject) => {
            command.register("bdsxmigrationcheck", "BDSX argument check").overload(({ count, enabled, selection }) => resolve([count, enabled, selection]), {
                count: int32_t,
                enabled: bool_t,
                selection: choice,
            });
            timeout = setTimeout(() => reject(Error("Timed out waiting for the command callback")), 5000);
            bedrockServer.executeCommandOnConsole("bdsxmigrationcheck 17 true second");
        });
        deepStrictEqual(args, [17, true, "Second"]);
        console.log("BDSX command arguments passed");
    } finally {
        if (timeout !== undefined) clearTimeout(timeout);
    }
}

if (require.main === module) {
    runServerTest(testServerLifecycle).catch(err => {
        console.error(err);
        process.exitCode = 1;
    });
}
