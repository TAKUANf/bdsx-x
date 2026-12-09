import { ok, strictEqual } from "assert";
import { Actor, ActorType, DimensionId, Mob } from "bdsx/bds/actor";
import { AttributeId } from "bdsx/bds/attribute";
import { BlockPos, Vec3 } from "bdsx/bds/blockpos";
import { GameMode } from "bdsx/bds/gamemode";
import { ArmorSlot, ItemStack } from "bdsx/bds/inventory";
import { GameType, SimulatedPlayer } from "bdsx/bds/player";
import { CANCEL } from "bdsx/common";
import { CommandResultType } from "bdsx/commandresult";
import { events } from "bdsx/event";
import { bedrockServer } from "bdsx/launcher";
import { makefunc } from "bdsx/makefunc";
import { bool_t } from "bdsx/nativetype";
import { section, waitTicks } from "./harness";

// Player, ServerPlayer, Mob and Actor virtual functions, called on a simulated player that
// stands on a stone floor far above the terrain inside a temporary ticking area.
const CENTER_X = 48;
const CENTER_Z = 48;
const FEET_Y = 290;
const FLOOR = `${CENTER_X - 5} ${FEET_Y - 1} ${CENTER_Z - 5} ${CENTER_X + 5} ${FEET_Y - 1} ${CENTER_Z + 5}`;
const ABOVE = `${CENTER_X - 5} ${FEET_Y} ${CENTER_Z - 5} ${CENTER_X + 5} ${FEET_Y + 2} ${CENTER_Z + 5}`;
const NEAR = `x=${CENTER_X},y=${FEET_Y},z=${CENTER_Z},r=12`;
let areaCount = 0;
let playerCount = 0;

function run(command: string): boolean {
    return bedrockServer.executeCommand(command, CommandResultType.Data).isSuccess();
}

async function withPlayer(test: (player: SimulatedPlayer, name: string) => Promise<void>): Promise<void> {
    // A removed area only disappears on a later tick, so every use gets its own name.
    const area = `bdsxplayervirtual${areaCount++}`;
    // A run that was killed leaves its area in the world. An area of the same name cannot be added again, and a
    // removed area only disappears on a later tick.
    if (run(`tickingarea remove ${area}`)) await waitTicks(2);
    ok(run(`tickingarea add circle ${CENTER_X} ${FEET_Y} ${CENTER_Z} 1 ${area}`), "ticking area was not created");
    let player: SimulatedPlayer | null = null;
    try {
        let placed = false;
        let message = "";
        for (let attempt = 0; attempt < 20 && !placed; attempt++) {
            await waitTicks(10);
            const result = bedrockServer.executeCommand(`fill ${FLOOR} stone`, CommandResultType.Data);
            placed = result.isSuccess();
            message = String(result.data.statusMessage);
        }
        ok(placed, `the platform was not placed: ${message}`);
        const name = `bdsx_pv_${playerCount++}`;
        player = SimulatedPlayer.create(name, BlockPos.create(CENTER_X, FEET_Y, CENTER_Z), DimensionId.Overworld);
        ok(player instanceof SimulatedPlayer, "SimulatedPlayer.create returned no simulated player");
        await waitTicks(10);
        player.setGameType(GameType.Survival);
        await test(player, name);
    } finally {
        if (player !== null) player.simulateDisconnect();
        run(`kill @e[type=!player,${NEAR}]`);
        run(`fill ${ABOVE} air`);
        run(`fill ${FLOOR} air`);
        run(`tickingarea remove ${area}`);
    }
}

function withStack<T>(name: string, test: (stack: ItemStack) => T): T {
    const stack = ItemStack.constructWith(name, 1);
    try {
        return test(stack);
    } finally {
        stack.destruct();
    }
}

/** Summons a pig next to the player and returns it, found through the hurt event it triggers. */
function summonPig(): Mob {
    let pig: Mob | null = null;
    const capture = (event: { entity: Mob }): CANCEL | void => {
        if (event.entity.getEntityTypeId() !== ActorType.Pig) return;
        pig = event.entity;
        return CANCEL;
    };
    ok(run(`summon minecraft:pig ${CENTER_X + 1} ${FEET_Y} ${CENTER_Z}`), "summon failed");
    events.entityHurt.on(capture);
    try {
        run(`damage @e[type=pig,${NEAR},c=1] 1`);
    } finally {
        events.entityHurt.remove(capture);
    }
    ok(pig !== null, "the hurt hook did not see the summoned pig");
    return pig!;
}

section("player virtual state", () =>
    withPlayer(async (player, name) => {
        strictEqual(player.getXuid(), "");
        strictEqual(player.isAlive(), true);
        strictEqual(player.isInvisible(), false);
        strictEqual(player.isImmobile(), false);
        strictEqual(player.isBlocking(), false);
        strictEqual(player.getArmorValue(), 0);
        strictEqual(player.isSleeping(), false);

        // Game type: the game's own selector agrees with what was set.
        player.setGameType(GameType.Creative);
        strictEqual(player.getGameType(), GameType.Creative);
        ok(run(`testfor @a[name=${name},m=c]`), "the game does not see creative mode");
        player.setGameType(GameType.Survival);
        strictEqual(player.getGameType(), GameType.Survival);
        ok(run(`testfor @a[name=${name},m=s]`), "the game does not see survival mode");

        // Player::getSpeed reports the movement attribute; Player::setSpeed writes the mob
        // speed that Mob::getSpeed reads, and leaves the attribute alone.
        const speed = player.getSpeed();
        strictEqual(speed, player.getAttribute(AttributeId.MovementSpeed));
        ok(speed > 0 && speed < 1, `player speed ${speed}`);
        const mobSpeed = Mob.prototype.getSpeed.call(player);
        player.setSpeed(0.25);
        strictEqual(Mob.prototype.getSpeed.call(player), 0.25);
        strictEqual(player.getSpeed(), speed);
        player.setSpeed(mobSpeed);

        // Hands and armor: the game's hasitem selector sees what the setters wrote.
        withStack("minecraft:diamond_sword", sword => {
            player.setCarriedItem(sword);
            strictEqual(player.getCarriedItem().getName(), "minecraft:diamond_sword");
            ok(run(`testfor @a[name=${name},hasitem={item=diamond_sword,location=slot.weapon.mainhand}]`), "main hand item not seen by the game");
        });
        withStack("minecraft:diamond_helmet", helmet => {
            player.setArmor(ArmorSlot.Head, helmet);
            strictEqual(player.getArmor(ArmorSlot.Head).getName(), "minecraft:diamond_helmet");
            ok(run(`testfor @a[name=${name},hasitem={item=diamond_helmet,location=slot.armor.head}]`), "helmet not seen by the game");
            strictEqual(player.getArmorValue(), 3);
        });
        strictEqual(player.getEquippedTotem().getAmount(), 0);
        strictEqual(player.consumeTotem(), false);
        withStack("minecraft:totem_of_undying", totem => {
            player.setOffhandSlot(totem);
            strictEqual(player.getOffhandSlot().getName(), "minecraft:totem_of_undying");
            ok(run(`testfor @a[name=${name},hasitem={item=totem_of_undying,location=slot.weapon.offhand}]`), "offhand item not seen by the game");
            strictEqual(player.getEquippedTotem().getName(), "minecraft:totem_of_undying");
            strictEqual(player.consumeTotem(), true);
        });
        // Sending to a player without a client must be harmless.
        player.sendInventory();
        player.sendArmor();

        // Levels: a cancelled level-up changes nothing, an accepted one takes the listener's amount.
        const seen: number[] = [];
        let cancel = true;
        const onLevelUp = (event: { player: unknown; levels: number }): CANCEL | void => {
            if (event.player !== player && !(event.player as SimulatedPlayer).equalsptr(player)) return;
            seen.push(event.levels);
            if (cancel) return CANCEL;
            event.levels = 3;
        };
        events.playerLevelUp.on(onLevelUp);
        try {
            player.addExperienceLevels(2);
            strictEqual(player.getExperienceLevel(), 0);
            cancel = false;
            player.addExperienceLevels(2);
            strictEqual(player.getExperienceLevel(), 3);
            strictEqual(seen.join(), "2,2");
            ok(run(`testfor @a[name=${name},lm=3,l=3]`), "the game does not see level 3");
        } finally {
            events.playerLevelUp.remove(onLevelUp);
        }
        player.addExperience(5);
        strictEqual(player.getExperience(), 5);
        strictEqual(player.getExperienceLevel(), 3);

        // The score tag is a data item that only players have.
        strictEqual(player.getScoreTag(), "");
        player.setScoreTag("12");
        strictEqual(player.getScoreTag(), "12");

        // Sleeping flag round trip.
        player.setSleeping(true);
        strictEqual(player.isSleeping(), true);
        player.setSleeping(false);
        strictEqual(player.isSleeping(), false);
    }),
);

section("player attack and dimension events", () =>
    withPlayer(async (player, _name) => {
        const pig = summonPig();
        const full = pig.getHealth();

        // A cancelled attack never reaches the victim.
        const attacks: boolean[] = [];
        let cancel = true;
        const onAttack = (event: { player: { equalsptr(other: unknown): boolean }; victim: { equalsptr(other: unknown): boolean } }): CANCEL | void => {
            if (!event.player.equalsptr(player)) return;
            attacks.push(event.victim.equalsptr(pig));
            if (cancel) return CANCEL;
        };
        const sources: { attacker: string; invulnerable: boolean }[] = [];
        const onHurt = (event: { entity: Mob; damageSource: { getDamagingEntityUniqueID(): string } & Parameters<Mob["isInvulnerableTo"]>[0] }): void => {
            if (!event.entity.equalsptr(pig)) return;
            sources.push({ attacker: event.damageSource.getDamagingEntityUniqueID(), invulnerable: event.entity.isInvulnerableTo(event.damageSource) });
        };
        events.playerAttack.on(onAttack);
        events.entityHurt.on(onHurt);
        try {
            player.simulateAttack(pig);
            strictEqual(attacks.join(), "true");
            strictEqual(sources.length, 0);
            strictEqual(pig.getHealth(), full);

            // The simulated player's attack has a cooldown of 10 ticks.
            await waitTicks(12);
            cancel = false;
            player.simulateAttack(pig);
            strictEqual(attacks.join(), "true,true");
            strictEqual(sources.length, 1);
            strictEqual(sources[0].attacker, player.getUniqueIdBin());
            strictEqual(sources[0].invulnerable, false);
            ok(pig.getHealth() < full, `pig health ${pig.getHealth()} after the attack`);

            // The attack of a real client arrives as GameMode::attack (slot 15). It does not use the virtual
            // Player::attack: it calls the overload that takes AttackParameters.
            await waitTicks(20);
            const gameModeAttack = makefunc.js([15 * 8], bool_t, { this: GameMode }, Actor, Vec3);
            const health = pig.getHealth();
            cancel = true;
            gameModeAttack.call(player.getGameMode(), pig, pig.getPosition());
            strictEqual(attacks.join(), "true,true,true", "GameMode::attack did not fire playerAttack");
            strictEqual(sources.length, 1);
            strictEqual(pig.getHealth(), health, "a cancelled GameMode::attack hurt the victim");
            cancel = false;
            gameModeAttack.call(player.getGameMode(), pig, pig.getPosition());
            strictEqual(attacks.join(), "true,true,true,true");
            strictEqual(sources.length, 2, "GameMode::attack did not hurt the victim");
            ok(pig.getHealth() < health, `pig health ${pig.getHealth()} after GameMode::attack`);
        } finally {
            events.playerAttack.remove(onAttack);
            events.entityHurt.remove(onHurt);
        }

        // A cancelled dimension change leaves the player where it is.
        const changes: number[] = [];
        const onChange = (event: { player: { equalsptr(other: unknown): boolean }; dimension: DimensionId }): CANCEL | void => {
            if (!event.player.equalsptr(player)) return;
            changes.push(event.dimension);
            return CANCEL;
        };
        events.playerDimensionChange.on(onChange);
        try {
            player.changeDimension(DimensionId.Nether);
            strictEqual(changes.join(), String(DimensionId.Nether));
            await waitTicks(5);
            strictEqual(player.getDimensionId(), DimensionId.Overworld);
        } finally {
            events.playerDimensionChange.remove(onChange);
        }
    }),
);

section("player death and respawn", () =>
    withPlayer(async (player, _name) => {
        let died = 0;
        const onDie = (event: { entity: Mob }): void => {
            if (event.entity.equalsptr(player)) died++;
        };
        let respawned = 0;
        const onRespawn = (event: { player: { equalsptr(other: unknown): boolean } }): void => {
            if (event.player.equalsptr(player)) respawned++;
        };
        events.entityDie.on(onDie);
        events.playerRespawn.on(onRespawn);
        try {
            player.kill();
            strictEqual(died, 1);
            strictEqual(player.isAlive(), false);
            await waitTicks(5);
            player.respawn();
            strictEqual(respawned, 1);
            await waitTicks(5);
            strictEqual(player.isAlive(), true);
        } finally {
            events.entityDie.remove(onDie);
            events.playerRespawn.remove(onRespawn);
        }
    }),
);
