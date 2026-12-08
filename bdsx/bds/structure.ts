import { abstract } from "../common";
import { VoidPointer } from "../core";
import { AbstractClass, nativeClass, nativeClassUtil, nativeField } from "../nativeclass";
import { CxxString, int32_t, NativeType } from "../nativetype";
import { Block, BlockSource } from "./block";
import { BlockPos, Vec3 } from "./blockpos";
import type { BlockPalette } from "./level";
import { CompoundTag, NBT } from "./nbt";

function readSavedTag(tag: CompoundTag): Record<string, any> {
    try {
        return tag.value();
    } finally {
        tag.dispose();
    }
}

export enum Rotation {
    None,
    Rotate90,
    Rotate180,
    Rotate270,
    Rotate360,
}

export enum Mirror {
    None,
    X,
    Z,
    XZ,
}

// StructureSettings layout in 1.26 (matches the 1.26.60 header). StructureCommand::execute builds one inline with
// these offsets, fillFromWorld reads the size, offset and ignore flags, and placeInWorld reads mirror, rotation and pivot.
const ignoreEntitiesOffset = 0x20;
const reloadActorEquipmentOffset = 0x21;
const ignoreBlocksOffset = 0x22;
const isWaterLoggedOffset = 0x23;
const ignoreJigsawBlocksOffset = 0x24;
const allowNonTickingChunksOffset = 0x25;
const lastTouchedByPlayerOffset = 0x28; // ActorUniqueID
const structureSizeOffset = 0x30; // BlockPos
const structureOffsetOffset = 0x3c; // BlockPos
const pivotOffset = 0x48; // Vec3
const mirrorOffset = 0x54;
const rotationOffset = 0x55;
const animationModeOffset = 0x56;
const animationSecondsOffset = 0x58; // float
const integrityValueOffset = 0x5c; // float
const integritySeedOffset = 0x60; // uint32

@nativeClass(0x68)
export class StructureSettings extends AbstractClass {
    /**
     * The default constructor is inlined in 1.26. These are its values: palette "default", DEFAULT_STRUCTURE_SIZE (5,5,5),
     * DEFAULT_STRUCTURE_OFFSET (0,-1,0), pivot (0,0,0), integrity 100, seed 0 and no owner.
     */
    [NativeType.ctor](): void {
        CxxString[NativeType.ctor](this.add());
        this.setCxxString("default");
        this.setBoolean(false, ignoreEntitiesOffset);
        this.setBoolean(false, reloadActorEquipmentOffset);
        this.setBoolean(false, ignoreBlocksOffset);
        this.setBoolean(false, isWaterLoggedOffset);
        this.setBoolean(false, ignoreJigsawBlocksOffset);
        this.setBoolean(true, allowNonTickingChunksOffset);
        this.setInt64WithFloat(-1, lastTouchedByPlayerOffset);
        this.setBlockPos(5, 5, 5, structureSizeOffset);
        this.setBlockPos(0, -1, 0, structureOffsetOffset);
        this.setFloat32(0, pivotOffset);
        this.setFloat32(0, pivotOffset + 4);
        this.setFloat32(0, pivotOffset + 8);
        this.setUint8(Mirror.None, mirrorOffset);
        this.setUint8(Rotation.None, rotationOffset);
        this.setUint8(0, animationModeOffset);
        this.setFloat32(0, animationSecondsOffset);
        this.setFloat32(100, integrityValueOffset);
        this.setUint32(0, integritySeedOffset);
    }
    /**
     * The palette name is the only member with a destructor.
     */
    [NativeType.dtor](): void {
        CxxString[NativeType.dtor](this.add());
    }
    private setBlockPos(x: number, y: number, z: number, offset: number): void {
        this.setInt32(x, offset);
        this.setInt32(y, offset + 4);
        this.setInt32(z, offset + 8);
    }

    static constructWith(size: BlockPos, ignoreEntities: boolean = false, ignoreBlocks: boolean = false): StructureSettings {
        abstract();
    }

    // deleted
    // getIgnoreBlocks(): boolean {
    //     abstract();
    // }
    // getIgnoreEntities(): boolean {
    //     abstract();
    // }
    getIgnoreJigsawBlocks(): boolean {
        return this.getBoolean(ignoreJigsawBlocksOffset);
    }
    /**
     * Inlined in 1.26 (tryPlaceStructureInWorld): an animation mode is set and it lasts at least one tick.
     */
    isAnimated(): boolean {
        return this.getUint8(animationModeOffset) !== 0 && this.getAnimationTicks() !== 0;
    }
    // getStructureOffset(): BlockPos {
    //     abstract();
    // }
    // getStructureSize(): BlockPos {
    //     abstract();
    // }
    // getPivot(): Vec3 {
    //     abstract();
    // }
    getPaletteName(): string {
        return this.getCxxString();
    }
    // getAnimationMode(): number {
    //     abstract();
    // }
    // getMirror(): Mirror {
    //     abstract();
    // }
    getReloadActorEquipment(): boolean {
        return this.getBoolean(reloadActorEquipmentOffset);
    }
    // getRotation(): Rotation {
    //     abstract();
    // }
    // getAnimationSeconds(): number {
    //     abstract();
    // }
    // getIntegrityValue(): number {
    //     abstract();
    // }
    /**
     * Inlined in 1.26: floor(animationSeconds * 20.0f) as an unsigned int.
     */
    getAnimationTicks(): number {
        return Math.floor(Math.fround(this.getFloat32(animationSecondsOffset) * 20)) >>> 0;
    }
    // getIntegritySeed(): number {
    //     abstract();
    // }
    // setAnimationMode(mode: number): void {
    //     abstract();
    // }
    // setAnimationSeconds(seconds: number): void {
    //     abstract();
    // }
    setIgnoreBlocks(ignoreBlocks: boolean): void {
        this.setBoolean(ignoreBlocks, ignoreBlocksOffset);
    }
    setIgnoreEntities(ignoreEntities: boolean): void {
        this.setBoolean(ignoreEntities, ignoreEntitiesOffset);
    }
    setIgnoreJigsawBlocks(ignoreJigsawBlocks: boolean): void {
        this.setBoolean(ignoreJigsawBlocks, ignoreJigsawBlocksOffset);
    }
    setIntegritySeed(seed: number): void {
        this.setUint32(seed, integritySeedOffset);
    }
    setIntegrityValue(value: number): void {
        abstract();
    }
    setMirror(mirror: Mirror): void {
        this.setUint8(mirror, mirrorOffset);
    }
    setPaletteName(name: string): void {
        abstract();
    }
    setPivot(pivot: Vec3): void {
        abstract();
    }
    setReloadActorEquipment(reloadActorEquipment: boolean): void {
        this.setBoolean(reloadActorEquipment, reloadActorEquipmentOffset);
    }
    setRotation(rotation: Rotation): void {
        this.setUint8(rotation, rotationOffset);
    }
    setStructureOffset(offset: BlockPos): void {
        this.setBlockPos(offset.x, offset.y, offset.z, structureOffsetOffset);
    }
    setStructureSize(size: BlockPos): void {
        this.setBlockPos(size.x, size.y, size.z, structureSizeOffset);
    }

    [nativeClassUtil.inspectFields](obj: Record<string, any>): void {
        obj.paletteName = this.getPaletteName();
        // obj.ignoreEntities = this.getIgnoreEntities();
        obj.reloadActorEquipment = this.getReloadActorEquipment();
        // obj.ignoreBlocks = this.getIgnoreBlocks();
        obj.ignoreJigsawBlocks = this.getIgnoreJigsawBlocks();
        // obj.structureSize = this.getStructureSize();
        // obj.structureOffset = this.getStructureOffset();
        // obj.pivot = this.getPivot();
        // obj.rotation = this.getRotation();
        // obj.mirror = this.getMirror();
        // obj.animationMode = this.getAnimationMode();
        obj.animationTicks = this.getAnimationTicks();
        // obj.integrityValue = this.getIntegrityValue();
        // obj.integritySeed = this.getIntegritySeed();
    }
}

@nativeClass(0xb8)
export class StructureTemplateData extends AbstractClass {
    @nativeField(VoidPointer, 0x00)
    vftable: VoidPointer;
    @nativeField(int32_t, 0x08)
    formatVersion: int32_t;
    @nativeField(BlockPos, 0x10)
    readonly size: BlockPos;
    @nativeField(BlockPos, 0x1c)
    readonly structureWorldOrigin: BlockPos;

    save(): Record<string, any> {
        return readSavedTag(this.allocateAndSave());
    }
    allocateAndSave(): CompoundTag {
        abstract();
    }
    load(tag: CompoundTag | NBT.Compound): boolean {
        abstract();
    }
}

@nativeClass()
export class StructureTemplate extends AbstractClass {
    @nativeField(VoidPointer)
    vftable: VoidPointer;
    @nativeField(CxxString)
    name: CxxString;
    @nativeField(StructureTemplateData)
    data: StructureTemplateData;

    fillFromWorld(region: BlockSource, pos: BlockPos, settings: StructureSettings): void {
        abstract();
    }
    placeInWorld(region: BlockSource, palette: BlockPalette, pos: BlockPos, settings: StructureSettings): void {
        abstract();
    }
    tryGetBlockAtPos(pos: BlockPos): Block | null {
        abstract();
    }
    /**
     * @deprecated renamed.
     */
    getBlockAtPos(pos: BlockPos): Block | null {
        return this.tryGetBlockAtPos(pos);
    }
    getSize(): BlockPos {
        return this.data.size;
    }
    allocateAndSave(): CompoundTag {
        abstract();
    }
    save(): Record<string, any> {
        return readSavedTag(this.allocateAndSave());
    }
    load(tag: CompoundTag | NBT.Compound): boolean {
        return this.data.load(tag);
    }
}

@nativeClass(null) // Last few lines of Minecraft::Minecraft
export class StructureManager extends AbstractClass {
    @nativeField(VoidPointer)
    vftable: VoidPointer;

    getOrCreate(name: string): StructureTemplate {
        abstract();
    }
}
