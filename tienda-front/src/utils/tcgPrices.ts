/**
 * TCG Pricing and Variant Resolution Utility
 * Ensures uniform price calculation and "best available price" preview across:
 * - /shop (Marketplace Catalog & Deckbuilder list)
 * - /shop-details/[slug] (Product detail page)
 * - /shop/store/[subdomain] (Individual store catalogs)
 * - Landing featured cards
 */

import {
  PLATFORM_SELLER_COMMISSION_NET,
  MERCADOPAGO_RATE_NET,
  VAT_RATE,
} from './paymentFees';

export interface NormalizedVariantDetails {
  variant: any | null;
  finalPriceCLP: number;
  stock: number;
  inStock: boolean;
  conditionCode: string;
  conditionClass: string;
  conditionName: string;
  languageCode: string;
  isFoil: boolean;
  storeName: string;
  store: any;
}

/**
 * Calculates the final price in CLP for a given inventory item.
 * Accounts for store-specific game exchange rates, global rates, or default fallback.
 */
/**
 * Paso de redondeo monetario oficial en Chile (Ley de Redondeo Nº 20.956:
 * eliminación de monedas de $1 y $5 pesos; todo precio comercial se redondea a la decena).
 */
export const DEFAULT_CLP_ROUNDING_STEP = 10;

/**
 * Redondea un monto en CLP según la regla de redondeo comercial chilena (decena más cercana).
 * Elimina monedas fraccionarias de $1 y $5 pesos (ej: $11.687 -> $11.690 CLP).
 */
export function roundToCLP(amount: number, step: number = DEFAULT_CLP_ROUNDING_STEP): number {
  const num = Number(amount || 0);
  if (!num || isNaN(num) || num <= 0) return 0;
  return Math.round(num / step) * step;
}

/**
 * Redondea un monto en CLP hacia arriba al siguiente múltiplo (por defecto la decena, Ley Nº 20.956).
 * Ejemplo: $103 CLP con paso 10 -> $110 CLP.
 */
export function roundUpToCLP(amount: number, step: number = DEFAULT_CLP_ROUNDING_STEP): number {
  const num = Number(amount || 0);
  if (!num || isNaN(num) || num <= 0) return 0;
  return Math.ceil(num / step) * step;
}

export interface StorePricingBreakdown {
  baseCLP: number;
  pvp: number;
  netSale: number;
  vatSale: number;
  commissionRateNet: number;
  commissionNet: number;
  commissionVat: number;
  commissionGross: number;
  mpFeeEstimateGross: number;
  storePayoutBeforeMp: number;
  storePayout: number;
}

export interface CommissionTransferOptions {
  passTapTradeFee?: boolean;
  passMercadoPagoFee?: boolean;
  commissionRate?: number;
  mpNetRate?: number;
  vatRate?: number;
}

/**
 * Calcula el factor multiplicador exacto de Gross-Up (base GROSS: 10% neto íntegro + 19% IVA = 11.9% bruto)
 * cuando la tienda decide trasladar de forma independiente la comisión de TapTrade y/o la tarifa
 * de Mercado Pago (~3.19% + IVA ≈ 3.80% bruto) al precio final del comprador (PVP).
 *
 * Fórmula:
 *   rTT = passTapTradeFee ? commissionRate * (1 + vatRate) : 0
 *   rMP = passMercadoPagoFee ? mpNetRate * (1 + vatRate) : 0
 *   PVP = Base / (1 - rTT - rMP)
 */
export function getCommissionTransferMultiplier(
  optionsOrRate: CommissionTransferOptions | number = {},
  mpNetRateArg: number = MERCADOPAGO_RATE_NET,
  vatRateArg: number = VAT_RATE
): number {
  const isLegacyNumber = typeof optionsOrRate === 'number';
  const passTapTradeFee = isLegacyNumber ? true : Boolean(optionsOrRate.passTapTradeFee);
  const passMercadoPagoFee = isLegacyNumber ? true : Boolean(optionsOrRate.passMercadoPagoFee);
  const commissionRate = isLegacyNumber
    ? optionsOrRate
    : (optionsOrRate.commissionRate ?? PLATFORM_SELLER_COMMISSION_NET);
  const mpNetRate = isLegacyNumber
    ? mpNetRateArg
    : (optionsOrRate.mpNetRate ?? MERCADOPAGO_RATE_NET);
  const vatRate = isLegacyNumber ? vatRateArg : (optionsOrRate.vatRate ?? VAT_RATE);

  if (!passTapTradeFee && !passMercadoPagoFee) {
    return 1;
  }

  const tapTradeGrossRate = passTapTradeFee ? commissionRate * (1 + vatRate) : 0;
  const mpGrossRate = passMercadoPagoFee ? mpNetRate * (1 + vatRate) : 0;
  const denominator = Math.max(0.05, 1 - tapTradeGrossRate - mpGrossRate);
  return 1 / denominator;
}

/** Porcentaje de recargo efectivo equivalente al Gross-Up completo (TapTrade 11.9% + MP 3.80% ≈ +18.6%). */
export const COMMISSION_TRANSFER_MARKUP_PERCENT: number = Number(
  (
    (getCommissionTransferMultiplier({ passTapTradeFee: true, passMercadoPagoFee: true }) - 1) *
    100
  ).toFixed(1)
);

/**
 * Calcula el desglose transparente de precios, IVA y comisiones para la tienda (Mercado Pago Split):
 * - Precio Final al Usuario (PVP): lo que paga exactamente el comprador ($0 recargos sorpresa en checkout).
 * - Switch 1 (passTapTradeFee): traslada 10% neto + 19% IVA (11.9% bruto) al PVP.
 * - Switch 2 (passMercadoPagoFee): traslada ~3.19% + 19% IVA (~3.80% bruto) de Mercado Pago al PVP.
 * - Comisión TapTrade (base GROSS): 10% neto íntegro sobre el PVP + 19% IVA = 11.9% bruto (marketplace_fee).
 * - Tarifa Estimada Mercado Pago: ~3.19% + IVA sobre el PVP cobrado.
 * - Saldo líquido estimado en cuenta MP de la tienda: PVP - Comisión TapTrade - Tarifa estimada MP.
 */
export function calculateStorePricingBreakdown(
  rawPriceCLP: number,
  storeAbsorbsOrOptions: boolean | { passTapTradeFee?: boolean; passMercadoPagoFee?: boolean } = true,
  commissionRate: number = PLATFORM_SELLER_COMMISSION_NET,
  mpNetRate: number = MERCADOPAGO_RATE_NET
): StorePricingBreakdown {
  const base = Math.max(0, Number(rawPriceCLP || 0));
  if (base === 0) {
    return {
      baseCLP: 0,
      pvp: 0,
      netSale: 0,
      vatSale: 0,
      commissionRateNet: commissionRate,
      commissionNet: 0,
      commissionVat: 0,
      commissionGross: 0,
      mpFeeEstimateGross: 0,
      storePayoutBeforeMp: 0,
      storePayout: 0,
    };
  }

  const passTapTradeFee =
    typeof storeAbsorbsOrOptions === 'boolean'
      ? !storeAbsorbsOrOptions
      : Boolean(storeAbsorbsOrOptions.passTapTradeFee);
  const passMercadoPagoFee =
    typeof storeAbsorbsOrOptions === 'boolean'
      ? !storeAbsorbsOrOptions
      : Boolean(storeAbsorbsOrOptions.passMercadoPagoFee);

  const mult = getCommissionTransferMultiplier({
    passTapTradeFee,
    passMercadoPagoFee,
    commissionRate,
    mpNetRate,
    vatRate: VAT_RATE,
  });

  const pvp =
    !passTapTradeFee && !passMercadoPagoFee ? roundToCLP(base) : roundUpToCLP(base * mult);

  // Venta neta e IVA Débito (19%) de la tienda (referencial F29 sobre el PVP)
  const netSale = Math.round(pvp / (1 + VAT_RATE));
  const vatSale = pvp - netSale;

  // Comisión TapTrade sobre PVP (base GROSS: 10% neto íntegro para TapTrade + 19% IVA = 11.9% bruto)
  const commissionNet = Math.round(pvp * commissionRate);
  const commissionVat = Math.round(commissionNet * VAT_RATE);
  const commissionGross = commissionNet + commissionVat;

  // Tarifa estimada de procesamiento Mercado Pago Chile (~3.19% + IVA ≈ 3.80% bruto)
  const mpFeeEstimateGross = Math.round(pvp * mpNetRate * (1 + VAT_RATE));

  const storePayoutBeforeMp = Math.max(0, pvp - commissionGross);
  const storePayout = Math.max(0, pvp - commissionGross - mpFeeEstimateGross);

  return {
    baseCLP: base,
    pvp,
    netSale,
    vatSale,
    commissionRateNet: commissionRate,
    commissionNet,
    commissionVat,
    commissionGross,
    mpFeeEstimateGross,
    storePayoutBeforeMp,
    storePayout,
  };
}

/**
 * Resuelve la tasa de cambio USD -> CLP aplicable a un juego TCG:
 * 1. Tasa personalizada de la tienda (StoreGameExchangeRate)
 * 2. Tasa global del juego en CLP (GlobalGameExchangeRate)
 * 3. Fallback a 1.000 CLP/USD
 */
export function resolveGameExchangeRate(
  gameId: string | null | undefined,
  storeRates?: any[],
  globalRates?: any[],
  fallback: number = 1000
): number {
  if (!gameId) return fallback;

  if (Array.isArray(storeRates)) {
    const customRate = storeRates.find((r: any) => r.gameId === gameId);
    if (customRate && Number(customRate.rate) > 0) {
      return Number(customRate.rate);
    }
  }

  if (Array.isArray(globalRates)) {
    const globalRateObj = globalRates.find((r: any) => r.gameId === gameId);
    if (globalRateObj && Number(globalRateObj.rate) > 0) {
      return Number(globalRateObj.rate);
    }
  }

  return fallback;
}

/**
 * Desglosa un precio final con IVA en CLP en su Precio Neto y Débito Fiscal IVA (19%).
 * Mantiene la suma exacta: Neto + IVA = Precio Final sin descuadre alguno.
 */
export function calculateVatBreakdownCLP(rawPriceCLP: number, step: number = DEFAULT_CLP_ROUNDING_STEP) {
  const total = roundToCLP(rawPriceCLP, step);
  const net = Math.round(total / 1.19);
  const vat = total - net;
  return { net, vat, total };
}

export function calculateItemPriceCLP(
  item: any,
  gameId?: string,
  globalRates: any[] = [],
  storeRatesOverride?: any[]
): number {
  if (!item) return 0;
  const rawPrice = Number(item.discountedPrice ?? item.price ?? 0);
  if (!rawPrice || isNaN(rawPrice) || rawPrice <= 0) return 0;

  // Determine gameId
  const effectiveGameId =
    gameId ||
    item.gameId ||
    item.cardDetail?.gameId ||
    item.cardDetail?.gameRel?.id ||
    item.product?.cardDetail?.gameId;

  if (effectiveGameId) {
    const storeRates = storeRatesOverride || item.store?.gameExchangeRates;
    const exchangeRate = resolveGameExchangeRate(effectiveGameId, storeRates, globalRates);
    return roundToCLP(rawPrice * exchangeRate);
  }

  return roundToCLP(rawPrice);
}

/**
 * Selects the best available variant (cheapest in-stock card) for a product.
 * - Prioritizes in-stock items (stock > 0)
 * - Prioritizes items with price > 0
 * - Orders by calculated final CLP price
 */
export function getBestAvailableVariant(
  product: any,
  globalRates: any[] = [],
  storeIdFilter?: string
): NormalizedVariantDetails {
  const gameId =
    product?.cardDetail?.gameId ||
    product?.cardDetail?.gameRel?.id ||
    product?.gameId;

  let variants: any[] = Array.isArray(product?.items) ? product.items : [];

  // Filter strictly by store if storeIdFilter is supplied (ensures store-specific lowest price)
  if (storeIdFilter) {
    variants = variants.filter(
      (v: any) => v.storeId === storeIdFilter || v.store?.id === storeIdFilter
    );
  }

  if (variants.length === 0) {
    const isStoreMatch = !storeIdFilter || product?.storeId === storeIdFilter || product?.store?.id === storeIdFilter;
    const fallbackPrice = calculateItemPriceCLP(product, gameId, globalRates);
    const fallbackStock = isStoreMatch ? Number(product?.stock ?? 0) : 0;
    const rawCond = (product?.condition_rel?.name || product?.condition || "NM").toUpperCase();
    const isFoil = Boolean(
      product?.finish?.name?.toLowerCase().includes("foil") ||
      product?.finish?.name?.toLowerCase().includes("holo") ||
      product?.cardDetail?.isFoil
    );
    const rawLang = product?.language?.name || product?.language || "EN";

    return {
      variant: null,
      finalPriceCLP: fallbackPrice,
      stock: fallbackStock,
      inStock: fallbackStock > 0,
      conditionCode: parseConditionCode(rawCond),
      conditionClass: getConditionBadgeClass(parseConditionCode(rawCond)),
      conditionName: rawCond,
      languageCode: (typeof rawLang === "string" ? rawLang : "EN").substring(0, 2).toUpperCase(),
      isFoil,
      storeName: product?.store?.name || "Tienda TapTrade",
      store: product?.store || null,
    };
  }

  // 1. Separate in-stock variants from out-of-stock
  const inStockVariants = variants.filter((v: any) => Number(v.stock ?? 0) > 0);
  const candidates = inStockVariants.length > 0 ? inStockVariants : variants;

  // 2. Filter variants with valid positive price if any exist
  const pricedCandidates = candidates.filter(
    (v: any) => calculateItemPriceCLP(v, gameId, globalRates) > 0
  );
  const pool = pricedCandidates.length > 0 ? pricedCandidates : candidates;

  // 3. Sort by final CLP price ascending
  const sorted = [...pool].sort((a: any, b: any) => {
    const priceA = calculateItemPriceCLP(a, gameId, globalRates);
    const priceB = calculateItemPriceCLP(b, gameId, globalRates);
    return priceA - priceB;
  });

  const best = sorted[0];
  const finalPriceCLP = calculateItemPriceCLP(best, gameId, globalRates);
  const stock = Number(best?.stock ?? 0);
  const inStock = inStockVariants.length > 0 && stock > 0;

  // Extract condition
  const rawCond = (
    best?.condition_rel?.displayName ||
    best?.condition_rel?.name ||
    best?.condition?.displayName ||
    best?.condition?.name ||
    (typeof best?.condition === "string" ? best.condition : "") ||
    product?.condition ||
    "NM"
  ).toUpperCase();

  const condCode = parseConditionCode(rawCond);

  // Extract foil
  const finishName = (
    best?.finish?.name ||
    (typeof best?.finish === "string" ? best.finish : "") ||
    product?.finish?.name ||
    ""
  ).toLowerCase();

  const isFoil = Boolean(
    finishName.includes("foil") ||
    finishName.includes("holo") ||
    best?.isFoil ||
    product?.cardDetail?.isFoil
  );

  // Extract language
  const rawLang =
    best?.language?.name ||
    best?.language?.code ||
    (typeof best?.language === "string" ? best.language : "") ||
    product?.language?.name ||
    "EN";
  const languageCode = (typeof rawLang === "string" ? rawLang : "EN").substring(0, 2).toUpperCase();

  const storeName = best?.store?.name || product?.store?.name || "Tienda TapTrade";

  return {
    variant: best,
    finalPriceCLP,
    stock,
    inStock,
    conditionCode: condCode,
    conditionClass: getConditionBadgeClass(condCode),
    conditionName: rawCond,
    languageCode,
    isFoil,
    storeName,
    store: best?.store || product?.store || null,
  };
}

export function parseConditionCode(rawCond: string): string {
  const upper = (rawCond || "").toUpperCase();
  if (upper.includes("LIGHT") || upper === "LP") return "LP";
  if (upper.includes("MODERATE") || upper === "MP") return "MP";
  if (upper.includes("HEAVY") || upper === "HP") return "HP";
  if (upper.includes("DAMAGE") || upper === "DMG") return "DMG";
  return "NM";
}

export function getConditionBadgeClass(code: string): string {
  switch (code) {
    case "LP":
      return "badge-condition-lp";
    case "MP":
      return "badge-condition-mp";
    case "HP":
      return "badge-condition-hp";
    case "DMG":
      return "badge-condition-dmg";
    case "NM":
    default:
      return "badge-condition-nm";
  }
}

/* ============================================================================
 * SPEC-009: Motor Puro de Devaluación por Juego, Inversa Matemática y Hermanas
 * ============================================================================ */

export interface DevaluationRuleLike {
  gameId?: string | null;
  conditionId?: string | null;
  languageId?: string | null;
  multiplier: number | string;
}

export interface SiblingRecalculationCandidate {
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
  const n = (name || "").trim().toLowerCase();
  return n === "near_mint" || n === "near mint" || n === "nm" || n === "m/nm" || n === "nm-m";
}

export function isEnglishLanguageName(name?: string | null, code?: string | null): boolean {
  const n = (name || "").trim().toLowerCase();
  const c = (code || "").trim().toLowerCase();
  return c === "en" || c === "eng" || n === "english" || n === "inglés" || n === "ingles" || n === "en";
}

/**
 * Resuelve los multiplicadores de condición e idioma filtrados ESTRICTAMENTE por `gameId` (INV-2).
 * Nunca mezcla reglas de otros juegos; si la tienda no configuró regla para ese juego, usa 1.0.
 */
export function resolveGameDevaluationMultiplier(params: {
  gameId?: string | null;
  conditionId?: string | null;
  languageId?: string | null;
  isNM: boolean;
  isEnglish: boolean;
  conditionDevaluations?: DevaluationRuleLike[];
  languageDevaluations?: DevaluationRuleLike[];
}): { condMult: number; langMult: number; totalMult: number } {
  const {
    gameId,
    conditionId,
    languageId,
    isNM,
    isEnglish,
    conditionDevaluations = [],
    languageDevaluations = [],
  } = params;

  let condMult = 1.0;
  if (!isNM && conditionId) {
    const exact = gameId
      ? conditionDevaluations.find((d) => d.conditionId === conditionId && d.gameId === gameId)
      : conditionDevaluations.find((d) => d.conditionId === conditionId);
    const parsed = exact ? Number(exact.multiplier) : 1.0;
    condMult = parsed > 0 && !isNaN(parsed) ? parsed : 1.0;
  }

  let langMult = 1.0;
  if (!isEnglish && languageId) {
    const exact = gameId
      ? languageDevaluations.find((d) => d.languageId === languageId && d.gameId === gameId)
      : languageDevaluations.find((d) => d.languageId === languageId);
    const parsed = exact ? Number(exact.multiplier) : 1.0;
    langMult = parsed > 0 && !isNaN(parsed) ? parsed : 1.0;
  }

  const rawTotal = condMult * langMult;
  const totalMult = rawTotal > 0 && !isNaN(rawTotal) ? rawTotal : 1.0;

  return { condMult, langMult, totalMult };
}

/**
 * Infiera la referencia `NM / English` a partir de variantes ya existentes de la tienda
 * en el MISMO acabado (`finishId`):
 * 1) Prefiere `English + Near Mint` si existe con precio > 0.
 * 2) En su defecto aplica la inversa matemática `item.price / itemMult` sobre la primera variante > 0.
 */
export function inferBaseNmEnglishFromExistingItems(params: {
  items?: any[];
  finishId?: string | null;
  gameId?: string | null;
  conditionDevaluations?: DevaluationRuleLike[];
  languageDevaluations?: DevaluationRuleLike[];
}): { basePrice: number; source: "STORE_NM_EN" | "STORE_INFERRED"; fromLabel: string } | null {
  const {
    items = [],
    finishId,
    gameId,
    conditionDevaluations = [],
    languageDevaluations = [],
  } = params;

  const targetFinish = finishId || null;
  const sameFinish = items.filter((item: any) => {
    const itemFinish = item.finishId || item.finish?.id || null;
    return itemFinish === targetFinish && Number(item.price) > 0;
  });

  if (sameFinish.length === 0) return null;

  const getCondName = (item: any) =>
    item.condition_rel?.name ||
    item.condition?.name ||
    (typeof item.condition === "string" ? item.condition : "");
  const getCondDisplay = (item: any) =>
    item.condition_rel?.displayName ||
    item.condition_rel?.name ||
    item.condition?.displayName ||
    item.condition?.name ||
    "NM";
  const getLangName = (item: any) => item.language?.name || "";
  const getLangCode = (item: any) => item.language?.code || "";

  // 1. Prioridad: variante English + Near Mint del mismo acabado
  const nmEngItem = sameFinish.find(
    (item: any) =>
      isNearMintConditionName(getCondName(item)) &&
      isEnglishLanguageName(getLangName(item), getLangCode(item))
  );

  if (nmEngItem) {
    return {
      basePrice: Number(Number(nmEngItem.price).toFixed(2)),
      source: "STORE_NM_EN",
      fromLabel: `${getLangName(nmEngItem) || "English"} · ${getCondDisplay(nmEngItem)}`,
    };
  }

  // 2. Fallback: inversa matemática desde otra variante existente del mismo acabado
  const fallbackItem = sameFinish[0];
  const fallbackCondName = getCondName(fallbackItem);
  const fallbackLangName = getLangName(fallbackItem);
  const fallbackLangCode = getLangCode(fallbackItem);

  const { totalMult } = resolveGameDevaluationMultiplier({
    gameId,
    conditionId: fallbackItem.conditionId,
    languageId: fallbackItem.languageId,
    isNM: isNearMintConditionName(fallbackCondName),
    isEnglish: isEnglishLanguageName(fallbackLangName, fallbackLangCode),
    conditionDevaluations,
    languageDevaluations,
  });

  const inferredBase = Number((Number(fallbackItem.price) / totalMult).toFixed(2));
  if (!inferredBase || inferredBase <= 0) return null;

  return {
    basePrice: inferredBase,
    source: "STORE_INFERRED",
    fromLabel: `${fallbackLangName || "N/A"} · ${getCondDisplay(fallbackItem)}`,
  };
}

/**
 * Construye la propuesta de recálculo proporcional para variantes hermanas del MISMO acabado
 * cuando se guarda una nueva variante en el inventario de la tienda (INV-2, INV-4, INV-5).
 * Usa `savedFinalPrice` ya guardado para conservar el mismo tratamiento de comisiones sin doble Gross-Up.
 */
export function buildSiblingRecalculationPlan(params: {
  items?: any[];
  savedItemId?: string | null;
  savedFinalPrice: number;
  savedConditionId: string;
  savedLanguageId: string;
  savedFinishId?: string | null;
  savedVariantLabel: string;
  productName: string;
  finishName: string;
  gameId?: string | null;
  conditions: { id: string; name: string; displayName?: string | null }[];
  languages: { id: string; name: string; code?: string | null }[];
  conditionDevaluations?: DevaluationRuleLike[];
  languageDevaluations?: DevaluationRuleLike[];
}): SiblingRecalculationCandidate[] {
  const {
    items = [],
    savedItemId,
    savedFinalPrice,
    savedConditionId,
    savedLanguageId,
    savedFinishId,
    savedVariantLabel,
    productName,
    finishName,
    gameId,
    conditions,
    languages,
    conditionDevaluations = [],
    languageDevaluations = [],
  } = params;

  if (!savedFinalPrice || savedFinalPrice <= 0) return [];

  const savedCond = conditions.find((c) => c.id === savedConditionId);
  const savedLang = languages.find((l) => l.id === savedLanguageId);

  const { totalMult: savedMult } = resolveGameDevaluationMultiplier({
    gameId,
    conditionId: savedConditionId,
    languageId: savedLanguageId,
    isNM: isNearMintConditionName(savedCond?.name),
    isEnglish: isEnglishLanguageName(savedLang?.name, savedLang?.code),
    conditionDevaluations,
    languageDevaluations,
  });

  const impliedNmPrice = savedFinalPrice / savedMult;
  const targetFinish = savedFinishId || null;

  const proposals: SiblingRecalculationCandidate[] = [];

  for (const item of items) {
    if (savedItemId && item.id === savedItemId) continue;
    const itemFinish = item.finishId || item.finish?.id || null;
    if (itemFinish !== targetFinish) continue;

    // Ignorar la misma combinación exacta si aún no tenía savedItemId
    if (
      item.conditionId === savedConditionId &&
      item.languageId === savedLanguageId &&
      itemFinish === targetFinish
    ) {
      continue;
    }

    const condObj = conditions.find((c) => c.id === item.conditionId);
    const langObj = languages.find((l) => l.id === item.languageId);

    const condName =
      condObj?.name ||
      item.condition_rel?.name ||
      item.condition?.name ||
      "";
    const condDisplay =
      condObj?.displayName ||
      condObj?.name ||
      item.condition_rel?.displayName ||
      item.condition_rel?.name ||
      item.condition?.displayName ||
      item.condition?.name ||
      "N/A";
    const langName = langObj?.name || item.language?.name || "N/A";
    const langCode = langObj?.code || item.language?.code || "";

    const { totalMult: siblingMult } = resolveGameDevaluationMultiplier({
      gameId,
      conditionId: item.conditionId,
      languageId: item.languageId,
      isNM: isNearMintConditionName(condName),
      isEnglish: isEnglishLanguageName(langName, langCode),
      conditionDevaluations,
      languageDevaluations,
    });

    const suggestedPrice = Number(Math.max(0.01, impliedNmPrice * siblingMult).toFixed(2));
    const currentPrice = Number(Number(item.price || 0).toFixed(2));

    if (Math.abs(suggestedPrice - currentPrice) < 0.01) continue;

    proposals.push({
      inventoryItemId: item.id,
      productName,
      finishName: item.finish?.name || finishName || "Normal",
      languageName: langName,
      conditionName: condDisplay,
      currentPrice,
      suggestedPrice,
      sourceVariantLabel: savedVariantLabel,
      multiplierApplied: Number(siblingMult.toFixed(4)),
    });
  }

  return proposals;
}
