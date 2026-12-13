import {
  DeckGameProfile,
  DeckParserStrategy,
  ParseMoxfieldResult,
  ParsedDeckEntry,
} from "./types";
import { MagicDeckStrategy } from "./strategies/magic.strategy";
import { PokemonDeckStrategy } from "./strategies/pokemon.strategy";
import { OnePieceDeckStrategy } from "./strategies/onepiece.strategy";
import { GundamDeckStrategy } from "./strategies/gundam.strategy";
import { LorcanaDeckStrategy } from "./strategies/lorcana.strategy";
import { RiftboundDeckStrategy } from "./strategies/riftbound.strategy";
import { AutoDeckStrategy } from "./strategies/auto.strategy";

const magic = new MagicDeckStrategy();
const pokemon = new PokemonDeckStrategy();
const onepiece = new OnePieceDeckStrategy();
const gundam = new GundamDeckStrategy();
const lorcana = new LorcanaDeckStrategy();
const riftbound = new RiftboundDeckStrategy();
const auto = new AutoDeckStrategy({
  magic,
  pokemon,
  onepiece,
  gundam,
  lorcana,
  riftbound,
});

export const DECK_PARSER_REGISTRY: Record<DeckGameProfile, DeckParserStrategy> = {
  auto,
  magic,
  pokemon,
  onepiece,
  lorcana,
  gundam,
  riftbound,
};

export const DECK_GAME_EXAMPLES: Record<
  DeckGameProfile,
  { sources: string; sample: string }
> = {
  auto: { sources: auto.sources, sample: auto.sample },
  magic: { sources: magic.sources, sample: magic.sample },
  pokemon: { sources: pokemon.sources, sample: pokemon.sample },
  onepiece: { sources: onepiece.sources, sample: onepiece.sample },
  lorcana: { sources: lorcana.sources, sample: lorcana.sample },
  gundam: { sources: gundam.sources, sample: gundam.sample },
  riftbound: { sources: riftbound.sources, sample: riftbound.sample },
};

export function getDeckParserStrategy(profile?: DeckGameProfile | null): DeckParserStrategy {
  if (!profile) return DECK_PARSER_REGISTRY.auto;
  return DECK_PARSER_REGISTRY[profile] || DECK_PARSER_REGISTRY.auto;
}

export function detectGameProfile(slugOrName?: string | null): DeckGameProfile {
  const s = (slugOrName || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (!s.trim()) return "auto";
  if (s.includes("magic") || s.includes("mtg")) return "magic";
  if (s.includes("pokemon") || s.includes("pok-mon") || s.includes("pokmon") || s.includes("pkmn")) return "pokemon";
  if (s.includes("one piece") || s.includes("onepiece") || s.includes("one-piece")) return "onepiece";
  if (s.includes("lorcana")) return "lorcana";
  if (s.includes("gundam")) return "gundam";
  if (s.includes("riftbound")) return "riftbound";
  return "auto";
}

export function parseDeckWithStrategy(
  rawText: string,
  options: { includeSideboard?: boolean; gameProfile?: DeckGameProfile } = {}
): ParseMoxfieldResult {
  const includeSideboard = options.includeSideboard !== undefined ? options.includeSideboard : true;
  const strategy = getDeckParserStrategy(options.gameProfile);
  const lines = (rawText || "").split(/\r?\n/);

  let inSideboard = false;
  let ignoredLines = 0;
  let sideboardCount = 0;

  const consolidated = new Map<string, ParsedDeckEntry>();

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("//") || trimmed.startsWith("#")) {
      ignoredLines++;
      continue;
    }

    if (strategy.isSideboardHeader(trimmed)) {
      inSideboard = true;
      continue;
    }

    if (strategy.isMainboardHeader(trimmed)) {
      inSideboard = false;
      continue;
    }

    if (strategy.isSectionHeader(trimmed)) {
      continue;
    }

    let working = trimmed;
    let lineIsSideboard = inSideboard;
    if (/^sb:\s*/i.test(working)) {
      lineIsSideboard = true;
      working = working.replace(/^sb:\s*/i, "").trim();
    }

    const parsed = strategy.parseLine(working, lineIsSideboard);
    if (!parsed) {
      ignoredLines++;
      continue;
    }

    if (lineIsSideboard) {
      sideboardCount += parsed.quantity;
      if (!includeSideboard) continue;
    }

    const dedupKey = `${(parsed.name || "").toLowerCase()}|${parsed.cardCode || ""}|${parsed.setCode || ""}|${parsed.collectorNum || ""}|${parsed.isFoil ? "F" : "N"}`;
    const existing = consolidated.get(dedupKey);
    if (existing) {
      existing.quantity = Math.min(99, existing.quantity + parsed.quantity);
    } else {
      consolidated.set(dedupKey, parsed);
    }
  }

  return {
    entries: Array.from(consolidated.values()).slice(0, 150),
    ignoredLines,
    sideboardCount,
  };
}
