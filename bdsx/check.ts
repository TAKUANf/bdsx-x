import "./common";
import "./checkmodules";
import "./asm/checkasm";
import { AllocatedPointer, cgate } from "./core";
import * as bdsVersionJson from "./version-bds.json";
import * as bdsxVersionJson from "./version-bdsx.json";
import * as colors from "colors";
import { InstallInfo } from "./installer/installinfo";
import { Config } from "./config";
import { BdsxExitCode } from "./shellprepare/exitcode";

function checkInstallInfoAndExit(detectedBdsVersion?: string): never {
    function check(versionKey: "bdsxCoreVersion" | "pdbcacheVersion", oversion: string): void {
        const installed = installInfo[versionKey];
        if (installed === "manual" || installed == null) {
            installInfo[versionKey] = oversion;
            modified = true;
        }
    }

    let modified = false;
    const installInfo = new InstallInfo(Config.BDS_PATH);
    installInfo.loadSync();
    if (detectedBdsVersion !== undefined) check("pdbcacheVersion", detectedBdsVersion);
    check("bdsxCoreVersion", cgate.bdsxCoreVersion);
    if (modified) installInfo.saveSync();

    if (installInfo.bdsVersion === "manual" || installInfo.bdsVersion == null) {
        // the installed manual BDS is hard to update.
        // BDSX cannot distinguish between user files and BDS files.
        console.error(`[BDSX] BDSX cannot update the manual installed BDS`);
        console.error(`[BDSX] Please update BDS manually`);
        process.exit(BdsxExitCode.StartupFailed);
    } else {
        console.error(`[BDSX] Please run 'npm i' or ${process.platform === "win32" ? "update.bat" : "update.sh"} to update`);
        process.exit(BdsxExitCode.InstallNpm);
    }
}
function isOutdated(name: string, oversion: string, nversion: string): boolean {
    if (oversion === nversion) return false;
    console.error(colors.red(`[BDSX] ${name} outdated`));
    console.error(colors.red(`[BDSX] Current version: ${oversion}`));
    console.error(colors.red(`[BDSX] Required version: ${nversion}`));
    return true;
}

// check BDSX version
if (isOutdated("BDSX Core", cgate.bdsxCoreVersion, bdsxVersionJson)) checkInstallInfoAndExit();

// check BDS version
import { proc } from "./bds/symbols";
import { makefunc } from "./makefunc";
import { CxxStringWrapper } from "./pointer";
const buildStringConstants = makefunc.js(proc["?_buildStringConstants@Common@@YA?AUStringConstants@1@XZ"], AllocatedPointer, null, AllocatedPointer);
const destroyStringConstants = makefunc.js(proc["??1StringConstants@Common@@QEAA@XZ"], AllocatedPointer, null, AllocatedPointer);
const strConsts = new AllocatedPointer(0x240);
buildStringConstants(strConsts);
const bdsVersion = strConsts.addAs(CxxStringWrapper, 0x80).value;
destroyStringConstants(strConsts);
if (isOutdated("BDS", bdsVersion, bdsVersionJson)) checkInstallInfoAndExit(bdsVersion);
