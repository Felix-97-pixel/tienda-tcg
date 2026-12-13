import {
  DeckMatchProfile,
  DeckMatchStrategy,
} from './deck-match.strategy.interface';
import { MagicMatchStrategy } from './strategies/magic-match.strategy';
import { PokemonMatchStrategy } from './strategies/pokemon-match.strategy';
import { CodeBasedMatchStrategy } from './strategies/code-based-match.strategy';
import { DefaultMatchStrategy } from './strategies/default-match.strategy';

export const DECK_MATCH_STRATEGY_REGISTRY: Record<DeckMatchProfile, DeckMatchStrategy> = {
  auto: new DefaultMatchStrategy('auto'),
  magic: new MagicMatchStrategy(),
  pokemon: new PokemonMatchStrategy(),
  onepiece: new CodeBasedMatchStrategy('onepiece'),
  gundam: new CodeBasedMatchStrategy('gundam'),
  riftbound: new CodeBasedMatchStrategy('riftbound'),
  lorcana: new DefaultMatchStrategy('lorcana'),
};

export function detectDeckMatchProfile(slugOrName?: string | null): DeckMatchProfile {
  const s = (slugOrName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (!s.trim()) return 'auto';
  if (s.includes('magic') || s.includes('mtg')) return 'magic';
  if (s.includes('pokemon') || s.includes('pok-mon') || s.includes('pokmon') || s.includes('pkmn')) return 'pokemon';
  if (s.includes('one piece') || s.includes('onepiece') || s.includes('one-piece')) return 'onepiece';
  if (s.includes('gundam')) return 'gundam';
  if (s.includes('riftbound')) return 'riftbound';
  if (s.includes('lorcana')) return 'lorcana';
  return 'auto';
}

export function resolveDeckMatchStrategyByGame(slugOrName?: string | null): DeckMatchStrategy {
  const profile = detectDeckMatchProfile(slugOrName);
  return DECK_MATCH_STRATEGY_REGISTRY[profile] || DECK_MATCH_STRATEGY_REGISTRY.auto;
}
