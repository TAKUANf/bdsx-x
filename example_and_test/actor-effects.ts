import { MobEffectInstance } from "bdsx/bds/effects";
import { events } from "bdsx/event";
import { bedrockServer } from "bdsx/launcher";

const regenId = 10;
const strengthId = 5;

let doingRegen = true;

const interval = setInterval(() => {
    for (const player of bedrockServer.serverInstance.getPlayers()) {
        doingRegen = !doingRegen;
        let effect;
        if (doingRegen) effect = MobEffectInstance.create(strengthId, 20, 1, false, false, false);
        else effect = MobEffectInstance.create(regenId, 20, 1, false, true, false);
        try {
            player.addEffect(effect);
        } finally {
            effect.destruct();
        }
    }
}, 1000);
events.serverStop.on(() => {
    clearInterval(interval);
});
