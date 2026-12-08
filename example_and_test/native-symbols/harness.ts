import { VoidPointer } from "bdsx/core";

// Sections exercise native bindings on a running, playerless server. Every section runs even
// when an earlier one fails, so one start reports all of them.
export const sections: [string, () => void | Promise<void>][] = [];
export function section(name: string, test: () => void | Promise<void>): void {
    sections.push([name, test]);
}

export function isLive(pointer: VoidPointer | null): boolean {
    return pointer !== null && !pointer.isNull();
}

/** Resolves after the given number of level ticks. */
export function waitTicks(ticks: number): Promise<void> {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { events } = require("bdsx/event");
    return new Promise(resolve => {
        const onTick = (): void => {
            if (--ticks > 0) return;
            events.levelTick.remove(onTick);
            resolve();
        };
        events.levelTick.on(onTick);
    });
}
