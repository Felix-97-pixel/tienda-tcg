/**
 * Fachada retrocompatible hacia el módulo Strategy `src/utils/deck-parsers/`.
 * SPEC-012: Toda la lógica específica por juego reside en su propia `DeckParserStrategy`.
 */
export type {
  DeckGameProfile,
  ParsedDeckEntry,
  ParseMoxfieldResult,
  DeckParserStrategy,
} from "./deck-parsers/types";

export {
  DECK_PARSER_REGISTRY,
  DECK_GAME_EXAMPLES,
  getDeckParserStrategy,
  detectGameProfile,
  parseDeckWithStrategy as parseMoxfieldDeckText,
} from "./deck-parsers/registry";
