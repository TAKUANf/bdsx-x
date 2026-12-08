import { asmcode } from "../asm/asmcode";
import { commandParser } from "../commandparser";
import { bool_t, CxxString, float32_t, int32_t } from "../nativetype";
import { RelativeFloat } from "./blockpos";
import { CommandSymbols } from "./cmdsymbolloader";
import {
    ActorCommandSelector,
    ActorWildcardCommandSelector,
    Command,
    CommandFilePath,
    CommandIntegerRange,
    CommandItem,
    CommandMessage,
    CommandPosition,
    CommandPositionFloat,
    CommandRawText,
    CommandRegistry,
    CommandWildcardInt,
    PlayerCommandSelector,
    PlayerWildcardCommandSelector,
} from "./command";
import { JsonValue } from "./connreq";
import { type_id } from "./typeid";

/**
 * types for the command parameter parser
 */
const typesWithTypeIdPtr = [
    int32_t,
    float32_t,
    CxxString,
    bool_t,
    ActorWildcardCommandSelector,
    ActorCommandSelector,
    PlayerCommandSelector,
    RelativeFloat,
    CommandFilePath,
    CommandMessage,
    CommandPosition,
    CommandPositionFloat,
    CommandRawText,
    CommandWildcardInt,
    CommandIntegerRange,
    // CommandOperator,
    JsonValue,
    CommandItem,
    // Command.Block,
    Command.MobEffect,
    Command.ActorDefinitionIdentifier,
];

const symbols = new CommandSymbols();
symbols.addParseRuleSymbols(typesWithTypeIdPtr);
symbols.addCounterSymbol(CommandRegistry);
symbols.addTypeIdPtrSymbols(CommandRegistry, typesWithTypeIdPtr);
const publishTypeIds = type_id.prepareLoad(symbols);
commandParser.load(symbols);
publishTypeIds();
type_id.clone(CommandRegistry, ActorWildcardCommandSelector, PlayerWildcardCommandSelector);
commandParser.setParseRule(PlayerWildcardCommandSelector, commandParser.getParseRule(ActorWildcardCommandSelector)!);
commandParser.set(Command.Block, asmcode.returnZero);
