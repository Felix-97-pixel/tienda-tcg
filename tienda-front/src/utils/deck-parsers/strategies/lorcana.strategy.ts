import {
  DeckParserStrategy,
  ParsedDeckEntry,
  extractFoilMarker,
  normalizeHeaderToken,
  stripTrailingTags,
} from "../types";

const LORCANA_HEADERS = new Set([
  "deck",
  "mainboard",
  "characters",
  "actions",
  "songs",
  "items",
  "locations",
]);

export class LorcanaDeckStrategy implements DeckParserStrategy {
  readonly profile = "lorcana" as const;
  readonly sources = "Dreamborn.ink, Pixelborn, Lorcania";
  readonly sample =
    "4 Maui - Hero to All\n4 Be Prepared\n2 A Whole New World";

  isSideboardHeader(line: string): boolean {
    const clean = normalizeHeaderToken(line);
    return clean === "sideboard" || clean === "sb";
  }

  isMainboardHeader(line: string): boolean {
    const clean = normalizeHeaderToken(line);
    return clean === "deck" || clean === "mainboard";
  }

  isSectionHeader(line: string): boolean {
    return LORCANA_HEADERS.has(normalizeHeaderToken(line));
  }

  parseLine(line: string, isSideboard: boolean): ParsedDeckEntry | null {
    const qtyMatch = line.match(/^(\d+)\s*x?\s+(.+)$/i);
    if (!qtyMatch) return null;

    const quantity = Math.min(99, Math.max(1, parseInt(qtyMatch[1], 10)));
    const foilRes = extractFoilMarker(stripTrailingTags(qtyMatch[2].trim()));
    const name = foilRes.text.replace(/\s+/g, " ").trim();
    if (!name) return null;

    return {
      quantity,
      name,
      ...(foilRes.isFoil ? { isFoil: true } : {}),
      ...(isSideboard ? { isSideboard: true } : {}),
    };
  }
}
