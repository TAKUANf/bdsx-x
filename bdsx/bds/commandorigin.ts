import { BlockPos, Vec3 } from "../bds/blockpos";
import { capi } from "../capi";
import { CommandResult } from "../commandresult";
import { abstract } from "../common";
import { StaticPointer, VoidPointer } from "../core";
import { makefunc } from "../makefunc";
import { mce } from "../mce";
import { AbstractClass, nativeClass, nativeField, vectorDeletingDestructor } from "../nativeclass";
import { CxxString, NativeType, int32_t, uint8_t, void_t } from "../nativetype";
import { procHacker } from "../prochacker";
import { Actor, DimensionId } from "./actor";
import type { CommandPermissionLevel, CommandPositionFloat } from "./command";
import { Dimension } from "./dimension";
import { Level, ServerLevel } from "./level";
import { CompoundTag } from "./nbt";
import { proc } from "./symbols";

export enum CommandOriginType {
    Player,
    CommandBlock,
    MinecartCommandBlock,
    DevConsole,
    Test,
    AutomationPlayer,
    ClientAutomation,
    Server,
    Entity,
    Virtual,
    GameArgument,
    EntityServer,
    Precompiled,
    GameMasterEntityServer,
    Scripting,
}

@nativeClass(null)
export class CommandOrigin extends AbstractClass {
    @nativeField(VoidPointer)
    vftable: VoidPointer;
    @nativeField(mce.UUID)
    uuid: mce.UUID;
    @nativeField(ServerLevel.ref())
    level: ServerLevel;

    dispose(): void {
        abstract();
    }

    constructWith(vftable: VoidPointer, level: ServerLevel): void {
        this.vftable = vftable;
        this.level = level;
        this.uuid = mce.UUID.generate();
    }

    isServerCommandOrigin(): boolean {
        return this.vftable.equalsptr(proc["??_7ServerCommandOrigin@@6B@"]);
    }
    /**
     * @deprecated bedrock scripting API is removed.
     */
    isScriptCommandOrigin(): boolean {
        return false; // this.vftable.equalsptr(ScriptCommandOrigin_vftable);
    }

    getRequestId(): CxxString {
        abstract();
    }
    /**
     * @remarks Do not call this the second time, assign it to a variable when calling this
     */
    getName(): string {
        abstract();
    }
    getBlockPosition(): BlockPos {
        abstract();
    }
    getWorldPosition(): Vec3 {
        abstract();
    }
    getLevel(): Level {
        abstract();
    }
    getOriginType(): CommandOriginType {
        abstract();
    }

    /**
     * Returns the dimension of the received command
     */
    getDimension(): Dimension {
        abstract();
    }
    /**
     * Returns the entity that send the command
     * @remarks Null if the command origin is the console
     */
    getEntity(): Actor | null {
        abstract();
    }

    /**
     * return the command result
     */
    handleCommandOutputCallback(value: unknown & CommandResult.Any, statusCode?: number, statusMessage?: string): void {
        if (statusCode === undefined) statusCode = value.statusCode;
        if (statusMessage === undefined) statusMessage = value.statusMessage;
        handleCommandOutputCallback.call(this, statusCode, statusMessage);
    }

    /**
     * @param tag this function stores nbt values to this parameter
     */
    save(tag: CompoundTag): boolean;
    /**
     * it returns JS converted NBT
     */
    save(): Record<string, any>;
    save(tag?: CompoundTag): any {
        abstract();
    }
    allocateAndSave(): CompoundTag {
        const tag = CompoundTag.allocate();
        this.save(tag);
        return tag;
    }
}

@nativeClass(null)
export class PlayerCommandOrigin extends CommandOrigin {
    // Actor*(*getEntity)(CommandOrigin* origin);
}

@nativeClass(0x28)
export class ActorCommandOrigin extends CommandOrigin {
    // Actor*(*getEntity)(CommandOrigin* origin);

    static constructWith(actor: Actor): ActorCommandOrigin {
        const origin = new ActorCommandOrigin(true);
        ActorCommandOrigin$ActorCommandOrigin(origin, actor);
        return origin;
    }
    static allocateWith(actor: Actor): ActorCommandOrigin {
        const origin = capi.malloc(ActorCommandOrigin[NativeType.size]).as(ActorCommandOrigin);
        try {
            ActorCommandOrigin$ActorCommandOrigin(origin, actor);
            return origin;
        } catch (err) {
            capi.free(origin);
            throw err;
        }
    }
}

function ActorCommandOrigin$ActorCommandOrigin(origin: ActorCommandOrigin, actor: Actor): void {
    const ptr = origin as any as StaticPointer;
    origin.vftable = proc["??_7ActorCommandOrigin@@6B@"];
    origin.uuid = mce.UUID.generate();
    ptr.setBin(actor.getUniqueIdBin(), 0x18);
    ptr.setPointer(actor.getLevel(), 0x20);
}

@nativeClass(0x50)
export class VirtualCommandOrigin extends CommandOrigin {
    static allocateWith(origin: CommandOrigin, actor: Actor, cmdPos: CommandPositionFloat): VirtualCommandOrigin {
        abstract();
    }
    static constructWith(origin: CommandOrigin, actor: Actor, cmdPos: CommandPositionFloat): VirtualCommandOrigin {
        abstract();
    }
}

/**
 * @deprecated bedrock scripting API is removed.
 */
@nativeClass(null)
export class ScriptCommandOrigin extends PlayerCommandOrigin {}

@nativeClass(0x48)
export class ServerCommandOrigin extends CommandOrigin {
    static constructWith(requestId: string, level: ServerLevel, permissionLevel: CommandPermissionLevel, dimension: Dimension | null): ServerCommandOrigin {
        const ptr = new ServerCommandOrigin(true);
        ServerCommandOrigin$ServerCommandOrigin(ptr, requestId, level, permissionLevel, dimension?.getDimensionId() ?? DimensionId.Overworld);
        return ptr;
    }
    static allocateWith(requestId: string, level: ServerLevel, permissionLevel: CommandPermissionLevel, dimension: Dimension | null): ServerCommandOrigin {
        const ptr = capi.malloc(ServerCommandOrigin[NativeType.size]).as(ServerCommandOrigin);
        try {
            ServerCommandOrigin$ServerCommandOrigin(ptr, requestId, level, permissionLevel, dimension?.getDimensionId() ?? DimensionId.Overworld);
            return ptr;
        } catch (err) {
            capi.free(ptr);
            throw err;
        }
    }
}

const ServerCommandOrigin$ServerCommandOrigin = procHacker.js(
    // Build-specific manifest alias. The fifth argument is the four-byte DimensionType value.
    "ServerCommandOrigin::ServerCommandOrigin (DimensionType)",
    void_t,
    null,
    ServerCommandOrigin,
    CxxString,
    ServerLevel,
    uint8_t,
    int32_t,
);

CommandOrigin.prototype[NativeType.dtor] = vectorDeletingDestructor;

// std::string& CommandOrigin::getRequestId();
CommandOrigin.prototype.getRequestId = procHacker.jsv(
    "??_7ServerCommandOrigin@@6B@",
    "?getRequestId@ServerCommandOrigin@@UEBAAEBV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@XZ",
    CxxString,
    { this: CommandOrigin },
);

// std::string CommandOrigin::getName();
CommandOrigin.prototype.getName = procHacker.jsv(
    "??_7ServerCommandOrigin@@6B@",
    "?getName@ServerCommandOrigin@@UEBA?AV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@XZ",
    CxxString,
    { this: CommandOrigin, structureReturn: true },
);

// ServerCommandOrigin shares its zero-vector implementation between these two slots.
CommandOrigin.prototype.getBlockPosition = makefunc.js([3 * 8], BlockPos, {
    this: CommandOrigin,
    structureReturn: true,
});

CommandOrigin.prototype.getWorldPosition = makefunc.js([4 * 8], Vec3, {
    this: CommandOrigin,
    structureReturn: true,
});

// std::optional<Vec2> CommandOrigin::getRotation();

// Level* CommandOrigin::getLevel();
CommandOrigin.prototype.getLevel = procHacker.jsv("??_7ServerCommandOrigin@@6B@", "?getLevel@ServerCommandOrigin@@UEBAPEAVLevel@@XZ", Level, {
    this: CommandOrigin,
});

// Dimension* (*CommandOrigin::getDimension)();
CommandOrigin.prototype.getDimension = procHacker.jsv("??_7ServerCommandOrigin@@6B@", "?getDimension@ServerCommandOrigin@@UEBAPEAVDimension@@XZ", Dimension, {
    this: CommandOrigin,
});

// ServerCommandOrigin also shares its null-returning function with later slots.
CommandOrigin.prototype.getEntity = makefunc.js([8 * 8], Actor, {
    this: CommandOrigin,
});

// enum CommandOriginType CommandOrigin::getOriginType();
CommandOrigin.prototype.getOriginType = procHacker.jsv(
    "??_7ServerCommandOrigin@@6B@",
    "?getOriginType@ServerCommandOrigin@@UEBA?AW4CommandOriginType@@XZ",
    uint8_t,
    { this: CommandOrigin },
);

// void CommandOrigin::handleCommandOutputCallback(int, std::string &&, Json::Value &&) const
const handleCommandOutputCallback = procHacker.jsv(
    "??_7ScriptCommandOrigin@@6B@",
    "?handleCommandOutputCallback@ScriptCommandOrigin@@UEBAXH$$QEAV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@@Z",
    void_t,
    { this: CommandOrigin },
    int32_t,
    CxxString,
);

// struct CompoundTag CommandOrigin::serialize(void)
const serializeCommandOrigin = procHacker.jsv(
    "??_7ServerCommandOrigin@@6B@",
    "?serialize@ServerCommandOrigin@@UEBA?AVCompoundTag@@XZ",
    CompoundTag,
    { this: CommandOrigin },
    CompoundTag,
);
CommandOrigin.prototype.save = function (tag?: CompoundTag): any {
    if (tag != null) {
        return serializeCommandOrigin.call(this, tag);
    }
    tag = CompoundTag.allocate();
    if (!serializeCommandOrigin.call(this, tag)) return null;
    const res = tag.value();
    tag.dispose();
    return res;
};

ServerCommandOrigin.prototype[NativeType.dtor] = vectorDeletingDestructor;
