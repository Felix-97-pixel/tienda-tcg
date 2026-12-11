/**
 * SPEC-009: Utilidades puras de devaluación por juego (gameId), inversa matemática,
 * prevención de doble Gross-Up y generación de propuestas de recálculo de variantes hermanas.
 */

export type BulkPriceSource =
  | 'CSV'
  | 'MARKET_PRICE'
  | 'IN_BATCH_RAW'
  | 'EXISTING_STORE_ITEM'
  | 'NONE';

export interface SiblingRecalculationItem {
  inventoryItemId: string;
  productName: string;
  finishName: string;
  languageName: string;
  conditionName: string;
  currentPrice: number;
  suggestedPrice: number;
  sourceVariantLabel: string;
  multiplierApplied: number;
}

export function isNearMintConditionName(name?: string | null): boolean {
  const n = (name || '').trim().toLowerCase();
  return n === 'near_mint' || n === 'near mint' || n === 'nm' || n === 'm/nm' || n === 'nm-m';
}

export function isEnglishLanguageName(name?: string | null, code?: string | null): boolean {
  const n = (name || '').trim().toLowerCase();
  const c = (code || '').trim().toLowerCase();
  return c === 'en' || c === 'eng' || n === 'english' || n === 'inglés' || n === 'ingles' || n === 'en';
}

export function resolveDevaluationMultiplierFromMaps(params: {
  gameId?: string | null;
  conditionId: string;
  languageId: string;
  isNM: boolean;
  isEnglish: boolean;
  condDevalByGame: Map<string, number>;
  langDevalByGame: Map<string, number>;
}): { condMult: number; langMult: number; totalMult: number } {
  const { gameId, conditionId, languageId, isNM, isEnglish, condDevalByGame, langDevalByGame } = params;

  let condMult = 1.0;
  if (!isNM && gameId) {
    const val = condDevalByGame.get(`${conditionId}_${gameId}`);
    if (val !== undefined && val > 0) condMult = val;
  }

  let langMult = 1.0;
  if (!isEnglish && gameId) {
    const val = langDevalByGame.get(`${languageId}_${gameId}`);
    if (val !== undefined && val > 0) langMult = val;
  }

  const rawTotal = condMult * langMult;
  return {
    condMult,
    langMult,
    totalMult: rawTotal > 0 ? rawTotal : 1.0,
  };
}

/**
 * INV-4 (Cero Doble Gross-Up): Solo aplica grossUpMult cuando la base es cruda (previa a comisión).
 * Nunca lo re-aplica si la base fue heredada desde un InventoryItem ya guardado en la tienda.
 */
export function shouldApplyGrossUpForSource(source: BulkPriceSource): boolean {
  return source === 'CSV' || source === 'MARKET_PRICE' || source === 'IN_BATCH_RAW';
}

/**
 * Calcula el precio proporcional sugerido para una variante hermana del MISMO acabado
 * a partir del `savedFinalPrice` recién guardado, manteniendo exactamente el mismo tratamiento
 * de comisiones (cero doble Gross-Up).
 */
export function computeProportionalSiblingPrice(
  savedFinalPrice: number,
  savedTotalMult: number,
  siblingTotalMult: number,
): number {
  const safeSavedMult = savedTotalMult > 0 ? savedTotalMult : 1.0;
  const safeSiblingMult = siblingTotalMult > 0 ? siblingTotalMult : 1.0;
  const impliedNmPrice = savedFinalPrice / safeSavedMult;
  return Number(Math.max(0.01, impliedNmPrice * safeSiblingMult).toFixed(2));
}
