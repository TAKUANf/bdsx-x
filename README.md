# BDSX : BDS + node.js

> **bdsx-x is an unofficial port of [BDSX](https://github.com/bdsx/bdsx) to Bedrock Dedicated Server 1.26.70.3 (Windows x64), on a new core that runs node.js 22 (V8) in place of ChakraCore.**
> It is not part of the BDSX project. Please report problems with this port [here](https://github.com/TAKUANf/bdsx-x/issues), not to the BDSX project.
> What works and what is still unverified is listed under [Port status](#port-status-bds-126703).

![logo](bdsx/images/icon.png)\
BDSX is a modification of Minecraft Bedrock Dedicated Server, supporting [node.js](https://nodejs.org/). Because it is based on the offical BDS software, it includes all the features of vanilla Minecraft, but includes other features as well, such as hooking functions and packets to change behavior.

## Features

-   OS: Windows. Linux with Wine has not been tried with this port.
-   All Minecraft BDS features
-   node.js 22 with V8 inside the server, see [The core](#the-core)
-   Debug with Visual Studio Code (You can debug plugins too)
-   Intercept network packets
-   [Custom Commands](https://github.com/bdsx/bdsx/wiki/Custom-Commands)
-   Low-level hooking and [DLL Call](https://github.com/bdsx/bdsx/wiki/Call-DLL-Directly)
-   Get IP Address & XUID (Example below)

```ts
import { events } from "bdsx/event";
import { MinecraftPacketIds } from "bdsx/bds/packetids";
events.packetAfter(MinecraftPacketIds.Login).on((ptr, networkIdentifier, packetId) => {
    const ip = networkIdentifier.getAddress();
    if (ptr.connreq === null) return; // Wrong client version
    const cert = ptr.connreq.getCertificate();
    const xuid = cert.getXuid();
    const username = cert.getId();
    console.log(`Connection: ${username}> IP=${ip}, XUID=${xuid}`);
});
```

## Usage

-   Requirements
    -   Windows 10 or newer (x64)
    -   [node.js](https://nodejs.org/), tested with version 22. It builds the TypeScript and runs the installer; the server itself runs on the node.js 22 that comes with the core.
-   Recommended
    -   [GIT](https://git-scm.com/download), so that `update.bat` can bring the project up to date
    -   [VSCode](https://code.visualstudio.com/)

### Install with one file

Download [`installer.bat`](https://github.com/TAKUANf/bdsx-x/releases/latest/download/installer.bat) into the folder where BDSX should live and run it. It downloads the project into a folder `bdsx-x` next to itself (`git clone`, or a zip when git is not installed), runs `npm i` there, and tells you how to start the server. `installer.bat <folder>` installs into another folder.

### Install by hand

```bash
git clone https://github.com/TAKUANf/bdsx-x.git
```

Then run `bdsx.bat` in the project. The first start installs everything.

### What gets installed

`npm i` (`bdsx.bat` and `installer.bat` run it) puts these into the project:

-   the npm packages,
-   Bedrock Dedicated Server 1.26.70.3 from minecraft.net into `bedrock_server`, after you agreed to the Minecraft EULA,
-   the BDSX core ([The core](#the-core)) from the releases of [bdsx-x-core](https://github.com/TAKUANf/bdsx-x-core); the installer checks the SHA-256 of the download before it unpacks anything,
-   `bedrock_server/pdbcache.bin` with the addresses BDSX needs.

### Update

Stop the server and run `update.bat` (`./update.sh` on Linux). It takes the newest version of the project with `git pull`, runs `npm i`, which installs the server version and the core that the project then asks for, and lists what changed. Worlds, `server.properties`, the allow list and `permissions.json` are kept. `update.bat --no-pull` leaves the `git pull` out; `bdsx.bat` calls it that way, so starting the server never changes the version.

-   A folder from before this `update.bat` has one that only runs `npm i`: run `git pull` there once by hand, then `update.bat`.
-   A folder that was installed as a zip has no git history. `update.bat` says so and updates only what `npm i` installs.
-   The same step moves a folder that had the ChakraCore core to the new core.

### Debug & Launch with VSCode

When starting BDSX with VSCode, you need to

1. Open the project with VSCode
2. Open a terminal (Ctrl+Shift+｀)
3. Run `npm i` to install npm packages and BDS
4. Press `F5` to build and run in VSCode

The server takes node.js options on its command line, and the launch configuration starts it with `--inspect=127.0.0.1:9229` and attaches VSCode to that port; no debugger extension is needed. If the port is taken, change it in both lines of `.vscode/launch.json`. To attach another debugger yourself, start `bedrock_server.exe --inspect=127.0.0.1:9229 ..` in `bedrock_server`.

### Launch with the executable

Run `bdsx.bat` to start BDSX

### Manual instruction of the executable

1. Open a terminal to the bdsx folder
2. Run `npm i` to install npm packages and BDS
3. Use `tsc` to compile the typescript and use `bedrock_server.exe ..` in the `bedrock_server` directory.

## File Structure

```sh
[bdsx project]
├ [bdsx] # Core Library
├ [example_and_test] # Examples for using the BDSX API and tests of the BDSX API
├ [bedrock_server] # BDS installation
├ launcher.ts # Script for launching BDS
├ index.ts # Main entry point. This file is required by the launcher when BDS is fully started.
├ bdsx.sh # Executable for Linux
├ bdsx.bat # Executable for Windows
└ installer.bat # Installs BDSX; also works as a single downloaded file
```

> Please start your own code from ./index.ts

> By default index.ts imports example_and_test. To disable the examples simply remove the import or replace it with your own code.

> For examples, see the `example_and_test` folder. There are some plugins available on npm in the @bdsx organization as well.

## Port status (BDS 1.26.70.3)

Upstream BDSX targets BDS 1.21.3.01 on a core built on ChakraCore. This repository moves it to **BDS 1.26.70.3 for Windows x64** (network protocol 2259) and to a new core, 2.0.1, built on node.js 22 with V8 ([The core](#the-core)).

-   **Symbols.** There is no symbol cache for this server build, so the addresses BDSX needs are bundled in [`bdsx/installer/symbols/1.26.70.3-win-x64.json`](bdsx/installer/symbols/1.26.70.3-win-x64.json) (589 names). `npm i` downloads the server and packs the list into `bedrock_server/pdbcache.bin`.
-   **Startup.** The stock project (`index.ts` with `example_and_test`) starts without a single `Symbol not found` message; before the port there were about 400.
-   **Tests without a client.** The bundled suite ends with 36 passed, 0 failed and 5 pending; the pending ones wait for a client to connect. `example_and_test/native-symbols.test.ts` runs 130 further sections against the live server, covering actors, players, simulated players, items, blocks, the level, scoreboards, structures, commands, NBT, packets and the native hooks behind the events.
-   **With a real client.** One Windows client went through the [`clienttest`](plugins/clienttest/README.md) checklist on BDS 1.26.70.3 with core 2.0.1: the login identity, packet hooks in both directions, chat, commands, block and item events including `playerAttack`, forms, on-screen text and `disconnectClient` passed (36 of 38 checks, none failed). With that client connected, the bundled suite passed all 41 tests. The two checks left, `playerDropItem` and `playerRespawn`, were not tried in that run; `playerDropItem` passed on BDS 1.26.66.1, the version this port supported before.
-   **Installation.** The `installer.bat` of the 1.26.70.3 release was run in an empty folder with git: it cloned this repository and took the core from its public release, and the installed project started and passed the bundled suite. Only the server archive came from a local copy of Mojang's file. Without git, where the installer takes the project as a zip, it was last run on 1.26.66.1.
-   **Update.** `update.bat` was run on an installed folder, against a local copy of this repository: it pulled a newer version, replaced the server after the recorded server version had been set back to 1.26.66.1, and kept the world, `server.properties` and the allow list. The server then started and passed the bundled suite. `update.sh` was only run with the shell of Git for Windows.
-   **Linux with Wine** has not been tried with this port.

### Not verified yet

-   `playerDropItem` and `playerRespawn` with a real client on BDS 1.26.70.3. `playerDropItem` was seen on 1.26.66.1; `playerRespawn` has not been tried on either version.
-   Clients other than Windows.
-   `F5` in VSCode itself. What the launch configuration relies on was checked on the real server with a debugger client: attaching to the inspector port, stopping at a breakpoint in `index.js`, evaluating in the stopped frame and resuming.
-   Linux with Wine: the new core has only run on Windows.

The [`clienttest`](plugins/clienttest/README.md) plugin is the checklist for all of this: join the server, run `clienttest start` in the console, and follow the chat. It writes a report without personal details that you can attach to an issue.

### What is different from upstream

-   **Addresses.** BDS 1.26.70 removed the RakNet transport; every client connects over NetherNet. Such a connection has no IP address: `NetworkIdentifier.getAddress()` returns `nethernet:<id>`. `bedrockServer.rakPeer` and the functions of `RakNet.RakPeer`, `RakNet.SystemAddress` and `RakNetConnector` throw when they are used.
-   **Login identity.** Clients no longer send a certificate chain. `ConnectionRequest.getCertificate()` returns the identity that the server took from the validated login token: `getXuid()`, `getId()` and `getIdentity()` work, and `Certificate.json` throws. It is `null` until the server has validated the login, so read it in `packetAfter(Login)` as the example above does, not in `packetBefore`.
-   **`queryRegenerate`** fires when the server announces itself through its NetherNet locator, which is the only one left.
-   Some events are raised from a different place in the server than before, which can change when they fire: `playerJump`, `playerCrit`, `blockDestructionStart`, and `itemUse` (replacing `event.player` has no effect).

### Known gaps

-   `Inventory.dropSlot` and `PlayerInventory.dropAllOnDeath` throw: the server no longer has these functions.
-   Not implemented on this version: `ItemStack.fromDescriptor`, `InventoryTransaction.addItemToContent`, the request data of an `ItemStackRequestPacket` (`getRequestBatch()`), and `StructureSettings.setIntegrityValue`, `setPaletteName` and `setPivot`.
-   A few hooks were checked against the server code but not triggered in a test: a falling block landing (`fallOnBlock`), a projectile hitting a lightning rod or coming from a firework, and lightning cleaning copper.
-   BDS 1.26.70.3 itself reads the projectile that a thrown item has just shot without checking that there is one. Where none can spawn, for example when a simulated player throws a snowball in a place whose chunks are not loaded, that is an access violation inside the server; `simulateUseItem` then throws, and the server may not shut down cleanly afterwards. In a loaded area the throw works. 1.26.66.1 ignored that return value.

### Running the tests

A wrong native binding can make the server allocate memory without limit. [`example_and_test/run-bds-guarded.py`](example_and_test/run-bds-guarded.py) starts the server inside a Windows job that is limited to 4 GiB, allows one test server at a time, and stops it after a timeout. It refuses to run in the project's own `bedrock_server` folder, so copy the project to another folder first and point the script at the copy:

```bat
python example_and_test\run-bds-guarded.py --server-dir C:\bdsx-copy\bedrock_server --log C:\bdsx-copy\test.log --timeout 240 ..\example_and_test\native-symbols.test.js
```

Without the last argument the server starts the project as usual; add `--stop-on-start` to stop it once it is up.

To play on the server yourself under the same memory limit, start it from the project folder:

```bat
python example_and_test\run-bds-guarded.py --interactive
```

The console works as usual and there is no timeout. Everything the server prints is also appended to `bdsx-console.log`.

## Make a bdsx plugin

Please check [`plugin-example/README.md`](plugin-example/README.md).

## Discord

https://discord.gg/pC9XdkC

## BDSX Discussions

https://github.com/bdsx/bdsx/discussions

## BDSX Wiki

https://github.com/bdsx/bdsx/wiki

## Hosting Support

[<img src="bdsx/images/supports/emh.png" height="15"> https://easyminecrafthosting.com/](https://easyminecrafthosting.com/) (Latin America)

## Docker Image

https://hub.docker.com/r/karikera/bdsx

## Bug Report

Problems with this port and with the new core: https://github.com/TAKUANf/bdsx-x/issues

BDSX itself: https://github.com/bdsx/bdsx/issues

## The core

The native part of BDSX is three DLLs in the folder of `bedrock_server.exe`:

| File                 | What it is                                                                                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `VCRUNTIME140_1.dll` | Loaded by the server in place of the Visual C++ runtime of that name; it starts `bdsx_core.dll`.                                        |
| `bdsx_core.dll`      | The BDSX core: pointers, native calls, hooks and the embedded node.js.                                                                  |
| `libnode.dll`        | node.js v22.12.0 with V8 as a shared library, unchanged from the prebuilt package of [LiteLDev/node](https://github.com/LiteLDev/node). |

They come as `bdsx-core-<version>.zip` from the [releases](https://github.com/TAKUANf/bdsx-x-core/releases) of [bdsx-x-core](https://github.com/TAKUANf/bdsx-x-core), where the source of the core is, together with their licence texts. `VCRUNTIME140_1_.dll`, which the project has in `bedrock_server`, is the Visual C++ runtime itself under another name; if it is missing, the installer copies it from the Windows system folder.

Compared with the ChakraCore core of upstream BDSX (1.0.14.2), measured on BDS 1.26.66.1:

-   Scripts run on node.js 22: current JavaScript and npm packages that need a modern node.js.
-   On one machine, on a performance core: `ptr.add` takes 0.88 µs where the old core took 0.87 µs, `ptr.as(Vec3)` 0.98 µs against 1.31 µs, and a native call that returns a `Vec3` 1.8 µs against 2.8 µs. On an efficiency core `ptr.add` is about 5% slower than before and the other two are faster.
-   The server commits about 340 to 560 MiB in the tests of this repository, where the old core needed about 1.3 GiB.

The core of upstream BDSX: https://github.com/bdsx/bdsx-core
