import { BlockSource } from "bdsx/bds/block";
import { StaticPointer } from "bdsx/core";
import { nativeClass, NativeClass } from "bdsx/nativeclass";
import { bool_t } from "bdsx/nativetype";
import { procHacker } from "bdsx/prochacker";
import { CxxSharedPtr } from "bdsx/sharedpointer";

@nativeClass(null)
class MapItemTrackedActor extends NativeClass {}

procHacker.hooking(
    "?_updateTrackedEntityDecoration@MapItemSavedData@@AEAA_NAEAVBlockSource@@V?$shared_ptr@VMapItemTrackedActor@@@std@@@Z",
    bool_t,
    { this: StaticPointer },
    BlockSource,
    CxxSharedPtr.make(MapItemTrackedActor),
)((_region, trackedActor) => {
    // The native caller passes a shared_ptr by value and transfers its reference to this call.
    trackedActor.dispose();
    return false;
});
