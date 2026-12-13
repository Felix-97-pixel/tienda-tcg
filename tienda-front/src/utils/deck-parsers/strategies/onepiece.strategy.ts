import {
  DeckParserStrategy,
  HYPHEN_CARD_CODE_REGEX,
  ParsedDeckEntry,
  extractFoilMarker,
  normalizeHeaderToken,
  stripTrailingTags,
} from "../types";

const ONEPIECE_HEADERS = new Set([
  "deck",
  "mainboard",
  "leader",
  "characters",
  "character",
  "events",
  "event",
  "stages",
  "stage",
  "don",
  "don!!",
]);

export class OnePieceDeckStrategy implements DeckParserStrategy {
  readonly profile = "onepiece" as const;
  readonly sources = "OPTCGSim, Limitless, Egman Events, Nakama Decks";
  readonly sample =
    "1xOP05-060\n4xOP05-067\n4 ST01-001 Monkey.D.Luffy\n2 Monkey.D.Luffy (OP05-119)";

  isSideboardHeader(line: string): boolean {
    const clean = normalizeHeaderToken(line);
    return clean === "sideboard" || clean === "sb";
  }

  isMainboardHeader(line: string): boolean {
    const clean = normalizeHeaderToken(line);
    return clean === "deck" || clean === "mainboard";
  }

  isSectionHeader(line: string): boolean {
    return ONEPIECE_HEADERS.has(normalizeHeaderToken(line));
  }

  parseLine(line: string, isSideboard: boolean): ParsedDeckEntry | null {
    // 1. Formato código directo OPTCGSim: "1xOP05-060", "4x OP05-067", "4 ST01-001 Monkey.D.Luffy"
    const codeFirst = line.match(
      /^(\d+)\s*(?:x\s*|\s+)([A-Z]{2,5}\d{0,3}-\d{2,4}[A-Z0-9]*)(?:\s+(.*))?$/i
    );
    if (codeFirst && HYPHEN_CARD_CODE_REGEX.test(codeFirst[2].toUpperCase())) {
      const quantity = Math.min(99, Math.max(1, parseInt(codeFirst[1], 10)));
      const cardCode = codeFirst[2].toUpperCase();
      const setCode = cardCode.split("-")[0];
      const trailing = extractFoilMarker(stripTrailingTags(codeFirst[3] || ""));
      const name = trailing.text.replace(/\s+/g, " ").trim();
      return {
        quantity,
        cardCode,
        setCode,
        collectorNum: cardCode,
        ...(name ? { name } : {}),
        ...(trailing.isFoil ? { isFoil: true } : {}),
        ...(isSideboard ? { isSideboard: true } : {}),
      };
    }

    // 2. Formato "<qty>[x] <Nombre> [(OP05-119) | OP05-119]"
    const qtyMatch = line.match(/^(\d+)\s*x?\s+(.+)$/i);
    if (!qtyMatch) return null;

    const quantity = Math.min(99, Math.max(1, parseInt(qtyMatch[1], 10)));
    const foilRes = extractFoilMarker(stripTrailingTags(qtyMatch[2].trim()));
    let rest = foilRes.text;

    let cardCode: string | undefined;
    let setCode: string | undefined;

    const parenCode = rest.match(/^(.*?)\s+\(([A-Z]{2,5}\d{0,3}-\d{2,4}[A-Z0-9]*)\)\s*$/i);
    if (parenCode && parenCode[1].trim() && HYPHEN_CARD_CODE_REGEX.test(parenCode[2].toUpperCase())) {
      rest = parenCode[1].trim();
      cardCode = parenCode[2].toUpperCase();
      setCode = cardCode.split("-")[0];
    } else {
      const trailingCode = rest.match(/^(.*?)\s+([A-Z]{2,5}\d{0,3}-\d{2,4}[A-Z0-9]*)\s*$/i);
      if (trailingCode && trailingCode[1].trim() && HYPHEN_CARD_CODE_REGEX.test(trailingCode[2].toUpperCase())) {
        rest = trailingCode[1].trim();
        cardCode = trailingCode[2].toUpperCase();
        setCode = cardCode.split("-")[0];
      }
    }

    const name = rest.replace(/\s+/g, " ").trim();
    if (!name && !cardCode) return null;

    return {
      quantity,
      ...(name ? { name } : {}),
      ...(cardCode ? { cardCode, setCode, collectorNum: cardCode } : {}),
      ...(foilRes.isFoil ? { isFoil: true } : {}),
      ...(isSideboard ? { isSideboard: true } : {}),
    };
  }
}
