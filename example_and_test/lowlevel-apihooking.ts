// Low Level - API Hooking
import { Block } from "bdsx/bds/block";
import { BlockPos, Vec3 } from "bdsx/bds/blockpos";
import { GameMode } from "bdsx/bds/gamemode";
import { HandSlot, ItemStack } from "bdsx/bds/inventory";
import { ServerPlayer } from "bdsx/bds/player";
import { StaticPointer } from "bdsx/core";
import { bool_t, int8_t, uint8_t } from "bdsx/nativetype";
import { procHacker } from "bdsx/prochacker";
import "./hidemapmarker";

/**
 * Backward compatibility cannot be guaranteed. The symbol name can be changed by BDS updating.
 */

//////////////////////////
// hook the item using on block
// The InteractionResult is returned through the pointer passed as the second argument.
const itemUseOn = procHacker.hooking(
    "?useItemOn@GameMode@@UEAA?AVInteractionResult@@AEAVItemStack@@AEBVBlockPos@@EAEBVVec3@@W4HandSlot@@PEBVBlock@@_N@Z",
    StaticPointer,
    null,
    GameMode,
    StaticPointer,
    ItemStack,
    BlockPos,
    int8_t,
    Vec3,
    uint8_t,
    Block,
    bool_t,
)((gameMode, interactionResult, item, blockpos, face, clickPos, hand: HandSlot, block, isFirstEvent) => {
    const actor = gameMode.actor;
    if (actor instanceof ServerPlayer) {
        actor.sendMessage(`${item.getName()} using at ${blockpos.x} ${blockpos.y} ${blockpos.z}`);
    }
    return itemUseOn(gameMode, interactionResult, item, blockpos, face, clickPos, hand, block, isFirstEvent);
});
