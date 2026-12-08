import { CommandParameterType } from "../commandparam";
import { abstract } from "../common";
import { StaticPointer } from "../core";
import { CxxVector } from "../cxxvector";
import { makefunc } from "../makefunc";
import { mce } from "../mce";
import { AbstractClass, nativeClass, NativeClass, nativeField } from "../nativeclass";
import { bool_t, CxxString, int32_t, NativeType, uint8_t, uint32_t, void_t } from "../nativetype";
import { procHacker } from "../prochacker";

export enum JsonValueType {
    Null = 0,
    Int32 = 1, // Json::intValue stores a signed 64-bit integer.
    Int64 = 2, // Json::uintValue stores an unsigned 64-bit integer.
    Float64 = 3,
    String = 4,
    Boolean = 5,
    Array = 6,
    Object = 7,
}

@nativeClass({ size: 0x10, align: 0x8, symbol: "VValue@Json@@" })
export class JsonValue extends NativeClass {
    static readonly [CommandParameterType.symbol]: true;

    @nativeField(uint8_t, 8)
    type: JsonValueType;

    [NativeType.ctor](): void {
        this.type = JsonValueType.Null;
    }
    [NativeType.dtor](): void {
        abstract();
    }

    static constructWith(value: unknown): JsonValue {
        const json = new JsonValue(true);
        json.constructWith(value);
        return json;
    }

    constructWith(value: unknown): void {
        switch (typeof value) {
            case "boolean":
                this.type = JsonValueType.Boolean;
                this.setBoolean(value);
                break;
            case "number":
                if ((value | 0) === value) {
                    this.type = JsonValueType.Int32;
                    this.setInt64WithFloat(value);
                } else {
                    this.type = JsonValueType.Float64;
                    this.setFloat64(value);
                }
                break;
            case "object":
                if (value === null) {
                    this.type = JsonValueType.Null;
                } else if (Array.isArray(value)) {
                    Json$Value$CtorWithType(this, JsonValueType.Array);
                    for (let i = 0; i < value.length; i++) {
                        // The non-const operator[] appends a null value at the index.
                        Json$Value$GetByInt(this, i).setValue(value[i]);
                    }
                } else {
                    Json$Value$CtorWithType(this, JsonValueType.Object);
                    for (const [key, kv] of Object.entries(value)) {
                        const child = Json$Value$_resolveReference(this, key);
                        child.setValue(kv);
                    }
                }
                break;
            case "string":
                Json$Value$CtorWithString(this, value);
                break;
            default:
                throw TypeError(`unexpected json type: ${typeof value}`);
        }
    }

    size(): number {
        abstract();
    }

    isMember(name: string): boolean {
        abstract();
    }

    getByInt(key: number): JsonValue {
        return Json$Value$GetByInt(this, key);
    }
    getByString(key: string): JsonValue {
        return Json$Value$GetByString(this, key);
    }

    get(key: string | number): JsonValue {
        if (typeof key === "number") {
            if ((key | 0) === key) {
                return Json$Value$GetByInt(this, key);
            }
            key = key + "";
        }
        return Json$Value$GetByString(this, key);
    }

    getMemberNames(): string[] {
        const members: CxxVector<CxxString> = Json$Value$GetMemberNames.call(this);
        const array = members.toArray();
        members.destruct();
        return array;
    }

    setValue(value: unknown): void {
        this.destruct();
        this.constructWith(value);
    }

    proxy(): any {
        switch (this.type) {
            case JsonValueType.Array: {
                const self = this;
                const base: Record<string | symbol, any> = {};
                return new Proxy(base, {
                    get(target, prop) {
                        if (typeof prop === "symbol" || !/^\d+$/.test(prop)) {
                            return base[prop];
                        } else {
                            const idx = +prop | 0;
                            if (idx < 0 || idx >= self.size()) return undefined;
                            let v = base[idx];
                            if (!(v instanceof JsonValue)) {
                                v = self.getByInt(+prop | 0);
                                base[prop] = v;
                            }
                            return v.proxy();
                        }
                    },
                    set(base, prop, value) {
                        if (typeof prop === "symbol" || !/^\d+$/.test(prop)) {
                            base[prop] = value;
                        } else {
                            let v = base[prop];
                            if (!(v instanceof JsonValue)) {
                                v = self.getByInt(+prop | 0);
                                base[prop] = v;
                            }
                            v.setValue(value);
                        }
                        return true;
                    },
                });
            }
            case JsonValueType.Object: {
                const self = this;
                const base: Record<string | symbol, any> = {};
                return new Proxy(base, {
                    get(base, prop) {
                        if (typeof prop === "symbol") {
                            return base[prop];
                        } else {
                            if (!self.isMember(prop)) return undefined;
                            let v = base[prop];
                            if (!(v instanceof JsonValue)) {
                                v = self.getByString(prop);
                                base[prop] = v;
                            }
                            return v.proxy();
                        }
                    },
                    set(base, prop, value) {
                        if (typeof prop === "symbol") {
                            base[prop] = value;
                        } else {
                            let v = base[prop];
                            if (!(v instanceof JsonValue)) {
                                v = self.getByString(prop);
                                base[prop] = v;
                            }
                            v.setValue(value);
                        }
                        return true;
                    },
                });
            }
            default:
                return this.value();
        }
    }

    value(): any {
        const type = this.type;
        switch (type) {
            case JsonValueType.Null:
                return null;
            case JsonValueType.Int32:
                return this.getInt64AsFloat();
            case JsonValueType.Int64:
                return this.getUint64AsFloat();
            case JsonValueType.Float64:
                return this.getFloat64();
            case JsonValueType.String: {
                let ptr = this.getNullablePointer();
                if (ptr === null) return "";
                ptr = ptr.getNullablePointer();
                if (ptr === null) return "";
                return ptr.getString();
            }
            case JsonValueType.Boolean:
                return this.getBoolean();
            case JsonValueType.Array: {
                const out: any[] = [];
                const n = this.size();
                for (let i = 0; i < n; i++) {
                    out[i] = this.get(i).value();
                }
                return out;
            }
            case JsonValueType.Object: {
                const out: Record<string, any> = {};
                for (const key of this.getMemberNames()) {
                    out[key] = this.get(key).value();
                }
                return out;
            }
            default:
                throw Error(`unexpected type: ${type}`);
        }
    }

    toString(): string {
        return this.value() + "";
    }
}

const Json$Value$CtorWithType = procHacker.js("??0Value@Json@@QEAA@W4ValueType@1@@Z", JsonValue, null, JsonValue, int32_t);
const Json$Value$CtorWithString = procHacker.js(
    "??0Value@Json@@QEAA@AEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    JsonValue,
    null,
    JsonValue,
    CxxString,
);
const Json$Value$GetByInt = procHacker.js("??AValue@Json@@QEAAAEAV01@H@Z", JsonValue, null, JsonValue, int32_t);
const Json$Value$GetByString = procHacker.js("??AValue@Json@@QEAAAEAV01@PEBD@Z", JsonValue, null, JsonValue, makefunc.Utf8);
const Json$Value$GetMemberNames = procHacker.js(
    "?getMemberNames@Value@Json@@QEBA?AV?$vector@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@V?$allocator@V?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@2@@std@@XZ",
    CxxVector.make(CxxString),
    { this: JsonValue, structureReturn: true },
);
const Json$Value$_resolveReference = procHacker.js("?_resolveReference@Value@Json@@AEAAAEAV12@PEBD@Z", JsonValue, null, JsonValue, makefunc.Utf8);
JsonValue.prototype.isMember = procHacker.js(
    "?isMember@Value@Json@@QEBA_NAEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    bool_t,
    { this: JsonValue },
    CxxString,
);
JsonValue.prototype.size = procHacker.js("?size@Value@Json@@QEBAIXZ", uint32_t, { this: JsonValue });
JsonValue.prototype[NativeType.dtor] = procHacker.js("??1Value@Json@@QEAA@XZ", void_t, { this: JsonValue });
JsonValue.prototype[NativeType.ctor_copy] = function (from: JsonValue): void {
    // Json::Value's copy constructor is not bound, and `type` is the only declared field, so the value is copied
    // through the bound functions: strings and containers are rebuilt, the other types keep their 16 bytes.
    switch (from.type) {
        case JsonValueType.String:
            Json$Value$CtorWithString(this, from.value());
            break;
        case JsonValueType.Array: {
            Json$Value$CtorWithType(this, JsonValueType.Array);
            const n = from.size();
            for (let i = 0; i < n; i++) {
                // The non-const operator[] appends a null value at the index.
                Json$Value$GetByInt(this, i)[NativeType.ctor_copy](Json$Value$GetByInt(from, i));
            }
            break;
        }
        case JsonValueType.Object:
            Json$Value$CtorWithType(this, JsonValueType.Object);
            for (const key of from.getMemberNames()) {
                Json$Value$_resolveReference(this, key)[NativeType.ctor_copy](Json$Value$GetByString(from, key));
            }
            break;
        default:
            (this as any as StaticPointer).copyFrom(from as any as StaticPointer, 0x10);
            break;
    }
};

/**
 * The identity of a player. On BDS 1.26 it is the server's PlayerAuthenticationInfo: logins carry a signed token
 * instead of a certificate chain.
 */
@nativeClass(null)
export class Certificate extends AbstractClass {
    /** @deprecated there is no certificate JSON on BDS 1.26; use getXuid(), getIdentityName() and getIdentity() */
    get json(): JsonValue {
        throw Error("There is no certificate JSON on this version; use getXuid(), getIdentityName() and getIdentity()");
    }

    getXuid(b?: boolean): string {
        abstract();
    }
    /**
     * alias of getIdentityName
     */
    getId(): string {
        return this.getIdentityName();
    }
    getIdentityName(): string {
        abstract();
    }
    getIdentity(): mce.UUID {
        abstract();
    }
    getIdentityString(): string {
        return mce.UUID.toString(this.getIdentity());
    }
}

@nativeClass(null)
export class ConnectionRequest extends AbstractClass {
    /** @deprecated use getCertificate() */
    get cert(): Certificate {
        return this.getCertificate();
    }
    /**
     * The identity the server accepted for this request.
     * It is null until the server has validated the request (in packetRaw and packetBefore of the Login packet),
     * and when the server rejected it.
     */
    getCertificate(): Certificate {
        abstract();
    }

    getJson(): JsonValue | null {
        if (!this.getBoolean(0x88)) return null; // std::optional<WebToken> mRawToken at +0x08, _Has_value at +0x88
        return this.addAs(JsonValue, 0x58); // WebToken::mDataInfo at +0x08 + 0x50 = +0x58
    }
    getJsonValue(): {
        AnimatedImageData: {
            AnimationExpression: number;
            Frames: number;
            Image: string;
            ImageHeight: number;
            ImageWidth: number;
            Type: number;
        }[];
        ArmSize: string;
        CapeData: string;
        CapeId: string;
        CapeImageHeight: number;
        CapeImageWidth: number;
        CapeOnClassicSkin: boolean;
        ClientRandomId: number;
        CurrentInputMode: number;
        DefaultInputMode: number;
        DeviceId: string;
        DeviceModel: string;
        DeviceOS: number;
        GameVersion: string;
        GuiScale: number;
        LanguageCode: string;
        PersonaPieces: {
            IsDefault: boolean;
            PackId: string;
            PieceId: string;
            PieceType: string;
            ProductId: string;
        }[];
        PersonaSkin: boolean;
        PieceTintColors: {
            Colors: [string, string, string, string];
            PieceType: string;
        }[];
        PlatformOfflineId: string;
        PlatformOnlineId: string;
        PlayFabId: string;
        PremiumSkin: boolean;
        SelfSignedId: string;
        ServerAddress: string;
        SkinAnimationData: string;
        SkinColor: string;
        SkinData: string;
        SkinGeometryData: string;
        SkinId: string;
        SkinImageHeight: number;
        SkinImageWidth: number;
        SkinResourcePatch: string;
        ThirdPartyName: string;
        ThirdPartyNameOnly: boolean;
        UIProfile: number;
    } | null {
        return this.getJson()?.value() ?? null;
    }

    getDeviceId(): string {
        const json = this.getJson();
        if (json === null) throw Error("Json object not found in ConnectionRequest");
        return json.get("DeviceId").toString();
    }

    getDeviceOS(): number {
        const json = this.getJson();
        if (json === null) throw Error("Json object not found in ConnectionRequest");
        return +json.get("DeviceOS");
    }
}
