/**
 * SPEC-010: Utilitarios puros de matching y selección de copia más barata en CLP
 * para el Importador de Mazos Moxfield (INV-1, INV-2, INV-3).
 */

export interface CandidateInventoryRow {
  inventoryItemId: string;
  productId: string;
  slug?: string | null;
  title: string;
  imageUrl?: string | null;
  categoryId?: string;
  categoryName?: string;
  gameId?: string;
  expansionName?: string;
  expansionCode?: string | null;
  collectorNum?: string | null;
  storeId: string;
  storeName: string;
  conditionName: string;
  languageName: string;
  finishName: string;
  rawPrice: number;
  priceCLP: number;
  availableStock: number;
}

export interface RequestedDeckCard {
  name?: string;
  cardCode?: string;
  quantity: number;
  setCode?: string;
  collectorNum?: string;
  isFoil?: boolean;
}

export interface AllocatedDeckItem {
  candidate: CandidateInventoryRow;
  allocatedQty: number;
}

export function roundToClpTen(amount: number): number {
  const num = Number(amount || 0);
  if (!num || isNaN(num) || num <= 0) return 0;
  return Math.round(num / 10) * 10;
}

export function normalizeCardNameForMatch(name?: string | null): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalizeCardCodeForMatch(code?: string | null): string {
  return (code || '').trim().toLowerCase();
}

export function extractFrontFaceName(name?: string | null): string {
  const norm = normalizeCardNameForMatch(name);
  const splitIdx = norm.indexOf(' // ');
  return splitIdx !== -1 ? norm.slice(0, splitIdx).trim() : norm;
}

export function isFoilFinishName(finishName?: string | null): boolean {
  const lower = (finishName || '').toLowerCase();
  return lower.includes('foil') || lower.includes('holo') || lower.includes('etched');
}

export function resolveRateForGame(
  gameId: string | null | undefined,
  storeRates: Array<{ gameId: string; rate: any }> | undefined,
  globalRatesMap: Map<string, number>,
  fallback = 1000,
): number {
  if (!gameId) return fallback;
  if (Array.isArray(storeRates)) {
    const custom = storeRates.find((r) => r.gameId === gameId);
    if (custom && Number(custom.rate) > 0) return Number(custom.rate);
  }
  const globalRate = globalRatesMap.get(gameId);
  if (globalRate && globalRate > 0) return globalRate;
  return fallback;
}

/**
 * Ordena y reparte la cantidad solicitada (`requested.quantity`) entre las copias disponibles
 * priorizando SIEMPRE el menor precio real en CLP (`priceCLP ASC`, INV-2) y respetando `availableStock` (INV-1).
 * Si `preferExactPrinting` es true, da prioridad a coincidencias de set/collectorNum/foil antes del precio.
 * Mantiene `remainingStockByItemId` para no sobre-asignar el mismo InventoryItem si la misma carta se pide 2 veces.
 */
export function allocateCheapestCopies(params: {
  requested: RequestedDeckCard;
  candidates: CandidateInventoryRow[];
  preferExactPrinting?: boolean;
  remainingStockByItemId: Map<string, number>;
  scoreExactness?: (requested: RequestedDeckCard, candidate: CandidateInventoryRow) => number;
}): { allocations: AllocatedDeckItem[]; foundQty: number; missingQty: number } {
  const {
    requested,
    candidates,
    preferExactPrinting = false,
    remainingStockByItemId,
    scoreExactness: customScoreExactness,
  } = params;

  const targetSet = requested.setCode?.trim().toLowerCase() || '';
  const targetCol = requested.collectorNum?.trim().toLowerCase() || '';
  const targetFoil = requested.isFoil;

  const defaultScoreExactness = (c: CandidateInventoryRow): number => {
    let score = 0;
    if (targetSet) {
      const codeMatch = (c.expansionCode || '').trim().toLowerCase() === targetSet;
      const nameMatch = (c.expansionName || '').trim().toLowerCase() === targetSet;
      if (codeMatch || nameMatch) score += 4;
    }
    if (targetCol && (c.collectorNum || '').trim().toLowerCase() === targetCol) {
      score += 2;
    }
    if (targetFoil !== undefined) {
      if (isFoilFinishName(c.finishName) === Boolean(targetFoil)) score += 1;
    }
    return score;
  };

  const scoreExactness = (c: CandidateInventoryRow): number =>
    customScoreExactness ? customScoreExactness(requested, c) : defaultScoreExactness(c);

  const eligible = candidates
    .filter((c) => {
      const rem = remainingStockByItemId.has(c.inventoryItemId)
        ? remainingStockByItemId.get(c.inventoryItemId)!
        : c.availableStock;
      return rem > 0 && c.priceCLP > 0;
    })
    .sort((a, b) => {
      if (preferExactPrinting) {
        const diffScore = scoreExactness(b) - scoreExactness(a);
        if (diffScore !== 0) return diffScore;
      }
      if (a.priceCLP !== b.priceCLP) return a.priceCLP - b.priceCLP;
      // Desempate: si dos tiendas cobran exactamente lo mismo en CLP, preferir coincidencia de set/foil
      const tieScore = scoreExactness(b) - scoreExactness(a);
      if (tieScore !== 0) return tieScore;
      return b.availableStock - a.availableStock;
    });

  let remainingNeeded = Math.max(1, requested.quantity);
  const allocations: AllocatedDeckItem[] = [];

  for (const cand of eligible) {
    if (remainingNeeded <= 0) break;
    const currentRem = remainingStockByItemId.has(cand.inventoryItemId)
      ? remainingStockByItemId.get(cand.inventoryItemId)!
      : cand.availableStock;
    if (currentRem <= 0) continue;

    const take = Math.min(remainingNeeded, currentRem);
    allocations.push({ candidate: cand, allocatedQty: take });
    remainingStockByItemId.set(cand.inventoryItemId, currentRem - take);
    remainingNeeded -= take;
  }

  const foundQty = requested.quantity - remainingNeeded;
  return {
    allocations,
    foundQty,
    missingQty: Math.max(0, remainingNeeded),
  };
}
