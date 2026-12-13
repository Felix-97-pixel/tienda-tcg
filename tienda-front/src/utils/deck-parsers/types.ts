/**
 * SPEC-012: Contratos base del Patrón Strategy para el Importador de Mazos Multi-TCG.
 */

export type DeckGameProfile =
  | "auto"
  | "magic"
  | "pokemon"
  | "onepiece"
  | "lorcana"
  | "gundam"
  | "riftbound";

export interface ParsedDeckEntry {
  quantity: number;
  name?: string;
  cardCode?: string;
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

export interface DeckParserStrategy {
  readonly profile: DeckGameProfile;
  readonly sources: string;
  readonly sample: string;
  isSideboardHeader(line: string): boolean;
  isMainboardHeader(line: string): boolean;
  isSectionHeader(line: string): boolean;
  parseLine(line: string, isSideboard: boolean): ParsedDeckEntry | null;
}

/** Utilidad compartida pura para limpiar etiquetas y detectar códigos de carta con guion (OP05-060, GD01-001, OGN-015). */
export const HYPHEN_CARD_CODE_REGEX = /^[A-Z]{2,5}\d{0,3}-\d{2,4}[A-Z0-9]*$/;

export function normalizeHeaderToken(line: string): string {
  return line
    .trim()
    .replace(/:$/, "")
    .replace(/\s*\(\d+\)\s*$/, "")
    .replace(/:\s*\d+\s*$/, "")
    .trim()
    .toLowerCase();
}

export function extractFoilMarker(raw: string): { text: string; isFoil: boolean } {
  const hasFoil = /\*(?:F|E)\*/i.test(raw) || /\(foil\)|\[foil\]/i.test(raw);
  if (!hasFoil) return { text: raw, isFoil: false };
  const cleaned = raw
    .replace(/\s*\*(?:F|E|A)\*\s*/gi, " ")
    .replace(/\s*\(foil\)\s*|\s*\[foil\]\s*/gi, " ")
    .trim();
  return { text: cleaned, isFoil: true };
}

export function stripTrailingTags(raw: string): string {
  return raw.replace(/(?:\s+#[^\s]+)+$/g, "").trim();
}
