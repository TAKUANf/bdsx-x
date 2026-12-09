import { capi } from "./capi";
import { NativePointer, StaticPointer } from "./core";

const _Big_allocation_threshold = 4096;
const _Big_allocation_alignment = 32;
/** sizeof(void*) + _Big_allocation_alignment - 1 */
const _Non_user_size = 8 + _Big_allocation_alignment - 1;

export namespace msAlloc {
    /**
     * std::_Allocate<16, std::_Default_allocate_traits>.
     * BDS 1.26.70 has no copy of it left to call (every user has it inlined), so it is written out here.
     * The server's operator new ends in malloc of ucrtbase, which is what capi.malloc is.
     */
    export function allocate(bytes: number): NativePointer {
        if (bytes >= _Big_allocation_threshold) {
            // std::_Allocate_manually_vector_aligned: a block that is 32-byte aligned and keeps
            // the address of the real allocation in the 8 bytes below it.
            const block = capi.malloc(bytes + _Non_user_size);
            const ptr = block.add(_Non_user_size - ((block.getAddressLow() + _Non_user_size) & (_Big_allocation_alignment - 1)));
            ptr.setPointer(block, -8);
            return ptr;
        }
        return capi.malloc(bytes);
    }
    export function deallocate(ptr: StaticPointer, bytes: number): void {
        if (bytes >= _Big_allocation_threshold) {
            ptr = ptr.getPointer(-8);
        }
        capi.free(ptr);
    }
}
