import * as colors from "colors";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { fsutil } from "../fsutil";
import { spropsUtil } from "../serverproperties";
import * as BDS_VERSION_DEFAULT from "../version-bds.json";
import * as BDSX_CORE_VERSION_DEFAULT from "../version-bdsx.json";
import { generateCache } from "./generatecache";
import { BDSInstaller, InstallItem } from "./installercls";
import { packSymbols } from "./packsymbols";

const BDS_LINK_DEFAULT = "https://www.minecraft.net/bedrockdedicatedserver/bin-win/bedrock-server-%BDS_VERSION%.zip";
const BDSX_CORE_LINK_DEFAULT = "https://github.com/TAKUANf/bdsx-x-core/releases/download/%BDSX_CORE_VERSION%/bdsx-core-%BDSX_CORE_VERSION%.zip";
const PDBCACHE_LINK_DEFAULT = "https://github.com/bdsx/pdbcache/releases/download/%BDS_VERSION%/pdbcache.zip";

const BDS_VERSION = process.env.BDSX_BDS_VERSION || BDS_VERSION_DEFAULT;
const BDSX_CORE_VERSION = process.env.BDSX_CORE_VERSION || BDSX_CORE_VERSION_DEFAULT;
const BDS_LINK = replaceVariable(process.env.BDSX_BDS_LINK || BDS_LINK_DEFAULT);
const BDSX_CORE_LINK = replaceVariable(process.env.BDSX_CORE_LINK || BDSX_CORE_LINK_DEFAULT);
const PDBCACHE_LINK = replaceVariable(process.env.BDSX_PDBCACHE_LINK || PDBCACHE_LINK_DEFAULT);

function replaceVariable(str: string): string {
    return str.replace(/%(.*?)%/g, (match, name: string) => {
        switch (name.toUpperCase()) {
            case "":
                return "%";
            case "BDS_VERSION":
                return BDS_VERSION;
            case "BDSX_CORE_VERSION":
                return BDSX_CORE_VERSION;
            default:
                return match;
        }
    });
}

/**
 * SHA-256 of the core archives released at https://github.com/TAKUANf/bdsx-x-core. The installer does not unpack an
 * archive of a listed version that has another hash. A version that is not listed (set with BDSX_CORE_VERSION) is installed without this check.
 */
const BDSX_CORE_SHA256: Record<string, string | undefined> = {
    "2.0.1": "41f74be497e83ceec49a7a16210242b372677b3b6df4407e07e75832939bc2d5",
};

const VCRUNTIME_COPY = "VCRUNTIME140_1_.dll";

/**
 * The core's VCRUNTIME140_1.dll takes the place of the Visual C++ runtime of that name in the server folder and
 * passes the runtime's own functions on to VCRUNTIME140_1_.dll: the runtime itself under another name. The project
 * has that file in its bedrock_server folder. Where it is missing (a server folder elsewhere, a deleted file), this
 * copies the runtime from the system.
 */
async function ensureVcRuntime(bdsPath: string): Promise<void> {
    const dest = path.join(bdsPath, VCRUNTIME_COPY);
    if (await fsutil.exists(dest)) return;

    let source: string;
    if (process.platform === "win32") {
        const root = process.env.SystemRoot || process.env.windir || "C:\\Windows";
        // a 32-bit node.js reaches the 64-bit system folder as Sysnative
        source = path.join(root, process.arch === "ia32" ? "Sysnative" : "System32", "vcruntime140_1.dll");
    } else {
        const prefix = process.env.WINEPREFIX || path.join(os.homedir(), ".wine");
        source = path.join(prefix, "drive_c", "windows", "system32", "vcruntime140_1.dll");
    }
    try {
        await fs.promises.copyFile(source, dest);
        console.log(`bdsx-core: ${VCRUNTIME_COPY} copied from ${source}`);
    } catch (err) {
        throw new InstallItem.Report(
            `bdsx-core: The Visual C++ runtime was not found at ${source}\n` +
                `Install the Microsoft Visual C++ Redistributable (x64), https://aka.ms/vs/17/release/vc_redist.x64.exe, and run the installation again.\n` +
                `(The server needs a copy of vcruntime140_1.dll named ${VCRUNTIME_COPY} next to bedrock_server.exe.)`,
        );
    }
}

const KEEPS_FILES = new Set([`whitelist.json`, `allowlist.json`, `valid_known_packs.json`, `server.properties`, `permissions.json`]);
const KEEPS_REGEXP = new Set([new RegExp(`config${path.sep}.*`)]);
function filterFiles(files: string[]): string[] {
    return files
        .filter(file => !KEEPS_FILES.has(file))
        .filter(v => {
            for (const reg of KEEPS_REGEXP) {
                if (reg.test(v)) {
                    return false;
                }
            }
            return true;
        });
}

const pdbcache = new InstallItem({
    name: "pdbcache",
    version: BDS_VERSION,
    url: PDBCACHE_LINK,
    targetPath: ".",
    key: "pdbcacheVersion",
    keyFile: "pdbcache.bin",
    async fallback(installer, statusCode) {
        if (statusCode !== 404) return;
        console.error(colors.yellow(`pdbcache-${BDS_VERSION} does not exist on the server`));
        const pdbcachebin = path.join(installer.bdsPath, "pdbcache.bin");
        const bedrockserver = path.join(installer.bdsPath, "bedrock_server.exe");
        let result: "generated" | "reused";
        try {
            result = await generateCache(bedrockserver, pdbcachebin);
        } catch (err) {
            // BDS ships no PDB: the symbols of the supported version come from the manifest of this repository.
            const bundled = path.join(__dirname, "symbols", `${BDS_VERSION}-win-x64.json`);
            if (!fs.existsSync(bundled)) throw new InstallItem.Report(`Failed to generate pdbcache: ${err.message}`);
            try {
                const count = await packSymbols(bundled, bedrockserver, pdbcachebin);
                console.log(`Installed bundled partial pdbcache (${count} names) for BDS ${BDS_VERSION}`);
            } catch (packError) {
                throw new InstallItem.Report(`Failed to generate pdbcache: ${err.message}\nBundled symbol manifest: ${packError.message}`);
            }
            return false;
        }
        if (result === "generated") await installer.gitPublish(this, "pdbcache.bin", installer.bdsPath, "pdbcache.zip");
        else console.log("Reusing local pdbcache with matching executable MD5 and indexed main");
        return false;
    },
});

const bds = new InstallItem({
    name: "BDS",
    version: BDS_VERSION,
    url: BDS_LINK,
    targetPath: ".",
    key: "bdsVersion",
    keyFile: "bedrock_server.exe",
    skipExists: true,
    async confirm(installer) {
        console.log(`This will download and install Bedrock Dedicated Server to '${path.resolve(installer.bdsPath)}'`);
        console.log(`BDS Version: ${BDS_VERSION}`);
        console.log(`Minecraft End User License Agreement: https://account.mojang.com/terms`);
        console.log(`Privacy Policy: https://go.microsoft.com/fwlink/?LinkId=521839`);
        const ok = await installer.yesno("Do you agree to the terms above? (y/n)");
        if (!ok) throw new InstallItem.Report("Canceled");
    },
    async preinstall(installer) {
        if (installer.info.files) {
            const files = filterFiles(installer.info.files);
            // Removes KEEPS because they could have been stored before by bugs.

            await installer.removeInstalled(installer.bdsPath, files);
        }
    },
    async postinstall(installer, writtenFiles) {
        installer.info.files = filterFiles(writtenFiles);
        // `installer.info will` be saved to `bedrock_server/installinfo.json`.
        // Removes KEEPS because they don't need to be remembered.
    },
    merge: [["server.properties", spropsUtil.merge]],
});

const bdsxCore = new InstallItem({
    name: "bdsx-core",
    version: BDSX_CORE_VERSION,
    url: BDSX_CORE_LINK,
    sha256: BDSX_CORE_SHA256[BDSX_CORE_VERSION],
    targetPath: ".",
    key: "bdsxCoreVersion",
    // bdsx_core.dll came with core 2.0.0: the folder of a core 1.x has none and is always updated.
    keyFile: "bdsx_core.dll",
    // The last two are what a core 1.x (ChakraCore) left.
    oldFiles: ["mods", "Chakra.pdb", "ChakraCore.dll", "VCRUNTIME140_1.pdb"],
    async preinstall(installer) {
        // before the download, which is pointless without the runtime
        await ensureVcRuntime(installer.bdsPath);
    },
    async fallback(installer, statusCode) {
        if (statusCode !== 404) return;
        console.error(colors.yellow(`bdsx-core-${BDSX_CORE_VERSION} does not exist on the server`));
        const corePath = path.join(fsutil.projectPath, `../bdsx-core/release/bdsx-core-${BDSX_CORE_VERSION}.zip`);
        if (await fsutil.exists(corePath)) {
            console.error(colors.yellow(`Found it from the local core project: ${corePath}`));
            await installer.gitPublish(this, corePath);
        }
        return false;
    },
});

export async function installBDS(bdsPath: string, opts: BDSInstaller.Options): Promise<boolean> {
    const installer = new BDSInstaller(bdsPath, opts);
    if (opts.skip !== undefined) {
        console.log(`Skipped by ${opts.skip}`);
        return true;
    }
    await installer.info.load();
    try {
        await bds.install(installer);
        await bdsxCore.install(installer);
        await ensureVcRuntime(bdsPath);
        const manifest = process.env.BDSX_SYMBOL_MANIFEST;
        if (manifest) {
            const count = await packSymbols(manifest, path.join(bdsPath, "bedrock_server.exe"), path.join(bdsPath, "pdbcache.bin"));
            installer.info.pdbcacheVersion = BDS_VERSION;
            console.log(`Installed ${count} local symbol names for BDS ${BDS_VERSION}`);
        } else {
            await pdbcache.install(installer);
        }
        await installer.info.save();
        console.log(colors.green(`BDSX: Everything is installed (BDS ${BDS_VERSION}, bdsx-core ${BDSX_CORE_VERSION}).`));
        if (process.env.npm_lifecycle_event !== undefined) {
            // npm goes on for a while after this script without printing anything
            console.log("npm is finishing its own part now. This can take a moment without any output.");
        }
        return true;
    } catch (err) {
        if (err instanceof InstallItem.Report) {
            console.error(err.message);
        } else {
            console.error(err.stack);
        }
        await installer.info.save();
        return false;
    }
}
