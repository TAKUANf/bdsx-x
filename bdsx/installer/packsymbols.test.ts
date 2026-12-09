import * as assert from "assert";
import { createHash } from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { generateCache } from "./generatecache";
import { installBDS } from "./installerapi";
import { packSymbols, validateCacheMain } from "./packsymbols";

function makeExecutable(): Buffer {
    const data = Buffer.alloc(0x400);
    const pe = 0x80;
    data.write("MZ");
    data.writeUInt32LE(pe, 0x3c);
    data.write("PE\0\0", pe);
    data.writeUInt16LE(0x8664, pe + 4);
    data.writeUInt16LE(1, pe + 6);
    data.writeUInt16LE(0xf0, pe + 20);
    const optional = pe + 24;
    data.writeUInt16LE(0x20b, optional);
    data.writeUInt32LE(0x1000, optional + 32);
    data.writeUInt32LE(0x200, optional + 36);
    data.writeUInt32LE(0x2000, optional + 56);
    data.writeUInt32LE(0x200, optional + 60);
    const section = optional + 0xf0;
    data.write(".text", section);
    data.writeUInt32LE(0x200, section + 8);
    data.writeUInt32LE(0x1000, section + 12);
    data.writeUInt32LE(0x200, section + 16);
    data.writeUInt32LE(0x200, section + 20);
    return data;
}

async function test(): Promise<void> {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bdsx-packsymbols-test-"));
    const manifest = path.join(dir, "manifest.json");
    const exe = path.join(dir, "fixture.exe");
    const output = path.join(dir, "fixture.bin");
    const blocked = path.join(dir, "directory-output");
    const marker = path.join(blocked, "marker");
    const pe = makeExecutable();
    const sha256 = createHash("sha256").update(pe).digest("hex");
    // Both distinct names have the full 32-bit hash 15587. Its home bucket is 5 in a six-bucket table.
    const symbols = [
        { name: "áw", rva: 0x1002 },
        { name: "main", rva: 0x1000 },
        { name: "ax", rva: 0x1001 },
    ];
    const writeManifest = (entries = symbols, digest = sha256): void => {
        fs.writeFileSync(manifest, JSON.stringify({ executableSha256: digest, symbols: entries }));
    };
    try {
        fs.writeFileSync(exe, pe);
        fs.writeFileSync(output, "previous output");
        writeManifest();
        assert.strictEqual(await packSymbols(manifest, exe, output), 3);
        const packed = fs.readFileSync(output);
        assert.strictEqual(packed.readUInt32LE(0), 1);
        assert.deepStrictEqual(packed.slice(4, 20), createHash("md5").update(pe).digest());
        assert.strictEqual(packed.readUInt32LE(20), 0x1000);
        assert.strictEqual(packed.readUInt32LE(24), 6);
        const entry = (slot: number): [number, string, number] => {
            const offset = 28 + slot * 12;
            const name = packed.readUInt32LE(offset + 4);
            assert(name >= 28 + 6 * 12 && name < packed.length);
            const end = packed.indexOf(0, name);
            assert(end > name);
            return [packed.readUInt32LE(offset), packed.toString("utf8", name, end), packed.readUInt32LE(offset + 8)];
        };
        assert.deepStrictEqual(entry(5), [15587, "ax", 0x1001]);
        assert.deepStrictEqual(entry(0), [15587, "áw", 0x1002]);
        assert.deepStrictEqual(entry(3), [238743921, "main", 0x1000]);
        const invalidMain = Buffer.from(packed);
        invalidMain.writeUInt32LE(0x2000, 20);
        invalidMain.writeUInt32LE(0x2000, 28 + 3 * 12 + 8);
        const invalidCache = path.join(dir, "out-of-image.bin");
        fs.writeFileSync(invalidCache, invalidMain);
        assert.throws(() => validateCacheMain(invalidCache, createHash("md5").update(pe).digest("hex"), 0x2000), /outside/i);
        // With no generator installed beside this synthetic PE, an invalid cache cannot be reused or replaced.
        await assert.rejects(generateCache(exe, invalidCache), (err: NodeJS.ErrnoException) => err.code === "ENOENT");
        assert.deepStrictEqual(fs.readFileSync(invalidCache), invalidMain);
        fs.unlinkSync(invalidCache);
        writeManifest(symbols.slice().reverse());
        await packSymbols(manifest, exe, output);
        assert.deepStrictEqual(fs.readFileSync(output), packed);

        const rejectAndPreserve = async (reason: RegExp): Promise<void> => {
            await assert.rejects(packSymbols(manifest, exe, output), reason);
            assert.deepStrictEqual(fs.readFileSync(output), packed);
        };
        writeManifest([...symbols, { name: "ax", rva: 0x1003 }]);
        await rejectAndPreserve(/duplicate/i);
        for (const rva of [-1, 0, 0.5, 0x2000, 0x100000000]) {
            writeManifest([...symbols, { name: "invalid", rva }]);
            await rejectAndPreserve(/outside/i);
        }
        writeManifest(symbols, "0".repeat(64));
        await rejectAndPreserve(/SHA-256/i);
        writeManifest(symbols.filter(s => s.name !== "main"));
        await rejectAndPreserve(/main/i);

        writeManifest();
        fs.mkdirSync(blocked);
        fs.writeFileSync(marker, "preserve me");
        await assert.rejects(packSymbols(manifest, exe, blocked));
        assert.strictEqual(fs.readFileSync(marker, "utf8"), "preserve me");
        assert.deepStrictEqual(fs.readFileSync(output), packed);
        assert.deepStrictEqual(fs.readdirSync(dir).sort(), ["directory-output", "fixture.bin", "fixture.exe", "manifest.json"]);

        // An explicitly selected manifest must also work offline when the installer already considers all items current.
        const info = path.join(dir, "installinfo.json");
        const server = path.join(dir, "bedrock_server.exe");
        const installed = path.join(dir, "pdbcache.bin");
        const l2 = path.join(dir, "pdbcache.l2");
        fs.copyFileSync(exe, server);
        fs.writeFileSync(path.join(dir, "VCRUNTIME140_1.dll"), "");
        // The installer takes a folder without bdsx_core.dll for one that has no core and would download it.
        fs.writeFileSync(path.join(dir, "bdsx_core.dll"), "");
        fs.writeFileSync(info, JSON.stringify({ bdsVersion: "manual", bdsxCoreVersion: "manual", pdbcacheVersion: "manual" }));
        fs.writeFileSync(installed, "old cache");
        fs.writeFileSync(l2, "old derived addresses");
        const oldManifest = process.env.BDSX_SYMBOL_MANIFEST;
        try {
            process.env.BDSX_SYMBOL_MANIFEST = manifest;
            assert.strictEqual(await installBDS(dir, {}), true);
            assert.deepStrictEqual(fs.readFileSync(installed), packed);
            assert.strictEqual(fs.existsSync(l2), false);
            fs.writeFileSync(l2, "current derived addresses");
            assert.strictEqual(await installBDS(dir, {}), true);
            assert.strictEqual(fs.readFileSync(l2, "utf8"), "current derived addresses");
            writeManifest(symbols, "0".repeat(64));
            assert.strictEqual(await installBDS(dir, {}), false);
            assert.deepStrictEqual(fs.readFileSync(installed), packed);
            assert.strictEqual(fs.readFileSync(l2, "utf8"), "current derived addresses");
        } finally {
            if (oldManifest === undefined) delete process.env.BDSX_SYMBOL_MANIFEST;
            else process.env.BDSX_SYMBOL_MANIFEST = oldManifest;
        }
    } finally {
        if (fs.existsSync(marker)) fs.unlinkSync(marker);
        if (fs.existsSync(blocked)) fs.rmdirSync(blocked);
        for (const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, name));
        fs.rmdirSync(dir);
    }
}

test().then(
    () => console.log("Symbol packer fixtures passed."),
    err => {
        console.error(err);
        process.exitCode = 1;
    },
);
