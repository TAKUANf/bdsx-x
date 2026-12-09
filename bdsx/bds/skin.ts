import { CxxVector } from "../cxxvector";
import { mce } from "../mce";
import { NativeClass, nativeClass, nativeField } from "../nativeclass";
import { bool_t, CxxString, float32_t, int32_t, NativeType, uint32_t, uint8_t, void_t } from "../nativetype";
import { procHacker } from "../prochacker";
import { JsonValue } from "./connreq";
import { SemVersion } from "./server";

export enum TrustedSkinFlag {
    Unset,
    False,
    True,
}

export enum PersonaAnimatedTextureType {
    None,
    Face,
    Body32x32,
    Body128x128,
}

export enum PersonaPieceType {
    Unknown,
    Skeleton,
    Body,
    Skin,
    Bottom,
    Feet,
    Dress,
    Top,
    HighPants,
    Hands,
    Outerwear,
    Back,
    FacialHair,
    Mouth,
    Eyes,
    Hair,
    FaceAccessory,
    Head,
    Legs,
    LeftLeg,
    RightLeg,
    Arms,
    LeftArm,
    RightArm,
    Capes,
    ClassicSkin,
}

@nativeClass(0x40)
export class AnimatedImageData extends NativeClass {
    @nativeField(uint32_t)
    type: PersonaAnimatedTextureType;
    @nativeField(mce.Image)
    image: mce.Image;
    @nativeField(float32_t)
    frames: float32_t;
}

@nativeClass()
export class SerializedPersonaPieceHandle extends NativeClass {
    @nativeField(CxxString)
    pieceId: CxxString;
    @nativeField(uint32_t)
    pieceType: uint32_t;
    @nativeField(mce.UUID, 0x28)
    packId: mce.UUID;
    @nativeField(bool_t)
    isDefaultPiece: bool_t;
    @nativeField(CxxString, 0x40)
    productId: CxxString;
}

/**
 * persona::ArmSize::Type
 */
enum ArmSizeType {
    Slim = 0,
    Wide = 1,
}

@nativeClass(0x230) // 0x210 before BDS 1.26.70, which added a string at the end
export class SerializedSkin extends NativeClass {
    /** @deprecated Use {@link id} instead */
    @nativeField(CxxString, { ghost: true, offset: 0x00 })
    skinId: CxxString;
    @nativeField(CxxString, 0x00)
    id: CxxString;
    @nativeField(CxxString, 0x20)
    fullId: CxxString;
    @nativeField(CxxString, 0x40)
    resourcePatch: CxxString;
    @nativeField(CxxString, 0x60)
    defaultGeometryName: CxxString;
    @nativeField(mce.Image, 0x80)
    skinImage: mce.Image;
    @nativeField(mce.Image, 0xb0)
    capeImage: mce.Image;
    @nativeField(CxxVector.make(AnimatedImageData), 0xe0)
    skinAnimatedImages: CxxVector<AnimatedImageData>;
    @nativeField(JsonValue, 0xf8)
    geometryData: JsonValue;
    @nativeField(SemVersion, 0x108)
    geometryDataEngineVersion: SemVersion;
    @nativeField(JsonValue, 0x128)
    geometryDataMutable: JsonValue;
    @nativeField(CxxString, 0x138)
    animationData: CxxString;
    @nativeField(CxxString, 0x158)
    capeId: CxxString;
    @nativeField(CxxVector.make(SerializedPersonaPieceHandle), 0x178)
    personaPieces: CxxVector<SerializedPersonaPieceHandle>;
    @nativeField(uint8_t, 0x190)
    armSizeType: uint8_t;
    /**
     * analyzed from static persona::ArmSize::getTypeFromString
     * SerializedSkin::SerializedSkin calls it.
     */
    get armSize(): string {
        return this.armSizeType === ArmSizeType.Slim ? "slim" : "wide";
    }
    // @nativeField(CxxUnorderedMap.make(uint32_t,TintMapColor), 0x198)
    // pieceTintColors:CxxUnorderedMap<PersonaPieceType,TintMapColor>;
    @nativeField(mce.Color, 0x1d8)
    skinColor: mce.Color;
    @nativeField(uint8_t, 0x1e8)
    isTrustedSkin: TrustedSkinFlag;
    @nativeField(bool_t, 0x1e9)
    isPremium: bool_t;
    @nativeField(bool_t, 0x1ea)
    isPersona: bool_t;
    /** @deprecated Use {@link isPersonaCapeOnClassicSkin} instead */
    @nativeField(bool_t, { ghost: true, offset: 0x1eb })
    isCapeOnClassicSkin: bool_t;
    @nativeField(bool_t, 0x1eb)
    isPersonaCapeOnClassicSkin: bool_t;
    @nativeField(bool_t, 0x1ec)
    isPrimaryUser: bool_t;
    @nativeField(bool_t, 0x1ed)
    overridesPlayerAppearance: bool_t;
    @nativeField(CxxString, 0x1f0)
    profileHash: CxxString;
    /** A std::string that BDS 1.26.70 added; the constructor leaves it empty and its meaning is not known. */
    @nativeField(CxxString, 0x210)
    unknown210: CxxString;
}

SerializedSkin.prototype[NativeType.ctor] = procHacker.js("??0SerializedSkinImpl@@QEAA@XZ", void_t, { this: SerializedSkin });
