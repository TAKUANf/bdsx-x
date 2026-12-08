// launcher.ts is the launcher for BDS
// These scripts are run before launching BDS
// So there is no 'server' variable yet
// launcher.ts will import ./index.ts after launching BDS.

import { BdsxExitCode } from "bdsx/shellprepare/exitcode";
import { remapAndPrintError } from "bdsx/source-map-support";

let serverOpened = false;
(async () => {
    await import("bdsx/init");
    const { events } = await import("bdsx/event");
    const { bedrockServer } = await import("bdsx/launcher");

    console.log(
        "  _____      _____ \n".green +
        "  \\    \\    /    / \n".green +
        "   \\".green + "___ ".white + "\\".green + "__".white + "/".green + " ___".white + "/  \n".green +
        "   | _ )   \\/ __|  \n".white +
        "   | _ \\ |) \\__ \\  \n".white +
        "   |___/___/|___/  \n".white +
        "   /    /  \\    \\  \n".green +
        "  /____/    \\____\\ \n".green
    );

    events.serverClose.on(() => {
        console.log("[BDSX] bedrockServer closed");
        setTimeout(() => {
            console.log("[BDSX] node.js is processing...");
        }, 3000).unref();
    });

    // launch BDS
    console.log("[BDSX] bedrockServer is launching...");
    await bedrockServer.launch();
    serverOpened = true;

    // run index
    try {
        require("./index");
    } catch (err) {
        bedrockServer.stop();
        throw err;
    }
})().catch(err => {
    process.exitCode = serverOpened ? 1 : BdsxExitCode.StartupFailed;
    remapAndPrintError(err);
});
