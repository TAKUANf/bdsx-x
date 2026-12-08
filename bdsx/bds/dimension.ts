import { abstract } from "../common";
import { StaticPointer, VoidPointer } from "../core";
import { nativeClass, NativeClass, nativeField } from "../nativeclass";
import { float32_t, int16_t, int32_t, void_t } from "../nativetype";
import { procHacker } from "../prochacker";
import type { Actor, ActorUniqueID, DimensionId } from "./actor";
import { BlockSource } from "./block";
import { BlockPos, ChunkPos, Vec3 } from "./blockpos";
import { ChunkSource, LevelChunk } from "./chunk";
import { HashedStringToString } from "./hashedstring";
import type { Player } from "./player";
import { proc } from "./symbols";

@nativeClass(null)
export class Dimension extends NativeClass {
    @nativeField(VoidPointer)
    vftable: VoidPointer;
    /** @deprecated Use `this.getBlockSource()` instead */
    get blockSource(): BlockSource {
        return this.getBlockSource();
    }

    getBlockSource(): BlockSource {
        abstract();
    }
    getChunkSource(): ChunkSource {
        abstract();
    }
    getDimensionId(): DimensionId {
        abstract();
    }
    _sendBlockEntityUpdatePacket(pos: BlockPos): void {
        abstract();
    }
    fetchNearestAttackablePlayer(actor: Actor, distance: number): Player;
    fetchNearestAttackablePlayer(actor: Actor, distance: number, blockPos: BlockPos): Player;
    fetchNearestAttackablePlayer(actor: Actor, distance: number, blockPos?: BlockPos): Player {
        abstract();
    }
    getSunAngle(partialTick?: number): number {
        abstract();
    }
    getTimeOfDay(partialTick?: number): number {
        abstract();
    }
    isDay(): boolean {
        abstract();
    }
    distanceToNearestPlayerSqr2D(pos: Vec3): number {
        abstract();
    }
    transferEntityToUnloadedChunk(actor: Actor, levelChunk?: LevelChunk): void {
        abstract();
    }
    getSpawnPos(): BlockPos {
        abstract();
    }
    getPlayers(): Player[] {
        abstract();
    }
    fetchNearestPlayerToActor(actor: Actor, distance: number): Player | null {
        abstract();
    }
    fetchNearestPlayerToPosition(x: number, y: number, z: number, distance: number, findAnyNearPlayer: boolean): Player | null {
        abstract();
    }
    getMoonBrightness(): float32_t {
        abstract();
    }
    getHeight(): int16_t {
        abstract();
    }
    getMinHeight(): int16_t {
        abstract();
    }
    tryGetClosestPublicRegion(chunkPos: ChunkPos): BlockSource {
        abstract();
    }
    removeActorByID(actorUniqueId: ActorUniqueID): void {
        abstract();
    }
    getDefaultBiomeString(): HashedStringToString {
        abstract();
    }
    /**
     * @deprecated use getDefaultBiomeString
     */
    getDefaultBiome(): number {
        abstract();
    }
    getMoonPhase(): number {
        abstract();
    }
}

Dimension.prototype.getBlockSource = procHacker.jsv(
    "??_7OverworldDimension@@6BIDimension@@@",
    "?getBlockSourceFromMainChunkSource@Dimension@@UEBAAEAVBlockSource@@XZ",
    BlockSource,
    { this: Dimension },
);
Dimension.prototype.getChunkSource = function () {
    return (this as any as StaticPointer).getPointerAs(ChunkSource, 0x1d8);
};
const getDimensionIdSymbol = "?getDimensionId@Dimension@@UEBA?AUDimensionType@@XZ";
Dimension.prototype.getDimensionId = procHacker.jsv(
    "??_7OverworldDimension@@6BIDimension@@@",
    getDimensionIdSymbol in proc ? getDimensionIdSymbol : "?getDimensionId@Dimension@@UEBA?AV?$AutomaticID@VDimension@@H@@XZ",
    int32_t,
    { this: Dimension, structureReturn: true },
);

/**
 * in fact, the first parameter of this function is NetworkBlockPosition.
 * but it seems it's an alias of BlockPos and it's used for only this function.
 */
Dimension.prototype._sendBlockEntityUpdatePacket = function (pos: BlockPos): void {
    const region = this.getBlockSource();
    const blockEntity = region.getBlockEntity(pos);
    if (blockEntity === null) return;
    const pk = blockEntity.getServerUpdatePacket(region);
    if (pk !== null) {
        sendPacketForPosition.call(this, pos, pk, null);
        pk.dispose();
    }
};
const sendPacketForPosition = procHacker.jsv(
    "??_7Dimension@@6B@",
    "?sendPacketForPosition@Dimension@@UEAAXAEBVBlockPos@@AEBVPacket@@PEBVPlayer@@@Z",
    void_t,
    { this: Dimension },
    BlockPos,
    VoidPointer,
    VoidPointer,
);
