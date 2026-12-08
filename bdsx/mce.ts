import * as crypto from "crypto";
import { bin } from "./bin";
import { capi } from "./capi";
import { StaticPointer, VoidPointer } from "./core";
import { dll } from "./dll";
import { makefunc } from "./makefunc";
import { AbstractClass, nativeClass, NativeClass, nativeField, NativeStruct } from "./nativeclass";
import { bin128_t, bin64_t, float32_t, NativeType, uint16_t, uint32_t, uint64_as_float_t, uint8_t, void_t } from "./nativetype";
import { Wrapper } from "./pointer";

export namespace mce {
    export const UUID = bin128_t.extends(
        {
            v1(uuid: UUID): uint32_t {
                return uuid.charCodeAt(0) | (uuid.charCodeAt(1) << 16);
            },
            v2(uuid: UUID): uint16_t {
                return uuid.charCodeAt(2);
            },
            v3(uuid: UUID): uint16_t {
                return uuid.charCodeAt(3);
            },
            v4(uuid: UUID): bin64_t {
                return uuid.substr(4);
            },
            generate(): UUID {
                const buf = crypto.randomBytes(16);
                buf[1] = (buf[1] & 0x0f) | 0x40;
                buf[15] = (buf[15] & 0x3f) | 0x80;
                return String.fromCharCode(
                    buf.readUInt16LE(0),
                    buf.readUInt16LE(2),
                    buf.readUInt16LE(4),
                    buf.readUInt16LE(6),
                    buf.readUInt16LE(8),
                    buf.readUInt16LE(10),
                    buf.readUInt16LE(12),
                    buf.readUInt16LE(14),
                );
            },
            toString(uuid: UUID) {
                const hex = bin.reversedHex(uuid);
                const u4 = hex.substr(0, 4);
                const u5 = hex.substr(4, 12);

                const u1 = hex.substr(16, 8);
                const u2 = hex.substr(24, 4);
                const u3 = hex.substr(28, 4);
                return `${u1}-${u2}-${u3}-${u4}-${u5}`;
            },
        },
        "UUID",
    );
    export type UUID = string;
    export const UUIDWrapper = Wrapper.make(mce.UUID);

    @nativeClass()
    export class Color extends NativeStruct {
        @nativeField(float32_t)
        r: float32_t;
        @nativeField(float32_t)
        g: float32_t;
        @nativeField(float32_t)
        b: float32_t;
        @nativeField(float32_t)
        a: float32_t;
    }

    // I don't think there are any circumstances you would need to construct or destruct this
    // You would construct a SerializedSkin instance instead.
    @nativeClass()
    export class Blob extends AbstractClass {
        @nativeField(VoidPointer)
        deleter: VoidPointer;
        @nativeField(StaticPointer)
        bytes: StaticPointer;
        @nativeField(uint64_as_float_t)
        size: uint64_as_float_t;

        [NativeType.ctor](): void {
            this.deleter = defaultBlobDeleter;
            this.bytes = null as any;
            this.size = 0;
        }
        [NativeType.dtor](): void {
            const bytes = this.getNullablePointer(8);
            if (bytes !== null) {
                const del = this.getNullablePointer(0);
                if (del !== null) {
                    makefunc.js(del, void_t, null, VoidPointer)(bytes);
                }
                (this as any as StaticPointer).setPointer(null, 8);
            }
            this.size = 0;
        }

        toArray(): number[] {
            const bytes = [];
            const size = this.size;
            const ptr = this.getPointer(8); // get as NativePointer
            for (let i = 0; i < size; i++) {
                bytes.push(ptr.readUint8());
            }
            return bytes;
        }

        setFromArray(bytes: number[]): void {
            this.setFromBuffer(Uint8Array.from(bytes));
        }

        toBuffer(): Uint8Array {
            return this.size === 0 ? new Uint8Array(0) : this.bytes.getBuffer(this.size);
        }

        setFromBuffer(bytes: Uint8Array): void {
            if (bytes.length === 0) {
                this.destruct();
                return;
            }
            const ptr = capi.malloc(bytes.length);
            try {
                ptr.setBuffer(bytes);
                this.destruct();
            } catch (err) {
                capi.free(ptr);
                throw err;
            }
            this.deleter = defaultBlobDeleter;
            this.bytes = ptr;
            this.size = bytes.length;
        }
    }

    export enum ImageFormat {
        Unknown,
        RGB8Unorm,
        RGBA8Unorm,
    }

    export enum ImageUsage {
        Unknown,
        sRGB,
        Data,
    }

    @nativeClass(0x30)
    export class Image extends NativeClass {
        @nativeField(uint32_t)
        imageFormat: ImageFormat;
        @nativeField(uint32_t)
        width: uint32_t;
        @nativeField(uint32_t)
        height: uint32_t;
        @nativeField(uint32_t)
        depth: uint32_t;
        @nativeField(uint8_t)
        usage: ImageUsage;
        @nativeField(uint8_t)
        alphaUsage: uint8_t;
        @nativeField(mce.Blob, 0x18)
        blob: mce.Blob;
    }
}

const defaultBlobDeleter = dll.ucrtbase.module.getProcAddress("free");
