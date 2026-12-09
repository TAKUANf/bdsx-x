import { abstract } from "../common";
import { VoidPointer } from "../core";
import { AbstractClass, nativeClass, NativeClass, nativeField, NativeStruct } from "../nativeclass";
import { bin64_t, uint16_t } from "../nativetype";

const portDelineator = "|".charCodeAt(0);

export namespace RakNet {
    @nativeClass(0x88)
    export class SystemAddress extends AbstractClass {
        @nativeField(uint16_t, 0x80)
        debugPort: uint16_t;
        @nativeField(uint16_t, 0x82)
        systemIndex: uint16_t;

        // void SystemAddress::ToString(bool writePort, char *dest, char portDelineator) const
        ToString(writePort: boolean, dest: Uint8Array, portDelineator: number): void {
            abstract();
        }

        toString(): string {
            const dest = Buffer.alloc(128);
            this.ToString(true, dest, portDelineator);
            const len = dest.indexOf(0);
            if (len === -1) throw Error("SystemAddress.ToString failed, null character not found");
            return dest.subarray(0, len).toString();
        }
    }

    @nativeClass()
    export class RakNetGUID extends NativeStruct {
        @nativeField(bin64_t)
        g: bin64_t;
        @nativeField(uint16_t)
        systemIndex: uint16_t;

        equals(other: VoidPointer | null): boolean {
            if (other instanceof RakNetGUID) {
                return this.g === other.g;
            }
            return false;
        }
    }

    @nativeClass()
    export class RakPeer extends AbstractClass {
        @nativeField(VoidPointer)
        vftable: VoidPointer;

        GetGUIDFromIndex(idx: number): RakNetGUID {
            abstract();
        }
        GetSystemAddressFromGuid(guid: RakNetGUID): SystemAddress {
            abstract();
        }
        GetSystemAddressFromIndex(idx: number): SystemAddress {
            return this.GetSystemAddressFromGuid(this.GetGUIDFromIndex(idx));
        }
        GetAveragePing(address: RakNet.AddressOrGUID): number {
            abstract();
        }
        GetLastPing(address: RakNet.AddressOrGUID): number {
            abstract();
        }
        GetLowestPing(address: RakNet.AddressOrGUID): number {
            abstract();
        }
    }

    export const UNASSIGNED_RAKNET_GUID = new RakNetGUID(true);
    UNASSIGNED_RAKNET_GUID.g = bin64_t.minus_one;
    UNASSIGNED_RAKNET_GUID.systemIndex = -1;

    @nativeClass()
    export class AddressOrGUID extends NativeClass {
        @nativeField(RakNetGUID)
        rakNetGuid: RakNetGUID;
        @nativeField(SystemAddress)
        systemAddress: SystemAddress;

        GetSystemIndex(): uint16_t {
            const rakNetGuid = this.rakNetGuid;
            if (rakNetGuid.g !== UNASSIGNED_RAKNET_GUID.g) {
                return rakNetGuid.systemIndex;
            } else {
                return this.systemAddress.systemIndex;
            }
        }
    }

    /**
     * BDS 1.26.70 removed the RakNet transport: the server has no RakPeer and none of its functions any more.
     * The classes of this file stay for source compatibility; what needed the server's own code throws.
     * @internal
     */
    export function unavailable(name: string): (...args: any[]) => never {
        return () => {
            throw Error(`${name} is unavailable: BDS 1.26.70 removed the RakNet transport`);
        };
    }

    SystemAddress.prototype.ToString = unavailable("RakNet.SystemAddress.ToString");
    RakPeer.prototype.GetGUIDFromIndex = unavailable("RakNet.RakPeer.GetGUIDFromIndex");
    RakPeer.prototype.GetSystemAddressFromGuid = unavailable("RakNet.RakPeer.GetSystemAddressFromGuid");
}
