import * as assert from "assert";
import { spawnSync } from "child_process";
import { EventEmitter } from "events";
import { https } from "follow-redirects";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as BDS_VERSION from "../version-bds.json";
import { generateCache } from "./generatecache";
import { installBDS } from "./installerapi";
import { BDSInstaller } from "./installercls";
import { identifyExecutable, validateCacheMain } from "./packsymbols";

async function testBundledFallback(dir: string, exe: string, target: string, md5: string, sizeOfImage: number): Promise<void> {
    const info = path.join(dir, "installinfo.json");
    const resetVersion = (): void => fs.writeFileSync(info, JSON.stringify({ bdsVersion: "manual", bdsxCoreVersion: "manual", pdbcacheVersion: "old" }));
    fs.copyFileSync(exe, path.join(dir, "bedrock_server.exe"));
    fs.writeFileSync(path.join(dir, "VCRUNTIME140_1.dll"), "");
    // The installer takes a folder without bdsx_core.dll for one that has no core and would download it.
    fs.writeFileSync(path.join(dir, "bdsx_core.dll"), "");
    const originalGet = https.get;
    const originalPublish = BDSInstaller.prototype.gitPublish;
    const originalManifest = process.env.BDSX_SYMBOL_MANIFEST;
    try {
        delete process.env.BDSX_SYMBOL_MANIFEST;
        let downloads = 0;
        https.get = ((url: string, cb: (response: unknown) => void) => {
            assert.ok(url.endsWith("/pdbcache.zip"));
            downloads++;
            cb({ statusCode: 404, headers: { "content-length": "1" } });
            return new EventEmitter();
        }) as typeof https.get;
        BDSInstaller.prototype.gitPublish = async () => {
            throw Error("Partial and reused caches must never be published");
        };
        const existing = fs.readFileSync(target);
        resetVersion();
        assert.strictEqual(await installBDS(dir, {}), true);
        assert.deepStrictEqual(fs.readFileSync(target), existing);
        fs.unlinkSync(target);
        resetVersion();
        assert.strictEqual(await installBDS(dir, {}), true);
        validateCacheMain(target, md5, sizeOfImage);
        const packed = fs.readFileSync(target);
        assert.ok(packed.includes(Buffer.from("??_7HelpCommand@@6B@\0")));
        assert.strictEqual(downloads, 2);
        assert.strictEqual(JSON.parse(fs.readFileSync(info, "utf8")).pdbcacheVersion, BDS_VERSION);
    } finally {
        https.get = originalGet;
        BDSInstaller.prototype.gitPublish = originalPublish;
        if (originalManifest === undefined) delete process.env.BDSX_SYMBOL_MANIFEST;
        else process.env.BDSX_SYMBOL_MANIFEST = originalManifest;
    }
}

async function test(): Promise<void> {
    const installed = path.resolve(process.argv[2] || "bedrock_server");
    const exe = path.join(installed, "bedrock_server.exe");
    const generator = path.join(installed, "pdbcachegen.exe");
    const original = path.join(installed, "pdbcache.bin");
    const identity = await identifyExecutable(exe);
    const md5 = identity.md5.toString("hex");
    validateCacheMain(original, md5, identity.sizeOfImage);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bdsx-native-cache-test-"));
    const previousDir = process.cwd();
    const target = path.join(dir, "pdbcache.bin");
    const reference = path.join(dir, "reference.bin");
    try {
        process.chdir(dir);
        const raw = spawnSync(generator, [exe, reference], { cwd: dir, windowsHide: true });
        if (raw.error) throw raw.error;
        let validOutput = false;
        if (raw.status === 0) {
            try {
                validateCacheMain(reference, md5, identity.sizeOfImage);
                validOutput = true;
            } catch (err) {
                console.log(`Native generator exited 0. Reference validation reported ${err.message}`);
            }
        }

        const sentinel = Buffer.from("Existing destination that must survive a failed generation");
        fs.writeFileSync(target, sentinel);
        if (validOutput) {
            assert.strictEqual(await generateCache(exe, target), "generated");
            validateCacheMain(target, md5, identity.sizeOfImage);
        } else {
            await assert.rejects(generateCache(exe, target));
            assert.deepStrictEqual(fs.readFileSync(target), sentinel);
        }
        assert.strictEqual(
            fs.readdirSync(dir).some(name => name.endsWith(".tmp")),
            false,
        );

        fs.copyFileSync(original, target);
        const good = fs.readFileSync(target);
        const modified = fs.statSync(target).mtimeMs;
        assert.strictEqual(await generateCache(exe, target), "reused");
        assert.deepStrictEqual(fs.readFileSync(target), good);
        assert.strictEqual(fs.statSync(target).mtimeMs, modified);

        const input = path.join(dir, "test-input.exe");
        fs.writeFileSync(input, sentinel);
        await assert.rejects(generateCache(input, input), /must differ/);
        assert.deepStrictEqual(fs.readFileSync(input), sentinel);
        if (identity.sha256 === require(`./symbols/${BDS_VERSION}-win-x64.json`).executableSha256) {
            await testBundledFallback(dir, exe, target, md5, identity.sizeOfImage);
        }
    } finally {
        process.chdir(previousDir);
        for (const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, name));
        fs.rmdirSync(dir);
    }
}

test().then(
    () => console.log("Native cache generation and reuse fixtures passed."),
    err => {
        console.error(err);
        process.exitCode = 1;
    },
);
