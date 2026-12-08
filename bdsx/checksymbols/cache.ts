import * as fs from "fs";
import * as path from "path";
import { Config } from "../config";
import { identifyExecutable, validateCacheMain } from "../installer/packsymbols";
import { TextParser } from "../textparser";
import type { Lookup } from "./source";

interface L2 {
    status: "absent" | "mismatched (ignored)" | "matched";
    symbols: Set<string>;
    vftables: Set<string>;
}

export function readL2(filename: string, md5: string): L2 {
    const result: L2 = { status: "absent", symbols: new Set(), vftables: new Set() };
    let content: string;
    try {
        content = fs.readFileSync(filename, "utf8");
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return result;
        throw err;
    }
    const reader = new TextParser(content);
    if (reader.readLine() !== md5) {
        result.status = "mismatched (ignored)";
        return result;
    }
    result.status = "matched";
    let line: string | null;
    for (let n = 2; (line = reader.readLine()) !== null; n++) {
        const parts = line.split("|");
        const virtual = parts[0] === "v";
        const key = parts[virtual ? 1 : 0];
        const value = parts[virtual ? 2 : 1];
        if (parts.length !== (virtual ? 3 : 2) || !key || !/^[0-9a-f]{1,8}$/i.test(value)) {
            throw Error("Malformed L2 entry: " + filename + ":" + n);
        }
        (virtual ? result.vftables : result.symbols).add(key);
    }
    return result;
}

export type Outcome = "found" | "missing" | "probe absent" | "expanded" | "vftable unverified" | "computed/unsupported";
export interface Finding {
    lookup: Lookup;
    outcome: Outcome;
    missing?: string[];
}

export function isCovered(findings: Finding[]): boolean {
    return findings.every(item => item.outcome === "found" || item.outcome === "probe absent" || item.outcome === "expanded");
}

export function checkLookups(lookups: Lookup[], searchL1: (name: string) => boolean, l2: L2): Finding[] {
    const l1 = new Map<string, boolean>();
    function inL1(name: string): boolean {
        if (!l1.has(name)) l1.set(name, searchL1(name));
        return l1.get(name)!;
    }
    function inProc(name: string): boolean {
        return l2.symbols.has(name) || inL1(name);
    }
    return lookups.map(lookup => {
        const key = lookup.key;
        if (lookup.closed) return { lookup, outcome: "expanded" };
        if (key === undefined) return { lookup, outcome: "computed/unsupported" };
        const absent = lookup.probe ? "probe absent" : "missing";
        if (lookup.kind !== "vftable") {
            const found = lookup.kind === "pdbcache" ? inL1(key) : inProc(key);
            return { lookup, outcome: found ? "found" : absent };
        }
        if (l2.vftables.has(key)) return { lookup, outcome: "found" };
        const parts = key.split("\\", 2);
        if (parts.length !== 2 || parts.some(part => !part)) return { lookup, outcome: "computed/unsupported" };
        const missing = parts.filter(part => !inProc(part));
        if (missing.length !== 0) return { lookup, outcome: absent, missing };
        // With both names present, the runtime still has to find the member in this vftable.
        return { lookup, outcome: "vftable unverified" };
    });
}

export async function loadInstalledCache(): Promise<{ md5: string; l2: L2; search: (key: string) => boolean }> {
    const serverDir = Config.BDS_PATH;
    const executable = await identifyExecutable(path.join(serverDir, "bedrock_server.exe"));
    const md5 = executable.md5.toString("hex").toUpperCase();
    validateCacheMain(path.join(serverDir, "pdbcache.bin"), md5, executable.sizeOfImage);
    const l2 = readL2(path.join(serverDir, "pdbcache.l2"), md5);
    // Import only after identity and table bounds pass. This module opens Config.BDS_PATH's L1.
    const { pdbcache } = await import("../pdbcache");
    return { md5, l2, search: key => pdbcache.search(key) !== -1 };
}
