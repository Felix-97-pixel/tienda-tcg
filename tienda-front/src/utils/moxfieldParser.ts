/**
 * SPEC-010: Parser puro de listas exportadas desde Moxfield, Arena, MTGO, Archidekt y texto plano.
 * Soporta ejemplos como:
 * - "2 Qarsi Revenant (TDM) 426 *F*"
 * - "1 Sol Ring (CMM) 410 *E* #Ramp"
 * - "4x Lightning Bolt"
 * - "1 Delver of Secrets // Insectile Aberration (ISD) 51"
 * - Secciones: "SIDEBOARD:", "Sideboard", "Deck", "Commander", etc.
 */

export interface ParsedDeckEntry {
  quantity: number;
  name: string;
  setCode?: string;
  collectorNum?: string;
  isFoil?: boolean;
  isSideboard?: boolean;
}

export interface ParseMoxfieldResult {
  entries: ParsedDeckEntry[];
  ignoredLines: number;
  sideboardCount: number;
}

const SECTION_HEADERS = new Set([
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

const SIDEBOARD_HEADERS = new Set(["sideboard", "sideboard:", "sb", "sb:"]);

export function parseMoxfieldDeckText(
  rawText: string,
  options: { includeSideboard?: boolean } = {}
): ParseMoxfieldResult {
  const includeSideboard = options.includeSideboard !== undefined ? options.includeSideboard : true;
  const lines = (rawText || "").split(/\r?\n/);

  let inSideboard = false;
  let ignoredLines = 0;
  let sideboardCount = 0;

  // Consolidar entradas por clave (nombre normalizado + set + collectorNum + foil si se especificó)
  const consolidated = new Map<string, ParsedDeckEntry>();

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Ignorar comentarios estilo // o líneas que empiecen con #
    if (trimmed.startsWith("//") || trimmed.startsWith("#")) {
      ignoredLines++;
      continue;
    }

    const lowerClean = trimmed.replace(/:$/, "").toLowerCase();
    if (SIDEBOARD_HEADERS.has(trimmed.toLowerCase()) || lowerClean === "sideboard") {
      inSideboard = true;
      continue;
    }

    // Encabezados como "Deck", "Commander", "Creatures (12)"
    const headerWithoutCount = lowerClean.replace(/\s*\(\d+\)\s*$/, "").trim();
    if (SECTION_HEADERS.has(headerWithoutCount)) {
      if (headerWithoutCount === "deck" || headerWithoutCount === "mainboard" || headerWithoutCount === "main") {
        inSideboard = false;
      }
      continue;
    }

    // Prefijo opcional "SB: 2 Negate"
    let working = trimmed;
    let lineIsSideboard = inSideboard;
    if (/^sb:\s*/i.test(working)) {
      lineIsSideboard = true;
      working = working.replace(/^sb:\s*/i, "").trim();
    }

    // Extraer cantidad al inicio: "2 ", "2x ", "2X "
    const qtyMatch = working.match(/^(\d+)\s*x?\s+(.+)$/i);
    if (!qtyMatch) {
      ignoredLines++;
      continue;
    }

    const quantity = Math.min(99, Math.max(1, parseInt(qtyMatch[1], 10)));
    let rest = qtyMatch[2].trim();

    if (lineIsSideboard) {
      sideboardCount += quantity;
      if (!includeSideboard) continue;
    }

    // Quitar etiquetas de Moxfield al final (#Ramp #Draw)
    rest = rest.replace(/(?:\s+#[^\s]+)+$/g, "").trim();

    // Detectar indicadores de foil/etched de Moxfield (*F*, *E*, (Foil), [Foil])
    let isFoil = false;
    if (/\*(?:F|E)\*/i.test(rest) || /\(foil\)|\[foil\]/i.test(rest)) {
      isFoil = true;
      rest = rest
        .replace(/\s*\*(?:F|E|A)\*\s*/gi, " ")
        .replace(/\s*\(foil\)\s*|\s*\[foil\]\s*/gi, " ")
        .trim();
    }

    // Extraer código de expansión y número de coleccionista al final: "(TDM) 426" o "(TDM) 426a" o "(TDM)"
    let setCode: string | undefined;
    let collectorNum: string | undefined;

    const setAndNumMatch = rest.match(/^(.*?)\s+\(([A-Za-z0-9]{2,8})\)(?:\s+([A-Za-z0-9★\-]+))?\s*$/);
    if (setAndNumMatch && setAndNumMatch[1].trim().length > 0) {
      rest = setAndNumMatch[1].trim();
      setCode = setAndNumMatch[2].trim().toUpperCase();
      collectorNum = setAndNumMatch[3]?.trim() || undefined;
    }

    const cleanName = rest.replace(/\s+/g, " ").trim();
    if (!cleanName) {
      ignoredLines++;
      continue;
    }

    const dedupKey = `${cleanName.toLowerCase()}|${setCode || ""}|${collectorNum || ""}|${isFoil ? "F" : "N"}`;
    const existing = consolidated.get(dedupKey);
    if (existing) {
      existing.quantity = Math.min(99, existing.quantity + quantity);
    } else {
      consolidated.set(dedupKey, {
        quantity,
        name: cleanName,
        ...(setCode ? { setCode } : {}),
        ...(collectorNum ? { collectorNum } : {}),
        ...(isFoil ? { isFoil: true } : {}),
        ...(lineIsSideboard ? { isSideboard: true } : {}),
      });
    }
  }

  return {
    entries: Array.from(consolidated.values()).slice(0, 150),
    ignoredLines,
    sideboardCount,
  };
}
