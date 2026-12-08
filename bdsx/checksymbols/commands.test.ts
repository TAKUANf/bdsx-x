import * as assert from "assert";
import * as path from "path";
import type { makefunc } from "../makefunc";
import { mangle } from "../mangle";
import { checkCommandAbi } from "./commandfixture";
import { checkParserBehavior } from "./parserfixture";
import { collectLookups } from "./source";
import { checkTypeIds } from "./typeidfixture";

const { lookups } = collectLookups(path.resolve(__dirname, ".."));
assert(!lookups.some(item => item.expansion === "command parser"));
for (const family of ["command parse rule", "command type-ID pointer"]) {
    const items = lookups.filter(item => item.expansion === family);
    assert.strictEqual(items.length, 19, family);
    assert.strictEqual(new Set(items.map(item => item.key)).size, 19, family);
    assert(
        items.every(item => item.key !== undefined),
        family,
    );
}
function key(family: string, expression: string): string {
    const item = lookups.find(lookup => lookup.expansion === "command " + family && lookup.expression === expression);
    assert(item?.key, expression);
    return item!.key!;
}
assert.strictEqual(key("counter", "CommandRegistry"), "?storage@?1??_getCounter@?$typeid_t@VCommandRegistry@@@Bedrock@@CAAEAU?$atomic@G@std@@XZ@4U45@A");
assert.strictEqual(key("parse rule", "int32_t"), "?rule@?1??instance@?$ParseRuleFor@H@CommandRegistry@@SAAEBUParamParseRule@2@XZ@4U32@A");
assert.strictEqual(key("type-ID pointer", "int32_t"), "?id@?1???$type_id@VCommandRegistry@@H@Bedrock@@YA?AV?$typeid_t@VCommandRegistry@@@1@XZ@4V21@A");
const stringParser = lookups.find(item => item.key?.startsWith("??$parse@V?$basic_string@") && item.location.startsWith("bdsx/commandparser.ts:"));
assert(stringParser?.key);
assert(key("parse rule", "JsonValue").includes("?$ParseRuleFor@VValue@Json@@@CommandRegistry@@"));
assert(key("parse rule", "Command.MobEffect").includes("?$ParseRuleFor@PEBVMobEffect@@@CommandRegistry@@"));
assert(key("parse rule", "Command.ActorDefinitionIdentifier").includes("?$ParseRuleFor@PEBUActorDefinitionIdentifier@@@CommandRegistry@@"));
assert(key("parse rule", "ActorCommandSelector").includes("?$ParseRuleFor@V?$CommandSelector@VActor@@@@@CommandRegistry@@"));
assert(key("parse rule", "PlayerCommandSelector").includes("?$ParseRuleFor@V?$CommandSelector@VPlayer@@@@@CommandRegistry@@"));
const enumKeys = lookups.filter(item => item.expansion === "array candidate" && item.key?.startsWith("??$parseEnum@")).map(item => item.key!);
assert.strictEqual(enumKeys.length, 7);
assert.strictEqual(lookups.filter(item => item.closed && item.location.startsWith("bdsx/commandparser.ts:")).length, 2);

// Model the actual constructor inheritance and the later default Player.abstract definition.
class Actor {
    static symbol: string;
}
class Mob extends Actor {}
class Player extends Mob {}
const actor = Actor as unknown as makefunc.Paramable;
const player = Player as unknown as makefunc.Paramable;
mangle.update(actor);
assert.strictEqual(mangle.templateClass("CommandSelector", actor), mangle.templateClass("CommandSelector", player));
mangle.update(player);
const early = mangle.templateClass("CommandSelector", player);
assert.strictEqual(early, "V?$CommandSelector@VPlayer@@@@");
mangle.update(player, {});
assert.strictEqual(mangle.templateClass("CommandSelector", player), early);
checkParserBehavior(stringParser!.key!, enumKeys);
checkCommandAbi();
checkTypeIds();
console.log(
    "Command ABI checks, position factories, built-in names, Player selectors, 2,187 complete enum tables, partial-table retries and parser/rule rollback passed.",
);
