import { Actor } from "../bds/actor";
import { asm, Register } from "../assembler";
import { Block, BlockLegacy, BlockSource, ButtonBlock, ChestBlock, ChestBlockActor, PistonAction as PistonActorInBlockModule, PistonBlockActor } from "../bds/block";
import { BlockPos, Vec3 } from "../bds/blockpos";
import { GameMode } from "../bds/gamemode";
import { ItemStack } from "../bds/inventory";
import { Player, ServerPlayer } from "../bds/player";
import { VanillaServerGameplayEventListener } from "../bds/server";
import { proc } from "../bds/symbols";
import { CANCEL } from "../common";
import { StaticPointer, VoidPointer } from "../core";
import { decay } from "../decay";
import { events } from "../event";
import { makefunc } from "../makefunc";
import { AbstractClass } from "../nativeclass";
import { bool_t, float32_t, int32_t, uint8_t, void_t } from "../nativetype";
import { procHacker } from "../prochacker";

export class BlockDestroyEvent {
    constructor(
        public player: ServerPlayer,
        public blockPos: BlockPos,
        public blockSource: BlockSource,
        public itemStack: ItemStack,
        /**
         * controls whether the server sends a deny effect, and is always 0 in all cases with the destroyer being a player
         * @deprecated not implemented
         */
        public generateParticle: boolean,
    ) {}
}

export class BlockDestructionStartEvent {
    constructor(public player: ServerPlayer, public blockPos: BlockPos) {}
}

export class BlockPlaceEvent {
    constructor(public player: ServerPlayer, public block: Block, public blockSource: BlockSource, public blockPos: BlockPos) {}
}

export class PistonCheckEvent {
    constructor(
        public blockPos: BlockPos,
        public blockSource: BlockSource,
        public action: PistonActorInBlockModule,
        public affectedBlocks: BlockPos[],
        public facingDirection: BlockPos,
    ) {}
}

/** @deprecated import it from bdsx/bds/block.ts */
export const PistonAction = PistonActorInBlockModule;
/** @deprecated import it from bdsx/bds/block.ts */
export type PistonAction = PistonActorInBlockModule;

export class PistonMoveEvent {
    constructor(
        public blockPos: BlockPos,
        public blockSource: BlockSource,
        public action: PistonActorInBlockModule,
        public affectedBlocks: BlockPos[],
        public facingDirection: BlockPos,
    ) {}
}

export class FarmlandDecayEvent {
    constructor(public block: Block, public blockPos: BlockPos, public blockSource: BlockSource, public culprit: Actor) {}
}

export class CampfireTryLightFire {
    constructor(public blockPos: BlockPos, public blockSource: BlockSource, public actor: Actor) {}
}

export class CampfireTryDouseFire {
    constructor(public blockPos: BlockPos, public blockSource: BlockSource, public actor: Actor) {}
}

export class ButtonPressEvent {
    constructor(public buttonBlock: ButtonBlock, public player: Player, public blockPos: BlockPos, public playerOrientation: number) {}
}

export class ChestOpenEvent {
    constructor(public chestBlock: ChestBlock, public player: Player, public blockPos: BlockPos, public face: number) {}
}

export class ChestPairEvent {
    /**
     * @param lead - Whether the chest is the lead chest.
     */
    constructor(readonly chest: ChestBlockActor, readonly chest2: ChestBlockActor, readonly lead: boolean) {}
}

events.blockDestroy.setInstaller(() => {
    // On 1.26 SurvivalMode checks the trial restrictions, then tail-calls GameMode::destroyBlock.
    const destroyBlock = procHacker.hooking(
        "?destroyBlock@GameMode@@UEAA_NAEBVBlockPos@@E@Z",
        bool_t,
        null,
        GameMode,
        BlockPos,
        uint8_t,
    )((gamemode, blockPos, face): boolean => {
        const player = gamemode.actor;
        const blockSource = player.getRegion();
        const itemStack = player.getMainhandSlot();
        try {
            if (player.isCreative()) {
                const item = itemStack.getItem();
                if (item !== null && !item.canDestroyInCreative()) return destroyBlock(gamemode, blockPos, face);
            }
            const event = new BlockDestroyEvent(player, blockPos, blockSource, itemStack, false);
            if (events.blockDestroy.fire(event) === CANCEL) return false;
            return destroyBlock(gamemode, event.blockPos, face);
        } finally {
            decay(blockPos);
            decay(blockSource);
            decay(itemStack);
        }
    });
});

events.blockDestructionStart.setInstaller(() => {
    function onBlockDestructionStart(player: ServerPlayer, blockPos: BlockPos, face: int32_t): void {
        const event = new BlockDestructionStartEvent(player, blockPos);
        events.blockDestructionStart.fire(event);
        decay(blockPos);
        return _onBlockDestructionStart(event.player, event.blockPos, face);
    }
    // ServerPlayerBlockUseHandler::onStartDestroyBlock(ServerPlayer&, BlockPos const&, int face) handles
    // PlayerActionType::StartDestroyBlock from players and simulated players.
    const _onBlockDestructionStart = procHacker.hooking(
        "?onStartDestroyBlock@ServerPlayerBlockUseHandler@@YAXAEAVServerPlayer@@AEBVBlockPos@@H@Z",
        void_t,
        null,
        ServerPlayer,
        BlockPos,
        int32_t,
    )(onBlockDestructionStart);
});

events.blockPlace.setInstaller(() => {
    function onBlockPlace(
        blockSource: BlockSource,
        block: Block,
        blockPos: BlockPos,
        facing: number,
        actor: Actor | null,
        ignoreEntities: boolean,
        unknown: Vec3,
    ): boolean {
        const ret = _onBlockPlace(blockSource, block, blockPos, facing, actor, ignoreEntities, unknown);
        if (!(actor instanceof ServerPlayer)) return ret; // some mobs can call it. ignore all except players.
        if (!ret) return false;
        const event = new BlockPlaceEvent(actor, block, blockSource, blockPos);
        const canceled = events.blockPlace.fire(event) === CANCEL;
        decay(blockSource);
        decay(block);
        decay(blockPos);
        if (canceled) {
            return false;
        } else {
            return ret;
        }
    }
    const _onBlockPlace = procHacker.hooking(
        "?mayPlace@BlockSource@@QEAA_NAEBVBlock@@AEBVBlockPos@@EPEAVActor@@_NVVec3@@@Z",
        bool_t,
        null,
        BlockSource,
        Block,
        BlockPos,
        int32_t,
        Actor,
        bool_t,
        Vec3,
    )(onBlockPlace);
});

events.pistonCheck.setInstaller(() => {
    const _onPistonCheck = procHacker.hooking(
        "?_attachedBlockWalker@PistonBlockActor@@AEAA_NAEAVBlockSource@@AEBVBlockPos@@EE@Z",
        bool_t,
        null,
        PistonBlockActor,
        BlockSource,
        BlockPos,
        uint8_t,
        uint8_t,
    )((self, blockSource, blockPos, uNum1, uNum2) => {
        const event = new PistonCheckEvent(blockPos, blockSource, self.action, self.getAttachedBlocks(), self.getFacingDir(blockSource));
        const canceled = events.pistonCheck.fire(event) === CANCEL;
        decay(self);
        decay(blockPos);
        decay(blockSource);
        if (canceled) return false;
        else return _onPistonCheck(self, event.blockSource, event.blockPos, uNum1, uNum2);
    });
});

events.pistonMove.setInstaller(() => {
    function onPistonMove(this: PistonBlockActor, blockSource: BlockSource): void_t {
        const event = new PistonMoveEvent(this.getPosition(), blockSource, this.action, this.getAttachedBlocks(), this.getFacingDir(blockSource));
        events.pistonMove.fire(event);
        decay(this);
        decay(blockSource);
        return _onPistonMove.call(this, event.blockSource);
    }
    const _onPistonMove = procHacker.hooking(
        "?_spawnMovingBlocks@PistonBlockActor@@AEAAXAEAVBlockSource@@@Z",
        void_t,
        { this: PistonBlockActor },
        BlockSource,
    )(onPistonMove);
});

events.farmlandDecay.setInstaller(() => {
    function onFarmlandDecay(block: Block, blockSource: BlockSource, blockPos: BlockPos, culprit: Actor, fallDistance: float32_t): void_t {
        const event = new FarmlandDecayEvent(block, blockPos, blockSource, culprit);
        const canceled = events.farmlandDecay.fire(event) === CANCEL;
        decay(block);
        decay(blockSource);
        decay(blockPos);
        if (!canceled) {
            return _onFarmlandDecay(event.block, event.blockSource, event.blockPos, event.culprit, fallDistance);
        }
    }
    const _onFarmlandDecay = procHacker.hooking(
        "?transformOnFall@FarmBlock@@UEBAXAEAVBlockSource@@AEBVBlockPos@@PEAVActor@@M@Z",
        void_t,
        null,
        Block,
        BlockSource,
        BlockPos,
        Actor,
        float32_t,
    )(onFarmlandDecay);
});

events.campfireLight.setInstaller(() => {
    function onCampfireTryLightFire(blockSource: BlockSource, blockPos: BlockPos, actor: Actor): bool_t {
        const event = new CampfireTryLightFire(blockPos, blockSource, actor);
        const canceled = events.campfireLight.fire(event) === CANCEL;
        decay(blockSource);
        decay(blockPos);
        if (canceled) return false;
        else return _CampfireTryLightFire(event.blockSource, event.blockPos, event.actor);
    }
    const _CampfireTryLightFire = procHacker.hooking(
        "?tryLightFire@CampfireBlock@@SA_NAEAVBlockSource@@AEBVBlockPos@@PEAVActor@@@Z",
        bool_t,
        null,
        BlockSource,
        BlockPos,
        Actor,
    )(onCampfireTryLightFire);
});

events.campfireDouse.setInstaller(() => {
    function onCampfireTryDouseFire(blockSource: BlockSource, blockPos: BlockPos, actor: Actor, needsWater: bool_t): bool_t {
        const event = new CampfireTryDouseFire(blockPos, blockSource, actor);
        const canceled = events.campfireDouse.fire(event) === CANCEL;
        decay(blockSource);
        decay(blockPos);
        if (canceled) return false;
        else return _CampfireTryDouseFire(event.blockSource, event.blockPos, event.actor, needsWater);
    }

    // CampfireBlock::tryDouseFire(BlockSource&, BlockPos const&, Actor* sourceActor, bool needsWater)
    const _CampfireTryDouseFire = procHacker.hooking(
        "?tryDouseFire@CampfireBlock@@SA_NAEAVBlockSource@@AEBVBlockPos@@PEAVActor@@_N@Z",
        bool_t,
        null,
        BlockSource,
        BlockPos,
        Actor,
        bool_t,
    )(onCampfireTryDouseFire);
});

// ButtonBlock::use and ChestBlock::use handle a BlockEvents::BlockPlayerInteractEvent:
// BlockPos at +0x08, Player& at +0x18, face at +0x34. Skipping the handler leaves the interaction unhandled.
events.buttonPress.setInstaller(() => {
    function onButtonPress(buttonBlock: ButtonBlock, interaction: StaticPointer): void {
        const blockPos = interaction.addAs(BlockPos, 0x08);
        const player = Player.from(interaction.getPointer(0x18))!;
        const event = new ButtonPressEvent(buttonBlock, player, blockPos, interaction.getUint8(0x34));
        const canceled = events.buttonPress.fire(event) === CANCEL;
        decay(blockPos);
        decay(buttonBlock);
        if (canceled) return;
        return _onButtonPress(buttonBlock, interaction);
    }

    const _onButtonPress = procHacker.hooking(
        "?use@ButtonBlock@@QEBAXAEAVBlockPlayerInteractEvent@BlockEvents@@@Z",
        void_t,
        null,
        ButtonBlock,
        StaticPointer,
    )(onButtonPress);
});

events.chestOpen.setInstaller(() => {
    function onChestOpen(chestBlock: ChestBlock, interaction: StaticPointer): void {
        const blockPos = interaction.addAs(BlockPos, 0x08);
        const player = Player.from(interaction.getPointer(0x18))!;
        const event = new ChestOpenEvent(chestBlock, player, blockPos, interaction.getUint8(0x34));
        const canceled = events.chestOpen.fire(event) === CANCEL;
        decay(blockPos);
        decay(chestBlock);
        if (canceled) return;
        return _onChestOpen(chestBlock, interaction);
    }
    const _onChestOpen = procHacker.hooking(
        "?use@ChestBlock@@QEBAXAEAVBlockPlayerInteractEvent@BlockEvents@@@Z",
        void_t,
        null,
        ChestBlock,
        StaticPointer,
    )(onChestOpen);
});

events.chestPair.setInstaller(() => {
    const ChestBlockActor$unpair = procHacker.js("?unpair@ChestBlockActor@@QEAAXAEAVBlockSource@@@Z", void_t, { this: ChestBlockActor }, BlockSource);
    const PAIRED_CHEST = 0x308; // ChestBlockActor::mLargeChestPaired
    function onChestPair(chest: ChestBlockActor, chest2: ChestBlockActor, region: BlockSource, lead: bool_t): void {
        const event = new ChestPairEvent(chest, chest2, lead);
        const canceled = events.chestPair.fire(event) === CANCEL;
        if (canceled && chest2 !== null) {
            // The other chest may already be paired with this one: ChestBlockActor::_tryToPairWith pairs it in
            // place and calls the game only for the lead chest. A cancelled pairing leaves neither side paired.
            const paired = (chest2 as any as StaticPointer).getNullablePointer(PAIRED_CHEST);
            if (paired !== null && paired.equalsptr(chest)) ChestBlockActor$unpair.call(chest2, region);
        }
        decay(chest);
        decay(chest2);
        decay(region);
        if (canceled) return;
        return _onChestPair(chest, chest2, region, lead);
    }
    // ChestBlockActor::_pairWith(ChestBlockActor* chest, BlockSource& region, bool isLead).
    const _onChestPair = procHacker.hooking(
        "ChestBlockActor::_pairWith (ChestBlockActor*, BlockSource&, bool)",
        void_t,
        null,
        ChestBlockActor,
        ChestBlockActor,
        BlockSource,
        bool_t,
    )(onChestPair);
});

export class BlockInteractedWithEvent {
    constructor(public player: Player, public blockPos: BlockPos) {}
}
events.blockInteractedWith.setInstaller(() => {
    const _onBlockInteractedWith = procHacker.hooking(
        "?onBlockInteractedWith@VanillaServerGameplayEventListener@@UEAA?AW4EventResult@@AEAVPlayer@@AEBVBlockPos@@@Z",
        int32_t,
        null,
        VanillaServerGameplayEventListener,
        Player,
        BlockPos,
    )((self, player, pos) => {
        const event = new BlockInteractedWithEvent(player, pos);
        const canceled = events.blockInteractedWith.fire(event) === CANCEL;
        if (canceled) return 1;
        return _onBlockInteractedWith(self, player, pos);
    });
});

export class ProjectileHitBlockEvent {
    constructor(public block: Block, public region: BlockSource, public blockPos: BlockPos, public projectile: Actor) {}
}
/**
 * In 1.26 the Block wrappers behind projectileHitBlock and lightningHitBlock are gone. Each of their callers loads
 * the block type's virtual and calls it in place:
 * `mov rax,[rcx]; mov rax,[rax+slot]; <argument moves>; call [__guard_dispatch_icall_fptr]`.
 * This rewrites one such call into the argument moves followed by a direct call of `callback`, which receives the
 * virtual's own arguments, the block type first. The new call ends where the old one ended, so the return address
 * and the unwind state that belongs to it stay the same. `original` is the whole sequence; it is compared with the
 * code before anything is written.
 */
function patchBlockTypeCall(subject: string, key: string, offset: number, original: number[], argumentMoves: number, callback: VoidPointer): void {
    const size = original.length;
    const call = asm().call64(callback, Register.rax).buffer(); // mov rax, callback; call rax
    const moves = original.slice(argumentMoves, size - 6);
    if (original[0] !== 0x48 || original[size - 6] !== 0xff || original[size - 5] !== 0x15 || moves.length + call.length > size) {
        throw Error(`${subject}: ${key}+0x${offset.toString(16)} is not an inlined block type call`);
    }
    const code = new Uint8Array(size).fill(0x90);
    code.set(moves, 0);
    code.set(call, size - call.length);
    procHacker.write(key, offset, code, subject, original);
}

events.projectileHitBlock.setInstaller(() => {
    // BlockType::onProjectileHit(BlockSource&, BlockPos const&, Actor const&) const, slot 15.
    const BlockType$onProjectileHit = makefunc.js([15 * 8], void_t, { this: BlockLegacy }, BlockSource, BlockPos, Actor);
    function onProjectileHit(blockType: BlockLegacy, region: BlockSource, blockPos: BlockPos, projectile: Actor): void {
        // Every caller took the block type from the block at this position.
        const block = region.getBlock(blockPos);
        const event = new ProjectileHitBlockEvent(block, region, blockPos, projectile);
        events.projectileHitBlock.fire(event);
        decay(block);
        decay(region);
        decay(blockPos);
        BlockType$onProjectileHit.call(blockType, region, blockPos, projectile);
    }
    // If the JS call fails, the virtual runs as before: rcx, rdx, r8 and r9 still hold its arguments.
    const original = asm()
        .mov_r_rp(Register.rax, Register.rcx, 1, 0)
        .jmp_rp(Register.rax, 1, 15 * 8)
        .alloc("BlockType::onProjectileHit");
    const callback = makefunc.np(onProjectileHit, void_t, { name: "onProjectileHit", onError: original }, BlockLegacy, BlockSource, BlockPos, Actor);
    // The three callers of the old Block::onProjectileHit: a projectile's hit handling, a lightning rod passing the
    // hit on to the rod above it, and the fireworks rocket.
    // prettier-ignore
    patchBlockTypeCall("projectile-hit-block", "?onHit@ProjectileComponent@@QEAAXAEAVActor@@AEBVHitResult@@@Z", 0x3a5, [
        0x48, 0x8b, 0x01,                          // mov rax, [rcx]
        0x48, 0x8b, 0x40, 0x78,                    // mov rax, [rax+0x78]
        0x4c, 0x8d, 0x85, 0xc0, 0x00, 0x00, 0x00,  // lea r8, [rbp+0xc0]
        0x4c, 0x89, 0xea,                          // mov rdx, r13
        0x49, 0x89, 0xf9,                          // mov r9, rdi
        0xff, 0x15, 0xd1, 0xd3, 0xb2, 0x09,        // call [__guard_dispatch_icall_fptr]
    ], 7, callback);
    // prettier-ignore
    patchBlockTypeCall("projectile-hit-block", "?onProjectileHit@LightningRodBlock@@UEBAXAEAVBlockSource@@AEBVBlockPos@@AEBVActor@@@Z", 0x22c, [
        0x48, 0x8b, 0x01,                          // mov rax, [rcx]
        0x48, 0x8b, 0x40, 0x78,                    // mov rax, [rax+0x78]
        0x4c, 0x8d, 0x85, 0xc8, 0x00, 0x00, 0x00,  // lea r8, [rbp+0xc8]
        0x48, 0x89, 0xfa,                          // mov rdx, rdi
        0x4d, 0x89, 0xf1,                          // mov r9, r14
        0xff, 0x15, 0x0a, 0x1b, 0x24, 0x08,        // call [__guard_dispatch_icall_fptr]
    ], 7, callback);
    // prettier-ignore
    patchBlockTypeCall("projectile-hit-block", FIREWORKS_PROJECTILE_HIT, 0x137, [
        0x48, 0x8b, 0x01,                          // mov rax, [rcx]
        0x48, 0x8b, 0x40, 0x78,                    // mov rax, [rax+0x78]
        0x4c, 0x8d, 0x45, 0x68,                    // lea r8, [rbp+0x68]
        0x48, 0x89, 0xda,                          // mov rdx, rbx
        0x49, 0x89, 0xf1,                          // mov r9, rsi
        0xff, 0x15, 0x22, 0x0d, 0xa8, 0x02,        // call [__guard_dispatch_icall_fptr]
    ], 7, callback);
});
const FIREWORKS_PROJECTILE_HIT =
    "FireworksMovementSystems::fireworksRocketServerProjectileHit (StrictEntityContext const&, StateVectorComponent const&, ActorOwnerComponent&)";

export class LightningHitBlockEvent {
    constructor(public block: Block, public region: BlockSource, public blockPos: BlockPos) {}
}
events.lightningHitBlock.setInstaller(() => {
    // BlockType::onLightningHit(BlockSource&, BlockPos const&) const, slot 16.
    const BlockType$onLightningHit = makefunc.js([16 * 8], void_t, { this: BlockLegacy }, BlockSource, BlockPos);
    function onLightningHit(blockType: BlockLegacy, region: BlockSource, blockPos: BlockPos): void {
        const block = region.getBlock(blockPos);
        const event = new LightningHitBlockEvent(block, region, blockPos);
        events.lightningHitBlock.fire(event);
        decay(block);
        decay(region);
        decay(blockPos);
        BlockType$onLightningHit.call(blockType, region, blockPos);
    }
    // If the JS call fails, the virtual runs as before: rcx, rdx and r8 still hold its arguments.
    const original = asm()
        .mov_r_rp(Register.rax, Register.rcx, 1, 0)
        .jmp_rp(Register.rax, 1, 16 * 8)
        .alloc("BlockType::onLightningHit");
    const callback = makefunc.np(onLightningHit, void_t, { name: "onLightningHit", onError: original }, BlockLegacy, BlockSource, BlockPos);
    // LightningBolt::normalTick calls it for the block that contains the bolt, and twice more in the copper
    // clearing that used to be a function of its own.
    const sites: [number, number[]][] = [
        [0x1ea, [0x49, 0x89, 0xd8, 0xff, 0x15, 0xb0, 0xcd, 0x7e, 0x08]], // mov r8, rbx; call
        [0x4a1, [0x49, 0x89, 0xf0, 0xff, 0x15, 0xf9, 0xca, 0x7e, 0x08]], // mov r8, rsi; call
        [0x5f2, [0x4d, 0x89, 0xf8, 0xff, 0x15, 0xa8, 0xc9, 0x7e, 0x08]], // mov r8, r15; call
    ];
    for (const [offset, tail] of sites) {
        // prettier-ignore
        patchBlockTypeCall("lightning-hit-block", "?normalTick@LightningBolt@@UEAAXXZ", offset, [
            0x48, 0x8b, 0x01,                          // mov rax, [rcx]
            0x48, 0x8b, 0x80, 0x80, 0x00, 0x00, 0x00,  // mov rax, [rax+0x80]
            0x48, 0x89, 0xfa,                          // mov rdx, rdi
            ...tail,
        ], 10, callback);
    }
});

export class FallOnBlockEvent {
    constructor(public block: Block, public region: BlockSource, public blockPos: BlockPos, public entity: Actor, public height: number) {}
}
/** BlockEvents::BlockFallOnEvent as the game builds it on the stack before it looks for a handler. */
class NativeBlockFallOnEvent extends AbstractClass {
    blockPos: BlockPos;
    region: BlockSource;
    entity: Actor;
    height: float32_t;
}
NativeBlockFallOnEvent.abstract({
    blockPos: [BlockPos, 0x08],
    region: [BlockSource.ref(), 0x18],
    entity: [Actor.ref(), 0x20],
    height: [float32_t, 0x28],
});
events.fallOnBlock.setInstaller(() => {
    // In 1.26 Block::onFallOn is part of its two callers. Each builds the native event, asks the block type's
    // event table for a handler (the call replaced here) and runs that handler, or BlockType::onFallOnBase when
    // there is none. The event fires in place of the lookup, which then runs unchanged.
    const sites: { key: string; offset: number; original: number[]; extraArguments: number[] }[] = [
        {
            // A mob or player landing: the block is the one it stands on.
            key: "?checkFallDamage@Actor@@QEAAXM_N0@Z",
            offset: 0x5de,
            // prettier-ignore
            original: [
                0xb9, 0x38, 0x03, 0x00, 0x00,  // mov ecx, 0x338
                0x48, 0x03, 0x4f, 0x68,        // add rcx, [rdi+0x68]
                0x31, 0xd2,                    // xor edx, edx
                0xe8, 0x72, 0xd6, 0xb6, 0x02,  // call lookup
            ],
            // prettier-ignore
            extraArguments: [
                0x4c, 0x8d, 0x45, 0x18,        // lea r8, [rbp+0x18] ; the native event
                0x49, 0x89, 0xf9,              // mov r9, rdi        ; the block
            ],
        },
        {
            // Landing on a block that a piston is moving: the block is the one being moved.
            key: "?onFallOn@MovingBlock@@QEBAXAEAUBlockFallOnEvent@BlockEvents@@@Z",
            offset: 0xc3,
            // prettier-ignore
            original: [
                0x48, 0x81, 0xc1, 0x38, 0x03, 0x00, 0x00,  // add rcx, 0x338
                0x31, 0xd2,                                // xor edx, edx
                0xe8, 0xaf, 0x87, 0x93, 0xfc,              // call lookup
            ],
            // prettier-ignore
            extraArguments: [
                0x4c, 0x8d, 0x45, 0xc8,        // lea r8, [rbp-0x38] ; the native event
                0x4d, 0x89, 0xf1,              // mov r9, r14        ; the block
            ],
        },
    ];
    // Both calls go to the same function; its address comes from the first call's own displacement.
    const first = sites[0];
    const firstCall = first.original.slice(-4);
    const displacement = (firstCall[0] | (firstCall[1] << 8) | (firstCall[2] << 16) | (firstCall[3] << 24)) + first.original.length;
    const lookupAddress = proc[first.key].add(first.offset + displacement);
    const lookup = makefunc.js(lookupAddress, VoidPointer, null, VoidPointer, int32_t);

    function onFallOn(handlers: VoidPointer, eventType: int32_t, fallOn: NativeBlockFallOnEvent, block: Block): VoidPointer | null {
        const region = fallOn.region;
        const blockPos = fallOn.blockPos;
        const event = new FallOnBlockEvent(block, region, blockPos, fallOn.entity, fallOn.height);
        events.fallOnBlock.fire(event);
        decay(block);
        decay(region);
        decay(blockPos);
        decay(fallOn);
        return lookup(handlers, eventType);
    }
    // If the JS call fails, the lookup runs as before: rcx and rdx still hold its arguments.
    const callback = makefunc.np(onFallOn, VoidPointer, { name: "onFallOn", onError: lookupAddress }, VoidPointer, int32_t, NativeBlockFallOnEvent, Block);
    const call = 12; // mov rax, imm64; call rax
    for (const site of sites) {
        const size = site.original.length;
        // The lookup's own arguments, then the two the event needs, then the callback.
        const stub = asm()
            .writeBuffer(site.original.slice(0, size - 5))
            .writeBuffer(site.extraArguments)
            .jmp64(callback, Register.rax)
            .alloc("fallOnBlock");
        // The new call ends where the old one ended, so the return address stays the same.
        const code = new Uint8Array(size).fill(0x90);
        code.set(asm().call64(stub, Register.rax).buffer(), size - call);
        procHacker.write(site.key, site.offset, code, "fall-on-block", site.original);
    }
});

export class BlockAttackEvent {
    constructor(public block: Block, public player: Player | null, public blockPos: BlockPos) {}
}
events.attackBlock.setInstaller(() => {
    // BlockType::attack(Player*, BlockPos const&) const, slot 82.
    const BlockType$attack = makefunc.js([82 * 8], bool_t, { this: BlockLegacy }, Player, BlockPos);
    function onBlockAttacked(blockType: BlockLegacy, player: Player | null, blockPos: BlockPos): boolean {
        if (player === null) return BlockType$attack.call(blockType, player, blockPos);
        // Every caller took the block type from the block at this position in the player's region.
        const region = player.getRegion();
        const block = region.getBlock(blockPos);
        try {
            const event = new BlockAttackEvent(block, player, blockPos);
            if (events.attackBlock.fire(event) === CANCEL) return false;
            return BlockType$attack.call(blockType, player, blockPos);
        } finally {
            decay(region);
            decay(blockPos);
        }
    }
    // If the JS call fails, the virtual runs as before: rcx, rdx and r8 still hold its arguments.
    const original = asm()
        .mov_r_rp(Register.rax, Register.rcx, 1, 0)
        .jmp_rp(Register.rax, 1, 82 * 8)
        .alloc("BlockType::attack");
    const callback = makefunc.np(onBlockAttacked, bool_t, { name: "onBlockAttacked", onError: original }, BlockLegacy, Player, BlockPos);
    // The callers of the old Block::attack. GameMode::startDestroyBlock returns false when it fails, and
    // continueDestroyBlock stops destroying; the start of destruction from players and simulated players ignores it.
    // prettier-ignore
    patchBlockTypeCall("attack-block", "?startDestroyBlock@GameMode@@UEAA_NAEBVBlockPos@@EAEA_N@Z", 0x29c, [
        0x48, 0x8b, 0x01,                          // mov rax, [rcx]
        0x48, 0x8b, 0x80, 0x90, 0x02, 0x00, 0x00,  // mov rax, [rax+0x290]
        0x49, 0x89, 0xf0,                          // mov r8, rsi
        0xff, 0x15, 0xd1, 0xd2, 0x56, 0x08,        // call [__guard_dispatch_icall_fptr]
    ], 10, callback);
    // prettier-ignore
    patchBlockTypeCall("attack-block", "?continueDestroyBlock@GameMode@@UEAA_NAEBVBlockPos@@EAEBVVec3@@AEA_N@Z", 0x4ab, [
        0x48, 0x8b, 0x01,                          // mov rax, [rcx]
        0x48, 0x8b, 0x80, 0x90, 0x02, 0x00, 0x00,  // mov rax, [rax+0x290]
        0x49, 0x89, 0xf8,                          // mov r8, rdi
        0xff, 0x15, 0x12, 0xc4, 0x56, 0x08,        // call [__guard_dispatch_icall_fptr]
    ], 10, callback);
    // prettier-ignore
    patchBlockTypeCall("attack-block", "?onStartDestroyBlock@ServerPlayerBlockUseHandler@@YAXAEAVServerPlayer@@AEBVBlockPos@@H@Z", 0x122, [
        0x48, 0x8b, 0x01,                          // mov rax, [rcx]
        0x48, 0x8b, 0x80, 0x90, 0x02, 0x00, 0x00,  // mov rax, [rax+0x290]
        0x48, 0x89, 0xda,                          // mov rdx, rbx
        0x49, 0x89, 0xf0,                          // mov r8, rsi
        0xff, 0x15, 0xf8, 0x86, 0x89, 0x0a,        // call [__guard_dispatch_icall_fptr]
    ], 10, callback);
});

export class SculkShriekEvent {
    constructor(public region: BlockSource, public blockPos: BlockPos, public entity: Actor | null) {}
}
events.sculkShriek.setInstaller(() => {
    function onSculkShriek(region: BlockSource, blockPos: BlockPos, entity: Actor | null): void {
        const event = new SculkShriekEvent(region, blockPos, entity);
        const canceled = events.sculkShriek.fire(event) === CANCEL;
        decay(region);
        decay(blockPos);
        if (canceled) return;
        return SculkShriekerBlock$_shriek(region, blockPos, entity);
    }
    const SculkShriekerBlock$_shriek = procHacker.hooking(
        "?_shriek@SculkShriekerBlockActorInternal@@YAXAEAVBlockSource@@VBlockPos@@AEAVPlayer@@@Z",
        void_t,
        null,
        BlockSource,
        BlockPos,
        Actor,
    )(onSculkShriek);
});

export class SculkSensorActivateEvent {
    constructor(public region: BlockSource, public pos: BlockPos, public entity: Actor | null) {}
}
events.sculkSensorActivate.setInstaller(() => {
    function onSculkSensorActivate(region: BlockSource, pos: BlockPos, entity: Actor | null, unknown: int32_t, unknown2: int32_t): void {
        const event = new SculkSensorActivateEvent(region, pos, entity);
        const canceled = events.sculkSensorActivate.fire(event) === CANCEL;
        decay(region);
        decay(pos);
        if (canceled) return;
        return sculkSensor$setActivePhase(region, pos, entity, unknown, unknown2);
    }
    const sculkSensor$setActivePhase = procHacker.hooking(
        "?setActivePhase@SculkSensorBlock@@SAXAEAVBlockSource@@AEBVBlockPos@@PEAVActor@@HH@Z",
        void_t,
        null,
        BlockSource,
        BlockPos,
        Actor,
        int32_t,
        int32_t,
    )(onSculkSensorActivate);
});
