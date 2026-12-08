import * as fs from "fs";
import * as path from "path";
import { Config } from "./config";
import { hashString } from "./util";

const cachePath = path.join(Config.BDS_PATH, "pdbcache.bin");

const fd = fs.openSync(cachePath, "r");
// no error. BDSX cannot be launched without pdbcache.bin

const HASHMAP_CAP_OFFSET = 4 + 16 + 4; // version + md5 + main rva
const TABLE_OFFSET = HASHMAP_CAP_OFFSET + 4; // version + md5 + main rva + hashmap capacity
const ENTRY_SIZE = 4 + 4 + 4; // hash + name offset + rva
const ENTRY_INT_COUNT = ENTRY_SIZE >> 2;

const READ_AT_ONCE = 85;
const buffer = new Uint32Array(READ_AT_ONCE * ENTRY_INT_COUNT);

const header = Buffer.alloc(TABLE_OFFSET);
const headerBytes = fs.readSync(fd, header, 0, TABLE_OFFSET, 0);
const hashmapCapacity = header.readUInt32LE(HASHMAP_CAP_OFFSET);
const namesOffset = TABLE_OFFSET + ENTRY_SIZE * hashmapCapacity;
if (headerBytes !== TABLE_OFFSET || header.readUInt32LE(0) !== 1 || hashmapCapacity === 0 || namesOffset >= fs.fstatSync(fd).size) {
    fs.closeSync(fd);
    throw Error("Invalid pdbcache.bin header");
}

interface Entry {
    hash: number;
    nameOffset: number;
    rva: number;
}

function nameEquals(nameOffset: number, keyUtf8: Buffer): boolean {
    const readkey = Buffer.allocUnsafe(keyUtf8.length);
    const readSize = fs.readSync(fd, readkey, 0, readkey.length, nameOffset);
    if (readSize !== readkey.length) return false;
    if (!keyUtf8.equals(readkey)) return false;
    return true;
}
function* readFrom(startIndex: number): IterableIterator<Entry> {
    let index = startIndex;
    let remaining = hashmapCapacity;
    while (remaining > 0) {
        const readCount = Math.min(remaining, hashmapCapacity - index, READ_AT_ONCE);
        const bytes = readCount * ENTRY_SIZE;
        if (fs.readSync(fd, buffer, 0, bytes, index * ENTRY_SIZE + TABLE_OFFSET) !== bytes) throw Error("Truncated pdbcache.bin table");

        const intCount = readCount * 3;
        for (let offset = 0; offset < intCount; ) {
            const hash = buffer[offset++];
            const nameOffset = buffer[offset++];
            const rva = buffer[offset++];

            if (nameOffset === 0) return;
            yield { hash, nameOffset, rva };
        }
        remaining -= readCount;
        index = (index + readCount) % hashmapCapacity;
    }
}

export namespace pdbcache {
    export function* readKeys(): IterableIterator<string> {
        let offset = namesOffset;
        let buffer = Buffer.allocUnsafe(8192);

        let filled = 0;
        for (;;) {
            const readSize = fs.readSync(fd, buffer, filled, buffer.length - filled, offset);
            if (readSize === 0) break;
            filled += readSize;
            offset += readSize;

            let index = 0;
            for (;;) {
                const nullterm = buffer.indexOf(0, index);
                if (nullterm !== -1 && nullterm < filled) {
                    const key = buffer.subarray(index, nullterm).toString("utf8");
                    yield key;
                    index = nullterm + 1;
                } else {
                    const remainedData = filled - index;
                    if (remainedData * 2 > buffer.length) {
                        // need to expand
                        const nbuffer = Buffer.allocUnsafe(buffer.length * 2);
                        buffer.copy(nbuffer, 0, index, filled);
                        buffer = nbuffer;
                    } else {
                        // need to truncate
                        buffer.copy(buffer, 0, index, filled);
                    }
                    filled -= index;
                    break;
                }
            }
        }
    }

    /**
     * @return -1 if not found
     */
    export function search(key: string): number {
        const hash = hashString(key);
        const keyUtf8 = Buffer.from(key + "\0", "utf8");
        for (const entry of readFrom(hash % hashmapCapacity)) {
            if (entry.hash === hash && nameEquals(entry.nameOffset, keyUtf8)) {
                return entry.rva;
            }
        }
        return -1;
    }
}
