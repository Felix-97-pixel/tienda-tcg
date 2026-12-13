import {
  DeckParserStrategy,
  ParsedDeckEntry,
  extractFoilMarker,
  normalizeHeaderToken,
  stripTrailingTags,
} from "../types";

const POKEMON_HEADERS = new Set([
  "pokémon",
  "pokemon",
  "trainer",
  "trainers",
  "energy",
  "total cards",
  "deck",
  "mainboard",
]);

export class PokemonDeckStrategy implements DeckParserStrategy {
  readonly profile = "pokemon" as const;
  readonly sources = "Limitless TCG, Pokémon TCG Live (PTCGL)";
  readonly sample =
    "Pokémon: 6\n4 Dreepy TWM 128\n2 Dragapult ex TWM 130\n\nTrainer: 4\n2 Boss's Orders PAL 172\n2 Ultra Ball SVI 196";

  isSideboardHeader(_line: string): boolean {
    return false;
  }

  isMainboardHeader(line: string): boolean {
    const clean = normalizeHeaderToken(line);
    return clean === "deck" || clean === "mainboard";
  }

  isSectionHeader(line: string): boolean {
    return POKEMON_HEADERS.has(normalizeHeaderToken(line));
  }

  parseLine(line: string, isSideboard: boolean): ParsedDeckEntry | null {
    const qtyMatch = line.match(/^(\d+)\s*x?\s+(.+)$/i);
    if (!qtyMatch) return null;

    const quantity = Math.min(99, Math.max(1, parseInt(qtyMatch[1], 10)));
    let rest = stripTrailingTags(qtyMatch[2].trim());
    const foilRes = extractFoilMarker(rest);
    rest = foilRes.text;

    let setCode: string | undefined;
    let collectorNum: string | undefined;

    // Formato nativo PTCGL / Limitless sin paréntesis: "Dreepy TWM 128", "Boss's Orders PAL 172", "Pikachu SV2a 025"
    const ptcglMatch = rest.match(/^(.*?)\s+([A-Z]{2,4}[0-9a-z]{0,2})\s+(\d{1,4}[A-Za-z]?)\s*$/);
    if (ptcglMatch && ptcglMatch[1].trim().length > 0) {
      rest = ptcglMatch[1].trim();
      setCode = ptcglMatch[2].trim().toUpperCase();
      collectorNum = ptcglMatch[3].trim();
    }

    const name = rest.replace(/\s+/g, " ").trim();
    if (!name) return null;

    return {
      quantity,
      name,
      ...(setCode ? { setCode } : {}),
      ...(collectorNum ? { collectorNum } : {}),
      ...(foilRes.isFoil ? { isFoil: true } : {}),
      ...(isSideboard ? { isSideboard: true } : {}),
    };
  }
}
