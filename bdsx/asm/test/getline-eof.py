"""Run the generated Windows x64 stdin worker against a real MSVC cin in a small child process."""

import ctypes as ct
import json
import os
from pathlib import Path
import re
import subprocess
import sys

TASK_HEADER = 32
STRING_SIZE = 32


def read_stdin():
    script = (Path(__file__).resolve().parents[1] / "asmcode.js").read_text(encoding="utf-8")
    capacity = int(re.search(r"cgate.allocExecutableMemory\((\d+)", script)[1])
    raw = script.split("new Uint8Array([", 1)[1].split("])", 1)[0]
    code = bytes(int(byte, 16) for byte in re.findall(r"0x([0-9a-f]{2})", raw))
    virtual_alloc = ct.WinDLL("kernel32", use_last_error=True).VirtualAlloc
    pointer = ct.c_void_p
    virtual_alloc.argtypes = [pointer, ct.c_size_t, ct.c_ulong, ct.c_ulong]
    virtual_alloc.restype = pointer
    base = virtual_alloc(None, capacity, 0x3000, 0x40)
    if not base:
        raise ct.WinError(ct.get_last_error())
    ct.memmove(base, code, len(code))

    def address(name):
        getter = re.search(r"get " + name + r"\(\)\{\s+return buffer\.(?:getPointer|add)\((\d+)\)", script)
        return base + int(getter[1])

    def bind(name, value):
        pointer.from_address(address(name)).value = value

    library = ct.CDLL("msvcp140.dll")
    cin = ct.addressof(ct.c_char.in_dll(library, "?cin@std@@3V?$basic_istream@DU?$char_traits@D@std@@@1@A"))
    fail = getattr(library, "?fail@ios_base@std@@QEBA_NXZ")
    bind("std_cin", cin)
    bind("std_ios_fail", ct.cast(fail, pointer).value)

    # The exported char-buffer overload sets the real stream's state on each read.
    # The fixture stores short ASCII lines inline in place of the BDS std::string.
    getline = getattr(library, "?getline@?$basic_istream@DU?$char_traits@D@std@@@std@@QEAAAEAV12@PEAD_JD@Z")
    getline.argtypes = [pointer, pointer, ct.c_int64, ct.c_char]
    getline.restype = pointer
    tasks = []
    records = []

    @ct.CFUNCTYPE(pointer, pointer, pointer, ct.c_int)
    def read_line(stream, buffer, delimiter):
        return getline(stream, buffer, STRING_SIZE, bytes([delimiter]))

    @ct.CFUNCTYPE(pointer, pointer)
    def construct_string(buffer):
        return buffer

    @ct.CFUNCTYPE(pointer, pointer, ct.c_size_t)
    def allocate_task(_callback, extra):
        if len(tasks) >= 8:
            os._exit(42)  # Stop runaway input before it can accumulate tasks.
        buffer = ct.create_string_buffer(TASK_HEADER + extra)
        tasks.append(buffer)
        return ct.addressof(buffer)

    @ct.CFUNCTYPE(None, pointer)
    def post_task(task):
        data = task + TASK_HEADER
        callback = pointer.from_address(data + STRING_SIZE).value
        records.append(ct.string_at(data).decode("ascii") if callback else None)

    for name, callback in (
        ("std_getline", read_line), ("std_string_ctor", construct_string),
        ("uv_async_alloc", allocate_task), ("uv_async_post", post_task),
    ):
        bind(name, ct.cast(callback, pointer).value)
    result = ct.CFUNCTYPE(ct.c_uint, pointer)(address("getline"))(1)
    assert result == 0
    return records


if __name__ == "__main__":
    if sys.argv[1:] == ["--child"]:
        print(json.dumps(read_stdin()))
    else:
        for data, lines in [
            (b"", []),
            (b"\n", [""]),
            (b"z\n\nq", ["z", "", "q"]),
            (b"abc\n", ["abc"]),
            (b"last", ["last"]),
        ]:
            result = subprocess.run([sys.executable, __file__, "--child"], input=data,
                                    stdout=subprocess.PIPE, timeout=5, check=True)
            assert json.loads(result.stdout) == [*lines, None], data
        print("Native stdin worker delivered all lines and stopped on EOF.")
