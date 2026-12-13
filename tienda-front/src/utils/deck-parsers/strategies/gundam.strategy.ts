import {
  DeckParserStrategy,
  HYPHEN_CARD_CODE_REGEX,
  ParsedDeckEntry,
  extractFoilMarker,
  normalizeHeaderToken,
  stripTrailingTags,
} from "../types";

const GUNDAM_HEADERS = new Set([
  "deck",
  "mainboard",
  "units",
  "pilots",
  "commands",
  "bases",
  "resources",
]);

export class GundamDeckStrategy implements DeckParserStrategy {
  readonly profile = "gundam" as const;
  readonly sources = "Exburst, Egman, Gundam Card Game Deckbuilder";
  readonly sample =
    "4xGD01-001\n4 Wing Gundam Zero (EW)\n2 GD01-025 Strike Gundam";

  isSideboardHeader(line: string): boolean {
    const clean = normalizeHeaderToken(line);
    return clean === "sideboard" || clean === "sb";
  }

  isMainboardHeader(line: string): boolean {
    const clean = normalizeHeaderToken(line);
    return clean === "deck" || clean === "mainboard";
  }

  isSectionHeader(line: string): boolean {
    return GUNDAM_HEADERS.has(normalizeHeaderToken(line));
  }

  parseLine(line: string, isSideboard: boolean): ParsedDeckEntry | null {
    // 1. Código directo: "4xGD01-001", "2 GD01-025 Strike Gundam"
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

    // 2. Nombre libre (INV-2: JAMÁS recorta paréntesis oficiales como "(EW)" en "Wing Gundam Zero (EW)")
    const qtyMatch = line.match(/^(\d+)\s*x?\s+(.+)$/i);
    if (!qtyMatch) return null;

    const quantity = Math.min(99, Math.max(1, parseInt(qtyMatch[1], 10)));
    const foilRes = extractFoilMarker(stripTrailingTags(qtyMatch[2].trim()));
    let rest = foilRes.text;

    let cardCode: string | undefined;
    let setCode: string | undefined;

    // Solo extrae código si tiene formato explícito con guion (GD01-001)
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
