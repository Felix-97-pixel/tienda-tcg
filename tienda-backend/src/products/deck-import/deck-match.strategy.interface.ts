import { DeckImportEntryDto } from '../dto/deck-import.dto';
import {
  CandidateInventoryRow,
  RequestedDeckCard,
} from '../utils/deck-import.util';

export type DeckMatchProfile =
  | 'auto'
  | 'magic'
  | 'pokemon'
  | 'onepiece'
  | 'gundam'
  | 'lorcana'
  | 'riftbound';

export interface ProductMatchIndexes<TProduct = any> {
  byName: Map<string, TProduct[]>;
  byCode: Map<string, TProduct[]>;
}

/**
 * SPEC-012: Contrato Strategy en Backend para desacoplar construcción de cláusulas Prisma,
 * resolución en índices en memoria y scoring de coincidencia exacta por juego TCG.
 */
export interface DeckMatchStrategy {
  readonly profile: DeckMatchProfile;
  buildProductOrConditions(entry: DeckImportEntryDto): any[];
  resolveMatchingProducts<TProduct>(
    entry: DeckImportEntryDto,
    indexes: ProductMatchIndexes<TProduct>,
  ): TProduct[];
  scoreExactness(
    requested: RequestedDeckCard,
    candidate: CandidateInventoryRow,
  ): number;
}
