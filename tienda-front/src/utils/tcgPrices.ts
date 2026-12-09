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

/**
 * Calcula el factor multiplicador exacto de Gross-Up cuando la tienda decide trasladar
 * las comisiones de TapTrade (constante única + IVA) y Mercado Pago (~3.19% + IVA) al
 * precio final del comprador, de modo que la tienda reciba el 100% íntegro de su precio base.
 *
 * Fórmula: PVP = Base / (1 - tasaTapTrade - tasaMP * (1 + IVA))
 */
export function getCommissionTransferMultiplier(
  commissionRate: number = PLATFORM_SELLER_COMMISSION_NET,
  mpNetRate: number = MERCADOPAGO_RATE_NET,
  vatRate: number = VAT_RATE
): number {
  const effectiveDeductionRate = commissionRate + mpNetRate * (1 + vatRate);
  const denominator = Math.max(0.05, 1 - effectiveDeductionRate);
  return 1 / denominator;
}

/** Porcentaje de recargo efectivo equivalente al Gross-Up (ej: ~16.0 para 10% + 3.19% MP + IVA). */
export const COMMISSION_TRANSFER_MARKUP_PERCENT: number = Number(
  ((getCommissionTransferMultiplier() - 1) * 100).toFixed(1)
);

/**
 * Calcula el desglose transparente de precios, IVA y comisiones para la tienda (Mercado Pago Split):
 * - Precio Final al Usuario (PVP): lo que paga exactamente el comprador (0% recargos sorpresa en checkout).
 * - Si storeAbsorbsCommission es true: el PVP se mantiene en el precio base redondeado a la decena.
 * - Si storeAbsorbsCommission es false: aplica Gross-Up exacto (TapTrade + MP) redondeando hacia arriba
 *   para que la tienda reciba el 100% íntegro de su precio base en su cuenta de Mercado Pago.
 * - Comisión TapTrade: leída desde PLATFORM_SELLER_COMMISSION_NET (constante única) + IVA 19% sobre base neta.
 * - Tarifa Estimada Mercado Pago: ~3.19% + IVA sobre el bruto cobrado.
 * - Saldo líquido estimado en cuenta MP de la tienda: PVP - Comisión TapTrade - Tarifa estimada MP.
 */
export function calculateStorePricingBreakdown(
  rawPriceCLP: number,
  storeAbsorbsCommission: boolean = true,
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

  const pvp = storeAbsorbsCommission
    ? roundToCLP(base)
    : roundUpToCLP(base * getCommissionTransferMultiplier(commissionRate, mpNetRate, VAT_RATE));

  // Venta neta e IVA Débito (19%) de la tienda
  const netSale = Math.round(pvp / (1 + VAT_RATE));
  const vatSale = pvp - netSale;

  // Comisión TapTrade sobre base neta (alineado 1:1 con CheckoutPricingService) + IVA 19%
  const commissionNet = Math.round(netSale * commissionRate);
  const commissionVat = Math.round(commissionNet * VAT_RATE);
  const commissionGross = commissionNet + commissionVat;

  // Tarifa estimada de procesamiento Mercado Pago Chile (~3.19% + IVA)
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
