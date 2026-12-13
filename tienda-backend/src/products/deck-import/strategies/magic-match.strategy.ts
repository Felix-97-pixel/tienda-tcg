import { DeckImportEntryDto } from '../../dto/deck-import.dto';
import {
  CandidateInventoryRow,
  RequestedDeckCard,
  extractFrontFaceName,
  isFoilFinishName,
  normalizeCardNameForMatch,
} from '../../utils/deck-import.util';
import {
  DeckMatchStrategy,
  ProductMatchIndexes,
} from '../deck-match.strategy.interface';

/**
 * Estrategia Magic: The Gathering (Moxfield / Arena / MTGO / Archidekt).
 * Soporta cartas doble cara (`//`), setCode `(TDM)`, collectorNum y acabado foil (`*F*`).
 */
export class MagicMatchStrategy implements DeckMatchStrategy {
  readonly profile = 'magic' as const;

  buildProductOrConditions(entry: DeckImportEntryDto): any[] {
    const cleanName = (entry.name || '').trim().replace(/\s+/g, ' ');
    if (!cleanName) return [];

    const conditions: any[] = [
      { name: { equals: cleanName, mode: 'insensitive' } },
    ];

    const front = extractFrontFaceName(cleanName);
    if (front) {
      conditions.push({ name: { startsWith: `${front} //`, mode: 'insensitive' } });
      if (front !== normalizeCardNameForMatch(cleanName)) {
        conditions.push({ name: { equals: front, mode: 'insensitive' } });
      }
    }

    return conditions;
  }

  resolveMatchingProducts<TProduct>(
    entry: DeckImportEntryDto,
    indexes: ProductMatchIndexes<TProduct>,
  ): TProduct[] {
    const normExact = normalizeCardNameForMatch(entry.name);
    const normFront = extractFrontFaceName(entry.name);
    return (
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
    const targetSet = (requested.setCode || '').trim().toLowerCase();
    const targetCol = (requested.collectorNum || '').trim().toLowerCase();

    if (targetSet) {
      const codeMatch = (candidate.expansionCode || '').trim().toLowerCase() === targetSet;
      const nameMatch = (candidate.expansionName || '').trim().toLowerCase() === targetSet;
      if (codeMatch || nameMatch) score += 4;
    }
    if (targetCol && (candidate.collectorNum || '').trim().toLowerCase() === targetCol) {
      score += 3;
    }
    if (requested.isFoil !== undefined) {
      if (isFoilFinishName(candidate.finishName) === Boolean(requested.isFoil)) {
        score += 2;
      }
    }
    return score;
  }
}
