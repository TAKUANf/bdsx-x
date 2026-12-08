import * as colors from "colors";
import * as readline from "readline";
import { createAbstractObject } from "./abstractobject";
import { installMinecraftAddons } from "./addoninstaller";
import { asmcode } from "./asm/asmcode";
import { asm, Register } from "./assembler";
import { Bedrock } from "./bds/bedrock";
import { CommandOutputSender, CommandPermissionLevel, CommandRegistry, MinecraftCommands } from "./bds/command";
import { Dimension } from "./bds/dimension";
import { GameRules } from "./bds/gamerules";
import { Level, ServerLevel } from "./bds/level";
import * as nimodule from "./bds/networkidentifier";
import { RakNet } from "./bds/raknet";
import { RakNetConnector } from "./bds/raknetinstance";
import * as bd_server from "./bds/server";
import { StructureManager } from "./bds/structure";
import { proc } from "./bds/symbols";
import type { CommandResult, CommandResultType } from "./commandresult";
import { CANCEL, Encoding } from "./common";
import { Config } from "./config";
import { bedrock_server_exe, cgate, ipfilter, MultiThreadQueue, NativePointer, StaticPointer, uv_async, VoidPointer } from "./core";
import { decay } from "./decay";
import { dll, ThreadHandle } from "./dll";
import { events } from "./event";
import { GetLine } from "./getline";
import { makefunc } from "./makefunc";
import { AbstractClass, NativeClass, nativeClass, nativeField } from "./nativeclass";
import { bool_t, CxxString, int32_t, int64_as_float_t, int8_t, NativeType, void_t } from "./nativetype";
import { loadAllPlugins } from "./plugins";
import { CxxStringWrapper } from "./pointer";
import { procHacker } from "./prochacker";
import { remapError } from "./source-map-support";
import { ThisGetter } from "./thisgetter";
import { MemoryUnlocker } from "./unlocker";
import { _tickCallback, DeferPromise } from "./util";
import { bdsxEqualsAssert } from "./warning";

declare module "colors" {
    export const brightRed: Color;
    export const brightGreen: Color;
    export const brightYellow: Color;
    export const brightBlue: Color;
    export const brightMagenta: Color;
    export const brightCyan: Color;
    export const brightWhite: Color;
}

class Liner {
    private remaining = "";
    write(str: string): string | null {
        const lastidx = str.lastIndexOf("\n");
        if (lastidx === -1) {
            this.remaining += str;
            return null;
        } else {
            const out = this.remaining + str.substr(0, lastidx);
            this.remaining = str.substr(lastidx + 1);
            return out;
        }
    }
}

(global as any).server = createAbstractObject("Bedrock scripting API is removed");

let launched = false;
let closed = false;
let hasRakPeer = false;
const loadingIsFired = DeferPromise.make<void>();
const openIsFired = DeferPromise.make<void>();

const bedrockLogLiner = new Liner();

const commandQueue = new MultiThreadQueue(CxxString[NativeType.size]);
const commandQueueBuffer = new CxxStringWrapper(true);

function patchForStdio(): void {
    // hook bedrock log
    asmcode.bedrockLogNp = makefunc.np(
        (severity, msgptr, size) => {
            // void(*callback)(int severity, const char* msg, size_t size)
            let line = bedrockLogLiner.write(msgptr.getString(size, 0, Encoding.Utf8));
            if (line === null) return;

            let color: colors.Color;
            switch (severity) {
                case 1:
                    color = colors.white;
                    break;
                case 2:
                    color = colors.brightWhite;
                    break;
                case 4:
                    color = colors.brightYellow;
                    break;
                default:
                    color = colors.brightRed;
                    break;
            }
            if (events.serverLog.fire(line, color) === CANCEL) return;
            line = color(line);
            console.log(line);
        },
        void_t,
        { onError: asmcode.jsend_returnZero, name: "bedrockLogNp" },
        int32_t,
        StaticPointer,
        int64_as_float_t,
    );
    procHacker.write("?BedrockLogOut@@YAXIPEBDZZ", 0, asm().jmp64(asmcode.logHook, Register.rax));

    asmcode.CommandOutputSenderHookCallback = makefunc.np(
        line => {
            // void(*callback)(std::string* line)
            const lines = line.split("\n");
            if (lines[lines.length - 1].length === 0) lines.pop();

            for (const line of lines) {
                if (events.commandOutput.fire(line) !== CANCEL) {
                    console.log(line);
                }
            }
        },
        void_t,
        {
            onError: asmcode.jsend_returnZero,
            name: `CommandOutputSenderHookCallback`,
        },
        CxxString,
    );

    procHacker.patching(
        // it's hard to replace with the normal hooking method because of it has the lambda call inside.
        "hook-command-output",
        "?send@CommandOutputSender@@UEAAXAEBVCommandOrigin@@AEBVCommandOutput@@@Z",
        0x19a,
        asmcode.CommandOutputSenderHook,
        Register.rax,
        true,
        // prettier-ignore
        [
            0x31, 0xC9,                         // xor ecx, ecx
            0xBA, 0x01, 0x00, 0x00, 0x00,       // mov edx, 1
            0x45, 0x31, 0xC0,                   // xor r8d, r8d
            0x41, 0xB9, 0x0C, 0x00, 0x00, 0x00, // mov r9d, 0xC
            0xE8, null, null, null, null,       // call BedrockLog::log
        ],
    );

    // hook stdin (inlined ConsoleInputReader::getLine inside DedicatedServer::runDedicatedServerLoop)
    const runLoopSymbol =
        "?runDedicatedServerLoop@DedicatedServer@@AEAA?AW4StartResult@1@AEAVFilePathManager@Core@@AEAVPropertiesSettings@@AEAVLevelSettings@@AEAVAllowListFile@@AEAV?$unique_ptr@VPermissionsFile@@U?$default_delete@VPermissionsFile@@@std@@@std@@@Z";
    asmcode.commandQueue = commandQueue;
    asmcode.MultiThreadQueueTryDequeue = MultiThreadQueue.tryDequeue;
    asmcode.consoleInputDequeuedPoint = proc[runLoopSymbol].add(0xa821);
    asmcode.consoleInputEmptyPoint = proc[runLoopSymbol].add(0xa9c8);
    procHacker.patching(
        "hook-stdin-command",
        runLoopSymbol,
        0xa6d9,
        asmcode.ConsoleInputReader_getLine_hook,
        Register.rax,
        false,
        // prettier-ignore
        [
            0x48, 0x8B, 0x85, 0x08, 0x1D, 0x00, 0x00, // mov rax, [rbp+0x1d08]
            0x48, 0x8B, 0x40, 0x50,                   // mov rax, [rax+0x50]
            0x48, 0x8B, 0x38,                         // mov rdi, [rax]
        ],
    );

    // remove original stdin thread (disable stdin thread proc)
    procHacker.write("?consoleInputReaderThread@ConsoleInputReader@@SAIPEAX@Z", 0, asm().xor_r_r(Register.rax, Register.rax).ret().buffer());
}

@nativeClass()
class ServerNetworkSystem extends NativeClass {
    @nativeField(nimodule.NetworkSystem, 0x18)
    networkSystem: nimodule.NetworkSystem;
}

function _launch(asyncResolve: () => void, asyncReject: (error: unknown) => void): void {
    // Resolve bindings while a startup error can still exit without a live BDS thread or async handle.
    require("./bds/implements");
    require("./event_impl");

    ipfilter.init(ip => {
        console.error(`[BDSX] traffic exceeded threshold for IP: ${ip}`);
    });

    let bindingsPublished = false;
    let stoppingBeforeOpen = false;
    let networkHandlerReference: Bedrock.NonOwnerPointer<nimodule.ServerNetworkHandler> | null = null;
    let nonOwnerPointerStructureManager: Bedrock.NonOwnerPointer<StructureManager> | null = null;

    function failRunningLaunch(err: unknown): void {
        if (closed || stoppingBeforeOpen) return;
        stoppingBeforeOpen = true;
        asyncReject(err);
        bedrockServer.executeCommandOnConsole("stop");
    }

    // uv async callback, when BDS closed perfectly (end of the main function)
    function finishCallback(): void {
        closed = true; // for if BDS failed to execute the game thread.

        uv_async.close();
        threadHandle.close();
        if (!bindingsPublished) asyncReject(Error("BDS main exited before the server opened"));
        events.serverClose.fire();
        events.serverClose.clear();
        _tickCallback();
    }

    // replace unicode encoder
    // int Core::StringConversions::toUtf8(wchar_t const *, int, char *, int)
    const StringConversions$toUtf8 = "?toUtf8@StringConversions@Core@@SAHPEB_WHPEADH@Z";
    proc[StringConversions$toUtf8];
    if (Config.REPLACE_UNICODE_ENCODER) {
        procHacker.write(StringConversions$toUtf8, 0, asm().jmp64(cgate.toUtf8, Register.rax));
    }

    // events
    asmcode.SetEvent = dll.kernel32.SetEvent.pointer;
    asmcode.CloseHandle = dll.kernel32.CloseHandle.pointer;
    asmcode.CreateEventW = dll.kernel32.CreateEventW.pointer;
    asmcode.WaitForSingleObject = dll.kernel32.WaitForSingleObject.pointer;

    // call game thread entry
    asmcode.gameThreadStart = makefunc.np(() => {
        // empty
    }, void_t);
    asmcode.gameThreadFinish = makefunc.np(() => {
        closed = true;
        networkHandlerReference?.dispose();
        nonOwnerPointerStructureManager?.dispose();
        if (!bindingsPublished) return;
        decay(bedrockServer.serverInstance);
        decay(bedrockServer.networkSystem);
        decay(bedrockServer.minecraft);
        decay(bedrockServer.dedicatedServer);
        decay(bedrockServer.level);
        decay(bedrockServer.serverNetworkHandler);
        decay(bedrockServer.minecraftCommands);
        decay(bedrockServer.commandRegistry);
        decay(bedrockServer.gameRules);
        decay(bedrockServer.connector);
        if (hasRakPeer) {
            decay(bedrockServer.rakPeer);
        }
        decay(bedrockServer.commandOutputSender);
        decay(bedrockServer.nonOwnerPointerServerNetworkHandler);
        decay(bedrockServer.structureManager);
    }, void_t);
    asmcode.free = dll.ucrtbase.free.pointer;

    // hook game thread (ServerInstance::startServerThread thread proc with inlined game loop)
    const gameThreadSymbol = "ServerInstance::startServerThread::_Invoke";
    asmcode._Cnd_do_broadcast_at_thread_exit = dll.msvcp140._Cnd_do_broadcast_at_thread_exit;
    asmcode.gameThreadInner = procHacker.hookingRaw(gameThreadSymbol, asmcode.gameThreadHook);

    const instances = {} as {
        dedicatedServer: bd_server.DedicatedServer;
    };
    const thisGetter = new ThisGetter(instances);
    thisGetter.register(bd_server.DedicatedServer, "??0DedicatedServer@@QEAA@XZ", "dedicatedServer");

    patchForStdio();

    // seh wrapped main
    bedrock_server_exe.args.as(NativePointer).setPointer(null, 8); // remove options
    asmcode.bedrock_server_exe_args = bedrock_server_exe.args;
    asmcode.bedrock_server_exe_argc = 1; // bedrock_server_exe.argc;
    asmcode.bedrock_server_exe_main = bedrock_server_exe.main;
    asmcode.finishCallback = makefunc.np(finishCallback, void_t);

    {
        // restore main
        const unlock = new MemoryUnlocker(bedrock_server_exe.main, 12);
        bedrock_server_exe.main.add().copyFrom(bedrock_server_exe.mainOriginal12Bytes, 12);
        unlock.done();
    }

    // hook on update
    asmcode.cgateNodeLoop = cgate.nodeLoop;
    events.serverUpdate.setInstaller(() => {
        asmcode.updateEvTargetFire = makefunc.np(
            () => {
                events.serverUpdate.fire();
            },
            void_t,
            { name: "events.serverUpdate.fire" },
        );
    });

    /**
     * it hooks the sleep part of the server and inject the node message loop.
     */
    asmcode.updateLoopBack = proc[gameThreadSymbol].add(0x413);
    procHacker.patching(
        "update-hook",
        gameThreadSymbol,
        0xeb1,
        asmcode.updateWithSleep,
        Register.rax,
        false,
        // prettier-ignore
        [
            0x48, 0x3D, 0x88, 0x13, 0x00, 0x00,       // cmp rax, 0x1388
            0x0F, 0x8C, null, null, null, null,       // jl loopTop
        ],
    );

    // hook on server thread started
    asmcode.serverThreadStartedOriginal =
        proc[
            "?processEvent@?$EventCoordinator@VServerInstanceEventListener@@@@QEAAXAEBV?$function@$$A6A?AW4CoordinatorResult@@AEAVServerInstanceEventListener@@@Z@std@@@Z"
        ];
    asmcode.onServerThreadStarted = makefunc.np(
        (serverInstance: bd_server.ServerInstance) => {
            try {
                _tickCallback();
                cgate.nodeLoopOnce();
                if (stoppingBeforeOpen) return;

                const Level$getGameRules = procHacker.js("?getGameRules@Level@@UEAAAEAVGameRules@@XZ", GameRules, null, Level);
                const RakNetConnector$getPeer = procHacker.js(
                    "?getPeer@RakNetConnector@@UEAAPEAVRakPeerInterface@RakNet@@XZ",
                    RakNet.RakPeer,
                    null,
                    RakNetConnector,
                );
                const Minecraft$getServerNetworkHandler = procHacker.js(
                    "?getServerNetworkHandler@Minecraft@@QEAA?AV?$NonOwnerPointer@VServerNetworkHandler@@@Bedrock@@XZ",
                    Bedrock.NonOwnerPointer.make(nimodule.ServerNetworkHandler),
                    { this: bd_server.Minecraft, structureReturn: true },
                );

                thisGetter.finish();
                const { dedicatedServer } = instances;
                const minecraft = (serverInstance as any as StaticPointer).getPointerAs(bd_server.Minecraft, 0xb8);
                const serverNetworkSystem = (serverInstance as any as StaticPointer).getPointerAs(ServerNetworkSystem, 0xc0);
                const networkSystem = serverNetworkSystem.networkSystem;

                const gameSession = (minecraft as any as StaticPointer).getPointerAs(StaticPointer, 0xd0);
                const level = gameSession.getPointerAs(ServerLevel, 0x40);
                const nonOwnerPointerServerNetworkHandler = Minecraft$getServerNetworkHandler.call(minecraft);
                networkHandlerReference = nonOwnerPointerServerNetworkHandler;
                const minecraftCommands = (minecraft as any as StaticPointer).getPointerAs(MinecraftCommands, 0xc8);
                bdsxEqualsAssert(minecraftCommands.vftable, proc["??_7MinecraftCommands@@6B@"], "Invalid minecraftCommands instance");

                const commandRegistry = (minecraftCommands as any as StaticPointer).getPointerAs(CommandRegistry, 0x10);
                const gameRules = Level$getGameRules(level);

                const connector = (networkSystem as any as StaticPointer).getPointerAs(RakNetConnector, 0x100);
                let rakPeer: RakNet.RakPeer;
                if (connector.vftable.equals(proc["??_7RakNetConnector@@6BConnector@@@"])) {
                    rakPeer = RakNetConnector$getPeer(connector);
                    bdsxEqualsAssert(rakPeer.vftable, proc["??_7RakPeer@RakNet@@6BRakPeerInterface@1@@"], "Invalid rakPeer");
                    hasRakPeer = true;
                } else {
                    rakPeer = createAbstractObject("RakPeer is unavailable when transport=nethernet in server.properties");
                }

                const commandOutputSender = (minecraftCommands as any as StaticPointer).getPointerAs(CommandOutputSender, 0x18);
                const serverNetworkHandler = nonOwnerPointerServerNetworkHandler.get()!;
                bdsxEqualsAssert(
                    serverNetworkHandler.vftable,
                    proc["??_7ServerNetworkHandler@@6BEnableQueueForMainThread@Threading@Bedrock@@@"],
                    "Invalid serverNetworkHandler",
                );
                const Level$getStructureManager = procHacker.js(
                    "?getStructureManager@Level@@UEAA?AV?$not_null@V?$NonOwnerPointer@VStructureManager@@@Bedrock@@@gsl@@XZ",
                    Bedrock.NonOwnerPointer.make(StructureManager),
                    { this: Level, structureReturn: true },
                );
                nonOwnerPointerStructureManager = Level$getStructureManager.call(level);
                const structureManager = nonOwnerPointerStructureManager!.get()!;
                bdsxEqualsAssert(structureManager.vftable, proc["??_7StructureManager@@6B@"], "level.getStructureManager()");

                Object.defineProperties(bedrockServer, {
                    serverInstance: { value: serverInstance },
                    networkHandler: { value: networkSystem },
                    networkSystem: { value: networkSystem },
                    minecraft: { value: minecraft },
                    dedicatedServer: { value: dedicatedServer },
                    level: { value: level },
                    serverNetworkHandler: { value: serverNetworkHandler },
                    nonOwnerPointerServerNetworkHandler: {
                        value: nonOwnerPointerServerNetworkHandler,
                    },
                    minecraftCommands: { value: minecraftCommands },
                    commandRegistry: { value: commandRegistry },
                    gameRules: { value: gameRules },
                    raknetInstance: { value: connector },
                    connector: { value: connector },
                    rakPeer: { value: rakPeer },
                    commandOutputSender: { value: commandOutputSender },
                    structureManager: { value: structureManager },
                });

                Object.defineProperty(bd_server, "serverInstance", {
                    value: serverInstance,
                });
                Object.defineProperty(nimodule, "networkSystem", {
                    value: networkSystem,
                });

                bindingsPublished = true;
                openIsFired.resolve();
                try {
                    events.serverOpen.fire();
                    events.serverOpen.clear(); // it will never fire again, clear it
                } finally {
                    asyncResolve();
                }

                _tickCallback();
                cgate.nodeLoopOnce();
            } catch (err) {
                if (bindingsPublished) events.errorFire(err);
                else failRunningLaunch(err);
            }
        },
        void_t,
        { name: "hook of ServerInstanceEventCoordinator::sendServerThreadStarted", onlyOnce: true },
        bd_server.ServerInstance,
    );
    procHacker.patching(
        "hook-server-thread-started",
        gameThreadSymbol,
        0x2be,
        asmcode.serverThreadStartedHook,
        Register.rax,
        true,
        // prettier-ignore
        [
            0x4C, 0x89, 0xB5, 0xA8, 0x00, 0x00, 0x00, // mov qword ptr [rbp+0xa8], r14
            0x4C, 0x89, 0xF2,                         // mov rdx, r14
            0xE8, null, null, null, null,             // call EventCoordinator::processEvent
        ],
    );

    procHacker.hookingRawWithCallOriginal(
        "?startLeaveGame@Minecraft@@QEAAX_N@Z",
        makefunc.np(
            (mc, b) => {
                events.serverLeave.fire();
            },
            void_t,
            { name: "hook of Minecraft::startLeaveGame" },
            bd_server.Minecraft,
            bool_t,
        ),
        [Register.rcx, Register.rdx],
        [],
    );
    const sendEvent = procHacker.hooking(
        "?sendEvent@ServerInstanceEventCoordinator@@QEAAXAEBV?$EventRef@U?$ServerInstanceGameplayEvent@X@@@@@Z",
        void_t,
        { name: "hook of shutdown" },
        VoidPointer,
        VoidPointer,
        EventRef$ServerInstanceGameplayEvent$Void,
    )((_this, handler, ev) => {
        if (!ev.restart) {
            events.serverStop.fire();
            _tickCallback();
        } else {
            events.resourceReload.fire();
        }
        sendEvent(_this, handler, ev);
    });

    // graceful kill for Network port occupied
    // BDS crashes at terminating on `Network port occupied`. it kills the crashing thread and keeps the node thread.
    // and BDSX finishes at the end of the node thread.
    asmcode.terminate = dll.ucrtbase.module.getProcAddress("terminate");
    asmcode.ExitThread = dll.kernel32.module.getProcAddress("ExitThread");
    procHacker.hookingRawWithoutOriginal("?terminate@details@gsl@@YAXXZ", asmcode.terminateHook);

    // Install every hook before starting the native code which can execute it.
    const gameThreadEndEvent = dll.kernel32.CreateEventW(null, 0, 0, null);
    if (gameThreadEndEvent === null || gameThreadEndEvent.isNull()) throw Error("Could not create the BDS game thread event");
    asmcode.evWaitGameThreadEnd = gameThreadEndEvent;
    let threadHandle: ThreadHandle;
    try {
        uv_async.open();
        try {
            threadHandle = dll.kernel32.CreateThread(null, 0, asmcode.wrapped_main, null, 0, asmcode.addressof_bdsMainThreadId);
            if (threadHandle === null || threadHandle.isNull()) throw Error("Could not start the BDS main thread");
        } catch (err) {
            uv_async.close();
            throw err;
        }
    } catch (err) {
        dll.kernel32.CloseHandle(gameThreadEndEvent);
        throw err;
    }

    if (cgate.memcheck != null) {
        const memcheck = setInterval(() => cgate.memcheck!(), 500);
        events.serverClose.on(() => clearInterval(memcheck));
    }

    try {
        loadingIsFired.resolve();
        events.serverLoading.promiseFire().catch(err => {
            if (bindingsPublished) events.errorFire(err);
            else failRunningLaunch(err);
        });
        events.serverLoading.clear();
        bedrockServer.DefaultStdInHandler.install();
    } catch (err) {
        failRunningLaunch(err);
    }
}

const stopfunc = procHacker.js("?stop@DedicatedServer@@UEAA_NXZ", void_t, null, VoidPointer);

function sessionIdGrabber(text: string): void {
    const tmp = text.match(/\[\d{4}-\d\d-\d\d \d\d:\d\d:\d\d:\d{3} INFO\] Session ID:? (.*)$/);
    if (tmp) {
        bedrockServer.sessionId = tmp[1];
        events.serverLog.remove(sessionIdGrabber);
    }
}
events.serverLog.on(sessionIdGrabber);

export namespace bedrockServer {
    export let sessionId: string;

    const abstractobject = createAbstractObject("BDS is not loaded yet");
    // eslint-disable-next-line prefer-const
    export let serverInstance: bd_server.ServerInstance = abstractobject;
    // eslint-disable-next-line prefer-const
    export let networkHandler: nimodule.NetworkSystem = abstractobject;
    // eslint-disable-next-line prefer-const
    export let networkSystem: nimodule.NetworkSystem = abstractobject;
    // eslint-disable-next-line prefer-const
    export let minecraft: bd_server.Minecraft = abstractobject;
    // eslint-disable-next-line prefer-const
    export let level: ServerLevel = abstractobject;
    // eslint-disable-next-line prefer-const
    export let serverNetworkHandler: nimodule.ServerNetworkHandler = abstractobject;
    // eslint-disable-next-line prefer-const
    export let dedicatedServer: bd_server.DedicatedServer = abstractobject;
    // eslint-disable-next-line prefer-const
    export let minecraftCommands: MinecraftCommands = abstractobject;
    // eslint-disable-next-line prefer-const
    export let commandRegistry: CommandRegistry = abstractobject;
    // eslint-disable-next-line prefer-const
    export let gameRules: GameRules = abstractobject;
    /**
     * @alias bedrockServer.connector
     */
    // eslint-disable-next-line prefer-const
    export let raknetInstance: RakNetConnector = abstractobject;
    // eslint-disable-next-line prefer-const
    export let connector: RakNetConnector = abstractobject;
    // eslint-disable-next-line prefer-const
    export let rakPeer: RakNet.RakPeer = abstractobject;
    // eslint-disable-next-line prefer-const
    export let commandOutputSender: CommandOutputSender = abstractobject;
    // eslint-disable-next-line prefer-const
    export let nonOwnerPointerServerNetworkHandler: Bedrock.NonOwnerPointer<nimodule.ServerNetworkHandler> = abstractobject;
    // eslint-disable-next-line prefer-const
    export let structureManager: StructureManager = abstractobject;

    Object.defineProperty(bd_server, "serverInstance", {
        value: abstractobject,
        writable: true,
    });
    Object.defineProperty(nimodule, "networkSystem", {
        value: abstractobject,
        writable: true,
    });

    export function withLoading(): Promise<void> {
        return loadingIsFired;
    }
    export function afterOpen(): Promise<void> {
        return openIsFired;
    }

    /**
     * @remark It does not check BDS is loaded fully. It only checks the launch is called.
     * @deprecated Not intuitive & Useless.
     */
    export function isLaunched(): boolean {
        return launched;
    }

    export function isClosed(): boolean {
        return closed;
    }

    /**
     * stop the BDS
     * It will stop next tick
     */
    export function stop(): void {
        stopfunc(bedrockServer.dedicatedServer);
    }

    export function forceKill(exitCode: number): never {
        bedrock_server_exe.forceKill(exitCode);
    }

    export async function launch(): Promise<void> {
        if (launched) {
            throw remapError(Error("Cannot launch BDS again"));
        }
        launched = true;

        await Promise.all([loadAllPlugins(), installMinecraftAddons()]);

        await new Promise<void>(_launch);
    }

    /**
     * pass to stdin
     */
    export function executeCommandOnConsole(command: string): void {
        commandQueueBuffer.construct();
        commandQueueBuffer.value = command;
        commandQueue.enqueue(commandQueueBuffer); // assumes the string is moved, and does not have the buffer anymore.
    }

    export declare function executeCommand(
        command: `testfor ${string}`,
        mute?: CommandResultType,
        permissionLevel?: CommandPermissionLevel,
        dimension?: Dimension | null,
    ): CommandResult<CommandResult.TestFor>;

    export declare function executeCommand(
        command: `testforblock ${string}`,
        mute?: CommandResultType,
        permissionLevel?: CommandPermissionLevel,
        dimension?: Dimension | null,
    ): CommandResult<CommandResult.TestForBlock>;

    export declare function executeCommand(
        command: `testforblocks ${string}`,
        mute?: CommandResultType,
        permissionLevel?: CommandPermissionLevel,
        dimension?: Dimension | null,
    ): CommandResult<CommandResult.TestForBlocks>;

    export declare function executeCommand(
        command: "list",
        mute?: CommandResultType,
        permissionLevel?: CommandPermissionLevel,
        dimension?: Dimension | null,
    ): CommandResult<CommandResult.List>;

    /**
     * it does the same thing with executeCommandOnConsole
     * but call the internal function directly
     * @param mute suppress outputs if true, returns data if null
     */
    export declare function executeCommand(
        command: string,
        mute?: CommandResultType,
        permissionLevel?: CommandPermissionLevel | null,
        dimension?: Dimension | null,
    ): CommandResult<CommandResult.Any>;

    let stdInHandler: DefaultStdInHandler | null = null;

    export abstract class DefaultStdInHandler {
        protected online: (line: string) => void = executeCommandOnConsole;
        protected readonly onclose = (): void => {
            this.close();
        };

        protected constructor() {
            // empty
        }

        abstract close(): void;

        static install(): DefaultStdInHandler {
            if (Config.USE_NATIVE_STDIN_HANDLER) {
                return NativeStdInHandler.install();
            } else {
                return NodeStdInHandler.install();
            }
        }
    }

    /**
     * this handler has bugs on Linux+Wine
     */
    export class NodeStdInHandler extends DefaultStdInHandler {
        private readonly rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
        });

        constructor() {
            super();

            this.rl.on("line", line => this.online(line));
            events.serverClose.on(this.onclose);
        }

        close(): void {
            if (stdInHandler === null) return;
            console.assert(stdInHandler !== null);
            stdInHandler = null;
            this.rl.close();
            this.rl.removeAllListeners();
            events.serverClose.remove(this.onclose);
        }

        static install(): NodeStdInHandler {
            if (stdInHandler !== null) throw remapError(Error("Already opened"));
            return (stdInHandler = new NodeStdInHandler());
        }
    }

    export class NativeStdInHandler extends DefaultStdInHandler {
        private readonly getline = new GetLine(line => this.online(line));
        constructor() {
            super();
            events.serverClose.on(this.onclose);
        }

        close(): void {
            if (stdInHandler === null) return;
            console.assert(stdInHandler !== null);
            stdInHandler = null;
            this.getline.close();
        }

        static install(): NativeStdInHandler {
            if (stdInHandler !== null) throw remapError(Error("Already opened"));
            return (stdInHandler = new NativeStdInHandler());
        }
    }
}

/**
 * temporal name
 */
@nativeClass()
class EventRef$ServerInstanceGameplayEvent$Void extends AbstractClass {
    @nativeField(int8_t, 0x20)
    restart: int8_t;
}
