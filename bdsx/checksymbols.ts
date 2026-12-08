import * as path from "path";
import { checkLookups, isCovered, loadInstalledCache, Outcome } from "./checksymbols/cache";
import { collectLookups } from "./checksymbols/source";

async function main(args: string[]): Promise<number> {
    if (args.includes("--help")) {
        console.log("Usage: npm run checksymbols -- [--all]");
        console.log(
            "Checks static proc, proc2, procHacker and pdbcache.search lookups in bdsx/*.ts and its bds, event_impl, asm, externs, serverform, storage and util trees.",
        );
        console.log("Skips lookup API implementations and declarations. Checks literal strings, const aliases, concatenation, and direct wrapper arguments.");
        console.log(
            "Expands the built-in command parser, rule, counter and type-ID registrations and fixed enum candidate arrays from their TypeScript definitions.",
        );
        console.log(
            "Reports references in conditional and deferred code as well as at startup. Plugins, generated JS and native runtime behavior are outside this audit.",
        );
        console.log("Computed names, unsupported uses and vftable pairs without membership evidence are reported for review. Presence probes can be absent.");
        console.log("Use --all for every diagnostic. Exit codes: 0 covered, 1 missing/unverified, 2 invalid input or cache.");
        return 0;
    }
    if (args.some(arg => arg !== "--all")) throw Error("Unknown argument. Use --help for usage.");
    const cache = await loadInstalledCache();
    const { files, lookups, commandRegistrations } = collectLookups(path.resolve(__dirname));
    if (lookups.length === 0) throw Error("No runtime name lookups found in the selected sources.");
    const findings = checkLookups(lookups, cache.search, cache.l2);
    console.log(
        "Executable MD5 " +
            cache.md5 +
            " matches L1. L2 " +
            cache.l2.status +
            " (" +
            cache.l2.symbols.size +
            " names, " +
            cache.l2.vftables.size +
            " vftable pairs).",
    );
    const instances = lookups.filter(lookup => lookup.expansion);
    console.log("Audited " + (lookups.length - instances.length) + " source lookup sites across " + files + " runtime source files, including deferred events.");
    const families = new Map<string, number>();
    for (const item of instances) families.set(item.expansion!, (families.get(item.expansion!) || 0) + 1);
    console.log("Built-in command registration calls: " + commandRegistrations + ".");
    console.log("Additional source-derived instances: " + instances.length + " (" + [...families].map(([family, count]) => family + " " + count).join(", ") + ").");
    console.log("Distinct static queries: " + new Set(lookups.filter(lookup => lookup.key !== undefined).map(lookup => lookup.kind + "|" + lookup.key)).size + ".");

    const groups: Outcome[] = ["found", "missing", "probe absent", "expanded", "vftable unverified", "computed/unsupported"];
    for (const outcome of groups) {
        const matches = findings.filter(item => item.outcome === outcome);
        console.log(outcome + ": " + matches.length);
        if (outcome === "found" || outcome === "expanded") continue;
        const visible = args.includes("--all") ? matches : matches.slice(0, 8);
        for (const { lookup, missing } of visible) {
            console.log(
                "  " +
                    lookup.location +
                    "  " +
                    (lookup.expansion ? "[" + lookup.expansion + "] " : "") +
                    (lookup.key ?? lookup.expression) +
                    (missing ? " (missing " + missing.join(", ") + ")" : ""),
            );
        }
        if (visible.length < matches.length) console.log("  ... " + (matches.length - visible.length) + " more (--all)");
    }
    return isCovered(findings) ? 0 : 1;
}

// The npm script loads this entry with checkgate after its stale-JavaScript check.
main(process.argv.slice(2)).then(
    code => {
        process.exitCode = code;
    },
    err => {
        console.error("checksymbols: " + (err instanceof Error ? err.message : err));
        process.exitCode = 2;
    },
);
