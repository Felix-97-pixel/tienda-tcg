import { DeckImportEntryDto } from '../../dto/deck-import.dto';
import {
  CandidateInventoryRow,
  RequestedDeckCard,
  isFoilFinishName,
  normalizeCardCodeForMatch,
  normalizeCardNameForMatch,
} from '../../utils/deck-import.util';
import {
  DeckMatchProfile,
  DeckMatchStrategy,
  ProductMatchIndexes,
} from '../deck-match.strategy.interface';

/**
 * Estrategia para TCGs orientados a código de carta (One Piece, Gundam, Riftbound).
 * Prioriza el match por `cardCode` (`Product.externalId` / `CardDetail.collectorNum`)
 * y hace fallback limpio a `Product.name` (preservando nombres como "Wing Gundam Zero (EW)").
 */
export class CodeBasedMatchStrategy implements DeckMatchStrategy {
  constructor(readonly profile: Extract<DeckMatchProfile, 'onepiece' | 'gundam' | 'riftbound'>) {}

  buildProductOrConditions(entry: DeckImportEntryDto): any[] {
    const conditions: any[] = [];
    const cleanCode = (entry.cardCode || '').trim();
    if (cleanCode) {
      conditions.push({ externalId: { equals: cleanCode, mode: 'insensitive' } });
      conditions.push({ cardDetail: { collectorNum: { equals: cleanCode, mode: 'insensitive' } } });
    }

    const cleanName = (entry.name || '').trim().replace(/\s+/g, ' ');
    if (cleanName) {
      conditions.push({ name: { equals: cleanName, mode: 'insensitive' } });
    }

    return conditions;
  }

  resolveMatchingProducts<TProduct>(
    entry: DeckImportEntryDto,
    indexes: ProductMatchIndexes<TProduct>,
  ): TProduct[] {
    const normCode = normalizeCardCodeForMatch(entry.cardCode);
    if (normCode) {
      const byCode = indexes.byCode.get(normCode);
      if (byCode && byCode.length > 0) return byCode;
    }
    const normName = normalizeCardNameForMatch(entry.name);
    return (normName ? indexes.byName.get(normName) : undefined) || [];
  }

  scoreExactness(
    requested: RequestedDeckCard,
    candidate: CandidateInventoryRow,
  ): number {
    let score = 0;
    const targetCode = normalizeCardCodeForMatch(requested.cardCode || requested.collectorNum);
    const targetSet = (requested.setCode || '').trim().toLowerCase();

    if (targetCode && normalizeCardCodeForMatch(candidate.collectorNum) === targetCode) {
      score += 6;
    }
    if (targetSet) {
      const codeMatch = (candidate.expansionCode || '').trim().toLowerCase() === targetSet;
      const nameMatch = (candidate.expansionName || '').trim().toLowerCase() === targetSet;
      if (codeMatch || nameMatch) score += 3;
    }
    if (requested.isFoil !== undefined && isFoilFinishName(candidate.finishName) === Boolean(requested.isFoil)) {
      score += 1;
    }
    return score;
  }
}
