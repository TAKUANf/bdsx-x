import { asmcode } from "./asm/asmcode";
import { proc } from "./bds/symbols";
import { capi } from "./capi";
import { Encoding } from "./common";
import { chakraUtil, StaticPointer, uv_async, VoidPointer } from "./core";
import { dll, ThreadHandle } from "./dll";
import { makefunc } from "./makefunc";
import { CxxString, NativeType, void_t } from "./nativetype";
import { CxxStringWrapper } from "./pointer";

type GetLineCallback = (line: string) => void;

const getline =
    proc[
        "??$getline@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@YAAEAV?$basic_istream@DU?$char_traits@D@std@@@0@$$QEAV10@AEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@0@D@Z"
    ];
const string_ctor: VoidPointer = (CxxString[NativeType.ctor] as any).pointer;
const string_dtor: VoidPointer = (CxxString[NativeType.dtor] as any).pointer;
const string_size = CxxString[NativeType.size];

if (!string_ctor || !string_dtor) {
    throw Error("cannot find the constructor and the destructor of std::string");
}

let inputEncoding = Encoding.Ansi;

asmcode.std_cin = dll.msvcp140.std_cin;
asmcode.std_ios_fail = dll.msvcp140.module.getProcAddress("?fail@ios_base@std@@QEBA_NXZ");
asmcode.getLineProcessTask = makefunc.np(
    (asyncTask: StaticPointer) => {
        const str = asyncTask.addAs(CxxStringWrapper, uv_async.sizeOfTask);
        const callbackOffset = uv_async.sizeOfTask + string_size;
        if (asyncTask.getNullablePointer(callbackOffset) === null) {
            str[NativeType.dtor]();
            return;
        }
        const cb: GetLineCallback = asyncTask.getJsValueRef(callbackOffset);
        let value: string;
        try {
            value = str.valueAs(inputEncoding) as string;
        } finally {
            str[NativeType.dtor]();
        }
        cb(value);
    },
    void_t,
    { name: "getLineProcessTask" },
    StaticPointer,
);
asmcode.std_getline = getline;
asmcode.std_string_ctor = string_ctor;

export class GetLine {
    private thread: ThreadHandle | null;
    constructor(private readonly online: (line: string) => void) {
        chakraUtil.JsAddRef(this.online);

        uv_async.open();
        const [handle] = capi.createThread(asmcode.getline, makefunc.asJsValueRef(this.online));
        this.thread = handle;
    }

    static setEncoding(encoding: Encoding): void {
        if (encoding < Encoding.Utf8) throw TypeError(`${Encoding[encoding]} is not supported for GetLine.setEncoding`);
        inputEncoding = encoding;
    }

    close(): void {
        if (this.thread === null) return;
        dll.kernel32.TerminateThread(this.thread, 0);
        this.thread.close();
        this.thread = null;
        chakraUtil.JsRelease(this.online);
        uv_async.close();
    }
}
