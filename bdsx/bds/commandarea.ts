import { capi } from "../capi";
import { abstract } from "../common";
import { StaticPointer } from "../core";
import { AbstractClass, nativeClass, NativeClass, nativeField, NativeStruct, vectorDeletingDestructor } from "../nativeclass";
import { bool_t, int32_t, NativeType } from "../nativetype";
import { procHacker } from "../prochacker";
import { BlockSource } from "./block";
import { BlockPos } from "./blockpos";
import { Dimension } from "./dimension";

@nativeClass(null)
export class CommandArea extends AbstractClass {
    [NativeType.dtor](): void {
        abstract();
    }

    dispose(): void {
        this.destruct();
        capi.free(this);
    }

    getDimensionBlockSource(): BlockSource {
        abstract();
    }
    /**@deprecated use getDimensionBlockSource method */
    get blockSource(): BlockSource {
        return this.getDimensionBlockSource();
    }
}

@nativeClass()
export class CommandAreaFactory extends NativeClass {
    @nativeField(Dimension.ref())
    dimension: Dimension;

    static create(dimension: Dimension): CommandAreaFactory {
        const factory = new CommandAreaFactory(true);
        factory.dimension = dimension;
        return factory;
    }

    /**
     * @param b allowNonTickingPlayerAndTickingAreaChunks
     * @param b2 allowUnloadedChunks
     * @param b3 allowPlayerChunks
     * @return CommandArea need to be disposed
     */
    findArea(pos1: BlockPos, pos2: BlockPos, b: boolean, b2: boolean, b3: boolean): CommandArea | null {
        abstract();
    }
}

/** Bounds, 0x30 bytes: min, max and size in units of `side`, then area and volume. */
@nativeClass(0x30)
class Bounds extends NativeStruct {
    @nativeField(BlockPos)
    min: BlockPos;
    @nativeField(BlockPos)
    max: BlockPos;
    @nativeField(BlockPos)
    dim: BlockPos;
    @nativeField(int32_t)
    area: int32_t;
    @nativeField(int32_t)
    volume: int32_t;
    @nativeField(int32_t)
    side: int32_t;
}

CommandArea.prototype[NativeType.dtor] = function () {
    const ptr = this as any as StaticPointer;
    const chunkSource = ptr.getNullablePointer(0x00);
    if (chunkSource !== null) {
        vectorDeletingDestructor.call(chunkSource);
        ptr.setPointer(null, 0x00);
    }
};
CommandArea.prototype.getDimensionBlockSource = function () {
    return (this as any as StaticPointer).getPointer(0x00).getPointerAs(Dimension, 0x28).getBlockSource();
};
const getArea = procHacker.js(
    "?_getArea@CommandAreaFactory@@AEBA?AV?$unique_ptr@VCommandArea@@U?$default_delete@VCommandArea@@@std@@@std@@AEBUBounds@@_N11@Z",
    CommandArea.ref(),
    { structureReturn: true, this: CommandAreaFactory },
    Bounds,
    bool_t,
    bool_t,
    bool_t,
);
// CommandAreaFactory::findArea is inlined into its callers in 1.26. Like the old function, it covers the chunk
// columns from pos1 to pos2 with flat chunk bounds (y 0, height 1, side 16) and passes the flags on to _getArea.
CommandAreaFactory.prototype.findArea = function (pos1, pos2, b, b2, b3) {
    const bounds = new Bounds(true);
    const minX = pos1.x >> 4;
    const minZ = pos1.z >> 4;
    const maxX = pos2.x >> 4;
    const maxZ = pos2.z >> 4;
    bounds.min.x = minX;
    bounds.min.y = 0;
    bounds.min.z = minZ;
    bounds.max.x = maxX;
    bounds.max.y = 0;
    bounds.max.z = maxZ;
    bounds.dim.x = maxX - minX + 1;
    bounds.dim.y = 1;
    bounds.dim.z = maxZ - minZ + 1;
    bounds.area = bounds.volume = Math.imul(bounds.dim.x, bounds.dim.z);
    bounds.side = 16;
    return getArea.call(this, bounds, b, b2, b3);
};
