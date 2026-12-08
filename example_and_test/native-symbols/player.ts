import { deepStrictEqual, ok, strictEqual } from "assert";
import * as fs from "fs";
import * as path from "path";
import { Abilities, AbilitiesIndex, AbilitiesLayer, Ability, LayeredAbilities } from "bdsx/bds/abilities";
import { Actor, ActorType, DimensionId } from "bdsx/bds/actor";
import { Block } from "bdsx/bds/block";
import { BlockPos, Vec3 } from "bdsx/bds/blockpos";
import { HashedString } from "bdsx/bds/hashedstring";
import {
    ContainerId,
    InventoryAction,
    InventorySource,
    InventorySourceType,
    InventoryTransaction,
    InventoryTransactionItemGroup,
    ItemStack,
} from "bdsx/bds/inventory";
import { NetworkIdentifier, ServerNetworkHandler } from "bdsx/bds/networkidentifier";
import { PlayerListEntry } from "bdsx/bds/packets";
import { PlayerPermission, ServerPlayer, SimulatedPlayer } from "bdsx/bds/player";
import { SerializedSkin } from "bdsx/bds/skin";
import { proc } from "bdsx/bds/symbols";
import { CANCEL } from "bdsx/common";
import { CommandResultType } from "bdsx/commandresult";
import { AllocatedPointer, StaticPointer, VoidPointer } from "bdsx/core";
import { events } from "bdsx/event";
import { PlayerInteractEvent, PlayerInventoryChangeEvent, PlayerLeftEvent } from "bdsx/event_impl/entityevent";
import { QueryRegenerateEvent } from "bdsx/event_impl/miscevent";
import { bedrockServer } from "bdsx/launcher";
import { bool_t, NativeType, void_t } from "bdsx/nativetype";
import { procHacker } from "bdsx/prochacker";
import { isLive, section, waitTicks } from "./harness";

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

// A stone platform at (-112, 200, 112), inside a temporary ticking area, gives the playerless
// server a loaded place for a simulated player (SimulatedPlayer.create).
const PX = -112;
const PZ = 112;
const PLATFORM = `${PX - 3} 199 ${PZ - 3} ${PX + 3} 199 ${PZ + 3}`;
const NEAR = `x=${PX},y=200,z=${PZ},r=12`;
let areaCount = 0;
async function withSimulatedPlayer(test: (player: SimulatedPlayer, name: string) => Promise<void> | void): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxplayer${areaCount++}`;
    const name = `bdsx_player_${areaCount}`;
    ok(run(`tickingarea add circle ${PX} 200 ${PZ} 1 ${area}`), "ticking area was not created");
    let player: SimulatedPlayer | null = null;
    try {
        let placed = false;
        for (let attempt = 0; attempt < 20 && !placed; attempt++) {
            await waitTicks(10);
            placed = run(`fill ${PLATFORM} stone`);
        }
        ok(placed, "the platform chunk never loaded");
        player = SimulatedPlayer.create(name, BlockPos.create(PX, 200, PZ), DimensionId.Overworld);
        ok(player instanceof SimulatedPlayer, "SimulatedPlayer.create returned no simulated player");
        await waitTicks(5);
        await test(player, name);
    } finally {
        if (player !== null) player.simulateDisconnect();
        // Killed mobs drop items, which appear on a later tick.
        run(`kill @e[type=!player,${NEAR}]`);
        await waitTicks(2);
        run(`kill @e[type=!player,${NEAR}]`);
        run(`fill ${PLATFORM} air`);
        run(`tickingarea remove ${area}`);
    }
}

section("player ability names", () => {
    const names = [
        "build",
        "mine",
        "doorsandswitches",
        "opencontainers",
        "attackplayers",
        "attackmobs",
        "op",
        "teleport",
        "invulnerable",
        "flying",
        "mayfly",
        "instabuild",
        "lightning",
        "flySpeed",
        "walkSpeed",
        "mute",
        "worldbuilder",
        "noclip",
        "privilegedBuilder",
        "verticalFlySpeed",
    ];
    strictEqual(names.length, AbilitiesIndex.AbilityCount);
    for (let index = 0; index < AbilitiesIndex.AbilityCount; index++) {
        strictEqual(Abilities.getAbilityName(index), names[index]);
        strictEqual(Abilities.nameToAbilityIndex(names[index]), index);
    }
    strictEqual(Abilities.nameToAbilityIndex("FLYSPEED"), AbilitiesIndex.FlySpeed);
    strictEqual(Abilities.nameToAbilityIndex("no such ability"), AbilitiesIndex.Invalid);
    let threw = false;
    try {
        Abilities.getAbilityName(AbilitiesIndex.AbilityCount);
    } catch (err) {
        threw = err instanceof RangeError;
    }
    ok(threw, "an out-of-range ability index must throw a RangeError");
});

// Kept for the whole run: the actor wrapper cache keeps the fake player's address.
const fakeBucket = new AllocatedPointer(8);
const fakeRegistry = new AllocatedPointer(0x80);
const fakePlayer = new AllocatedPointer(0x1000);

section("player left hook", () => {
    // ServerNetworkHandler::_onPlayerLeft first looks up the player's UserEntityIdentifierComponent
    // and returns at once when it is missing. The fake player's entity registry has a single,
    // empty component bucket, so the call reaches the hook and then the game does nothing.
    fakeBucket.fill(0xff, 8);
    fakeRegistry.fill(0, 0x80);
    fakeRegistry.setPointer(fakeBucket, 0x48);
    fakeRegistry.setPointer(fakeBucket.add(8), 0x50);
    fakePlayer.fill(0, 0x1000);
    fakePlayer.setPointer(proc["??_7ServerPlayer@@6B@"], 0); // resolves to ServerPlayer without native calls
    fakePlayer.setPointer(fakeRegistry, 0x10);

    const onPlayerLeft = procHacker.js("?_onPlayerLeft@ServerNetworkHandler@@AEAAXPEAVServerPlayer@@_N@Z", void_t, null, ServerNetworkHandler, VoidPointer, bool_t);
    const seen: [boolean, boolean, boolean][] = [];
    const listener = (event: PlayerLeftEvent): void => {
        seen.push([event.player.equalsptr(fakePlayer), event.player instanceof ServerPlayer, event.skipMessage]);
    };
    events.playerLeft.on(listener);
    try {
        onPlayerLeft(bedrockServer.serverNetworkHandler, fakePlayer, true);
        onPlayerLeft(bedrockServer.serverNetworkHandler, fakePlayer, false);
    } finally {
        events.playerLeft.remove(listener);
    }
    deepStrictEqual(seen, [
        [true, true, true],
        [true, true, false],
    ]);
});

/**
 * Whether the server uses RakNet, read from server.properties in the server directory (the working directory's
 * bedrock_server folder) the way BDS 1.26 reads it: `transport=raknet` selects RakNet, while `transport=nethernet`
 * and a valid `nethernet-id` select NetherNet. A missing key or an unknown value leaves the default, NetherNet.
 */
function usesRakNet(): boolean {
    // The launcher runs the server with the bedrock_server folder as the working directory.
    const inCwd = path.join(process.cwd(), "server.properties");
    const file = fs.existsSync(inCwd) ? inCwd : path.join(process.cwd(), "bedrock_server", "server.properties");
    let rakNet = false;
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
        const eq = line.indexOf("=");
        if (eq === -1 || /^\s*#/.test(line)) continue;
        const key = line.slice(0, eq).trim();
        const value = line.slice(eq + 1).trim();
        if (key === "transport" && (value === "raknet" || value === "nethernet")) rakNet = value === "raknet";
        else if (key === "nethernet-id" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) rakNet = false;
    }
    return rakNet;
}

section("server announcement", async () => {
    // The server builds one server locator, chosen by the transport: a RakNetServerLocator for RakNet, a
    // NetherNetServerLocator otherwise. RakNetServerLocator::_announceServer, the hook behind queryRegenerate, runs
    // only from the RakNet locator, so the event fires on RakNet (which this build calls unsupported) and never
    // on NetherNet.
    const rakNet = usesRakNet();
    const handler = bedrockServer.serverNetworkHandler;
    // updateServerAnnouncement hands the announcement to the locator only when the server allows incoming
    // connections (ServerNetworkHandler::mAllowIncoming, +0x398) and has a name (the MOTD).
    ok((handler as any as StaticPointer).getBoolean(0x398), "the server does not allow incoming connections, so it announces nothing");
    // A dedicated server on NetherNet starts with an empty name, so the test gives it one.
    const motd = handler.motd;
    handler.setMotd("bdsx announcement");
    strictEqual(handler.motd, "bdsx announcement");
    const players = rakNet ? bedrockServer.level.getPlayers().length : 0;
    const seen: QueryRegenerateEvent[] = [];
    const listener = (event: QueryRegenerateEvent): void => {
        seen.push(event);
    };
    events.queryRegenerate.on(listener);
    try {
        handler.updateServerAnnouncement();
        // The RakNet locator takes the request on its next update; NetworkSystem::update runs that every tick.
        for (let waited = 0; waited < (rakNet ? 200 : 20) && seen.length === 0; waited += 5) {
            await waitTicks(5);
        }
    } finally {
        events.queryRegenerate.remove(listener);
    }
    const announced = handler.motd;
    handler.setMotd(motd);
    strictEqual(handler.motd, motd);
    if (!rakNet) {
        strictEqual(seen.length, 0, "RakNetServerLocator::_announceServer ran although the server uses NetherNet");
        return;
    }
    ok(seen.length !== 0, "RakNetServerLocator::_announceServer did not run although the server uses RakNet");
    const event = seen[seen.length - 1];
    strictEqual(event.motd, announced);
    strictEqual(event.maxPlayers, handler.maxPlayers);
    strictEqual(event.currentPlayers, players);
    ok(event.levelname.length !== 0, "the announced level name is empty");
    strictEqual(typeof event.isJoinableThroughServerScreen, "boolean");
});

section("network identifier", () => {
    // NetworkIdentifier::Type::RakNet (0) compares and hashes the RakNetGUID at +0x18.
    function rakNetIdentifier(low: number, high: number, type: number = 0): NetworkIdentifier {
        const id = new NetworkIdentifier(true);
        const memory = id as any as StaticPointer;
        memory.fill(0, 0xb0);
        memory.setInt32(low, 0x18);
        memory.setInt32(high, 0x1c);
        memory.setInt32(type, 0xa8);
        return id;
    }
    const a = rakNetIdentifier(0x12345678, 0x0abcdef0);
    const b = rakNetIdentifier(0x12345678, 0x0abcdef0);
    ok(a.equals(b), "identifiers with the same GUID differ");
    ok(!a.equals(rakNetIdentifier(0x12345678, 0x0abcdef1)), "identifiers with different GUIDs are equal");
    ok(!a.equals(rakNetIdentifier(0x12345678, 0x0abcdef0, 1)), "identifiers of different types are equal");
    // Every Invalid (4) identifier equals every other one.
    ok(rakNetIdentifier(1, 2, 4).equals(rakNetIdentifier(3, 4, 4)), "invalid identifiers differ");
    // NetworkIdentifier::getHash of a RakNet identifier is the GUID's low half xor its high half.
    strictEqual(a.hash(), 0x12345678 ^ 0x0abcdef0);
    strictEqual(a.hash(), b.hash());
});

section("inventory transaction item group", () => {
    const stone = ItemStack.constructWith("minecraft:stone", 1);
    try {
        const id = stone.getId();
        ok(id > 0, "minecraft:stone has no item id");
        // The group is plain data (id, aux, tag pointer, count, overflow) with no constructor binding, so zeroed
        // memory viewed as the class is a group without a tag.
        const size = InventoryTransactionItemGroup[NativeType.size];
        const memory = new AllocatedPointer(size);
        memory.fill(0, size);
        const group = memory.as(InventoryTransactionItemGroup);
        group.itemId = id;
        group.itemAux = 0;
        group.count = 5;
        group.overflow = false;
        const item = group.getItemStack();
        try {
            strictEqual(item.getName(), "minecraft:stone");
            strictEqual(item.getAmount(), 1); // the group's count is not part of the item
        } finally {
            item.destruct();
        }
        // getItemInstance is const, so the group is unchanged. Reading the memory here also keeps it alive
        // through the native call.
        deepStrictEqual([memory.getInt32(0), memory.getInt32(4), memory.getPointer(8).isNull(), memory.getInt32(0x10)], [id, 0, true, 5]);
    } finally {
        stone.destruct();
    }
});

section("inventory transaction actions", () => {
    // A transaction laid out like InventoryTransaction::mActions holds it: a std::unordered_map from a source to
    // the vector of its actions. This is what the client sends when the held item is dropped from the hotbar.
    const actionSize = InventoryAction[NativeType.size];
    strictEqual(actionSize, 0x200);
    const keep: AllocatedPointer[] = [];
    const block = (size: number): AllocatedPointer => {
        const memory = new AllocatedPointer(size);
        memory.fill(0, size);
        keep.push(memory);
        return memory;
    };
    const node = (type: InventorySourceType, container: ContainerId, slots: number[]): AllocatedPointer => {
        const memory = block(0x38);
        memory.setInt32(type, 0x10);
        memory.setUint8(container, 0x14);
        memory.fill(0xcc, 3, 0x15); // the padding after the container id is not part of the key
        const actions = block(actionSize * slots.length);
        slots.forEach((slot, index) => {
            const action = actions.add(index * actionSize);
            action.setInt32(type, 0);
            action.setUint8(container, 4);
            action.setUint32(slot, 0x0c);
        });
        memory.setPointer(actions, 0x20);
        memory.setPointer(actions.add(actionSize * slots.length), 0x28);
        memory.setPointer(actions.add(actionSize * slots.length), 0x30);
        return memory;
    };
    const transaction = block(0x58);
    const head = block(0x38);
    const world = node(InventorySourceType.WorldInteraction, ContainerId.None, [0]);
    const inventory = node(InventorySourceType.ContainerInventory, ContainerId.Inventory, [7, 8]);
    // head -> world -> inventory -> head
    head.setPointer(world, 0);
    world.setPointer(inventory, 0);
    inventory.setPointer(head, 0);
    transaction.setPointer(head, 0x08);
    transaction.setInt32(2, 0x10);
    const actionsOf = (container: ContainerId, type: InventorySourceType): InventoryAction[] =>
        transaction.as(InventoryTransaction).getActions(InventorySource.create(container, type));

    const fromInventory = actionsOf(ContainerId.Inventory, InventorySourceType.ContainerInventory);
    deepStrictEqual(
        fromInventory.map(action => action.slot),
        [7, 8],
    );
    strictEqual(fromInventory[0].source.type, InventorySourceType.ContainerInventory);
    deepStrictEqual(
        actionsOf(ContainerId.None, InventorySourceType.WorldInteraction).map(action => action.slot),
        [0],
    );
    // Another container, another type, and a transaction without actions.
    strictEqual(actionsOf(ContainerId.Armor, InventorySourceType.ContainerInventory).length, 0);
    strictEqual(actionsOf(ContainerId.Inventory, InventorySourceType.CreativeInventory).length, 0);
    head.setPointer(head, 0);
    transaction.setInt32(0, 0x10);
    strictEqual(actionsOf(ContainerId.Inventory, InventorySourceType.ContainerInventory).length, 0);
    ok(keep.length !== 0);
});

section("serialized skin", () => {
    // SerializedSkinImpl::SerializedSkinImpl. There is no destructor binding for the 1.26 skin, so
    // this one stays allocated.
    const skin = SerializedSkin.construct();
    deepStrictEqual(
        [skin.id, skin.fullId, skin.resourcePatch, skin.defaultGeometryName, skin.animationData, skin.capeId, skin.profileHash],
        ["", "", "", "", "", "", ""],
    );
    strictEqual(skin.skinAnimatedImages.size(), 0);
    strictEqual(skin.personaPieces.size(), 0);
    strictEqual(skin.armSizeType, 1);
    deepStrictEqual([skin.isPremium, skin.isPersona, skin.isPersonaCapeOnClassicSkin, skin.isPrimaryUser], [false, false, false, false]);
});

section("player list entry defaults", () => {
    // PlayerListEntry::PlayerListEntry() gives the entry a new, default skin (make_shared of SerializedSkinImpl).
    const entry = PlayerListEntry.construct();
    try {
        const memory = entry as any as StaticPointer;
        deepStrictEqual([memory.getInt32(0), memory.getInt32(4)], [-1, -1]); // ActorUniqueID -1
        deepStrictEqual([entry.name, entry.xuid, entry.playFabId, entry.platformOnlineId], ["", "", "", ""]);
        strictEqual(entry.buildPlatform, -1);
        const skin = entry.skin;
        ok(isLive(skin), "the entry has no skin");
        strictEqual(skin.id, "");
        strictEqual(skin.armSizeType, 1);
    } finally {
        entry.destruct();
    }
});

section("player list entry", () =>
    withSimulatedPlayer(player => {
        const entry = PlayerListEntry.constructWith(player);
        try {
            strictEqual(entry.id, player.getUniqueIdBin());
            strictEqual(entry.uuid, player.getUuid());
            strictEqual(entry.name, player.getName());
            strictEqual(entry.buildPlatform, player.getPlatform());
            ok(entry.skin.equalsptr(player.getSkin()), "the entry does not share the player's skin");
        } finally {
            entry.destruct();
        }
        // The entry only held a reference to the skin.
        ok(isLive(player.getSkin()), "the player lost its skin");
    }),
);

section("player abilities", () =>
    withSimulatedPlayer(player => {
        const abilities = player.getAbilities();
        ok(isLive(abilities), "Player::getAbilities returned null");
        ok(abilities instanceof LayeredAbilities);
        // Player::getCommandPermissionLevel (virtual) reads the first byte of the same component.
        strictEqual(abilities.getCommandPermissions(), player.getCommandPermissionLevel());

        // The native LayeredAbilities::getAbility picks the highest layer that sets the ability.
        let setCount = 0;
        for (let index = 0; index < AbilitiesIndex.AbilityCount; index++) {
            let expected: Ability | null = null;
            for (let layer = AbilitiesLayer.Count - 1; layer >= 0 && expected === null; layer--) {
                const ability = abilities.getAbility(layer, index);
                if (ability.type !== Ability.Type.Unset) expected = ability;
            }
            const effective = abilities.getAbility(index);
            if (expected !== null) {
                setCount++;
                ok(effective.equalsptr(expected), `ability ${index} resolved to the wrong layer`);
            } else {
                // Abilities::INVALID_ABILITY lives outside the component.
                for (let layer = 0; layer < AbilitiesLayer.Count; layer++) {
                    ok(!effective.equalsptr(abilities.getAbility(layer, index)), `ability ${index} should be unset`);
                }
            }
        }
        ok(setCount !== 0, "a spawned player has no ability set in any layer");

        // setAbility writes the Base layer; the effective value follows when no higher layer sets it.
        const mayFly = abilities.getLayer(AbilitiesLayer.Base).getAbility(AbilitiesIndex.MayFly);
        const mayFlyType = mayFly.type;
        const mayFlyValue = mayFly.value.boolVal;
        try {
            abilities.setAbility(AbilitiesIndex.MayFly, !mayFlyValue);
            strictEqual(mayFly.type, mayFlyType === Ability.Type.Unset ? Ability.Type.Bool : mayFlyType);
            strictEqual(mayFly.value.boolVal, !mayFlyValue);
            if (abilities.getAbility(AbilitiesIndex.MayFly).equalsptr(mayFly)) {
                strictEqual(abilities.getBool(AbilitiesIndex.MayFly), !mayFlyValue);
            }
        } finally {
            mayFly.value.boolVal = mayFlyValue;
            mayFly.type = mayFlyType;
        }

        const flySpeed = abilities.getLayer(AbilitiesLayer.Base).getAbility(AbilitiesIndex.FlySpeed);
        const flySpeedType = flySpeed.type;
        const flySpeedValue = flySpeed.value.floatVal;
        try {
            abilities.setAbility(AbilitiesIndex.FlySpeed, 0.125);
            strictEqual(flySpeed.value.floatVal, 0.125);
            const pair = (abilities as any)._getFloatWithLayer(AbilitiesIndex.FlySpeed);
            let top = AbilitiesLayer.Count as number;
            for (let layer = AbilitiesLayer.Count - 1; layer >= 0 && top === AbilitiesLayer.Count; layer--) {
                if (abilities.getAbility(layer, AbilitiesIndex.FlySpeed).type !== Ability.Type.Unset) top = layer;
            }
            strictEqual(pair.second, top);
            strictEqual(pair.first, abilities.getAbility(top, AbilitiesIndex.FlySpeed).value.floatVal);
        } finally {
            flySpeed.value.floatVal = flySpeedValue;
            flySpeed.type = flySpeedType;
        }

        // LayeredAbilities::setPlayerPermissions stores the level next to the command permissions.
        const permission = abilities.getPlayerPermissions();
        const other = permission === PlayerPermission.OPERATOR ? PlayerPermission.MEMBER : PlayerPermission.OPERATOR;
        try {
            abilities.setPlayerPermissions(other);
            strictEqual(abilities.getPlayerPermissions(), other);
            strictEqual(player.getPermissionLevel(), other);
        } finally {
            abilities.setPlayerPermissions(permission);
        }
        strictEqual(abilities.getPlayerPermissions(), permission);
    }),
);

section("player cooldown, respawn point and level", () =>
    withSimulatedPlayer(async (player, name) => {
        run(`gamemode survival @a[name=${name}]`);

        // Player::getItemCooldownLeft: throwing an ender pearl starts its 20-tick category cooldown.
        const pearl = HashedString.constructWith("ender_pearl");
        try {
            strictEqual(player.getItemCooldownLeft(pearl), 0);
            ok(run(`replaceitem entity @a[name=${name}] slot.hotbar 0 ender_pearl 2`), "replaceitem failed");
            await waitTicks(12);
            ok(player.simulateUseItemInSlot(0), "the ender pearl was not thrown");
            run(`kill @e[type=ender_pearl,${NEAR}]`);
            const left = player.getItemCooldownLeft(pearl);
            ok(left > 0 && left <= 20, `the ender pearl cooldown is ${left} ticks`);
        } finally {
            pearl.destruct();
        }

        // Player::setRespawnPosition
        const hadRespawnPosition = player.hasRespawnPosition();
        const old = player.getSpawnPosition();
        const oldPosition = [old.x, old.y, old.z];
        const oldDimension = player.getSpawnDimension();
        try {
            player.setRespawnPosition(BlockPos.create(PX + 2, 200, PZ - 2), DimensionId.Overworld);
            const position = player.getSpawnPosition();
            deepStrictEqual([position.x, position.y, position.z], [PX + 2, 200, PZ - 2]);
            strictEqual(player.getSpawnDimension(), DimensionId.Overworld);
            ok(player.hasRespawnPosition(), "the respawn position is not set");
        } finally {
            if (hadRespawnPosition) {
                player.setRespawnPosition(BlockPos.create(oldPosition[0], oldPosition[1], oldPosition[2]), oldDimension);
            } else {
                player.clearRespawnPosition();
            }
        }

        // Player::resetPlayerLevel
        player.addExperienceLevels(5);
        strictEqual(player.getExperienceLevel(), 5);
        player.resetExperienceLevels();
        strictEqual(player.getExperienceLevel(), 0);
    }),
);

section("player destroy progress", () =>
    withSimulatedPlayer(player => {
        function progress(name: string): number {
            const block = Block.create(name);
            ok(block !== null, `${name} is not a block`);
            return player.getDestroyProgress(block);
        }
        // Unbreakable blocks give 0 and blocks that break at once give 1.
        strictEqual(progress("minecraft:bedrock"), 0);
        strictEqual(progress("minecraft:torch"), 1);
        // With an empty hand: speed / destroyTime / 30, or / 100 for blocks that need a tool
        // (dirt 0.5, stone 1.5), so dirt breaks 10 times as fast as stone.
        const dirt = progress("minecraft:dirt");
        const stone = progress("minecraft:stone");
        ok(stone > 0, "stone cannot be broken");
        ok(Math.abs(dirt / stone - 10) < 1e-3, `dirt ${dirt}, stone ${stone}`);
    }),
);

section("player selected slot", () =>
    withSimulatedPlayer(async (player, name) => {
        const inventory = player.getInventory();
        ok(run(`replaceitem entity @a[name=${name}] slot.hotbar 3 dirt 2`), "replaceitem failed");
        await waitTicks(2);
        const before = inventory.getSelectedSlot();
        try {
            // Player::setSelectedSlot returns the item in the newly selected slot.
            strictEqual(player.setSelectedSlot(3).getName(), "minecraft:dirt");
            strictEqual(inventory.getSelectedSlot(), 3);
            ok(player.setSelectedSlot(9).isNull(), "a slot outside the hotbar returned an item");
            strictEqual(inventory.getSelectedSlot(), 3);
            // PlayerInventory::selectSlot accepts only hotbar slots of the inventory.
            inventory.selectSlot(5, ContainerId.Inventory);
            strictEqual(inventory.getSelectedSlot(), 5);
            inventory.selectSlot(2, ContainerId.Offhand);
            inventory.selectSlot(9, ContainerId.Inventory);
            strictEqual(inventory.getSelectedSlot(), 5);
        } finally {
            player.setSelectedSlot(before);
        }
        strictEqual(inventory.getSelectedSlot(), before);
    }),
);

section("player container tables and client record", () =>
    withSimulatedPlayer(player => {
        ok(player.playerUIContainer.vftable.equalsptr(proc["??_7PlayerUIContainer@@6B@"]), "Player::mPlayerUIContainer has another table");
        ok(player.getInventory().container.vftable.equalsptr(proc["??_7Inventory@@6B@"]), "PlayerInventory::mInventory has another table");
        // A simulated player never logged in, so the handler has no client for it.
        strictEqual(bedrockServer.serverNetworkHandler.fetchConnectionRequest(player.getNetworkIdentifier()), null);
    }),
);

section("player inventory slots", () =>
    withSimulatedPlayer(async (player, name) => {
        const inventory = player.getInventory();
        ok(run(`replaceitem entity @a[name=${name}] slot.hotbar 6 dirt 7`), "replaceitem failed");
        await waitTicks(2);
        const dirt = ItemStack.constructWith("minecraft:dirt", 1);
        try {
            strictEqual(inventory.getSlotWithItem(dirt, true, false), 6);
            // Only the inventory container (ContainerId 0) is cleared, and only slots inside it.
            inventory.clearSlot(6, ContainerId.Offhand);
            inventory.clearSlot(inventory.getContainerSize(ContainerId.Inventory), ContainerId.Inventory);
            inventory.clearSlot(-1, ContainerId.Inventory);
            strictEqual(inventory.getSlotWithItem(dirt, true, false), 6);
            strictEqual(inventory.getItem(6, ContainerId.Inventory).getAmount(), 7);

            // Player::inventoryChanged runs before the slot changes, and only when it changes.
            const changes: [boolean, number, string, number, string][] = [];
            const listener = (event: PlayerInventoryChangeEvent): void => {
                changes.push([
                    event.player.equalsptr(player),
                    event.slot,
                    event.oldItemStack.getName(),
                    event.oldItemStack.getAmount(),
                    event.newItemStack.getName(),
                ]);
            };
            events.playerInventoryChange.on(listener);
            try {
                inventory.clearSlot(6, ContainerId.Inventory);
                inventory.clearSlot(6, ContainerId.Inventory);
            } finally {
                events.playerInventoryChange.remove(listener);
            }
            deepStrictEqual(changes, [[true, 6, "minecraft:dirt", 7, "minecraft:air"]]);
            ok(inventory.getItem(6, ContainerId.Inventory).isNull(), "clearSlot left the item in the slot");
            strictEqual(inventory.getSlotWithItem(dirt, true, false), -1);
        } finally {
            dirt.destruct();
        }
    }),
);

section("player interact", () =>
    withSimulatedPlayer(async (player, name) => {
        run(`gamemode survival @a[name=${name}]`);
        const region = player.getRegion();
        const cow = Actor.summonAt(region, Vec3.create(PX + 1.5, 200, PZ + 0.5), ActorType.Cow);
        ok(cow !== null, "summonAt(Cow) returned null");
        // A cow may spawn as a calf, which cannot be milked.
        run(`event entity @e[type=cow,${NEAR}] minecraft:ageable_grow_up`);
        await waitTicks(2);

        // Player::interact returns the InteractionResult through a hidden pointer; bit 0 is success.
        strictEqual(player.simulateInteractWithActor(cow), false); // nothing in hand
        ok(run(`replaceitem entity @a[name=${name}] slot.hotbar 0 bucket 1`), "replaceitem failed");
        player.setSelectedSlot(0);
        await waitTicks(2);

        const seen: [boolean, boolean, number[]][] = [];
        const cancel = (event: PlayerInteractEvent): CANCEL => {
            seen.push([event.player.equalsptr(player), event.victim.equalsptr(cow), [event.interactPos.x, event.interactPos.y, event.interactPos.z]]);
            return CANCEL;
        };
        events.playerInteract.on(cancel);
        try {
            strictEqual(player.simulateInteractWithActor(cow), false);
        } finally {
            events.playerInteract.remove(cancel);
        }
        deepStrictEqual(seen, [[true, true, [0, 0, 0]]]);
        ok(run(`testfor @a[name=${name},hasitem={item=bucket,quantity=1}]`), "the canceled interaction used the bucket");

        let passed = 0;
        const pass = (): void => {
            passed++;
        };
        events.playerInteract.on(pass);
        try {
            strictEqual(player.simulateInteractWithActor(cow), true);
        } finally {
            events.playerInteract.remove(pass);
        }
        strictEqual(passed, 1);
        await waitTicks(1);
        ok(run(`testfor @a[name=${name},hasitem={item=milk_bucket}]`), "milking the cow gave no milk bucket");
    }),
);
