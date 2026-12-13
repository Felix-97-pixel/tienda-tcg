import {
  DeckParserStrategy,
  ParsedDeckEntry,
  extractFoilMarker,
  normalizeHeaderToken,
  stripTrailingTags,
} from "../types";

const MAGIC_HEADERS = new Set([
  "deck",
  "mainboard",
  "main",
  "commander",
  "companion",
  "maybeboard",
  "considering",
  "tokens",
  "creatures",
  "creature",
  "instants",
  "instant",
  "sorceries",
  "sorcery",
  "artifacts",
  "artifact",
  "enchantments",
  "enchantment",
  "planeswalkers",
  "planeswalker",
  "lands",
  "land",
  "battles",
  "battle",
  "other",
]);

export class MagicDeckStrategy implements DeckParserStrategy {
  readonly profile = "magic" as const;
  readonly sources = "Moxfield, MTG Arena, MTGO, Archidekt, MTGGoldfish";
  readonly sample =
    "2 Qarsi Revenant (TDM) 426 *F*\n4 Lightning Bolt\n1 Sol Ring (CMM) 410\n\nSIDEBOARD:\n2 Negate";

  isSideboardHeader(line: string): boolean {
    const clean = normalizeHeaderToken(line);
    return clean === "sideboard" || clean === "sb";
  }

  isMainboardHeader(line: string): boolean {
    const clean = normalizeHeaderToken(line);
    return clean === "deck" || clean === "mainboard" || clean === "main";
  }

  isSectionHeader(line: string): boolean {
    return MAGIC_HEADERS.has(normalizeHeaderToken(line));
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

    const withNum = rest.match(/^(.*?)\s+\(([A-Za-z0-9]{2,8})\)\s+([A-Za-z0-9★\-]+)\s*$/);
    if (withNum && withNum[1].trim().length > 0) {
      rest = withNum[1].trim();
      setCode = withNum[2].trim().toUpperCase();
      collectorNum = withNum[3].trim();
    } else {
      const setOnly = rest.match(/^(.*?)\s+\(([A-Za-z0-9]{2,8})\)\s*$/);
      if (setOnly && setOnly[1].trim().length > 0) {
        rest = setOnly[1].trim();
        setCode = setOnly[2].trim().toUpperCase();
      }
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
