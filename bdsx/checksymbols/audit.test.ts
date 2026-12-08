import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { identifyExecutable, validateCacheMain } from "../installer/packsymbols";
import { hashString } from "../util";
import { checkLookups, isCovered, readL2 } from "./cache";
import { collectLookups } from "./source";

async function test(): Promise<void> {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bdsx-checksymbols-"));
    const root = path.join(dir, "bdsx");
    const bds = path.join(root, "bds");
    const events = path.join(root, "event_impl");
    const created = new Set<string>();
    function write(file: string, data: string | Buffer): void {
        created.add(file);
        fs.writeFileSync(file, data);
    }
    try {
        fs.mkdirSync(root);
        fs.mkdirSync(bds);
        fs.mkdirSync(events);
        write(path.join(bds, "symbols.ts"), "export declare const proc: any; export const proc2 = proc;");
        write(path.join(root, "prochacker.ts"), "export declare const procHacker: any;");
        write(path.join(root, "pdbcache.ts"), "export declare const pdbcache: any;");
        const entry = path.join(events, "fixture.ts");
        const imports = [
            'import * as syms from "../bds/symbols";',
            'import { proc2 as alias } from "../bds/symbols";',
            'import { procHacker as native } from "../prochacker";',
            'import { pdbcache } from "../pdbcache";',
        ];
        write(
            entry,
            imports
                .concat([
                    'const prefix = "Fix"; const postfix = "ture"; const name = prefix + postfix;',
                    'native.js(name); syms.proc["L2Only"]; alias.Plain;',
                    "const same = alias; same[name];",
                    'native.patching("description", "Fixture"); native.write("Fixture");',
                    'native.jsv("Table", "Member"); syms.proc.vftable["Table\\\\Member"];',
                    'function unrelated(proc: any) { return proc["unrelated"]; }',
                    'function deferredEvent() { return native.hooking("Event"); }',
                    'const cached = require("../bds/symbols").proc; cached["Fixture"];',
                    'const { proc: binding } = require("../bds/symbols"); binding["Fixture"];',
                    'const moduleAlias = require("../prochacker"); moduleAlias.procHacker.js("Event");',
                    'pdbcache.search("Fixture"); "Optional" in alias;',
                ])
                .join("\n"),
        );
        const exe = path.join(dir, "fixture.exe");
        const bin = path.join(dir, "pdbcache.bin");
        const l2Path = path.join(dir, "pdbcache.l2");
        const image = Buffer.alloc(512);
        image.write("MZ");
        image.writeUInt32LE(64, 60);
        image.writeUInt32LE(0x4550, 64);
        image.writeUInt16LE(0x8664, 68);
        image.writeUInt16LE(0xf0, 84);
        image.writeUInt16LE(0x20b, 88);
        image.writeUInt32LE(4096, 144);
        write(exe, image);
        const identity = await identifyExecutable(exe);
        const md5 = identity.md5.toString("hex").toUpperCase();
        assert.strictEqual(identity.sizeOfImage, 4096);
        const header = Buffer.alloc(45);
        header.writeUInt32LE(1, 0);
        Buffer.from(md5, "hex").copy(header, 4);
        header.writeUInt32LE(1, 20);
        header.writeUInt32LE(1, 24);
        header.writeUInt32LE(hashString("main"), 28);
        header.writeUInt32LE(40, 32);
        header.writeUInt32LE(1, 36);
        header.write("main\0", 40);
        write(bin, header);
        validateCacheMain(bin, md5, identity.sizeOfImage);
        assert.throws(() => validateCacheMain(bin, md5, 1), /outside the executable image/);
        assert.throws(() => validateCacheMain(bin, "0".repeat(32)), /MD5 mismatch/);
        header.writeUInt32LE(2, 20);
        write(bin, header);
        assert.throws(() => validateCacheMain(bin, md5), /indexed main RVA disagree/);
        header.write("none\0", 40);
        write(bin, header);
        assert.throws(() => validateCacheMain(bin, md5), /No indexed main/);
        write(bin, header.subarray(0, 25));
        assert.throws(() => validateCacheMain(bin, md5), /Truncated/);
        write(bin, header.subarray(0, 28));
        assert.throws(() => validateCacheMain(bin, md5), /table size/);
        const entries = "\r\nL2Only|1\r\nv|Table\\Member|0\r\n";
        assert.strictEqual(readL2(l2Path, md5).status, "absent");
        write(l2Path, md5.toLowerCase() + entries);
        const stale = readL2(l2Path, md5);
        assert.strictEqual(stale.status, "mismatched (ignored)");
        assert.strictEqual(stale.symbols.size + stale.vftables.size, 0);
        write(l2Path, md5 + "\nbad|ZZ\n");
        assert.throws(() => readL2(l2Path, md5), /Malformed/);
        write(l2Path, md5 + entries);
        const l2 = readL2(l2Path, md5);
        assert.strictEqual(l2.status, "matched");
        const installed = new Set(["Fixture", "Plain", "Event", "Table", "Member"]);
        const source = collectLookups(root);
        const result = checkLookups(source.lookups, key => installed.has(key), l2);
        assert(isCovered(result));
        assert.strictEqual(source.files, 1);
        assert.strictEqual(result.length, 14);
        assert.strictEqual(result.filter(item => item.outcome === "found").length, 13);
        assert.strictEqual(result.filter(item => item.outcome === "probe absent").length, 1);
        assert.strictEqual(result.filter(item => item.lookup.kind === "vftable").length, 2);
        assert(result.every(item => item.lookup.location.startsWith("bdsx/event_impl/fixture.ts:")));

        write(
            entry,
            imports
                .concat([
                    "function required(keys: string[]) { for (const key of keys) { alias[key]; } }",
                    'required(["MissingRequired"]);',
                    "function optional(keys: string[]) { for (const key of keys) { if (!(key in alias)) continue; alias[key]; } }",
                    'optional(["AbsentCandidate"]);',
                    "function otherTable(keys: string[]) { for (const key of keys) { if (!(key in alias.vftable)) continue; alias[key]; } }",
                    'otherTable(["DifferentTable"]);',
                ])
                .join("\n"),
        );
        const arrays = checkLookups(collectLookups(root).lookups, () => false, l2);
        assert.deepStrictEqual(
            arrays.filter(item => item.lookup.key === "MissingRequired").map(item => item.outcome),
            ["missing"],
        );
        assert.deepStrictEqual(
            arrays.filter(item => item.lookup.key === "AbsentCandidate").map(item => item.outcome),
            ["probe absent"],
        );
        assert(arrays.some(item => item.lookup.key === "DifferentTable" && item.outcome === "missing"));
        assert(!isCovered(arrays));

        write(
            entry,
            imports
                .concat([
                    "declare const unknown: string;",
                    'native.js("Missing"); native.js(unknown); native.future("unknown API");',
                    'native.jsv("Table", "Member"); native.jsv("Table", "MissingMember");',
                    'pdbcache.search("L2Only"); syms.proc["L2Only"];',
                    "const detached = native.js; syms.proc[unknown];",
                    "class Getter { bind(name: string) { return native.js(name); } }",
                    'new Getter().bind("Forwarded");',
                    "function probes(keys: string[]) { for (const key of keys) { if (key in alias) return; } }",
                    'const hints = ["First", "Second"]; probes(hints);',
                    "function mutableProbe(keys: string[]) { for (const key of keys) { if (key in alias) return; } }",
                    'const mutable = ["Third"]; mutable.push(unknown); mutableProbe(mutable);',
                    'function unrelated() { return { bind(name: string) {} }; } unrelated().bind("OtherAPI");',
                ])
                .join("\n"),
        );
        const negative = collectLookups(root).lookups;
        const absent = checkLookups(negative, key => installed.has(key), stale);
        assert(!isCovered(absent));
        assert.strictEqual(absent.filter(item => item.outcome === "computed/unsupported").length, 6);
        assert.strictEqual(absent.filter(item => item.outcome === "expanded").length, 1);
        assert.strictEqual(absent.filter(item => item.outcome === "vftable unverified").length, 1);
        assert.deepStrictEqual(absent.find(item => item.lookup.key === "Table\\MissingMember")?.missing, ["MissingMember"]);
        assert.strictEqual(absent.filter(item => item.outcome === "missing").length, 5);
        assert.strictEqual(absent.find(item => item.lookup.key === "Forwarded")?.outcome, "missing");
        assert.strictEqual(absent.filter(item => item.outcome === "probe absent").length, 3);
        assert(!absent.some(item => item.lookup.key === "OtherAPI"));
        const effective = checkLookups(negative, key => installed.has(key), l2);
        assert.strictEqual(effective.find(item => item.lookup.key === "L2Only" && item.lookup.kind === "pdbcache")?.outcome, "missing");
        assert.strictEqual(effective.find(item => item.lookup.key === "L2Only" && item.lookup.kind === "proc")?.outcome, "found");
    } finally {
        for (const file of created) fs.unlinkSync(file);
        for (const subdir of [events, bds, root, dir]) fs.rmdirSync(subdir);
    }
}

test().then(
    () => console.log("Symbol audit fixtures passed."),
    err => {
        console.error(err);
        process.exitCode = 1;
    },
);
