import { DeckImportEntryDto } from '../../dto/deck-import.dto';
import {
  CandidateInventoryRow,
  RequestedDeckCard,
  extractFrontFaceName,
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
 * Estrategia para Lorcana y modo Automático ("Todos los juegos").
 * Combina búsqueda por `cardCode`, nombre exacto y cara frontal `//`.
 */
export class DefaultMatchStrategy implements DeckMatchStrategy {
  constructor(readonly profile: Extract<DeckMatchProfile, 'auto' | 'lorcana'> = 'auto') {}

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
      const front = extractFrontFaceName(cleanName);
      if (front) {
        conditions.push({ name: { startsWith: `${front} //`, mode: 'insensitive' } });
        if (front !== normalizeCardNameForMatch(cleanName)) {
          conditions.push({ name: { equals: front, mode: 'insensitive' } });
        }
      }
    }

    return conditions;
  }

  resolveMatchingProducts<TProduct>(
    entry: DeckImportEntryDto,
    indexes: ProductMatchIndexes<TProduct>,
  ): TProduct[] {
    const normCode = normalizeCardCodeForMatch(entry.cardCode);
    const normExact = normalizeCardNameForMatch(entry.name);
    const normFront = extractFrontFaceName(entry.name);

    return (
      (normCode ? indexes.byCode.get(normCode) : undefined) ||
      (normExact ? indexes.byName.get(normExact) : undefined) ||
      (normFront ? indexes.byName.get(normFront) : undefined) ||
      []
    );
  }

  scoreExactness(
    requested: RequestedDeckCard,
    candidate: CandidateInventoryRow,
  ): number {
    let score = 0;
    const targetCode = normalizeCardCodeForMatch(requested.cardCode);
    const targetSet = (requested.setCode || '').trim().toLowerCase();
    const targetCol = (requested.collectorNum || '').trim().toLowerCase();

    if (targetCode && normalizeCardCodeForMatch(candidate.collectorNum) === targetCode) {
      score += 5;
    }
    if (targetSet) {
      const codeMatch = (candidate.expansionCode || '').trim().toLowerCase() === targetSet;
      const nameMatch = (candidate.expansionName || '').trim().toLowerCase() === targetSet;
      if (codeMatch || nameMatch) score += 4;
    }
    if (targetCol && (candidate.collectorNum || '').trim().toLowerCase() === targetCol) {
      score += 2;
    }
    if (requested.isFoil !== undefined && isFoilFinishName(candidate.finishName) === Boolean(requested.isFoil)) {
      score += 1;
    }
    return score;
  }
}
