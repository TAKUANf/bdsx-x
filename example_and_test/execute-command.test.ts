import "bdsx/init";
import { deepStrictEqual, ok, strictEqual, throws } from "assert";
import { CommandContext, CommandPermissionLevel, CommandVersion } from "bdsx/bds/command";
import { ServerCommandOrigin } from "bdsx/bds/commandorigin";
import { CommandResult, CommandResultType } from "bdsx/commandresult";
import { decay } from "bdsx/decay";
import { events } from "bdsx/event";
import { bedrockServer } from "bdsx/launcher";
import { CxxStringWrapper } from "bdsx/pointer";
import { CxxSharedPtr } from "bdsx/sharedpointer";
import { runServerTest } from "./server-lifecycle.test";

function checkList(result: CommandResult<CommandResult.List>): void {
    strictEqual(result.isSuccess(), true);
    const data = result.data;
    strictEqual(data.statusCode, result.getFullCode());
    ok(Number.isInteger(data.currentPlayerCount) && data.currentPlayerCount >= 0);
    ok(Number.isInteger(data.maxPlayerCount) && data.maxPlayerCount >= data.currentPlayerCount);
    strictEqual(typeof data.players, "string");
    ok(data.statusMessage.includes(`${data.currentPlayerCount}/${data.maxPlayerCount}`), data.statusMessage);
}

function listWithListener(): CommandResult<CommandResult.List>;
function listWithListener(cancelCode: number): CommandResult<CommandResult.Any>;
function listWithListener(cancelCode?: number): CommandResult<CommandResult.Any> {
    const contexts: CommandContext[] = [];
    const input = cancelCode === undefined ? "list" : "say this command was canceled by its listener";
    let observed: unknown;
    const listener = (command: string, originName: string, ctx: CommandContext): number | undefined => {
        contexts.push(ctx);
        observed = {
            command,
            originName,
            contextCommand: ctx.command,
            version: ctx.version,
            serverOrigin: ctx.origin.isServerCommandOrigin(),
            decayed: decay.isDecayed(ctx),
        };
        return cancelCode;
    };
    events.command.on(listener);
    try {
        const result = bedrockServer.executeCommand(input, CommandResultType.Data);
        strictEqual(contexts.length, 1);
        deepStrictEqual(observed, {
            command: input,
            originName: "Server",
            contextCommand: input,
            version: CommandVersion.CurrentVersion,
            serverOrigin: true,
            decayed: false,
        });
        strictEqual(decay.isDecayed(contexts[0]), true);
        return result;
    } finally {
        events.command.remove(listener);
    }
}

function testCommandContextOwnership(): void {
    const input = "say a command long enough to allocate a string on the native heap";
    const requestId = "BDSX command context ownership test";
    const origin = ServerCommandOrigin.allocateWith(requestId, bedrockServer.level, CommandPermissionLevel.Admin, null);
    const ctx = CommandContext.constructWith(input, origin, 42);
    try {
        strictEqual(ctx.command, input);
        strictEqual(ctx.version, 42);
        ok(ctx.origin.equalsptr(origin));
    } finally {
        ctx.destruct();
    }
    // The native destructor resets the string in the JS-owned context storage.
    strictEqual(ctx.as(CxxStringWrapper).length, 0);

    const sharedOrigin = ServerCommandOrigin.allocateWith(requestId, bedrockServer.level, CommandPermissionLevel.Admin, null);
    // JS argument validation fails before the native constructor takes ownership.
    throws(() => CommandContext.constructSharedPtr(null as unknown as string, sharedOrigin), /expected=CxxString/);
    const shared = CommandContext.constructSharedPtr(input, sharedOrigin);
    const other = CxxSharedPtr.make(CommandContext).construct(shared);
    const ref = shared.ref!;
    const storage = shared.p!.as(CxxStringWrapper);
    ref.addRefWeak(); // Keep the inline storage allocated until the destructor checks finish.
    try {
        strictEqual(ref.useRef, 2);
        shared.dispose();
        strictEqual(ref.useRef, 1);
        strictEqual(other.p!.command, input);
        strictEqual(other.p!.version, CommandVersion.CurrentVersion);
        ok(other.p!.origin.equalsptr(sharedOrigin));
        other.dispose();
        strictEqual(ref.useRef, 0);
        strictEqual(ref.weakRef, 1);
        strictEqual(storage.length, 0);
    } finally {
        shared.dispose();
        other.dispose();
        ref.releaseWeak();
    }
}

function testExecuteCommand(): void {
    testCommandContextOwnership();
    strictEqual(events.command.isEmpty(), true, "Run this test in a server without command listeners");
    const output: string[] = [];
    const capture = (line: string): void => {
        output.push(line);
    };
    events.commandOutput.on(capture);
    try {
        checkList(bedrockServer.executeCommand("list", CommandResultType.Data));
        checkList(listWithListener());

        const cancelCode = 0x400;
        const canceled = listWithListener(cancelCode);
        strictEqual(canceled.getFullCode(), cancelCode);
        strictEqual(canceled.isSuccess(), false);
        strictEqual(canceled.data, undefined);

        const unknownCommand = "bdsxmigrationmissingcommand";
        const failed = bedrockServer.executeCommand(unknownCommand, CommandResultType.Data);
        strictEqual(failed.isSuccess(), false);
        strictEqual(failed.data.statusCode, failed.getFullCode());
        ok(failed.data.statusMessage.includes(unknownCommand), failed.data.statusMessage);

        const muted = bedrockServer.executeCommand("list", CommandResultType.Mute);
        strictEqual(muted.isSuccess(), true);
        strictEqual(muted.data, undefined);
        strictEqual(output.length, 0);

        const printed = bedrockServer.executeCommand("list", CommandResultType.OutputAndData);
        checkList(printed);
        ok(output.some(line => line.includes(`${printed.data.currentPlayerCount}/${printed.data.maxPlayerCount}`)), output.join("\n"));
        console.log("BDSX synchronous command results passed");
    } finally {
        events.commandOutput.remove(capture);
    }
}

if (require.main === module) {
    runServerTest(testExecuteCommand).catch(err => {
        console.error(err);
        process.exitCode = 1;
    });
}
