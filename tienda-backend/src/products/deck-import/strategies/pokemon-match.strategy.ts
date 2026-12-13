import { DeckImportEntryDto } from '../../dto/deck-import.dto';
import {
  CandidateInventoryRow,
  RequestedDeckCard,
  isFoilFinishName,
  normalizeCardNameForMatch,
} from '../../utils/deck-import.util';
import {
  DeckMatchStrategy,
  ProductMatchIndexes,
} from '../deck-match.strategy.interface';

/**
 * Estrategia Pokémon TCG (PTCGL / Limitless).
 * Empareja por nombre y pondera con alta prioridad coincidencia de set + número (`TWM 128`).
 */
export class PokemonMatchStrategy implements DeckMatchStrategy {
  readonly profile = 'pokemon' as const;

  buildProductOrConditions(entry: DeckImportEntryDto): any[] {
    const cleanName = (entry.name || '').trim().replace(/\s+/g, ' ');
    if (!cleanName) return [];
    return [{ name: { equals: cleanName, mode: 'insensitive' } }];
  }

  resolveMatchingProducts<TProduct>(
    entry: DeckImportEntryDto,
    indexes: ProductMatchIndexes<TProduct>,
  ): TProduct[] {
    const normExact = normalizeCardNameForMatch(entry.name);
    return (normExact ? indexes.byName.get(normExact) : undefined) || [];
  }

  scoreExactness(
    requested: RequestedDeckCard,
    candidate: CandidateInventoryRow,
  ): number {
    let score = 0;
    const targetSet = (requested.setCode || '').trim().toLowerCase();
    const targetCol = (requested.collectorNum || '').trim().toLowerCase();

    if (targetSet) {
      const codeMatch = (candidate.expansionCode || '').trim().toLowerCase() === targetSet;
      const nameMatch = (candidate.expansionName || '').trim().toLowerCase() === targetSet;
      if (codeMatch || nameMatch) score += 5;
    }
    if (targetCol) {
      const candNum = (candidate.collectorNum || '').trim().toLowerCase();
      // Normalizar ceros a la izquierda (ej. "025" vs "25")
      if (candNum === targetCol || candNum.replace(/^0+/, '') === targetCol.replace(/^0+/, '')) {
        score += 4;
      }
    }
    if (requested.isFoil !== undefined && isFoilFinishName(candidate.finishName) === Boolean(requested.isFoil)) {
      score += 1;
    }
    return score;
  }
}
