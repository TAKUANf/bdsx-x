import { ok, strictEqual } from "assert";
import { CommandResultType } from "bdsx/commandresult";
import { fsutil } from "bdsx/fsutil";
import { bedrockServer } from "bdsx/launcher";
import { loadedPlugins } from "bdsx/plugins";
import * as fs from "fs";
import * as path from "path";
import { runServerTest } from "./server-lifecycle.test";

// Checks that plugins/clienttest loads as a plugin and that its checklist works end to end with a simulated
// player. The checks that need a real client stay skipped here; `clienttest start` is for those.

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

function wait(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function testClientTestPlugin(): Promise<void> {
    ok(loadedPlugins.includes("@bdsx/clienttest"), `@bdsx/clienttest is not loaded: ${loadedPlugins.join(", ")}`);
    const file = path.join(fsutil.projectPath, "clienttest-report.json");
    if (fs.existsSync(file)) fs.unlinkSync(file);

    // Nothing is running yet.
    strictEqual(run("clienttest status"), false);
    strictEqual(run("clienttest start"), false, "start without a player succeeded");

    ok(run("clienttest selftest"), "the self-test did not start");
    for (let waited = 0; waited < 100 && !fs.existsSync(file); waited++) await wait(100);
    ok(fs.existsSync(file), "the report was not written");
    await wait(200);

    const report = JSON.parse(fs.readFileSync(file, "utf8"));
    strictEqual(report.plugin, "@bdsx/clienttest");
    strictEqual(report.bdsVersion, "1.26.66.1");
    strictEqual(report.subject.simulated, true);
    const status = (id: string): string => {
        const check = report.checks.find((item: { id: string }) => item.id === id);
        ok(check !== undefined, `the report has no ${id}`);
        return check.status;
    };
    for (const id of ["player-join", "item-use", "inventory-change", "player-left"]) strictEqual(status(id), "pass", id);
    const skipped = ["login-packet", "login-identity", "address", "player-identity", "packet-raw", "packet-send", "chat", "form", "display-title"];
    for (const id of [...skipped, "disconnect-client", "network-disconnected"]) {
        strictEqual(status(id), "skip", id);
    }
    for (const id of ["jump", "block-place", "drop-item"]) strictEqual(status(id), "pending", id);
    strictEqual(report.summary.fail, 0);
    // Nothing that identifies the player is in the file.
    ok(!JSON.stringify(report).includes("clienttest_sim"), "the report names the player");

    ok(run("clienttest status"), "status failed while a session exists");
    ok(run("clienttest stop"), "stop failed");
    strictEqual(run("clienttest status"), false);
    fs.unlinkSync(file);
    console.log("BDSX clienttest plugin passed");
}

if (require.main === module) {
    runServerTest(testClientTestPlugin).catch(err => {
        console.error(err);
        process.exitCode = 1;
    });
}
