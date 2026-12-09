import { Actor, ActorDamageCause, ActorDamageSource, type ActorInitializationMethod, ActorType, DimensionId, KnockbackParameters, Mob } from "../bds/actor";
import { BlockPos, Vec3 } from "../bds/blockpos";
import { HitResult, ProjectileComponent, SplashPotionEffectSubcomponent } from "../bds/components";
import { GameMode } from "../bds/gamemode";
import { ComplexInventoryTransaction, ContainerId, HandSlot, InventorySource, InventorySourceType, ItemStack, ItemStackBase } from "../bds/inventory";
import { BedSleepingResult } from "../bds/level";
import { NetworkIdentifier, ServerNetworkHandler } from "../bds/networkidentifier";
import { MinecraftPacketIds } from "../bds/packetids";
import { CompletedUsingItemPacket, PlayerAuthInputPacket } from "../bds/packets";
import { Player, ServerPlayer, SimulatedPlayer } from "../bds/player";
import { proc } from "../bds/symbols";
import { CANCEL } from "../common";
import { AllocatedPointer, NativePointer, StaticPointer, VoidPointer } from "../core";
import { decay } from "../decay";
import { events } from "../event";
import { bedrockServer } from "../launcher";
import { makefunc } from "../makefunc";
import { bin64_t, bool_t, float32_t, int32_t, uint8_t, void_t } from "../nativetype";
import { Wrapper } from "../pointer";
import { procHacker } from "../prochacker";

export class EntityHurtEvent {
    constructor(public entity: Mob, public damage: number, public damageSource: ActorDamageSource, public knock: boolean, public ignite: boolean) {}
}

export class EntityHealthChangeEvent {
    constructor(public entity: Actor, readonly oldHealth: number, public newHealth: number) {}
}

/** @deprecated use EntityHealthChangeEvent class instead, to match the official class name*/
export const EntityHeathChangeEvent = EntityHealthChangeEvent;
/** @deprecated use EntityHealthChangeEvent class instead, to match the official class name*/
export type EntityHeathChangeEvent = EntityHealthChangeEvent;

export class EntityDieEvent {
    constructor(public entity: Mob, public damageSource: ActorDamageSource) {}
}
export class EntityStartSwimmingEvent {
    constructor(public entity: Actor) {}
}
export class EntityStartRidingEvent {
    constructor(public entity: Actor, public ride: Actor) {}
}
export class EntityStopRidingEvent {
    constructor(public entity: Actor, public exitFromRider: boolean, public actorIsBeingDestroyed: boolean, public switchingRides: boolean) {}
}
export class EntitySneakEvent {
    constructor(public entity: Actor, public isSneaking: boolean) {}
}

export class EntityCreatedEvent {
    constructor(public entity: Actor, public method: ActorInitializationMethod) {}
}

export class PlayerAttackEvent {
    constructor(public player: Player, public victim: Actor) {}
}

export class PlayerInteractEvent {
    constructor(public player: Player, public victim: Actor, public interactPos: Vec3) {}
}

export class PlayerDropItemEvent {
    constructor(public player: Player, public itemStack: ItemStack, public inContainer: boolean, public hotbarSlot?: number) {}
}

export class PlayerInventoryChangeEvent {
    constructor(public player: Player, readonly oldItemStack: ItemStack, readonly newItemStack: ItemStack, readonly slot: number) {}
}

export class PlayerRespawnEvent {
    constructor(public player: Player) {}
}

export class PlayerLevelUpEvent {
    constructor(
        public player: Player,
        /** Amount of levels upgraded */
        public levels: number,
    ) {}
}

export class PlayerJoinEvent {
    constructor(readonly player: ServerPlayer, readonly isSimulated: boolean) {}
}

export class PlayerLeftEvent {
    constructor(public player: ServerPlayer, public skipMessage: boolean) {}
}

export class PlayerPickupItemEvent {
    constructor(
        public player: Player,
        /**
         * itemActor is not ItemActor always.
         * it can be the arrow or trident.
         */
        public itemActor: Actor,
    ) {}
}
export class PlayerCritEvent {
    constructor(public player: Player, public victim: Actor) {}
}

export class PlayerUseItemEvent {
    constructor(public player: Player, public useMethod: CompletedUsingItemPacket.Actions, public consumeItem: boolean, public itemStack: ItemStack) {}
}

export class ItemUseEvent {
    constructor(public itemStack: ItemStack, public player: Player) {}
}

export class ItemUseOnBlockEvent {
    constructor(
        public itemStack: ItemStack,
        public actor: Actor,
        public x: number,
        public y: number,
        public z: number,
        public face: number,
        public clickX: number,
        public clickY: number,
        public clickZ: number,
    ) {}
}

export class PlayerJumpEvent {
    constructor(public player: Player) {}
}

export class SplashPotionHitEvent {
    constructor(public entity: Actor, public potionEffect: number) {}
}

export class ProjectileShootEvent {
    constructor(public projectile: Actor, public shooter: Actor) {}
}

export class PlayerSleepInBedEvent {
    constructor(public player: Player, public pos: BlockPos) {}
}

export class EntityConsumeTotemEvent {
    constructor(public entity: Actor, public totem: ItemStack) {}
}

export class PlayerDimensionChangeEvent {
    constructor(
        public player: ServerPlayer,
        public dimension: DimensionId,
        /** @deprecated deleted parameter */
        public useNetherPortal: boolean,
    ) {}
}

export class ProjectileHitEvent {
    constructor(public projectile: Actor, public victim: Actor | null, public result: HitResult) {}
}

export class EntityCarriedItemChangedEvent {
    constructor(public entity: Actor, public oldItemStack: ItemStackBase, public newItemStack: ItemStackBase, public handSlot: HandSlot) {}
}

export class EntityKnockbackEvent {
    constructor(
        public target: Mob,
        public source: Actor | null,
        public damage: number,
        public xd: number,
        public zd: number,
        public power: number,
        public height: number,
        public heightCap: number,
    ) {}
}

events.playerJump.setInstaller(() => {
    // BDS 1.26 has no function that runs once per jump (jump exhaustion is applied by a per-tick system), so the
    // event fires on the StartJumping input, which the client sets in the PlayerAuthInputPacket of the tick a jump starts.
    events.packetBefore(MinecraftPacketIds.PlayerAuthInput).on((pkt, ni) => {
        if (!pkt.getInput(PlayerAuthInputPacket.InputData.StartJumping)) return;
        const player = ni.getActor();
        if (player === null) return;
        events.playerJump.fire(new PlayerJumpEvent(player));
    });
});

events.playerUseItem.setInstaller(() => {
    function onPlayerUseItem(player: Player, itemStack: ItemStack, useMethod: number, consumeItem: boolean): void {
        const event = new PlayerUseItemEvent(player, useMethod, consumeItem, itemStack);
        events.playerUseItem.fire(event);
        decay(itemStack);
        return _onPlayerUseItem(event.player, event.itemStack, event.useMethod, event.consumeItem);
    }
    const _onPlayerUseItem = procHacker.hooking(
        "?useItem@Player@@UEAAXAEAVItemStackBase@@W4ItemUseMethod@@_N@Z",
        void_t,
        null,
        Player,
        ItemStack,
        int32_t,
        bool_t,
    )(onPlayerUseItem);
});

events.itemUse.setInstaller(() => {
    // ItemStack::use(Player&) is inlined into GameMode::useItem, which checks the item cooldown and
    // calls Item::use for the game mode's own player, so a replaced event.player is not used.
    // BDS 1.26.70: the function returns 8 bytes through a hidden pointer, an int32 code at +0 and at +4 the bool
    // that it returned before. When it does not use the item, the server itself writes the code 3 and false.
    function onItemUse(gameMode: GameMode, result: StaticPointer, itemStack: ItemStack, handSlot: uint8_t): StaticPointer {
        const event = new ItemUseEvent(itemStack, gameMode.actor);
        const canceled = events.itemUse.fire(event) === CANCEL;
        decay(itemStack);
        if (canceled) {
            result.setInt32(3, 0);
            result.setUint8(0, 4);
            return result;
        }
        return _onItemUse(gameMode, result, event.itemStack, handSlot);
    }
    const _onItemUse = procHacker.hooking(
        "GameMode::useItem (GameMode*, result*, ItemStack&, HandSlot)",
        StaticPointer,
        null,
        GameMode,
        StaticPointer,
        ItemStack,
        uint8_t,
    )(onItemUse);
});

events.itemUseOnBlock.setInstaller(() => {
    // InteractionResult is one byte (bit 0 success, bit 1 swing) returned through the hidden pointer;
    // ItemUsedOnEventContext (NotifyItemUsedOnEvent int, bool isFirstEvent) is passed by value in 8 bytes.
    function onItemUseOnBlock(
        itemStack: ItemStack,
        interactionResult: StaticPointer,
        actor: Actor,
        pos: BlockPos,
        face: uint8_t,
        handSlot: uint8_t,
        clickPos: Vec3,
        context: bin64_t,
    ): StaticPointer {
        const event = new ItemUseOnBlockEvent(itemStack, actor, pos.x, pos.y, pos.z, face, clickPos.x, clickPos.y, clickPos.z);
        const canceled = events.itemUseOnBlock.fire(event) === CANCEL;
        decay(itemStack);
        if (canceled) {
            interactionResult.setUint8(0);
            return interactionResult;
        }
        clickPos.x = event.clickX;
        clickPos.y = event.clickY;
        clickPos.z = event.clickZ;
        // The position is the caller's; a changed one goes to the item through a copy.
        const target = event.x === pos.x && event.y === pos.y && event.z === pos.z ? pos : BlockPos.create(event.x, event.y, event.z);
        return _onItemUseOnBlock(event.itemStack, interactionResult, event.actor, target, event.face, handSlot, clickPos, context);
    }
    const _onItemUseOnBlock = procHacker.hooking(
        "?useOn@ItemStack@@QEAA?AVInteractionResult@@AEAVActor@@AEBVBlockPos@@EW4HandSlot@@AEBVVec3@@UItemUsedOnEventContext@@@Z",
        StaticPointer,
        null,
        ItemStack,
        StaticPointer,
        Actor,
        BlockPos,
        uint8_t,
        uint8_t,
        Vec3,
        bin64_t,
    )(onItemUseOnBlock);
});

const HURT_PARAMETERS_SIZE = 0x18;
/** Fills an ActorHurtResult (16 bytes) with "not hurt": type 0, no damage amount, no knockback. */
function writeNotHurt(result: StaticPointer): StaticPointer {
    result.setInt32(0, 0);
    result.setInt32(0, 4);
    result.setInt32(0, 8);
    result.setInt32(0, 12);
    return result;
}

events.playerCrit.setInstaller(() => {
    // Player::attack calls emitCriticalHitParticles(target, 55) when the hit is critical.
    function onPlayerCrit(player: Player, victim: Actor, particleCount: number): void {
        const event = new PlayerCritEvent(player, victim);
        events.playerCrit.fire(event);
        return _onPlayerCrit(player, victim, particleCount);
    }
    const _onPlayerCrit = procHacker.hooking("?emitCriticalHitParticles@Player@@UEAAXAEBVActor@@H@Z", void_t, null, Player, Actor, int32_t)(onPlayerCrit);
});

events.entityHurt.setInstaller(() => {
    // Mob::_hurt returns an ActorHurtResult through a hidden pointer and takes HurtParameters,
    // whose first two bytes are the knockback and ignition flags.
    function onEntityHurt(entity: Mob, result: StaticPointer, actorDamageSource: ActorDamageSource, damage: number, params: StaticPointer): StaticPointer {
        const event = new EntityHurtEvent(entity, damage, actorDamageSource, params.getBoolean(0), params.getBoolean(1));
        const canceled = events.entityHurt.fire(event) === CANCEL;
        decay(actorDamageSource);
        if (canceled) {
            return writeNotHurt(result);
        }
        const changed = new AllocatedPointer(HURT_PARAMETERS_SIZE);
        changed.copyFrom(params, HURT_PARAMETERS_SIZE);
        changed.setBoolean(event.knock, 0);
        changed.setBoolean(event.ignite, 1);
        return _onEntityHurt(event.entity, result, event.damageSource, event.damage, changed);
    }
    const _onEntityHurt = procHacker.hooking(
        "?_hurt@Mob@@MEAA?AVActorHurtResult@@AEBVActorDamageSource@@MAEBUHurtParameters@@@Z",
        StaticPointer,
        null,
        Mob,
        StaticPointer,
        ActorDamageSource,
        float32_t,
        StaticPointer,
    )(onEntityHurt);
});

events.entityHealthChange.setInstaller(() => {
    // HealthAttributeDelegate keeps its Mob at +0x18. change() returns the health to apply as a
    // std::optional<float> through the pointer passed as the second argument. BDS 1.26.70 added a sixth
    // argument, a pointer that the function reads a flag from; it passes through unchanged.
    function onEntityHealthChange(
        attributeDelegate: NativePointer,
        result: StaticPointer,
        oldHealth: number,
        newHealth: number,
        attributeBuffInfo: VoidPointer,
        arg6: VoidPointer,
    ): StaticPointer {
        const actor = Actor[makefunc.getFromParam](attributeDelegate, 0x18);
        const event = new EntityHealthChangeEvent(actor, oldHealth, newHealth);
        events.entityHealthChange.fire(event);
        attributeDelegate.setPointer(event.entity, 0x18);
        return _onEntityHealthChange(attributeDelegate, result, event.oldHealth, event.newHealth, attributeBuffInfo, arg6);
    }
    const _onEntityHealthChange = procHacker.hooking(
        "HealthAttributeDelegate::change (HealthAttributeDelegate*, std::optional<float>*, float, float, AttributeBuff const&, arg6*)",
        StaticPointer,
        null,
        NativePointer,
        StaticPointer,
        float32_t,
        float32_t,
        VoidPointer,
        VoidPointer,
    )(onEntityHealthChange);
});

events.entityDie.setInstaller(() => {
    function onEntityDie(entity: Mob, damageSource: ActorDamageSource): boolean {
        const event = new EntityDieEvent(entity, damageSource);
        events.entityDie.fire(event);
        decay(damageSource);
        return _onEntityDie(event.entity, event.damageSource);
    }
    const _onEntityDie = procHacker.hooking("?die@Mob@@UEAAXAEBVActorDamageSource@@@Z", bool_t, null, Mob, ActorDamageSource)(onEntityDie);
});

events.entityStartSwimming.setInstaller(() => {
    function onEntityStartSwimming(entity: Actor): void {
        const event = new EntityStartSwimmingEvent(entity);
        const canceled = events.entityStartSwimming.fire(event) === CANCEL;
        if (!canceled) {
            return _onEntityStartSwimming(event.entity);
        }
    }
    function onPlayerStartSwimming(entity: Player): void {
        const event = new EntityStartSwimmingEvent(entity);
        const canceled = events.entityStartSwimming.fire(event) === CANCEL;
        if (!canceled) {
            return _onPlayerStartSwimming(event.entity as Player);
        }
    }
    const _onEntityStartSwimming = procHacker.hooking("?startSwimming@Actor@@UEAAXXZ", void_t, null, Actor)(onEntityStartSwimming);
    const _onPlayerStartSwimming = procHacker.hooking("?startSwimming@Player@@UEAAXXZ", void_t, null, Player)(onPlayerStartSwimming);
});

events.entityStartRiding.setInstaller(() => {
    function onEntityStartRiding(entity: Actor, ride: Actor, forceRiding: boolean): boolean {
        const event = new EntityStartRidingEvent(entity, ride);
        const canceled = events.entityStartRiding.fire(event) === CANCEL;
        if (canceled) {
            return false;
        }
        return _onEntityStartRiding(event.entity, event.ride, forceRiding);
    }
    const _onEntityStartRiding = procHacker.hooking("?startRiding@Actor@@UEAA_NAEAV1@_N@Z", bool_t, null, Actor, Actor, bool_t)(onEntityStartRiding);
});

events.entityStopRiding.setInstaller(() => {
    // Actor::stopRiding(exitFromPassenger, actorIsBeingDestroyed, switchingVehicles, isBeingTeleported);
    // the event does not expose the last flag, so it is passed through unchanged.
    function onEntityStopRiding(entity: Actor, exitFromRider: boolean, actorIsBeingDestroyed: boolean, switchingRides: boolean, isBeingTeleported: boolean): void {
        const event = new EntityStopRidingEvent(entity, exitFromRider, actorIsBeingDestroyed, switchingRides);
        const canceled = events.entityStopRiding.fire(event) === CANCEL;
        if (canceled) {
            return;
        }
        return _onEntityStopRiding(event.entity, event.exitFromRider, event.actorIsBeingDestroyed, event.switchingRides, isBeingTeleported);
    }
    const _onEntityStopRiding = procHacker.hooking("?stopRiding@Actor@@QEAAX_N000@Z", void_t, null, Actor, bool_t, bool_t, bool_t, bool_t)(onEntityStopRiding);
});

events.entitySneak.setInstaller(() => {
    events.packetBefore(MinecraftPacketIds.PlayerAuthInput).on((pkt, ni) => {
        const player = ni.getActor()!;
        if (pkt.getInput(PlayerAuthInputPacket.InputData.StartSneaking)) {
            events.entitySneak.fire(new EntitySneakEvent(player, true));
        } else if (pkt.getInput(PlayerAuthInputPacket.InputData.StopSneaking)) {
            events.entitySneak.fire(new EntitySneakEvent(player, false));
        }
    });
});

events.entityCreated.setInstaller(() => {
    // ActorEventCoordinator subscribes this std::function body to the actor manager's post-reload
    // publisher, which runs for every actor added to the level. It receives the function object, the
    // actor and a reference to the one-byte ActorInitializationMethod, and notifies the actor listeners.
    function onEntityCreated(subscriber: VoidPointer, entity: Actor, methodRef: StaticPointer): void {
        const event = new EntityCreatedEvent(entity, methodRef.getUint8(0) as ActorInitializationMethod);
        _onEntityCreated(subscriber, event.entity, methodRef);
        events.entityCreated.fire(event);
    }
    const _onEntityCreated = procHacker.hooking(
        "ActorEventCoordinator::sendActorCreated (post-reload actor subscriber)",
        void_t,
        null,
        VoidPointer,
        Actor,
        StaticPointer,
    )(onEntityCreated);
});

events.playerAttack.setInstaller(() => {
    // Player::attack(Actor&, ActorDamageCause const&, AttackParameters const&) returns an ActorHurtResult through a
    // hidden pointer. Every attack ends here: the attack of a client comes from GameMode::attack, which calls this
    // overload directly, and the virtual Player::attack(Actor&, ActorDamageCause const&) only adds the default
    // parameters and calls it too.
    function onPlayerAttack(player: Player, result: StaticPointer, victim: Actor, cause: Wrapper<ActorDamageCause>, parameters: StaticPointer): StaticPointer {
        const event = new PlayerAttackEvent(player, victim);
        const canceled = events.playerAttack.fire(event) === CANCEL;
        if (canceled) {
            return writeNotHurt(result);
        }
        return _onPlayerAttack(event.player, result, event.victim, cause, parameters);
    }
    const _onPlayerAttack = procHacker.hooking(
        "?attack@Player@@QEAA?AVActorHurtResult@@AEAVActor@@AEBW4ActorDamageCause@@AEBUAttackParameters@1@@Z",
        StaticPointer,
        null,
        Player,
        StaticPointer,
        Actor,
        Wrapper.make(int32_t),
        StaticPointer,
    )(onPlayerAttack);
});

events.playerInteract.setInstaller(() => {
    // Player::interact returns an InteractionResult (one byte, bit 0 success, bit 1 swing) through a hidden pointer.
    function onPlayerInteract(player: Player, result: StaticPointer, victim: Actor, interactPos: Vec3, handSlot: HandSlot): StaticPointer {
        const event = new PlayerInteractEvent(player, victim, interactPos);
        const canceled = events.playerInteract.fire(event) === CANCEL;
        if (canceled) {
            result.setUint8(0);
            return result;
        }
        return _onPlayerInteract(event.player, result, event.victim, event.interactPos, handSlot);
    }
    const _onPlayerInteract = procHacker.hooking(
        "?interact@Player@@QEAA?AVInteractionResult@@AEAVActor@@AEBVVec3@@W4HandSlot@@@Z",
        StaticPointer,
        null,
        Player,
        StaticPointer,
        Actor,
        Vec3,
        uint8_t,
    )(onPlayerInteract);
});

const hasOpenContainer = Symbol("hasOpenContainer");

events.playerDropItem.setInstaller(() => {
    events.packetBefore(MinecraftPacketIds.InventoryTransaction).on((pk, ni) => {
        const transaction = pk.transaction;
        if (transaction === null) return; // nullable
        if (transaction.type === ComplexInventoryTransaction.Type.NormalTransaction) {
            const src = InventorySource.create(ContainerId.Inventory, InventorySourceType.ContainerInventory);
            const actions = transaction.data.getActions(src);
            if (actions.length === 1) {
                const player = ni.getActor()!;
                const slot = actions[0].slot;
                const itemStack = player.getInventory().getItem(slot, ContainerId.Inventory);
                const event = new PlayerDropItemEvent(player, itemStack, false, slot);
                const canceled = events.playerDropItem.fire(event) === CANCEL;
                decay(itemStack);
                if (canceled) {
                    player.sendInventory();
                    return CANCEL;
                }
            }
        }
    });
    events.packetSend(MinecraftPacketIds.ContainerOpen).on((pk, ni) => {
        const player = ni.getActor()!;
        (player as any)[hasOpenContainer] = true;
    });
    events.packetSend(MinecraftPacketIds.ContainerClose).on((pk, ni) => {
        const player = ni.getActor()!;
        (player as any)[hasOpenContainer] = false;
    });
    function onPlayerDropItem(player: Player, itemStack: ItemStack, randomly: boolean): boolean {
        if ((player as any)[hasOpenContainer]) {
            const event = new PlayerDropItemEvent(player, itemStack, true);
            const canceled = events.playerDropItem.fire(event) === CANCEL;
            decay(itemStack);
            if (canceled) {
                return false;
            }
            return _onPlayerDropItem(event.player, event.itemStack, randomly);
        }
        return _onPlayerDropItem(player, itemStack, randomly);
    }
    const _onPlayerDropItem = procHacker.hooking("?drop@Player@@UEAA_NAEBVItemStack@@_N@Z", bool_t, null, Player, ItemStack, bool_t)(onPlayerDropItem);
});

events.playerInventoryChange.setInstaller(() => {
    function onPlayerInventoryChange(
        player: Player,
        container: VoidPointer,
        slot: number,
        oldItemStack: ItemStack,
        newItemStack: ItemStack,
        unknown: boolean,
    ): void {
        const event = new PlayerInventoryChangeEvent(player, oldItemStack, newItemStack, slot);
        events.playerInventoryChange.fire(event);
        decay(oldItemStack);
        decay(newItemStack);
        return _onPlayerInventoryChange(event.player, container, event.slot, event.oldItemStack, event.newItemStack, unknown);
    }
    const _onPlayerInventoryChange = procHacker.hooking(
        "?inventoryChanged@Player@@QEAAXAEAVContainer@@HAEBVItemStack@@1_N@Z",
        void_t,
        null,
        Player,
        VoidPointer,
        int32_t,
        ItemStack,
        ItemStack,
        bool_t,
    )(onPlayerInventoryChange);
});

events.playerRespawn.setInstaller(() => {
    function onPlayerRespawn(player: Player): void {
        const event = new PlayerRespawnEvent(player);
        events.playerRespawn.fire(event);
        return _onPlayerRespawn(event.player);
    }
    const _onPlayerRespawn = procHacker.hooking("?respawn@Player@@UEAAXXZ", void_t, null, Player)(onPlayerRespawn);
});

events.playerLevelUp.setInstaller(() => {
    function onPlayerLevelUp(player: Player, levels: int32_t): void {
        const event = new PlayerLevelUpEvent(player, levels);
        const canceled = events.playerLevelUp.fire(event) === CANCEL;
        if (canceled) {
            return;
        }
        return _onPlayerLevelUp(event.player, event.levels);
    }
    const _onPlayerLevelUp = procHacker.hooking("?addLevels@Player@@UEAAXH@Z", void_t, null, Player, int32_t)(onPlayerLevelUp);
});

const initializedPacketHandler = "ServerNetworkHandler::handle(SetLocalPlayerAsInitializedPacket)";
const hasInitializedPacketHandler = initializedPacketHandler in proc;
events.packetBefore(MinecraftPacketIds.SetLocalPlayerAsInitialized).on((pk, ni) => {
    const player = hasInitializedPacketHandler ? bedrockServer.serverNetworkHandler._getServerPlayer(ni, pk.as(StaticPointer).getUint8(0x10)) : ni.getActor();
    if (player === null) return CANCEL;
});

events.playerJoin.setInstaller(() => {
    if (hasInitializedPacketHandler) {
        // 1.26.66 inlines the flag write in two paths. The network handler receives
        // the secondary callback base and looks up the player using the packet's sender subclient.
        const handle = procHacker.hooking(
            initializedPacketHandler,
            void_t,
            null,
            StaticPointer,
            StaticPointer,
            StaticPointer,
        )((callback, identifier, packet) => {
            const handler = callback.subAs(ServerNetworkHandler, 0x10);
            const player = handler._getServerPlayer(identifier.as(NetworkIdentifier), packet.getUint8(0x10));
            if (player !== null && !player.as(StaticPointer).getBoolean(0xe1f)) {
                events.playerJoin.fire(new PlayerJoinEvent(player, false));
            }
            handle(callback, identifier, packet);
        });
        // Simulated players set the same flag immediately before their initial spawn.
        const doInitialSpawn = procHacker.hooking(
            "?doInitialSpawn@ServerPlayer@@QEAAXXZ",
            void_t,
            null,
            ServerPlayer,
        )(player => {
            if (player instanceof SimulatedPlayer) events.playerJoin.fire(new PlayerJoinEvent(player, true));
            doInitialSpawn(player);
        });
        return;
    }
    const setLocalPlayerAsInitialized = procHacker.hooking(
        "?setLocalPlayerAsInitialized@ServerPlayer@@QEAAXXZ",
        void_t,
        null,
        ServerPlayer,
    )(player => {
        const event = new PlayerJoinEvent(player, player instanceof SimulatedPlayer);
        events.playerJoin.fire(event);
        return setLocalPlayerAsInitialized(player);
    });
});

events.playerPickupItem.setInstaller(() => {
    function onPlayerPickupItem(player: Player, itemActor: Actor, orgCount: number, favoredSlot: number): boolean {
        const event = new PlayerPickupItemEvent(player, itemActor);
        const canceled = events.playerPickupItem.fire(event) === CANCEL;
        if (canceled) {
            return false;
        }
        return _onPlayerPickupItem(event.player, event.itemActor, orgCount, favoredSlot);
    }
    const _onPlayerPickupItem = procHacker.hooking("?take@Player@@QEAA_NAEAVActor@@HH@Z", bool_t, null, Player, Actor, int32_t, int32_t)(onPlayerPickupItem);
});

events.playerLeft.setInstaller(() => {
    function onPlayerLeft(networkSystem: ServerNetworkHandler, player: ServerPlayer, skipMessage: boolean): void {
        const event = new PlayerLeftEvent(player, skipMessage);
        events.playerLeft.fire(event);
        return _onPlayerLeft(networkSystem, event.player, event.skipMessage);
    }
    const _onPlayerLeft = procHacker.hooking(
        "?_onPlayerLeft@ServerNetworkHandler@@AEAAXPEAVServerPlayer@@_N@Z",
        void_t,
        null,
        ServerNetworkHandler,
        ServerPlayer,
        bool_t,
    )(onPlayerLeft);
});

// BDS 1.26 inlines SimulatedPlayer::simulateDisconnect into every caller (script API, GameTest, BDSX)
// as ServerPlayer::disconnect, remove and setGameTestHelper. Network players reach disconnect from
// _onPlayerLeft, which fires its own event.
const _onServerPlayerDisconnect = procHacker.hooking(
    "?disconnect@ServerPlayer@@QEAAXXZ",
    void_t,
    null,
    ServerPlayer,
)(player => {
    if (player instanceof SimulatedPlayer) {
        const event = new PlayerLeftEvent(player, false /** disconnecting SimulatedPlayer doesn't send any message.*/);
        events.playerLeft.fire(event);
    }
    _onServerPlayerDisconnect(player);
});

events.splashPotionHit.setInstaller(() => {
    // ThrownPotionEffectSubcomponent::doOnHitEffect applies the potion whose id is at +8 of the subcomponent. When
    // the projectile is a splash potion (ActorType.ThrownPotion), it first copies that id from the projectile's
    // AUX_VALUE_DATA (SynchedActorData item 36, a short), or 0 without the item, so a changed id goes through
    // that item for the duration of the call.
    const AUX_VALUE_DATA = 36;
    /** The AUX_VALUE_DATA item that the game reads the potion id from, or null if it does not read one. */
    function getPotionIdItem(projectile: Actor): NativePointer | null {
        if (projectile.getEntityTypeId() !== ActorType.ThrownPotion) return null;
        // Actor+0x150 points to SynchedActorData, which starts with its DataItem* vector. A DataItem keeps its
        // type at +8 (1 = short) and a short value at +0xc.
        const data = (projectile as any as StaticPointer).getNullablePointer(0x150);
        if (data === null) return null;
        const begin = data.getNullablePointer(0);
        const end = data.getNullablePointer(8);
        if (begin === null || end === null || end.subptr(begin) <= AUX_VALUE_DATA * 8) return null;
        const item = begin.getNullablePointer(AUX_VALUE_DATA * 8);
        return item !== null && item.getUint8(8) === 1 ? item : null;
    }
    function getPotionId(subcomponent: SplashPotionEffectSubcomponent, projectile: Actor): number {
        if (projectile.getEntityTypeId() !== ActorType.ThrownPotion) return subcomponent.potionEffect;
        const item = getPotionIdItem(projectile);
        return item !== null ? item.getInt16(0xc) : 0;
    }
    function onSplashPotionHit(splashPotionEffectSubcomponent: SplashPotionEffectSubcomponent, entity: Actor, projectileComponent: ProjectileComponent): void {
        const event = new SplashPotionHitEvent(entity, getPotionId(splashPotionEffectSubcomponent, entity));
        const canceled = events.splashPotionHit.fire(event) === CANCEL;
        if (!canceled) {
            const item = getPotionIdItem(event.entity);
            if (item !== null) {
                const stored = item.getInt16(0xc);
                item.setInt16(event.potionEffect, 0xc);
                try {
                    _onSplashPotionHit(splashPotionEffectSubcomponent, event.entity, projectileComponent);
                } finally {
                    item.setInt16(stored, 0xc);
                }
            } else {
                splashPotionEffectSubcomponent.potionEffect = event.potionEffect;
                _onSplashPotionHit(splashPotionEffectSubcomponent, event.entity, projectileComponent);
            }
        }
        decay(splashPotionEffectSubcomponent);
    }
    const _onSplashPotionHit = procHacker.hooking(
        "?doOnHitEffect@ThrownPotionEffectSubcomponent@@UEAAXAEAVActor@@AEAVProjectileComponent@@@Z",
        void_t,
        null,
        SplashPotionEffectSubcomponent,
        Actor,
        ProjectileComponent,
    )(onSplashPotionHit);
});

events.projectileShoot.setInstaller(() => {
    function onProjectileShoot(projectileComponent: ProjectileComponent, projectile: Actor, shooter: Actor): void {
        const event = new ProjectileShootEvent(projectile, shooter);
        events.projectileShoot.fire(event);
        decay(projectileComponent);
        return _onProjectileShoot(projectileComponent, event.projectile, event.shooter);
    }
    const _onProjectileShoot = procHacker.hooking(
        "?shoot@ProjectileComponent@@QEAAXAEAVActor@@0@Z",
        void_t,
        null,
        ProjectileComponent,
        Actor,
        Actor,
    )(onProjectileShoot);
    // TODO: hook ?shoot@ProjectileComponent@@QEAAXAEAVActor@@AEBVVec3@@MM1PEAV2@@Z instead
});

events.playerSleepInBed.setInstaller(() => {
    // The two trailing arguments (a flag and a float) are passed through unchanged.
    function onPlayerSleepInBed(player: Player, pos: BlockPos, flag: boolean, value: number): number {
        const event = new PlayerSleepInBedEvent(player, pos);
        const canceled = events.playerSleepInBed.fire(event) === CANCEL;
        decay(pos);
        if (canceled) {
            return BedSleepingResult.OTHER_PROBLEM;
        }
        return _onPlayerSleepInBed(event.player, event.pos, flag, value);
    }
    const _onPlayerSleepInBed = procHacker.hooking(
        "?startSleepInBed@Player@@UEAA?AW4BedSleepingResult@@AEBVBlockPos@@_NM@Z",
        uint8_t,
        null,
        Player,
        BlockPos,
        bool_t,
        float32_t,
    )(onPlayerSleepInBed);
});

events.entityConsumeTotem.setInstaller(() => {
    function onConsumeTotem(entity: Actor): boolean {
        const event = new EntityConsumeTotemEvent(entity, entity.getEquippedTotem());
        events.entityConsumeTotem.fire(event);
        return _onConsumeTotem(entity);
    }
    const _onConsumeTotem = procHacker.hooking("?consumeTotem@Actor@@UEAA_NXZ", bool_t, null, Actor)(onConsumeTotem);
});

events.playerDimensionChange.setInstaller(() => {
    function onPlayerDimensionChange(player: ServerPlayer, dimension: DimensionId): void {
        const event = new PlayerDimensionChangeEvent(player, dimension, false);
        const canceled = events.playerDimensionChange.fire(event) === CANCEL;
        if (canceled) {
            return;
        }
        return _onPlayerDimensionChange(player, event.dimension);
    }
    const _onPlayerDimensionChange = procHacker.hooking(
        "?changeDimension@ServerPlayer@@UEAAXUDimensionType@@@Z",
        void_t,
        null,
        ServerPlayer,
        int32_t,
    )(onPlayerDimensionChange);
});

events.projectileHit.setInstaller(() => {
    const onProjectileHit = procHacker.hooking(
        "?onHit@ProjectileComponent@@QEAAXAEAVActor@@AEBVHitResult@@@Z",
        void_t,
        null,
        ProjectileComponent,
        Actor,
        HitResult,
    )((projectileComponent, projectile, result) => {
        const event = new ProjectileHitEvent(projectile, result.getEntity(), result);
        events.projectileHit.fire(event);
        decay(projectileComponent);
        decay(result);
        return onProjectileHit(projectileComponent, event.projectile, event.result);
    });
});

// TODO: implement
// const sendActorCarriedItemChanged = procHacker.hooking(
//     "?sendActorCarriedItemChanged@ActorEventCoordinator@@QEAAXAEAVActor@@AEBVItemInstance@@1W4HandSlot@@@Z",
//     void_t,
//     null,
//     VoidPointer, // this, ActorEventCoordinator
//     Actor,
//     ItemStackBase, // Actually ItemInstance which extends ItemStackBase without additional fields
//     ItemStackBase,
//     int32_t,
// )((self, entity, oldItemStack, newItemStack, handSlot) => {
//     const event = new EntityCarriedItemChangedEvent(entity, oldItemStack, newItemStack, handSlot);
//     events.entityCarriedItemChanged.fire(event);
//     decay(oldItemStack);
//     decay(newItemStack);
//     return sendActorCarriedItemChanged(self, entity, oldItemStack, newItemStack, handSlot);
// });

events.entityKnockback.setInstaller(() => {
    function onEntityKnockback(target: Mob, source: Actor | null, damage: float32_t, xd: float32_t, zd: float32_t, params: KnockbackParameters): void {
        const event = new EntityKnockbackEvent(target, source, damage, xd, zd, params.horizontalPower, params.verticalPower, params.heightCap);
        if (events.entityKnockback.fire(event) === CANCEL) return;
        if (!Object.is(event.power, params.horizontalPower) || !Object.is(event.height, params.verticalPower) || !Object.is(event.heightCap, params.heightCap)) {
            // Preserve the caller's const parameters, including the native slowdown, flags, and extra knockback.
            params = KnockbackParameters.construct(params);
            params.horizontalPower = event.power;
            params.verticalPower = event.height;
            params.heightCap = event.heightCap;
        }
        _onEntityKnockback(target, source, damage, event.xd, event.zd, params);
    }
    const _onEntityKnockback = procHacker.hooking(
        "?knockback@Mob@@UEAAXPEAVActor@@MMMAEBUKnockbackParameters@@@Z",
        void_t,
        null,
        Mob,
        Actor,
        float32_t,
        float32_t,
        float32_t,
        KnockbackParameters,
    )(onEntityKnockback);
});
