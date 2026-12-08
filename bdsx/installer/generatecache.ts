import { spawnSync } from "child_process";
import { randomBytes } from "crypto";
import * as fs from "fs";
import * as path from "path";
import { identifyExecutable, validateCacheMain } from "./packsymbols";

function canReuse(filename: string, md5: string, sizeOfImage: number): boolean {
    try {
        validateCacheMain(filename, md5, sizeOfImage);
        return true;
    } catch (err) {
        if (err.code !== undefined && err.code !== "ENOENT") throw err;
        return false;
    }
}

export async function generateCache(executablePath: string, outputPath: string): Promise<"generated" | "reused"> {
    const executable = path.resolve(executablePath);
    const output = path.resolve(outputPath);
    const generator = path.join(path.dirname(executable), "pdbcachegen.exe");
    const canonical = (name: string): string => (fs.existsSync(name) ? fs.realpathSync(name) : name);
    const destination = canonical(output);
    if ([executable, generator].some(input => path.relative(canonical(input), destination) === "")) {
        throw Error("Cache output must differ from both executable paths");
    }

    const identity = await identifyExecutable(executable);
    const md5 = identity.md5.toString("hex");
    if (canReuse(output, md5, identity.sizeOfImage)) return "reused";

    // The native generator expects its output to be absent. A pre-created empty file makes it abort.
    const temporary = output + "." + randomBytes(16).toString("hex") + ".tmp";
    if (fs.existsSync(temporary)) throw Error("Temporary cache path already exists: " + temporary);
    try {
        const result = spawnSync(generator, [executable, temporary], { stdio: "inherit", windowsHide: true });
        if (result.error) throw result.error;
        if (result.status !== 0) throw Error(`pdbcachegen.exe failed (${result.signal || result.status})`);
        validateCacheMain(temporary, md5, identity.sizeOfImage);
        if ((await identifyExecutable(executable)).sha256 !== identity.sha256) throw Error("Executable changed during cache generation");
        if (canReuse(output, md5, identity.sizeOfImage)) return "reused";
        fs.renameSync(temporary, output);
        return "generated";
    } finally {
        try {
            fs.unlinkSync(temporary);
        } catch (err) {
            if (err.code !== "ENOENT") console.error(`Could not remove temporary cache ${temporary}: ${err.message}`);
        }
    }
}

if (require.main === module) {
    const args = process.argv.slice(2);
    if (args.length !== 0 && args.length !== 2) {
        console.error("Usage: npm run pdbcachegen -- [<bedrock_server.exe> <output.bin>]");
        process.exitCode = 1;
    } else {
        const [exe = "bedrock_server/bedrock_server.exe", output = "bedrock_server/pdbcache.bin"] = args;
        generateCache(exe, output).then(
            result => console.log(`${result === "reused" ? "Reused" : "Generated"} ${output} with matching executable MD5 and indexed main`),
            err => {
                console.error(err.message);
                process.exitCode = 1;
            },
        );
    }
}
