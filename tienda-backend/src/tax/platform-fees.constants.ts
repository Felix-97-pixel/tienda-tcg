/**
 * ÚNICA FUENTE DE VERDAD (Backend) para tasas de comisión de plataforma y pasarelas.
 *
 * Para cambiar la comisión globalmente en el futuro:
 *   1. Modificar el valor por defecto abajo (actualmente 0.10 = 10% neto + IVA 19%), O
 *   2. Configurar la variable de entorno PLATFORM_COMMISSION_RATE (ej: 0.06), O
 *   3. Actualizar la clave 'platform.sellerCommissionRate' en la tabla GlobalSetting.
 */
export const DEFAULT_SELLER_COMMISSION_RATE: number = (() => {
  const envVal = process.env.PLATFORM_COMMISSION_RATE;
  if (envVal !== undefined && envVal !== '') {
    const parsed = Number(envVal);
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed < 1) {
      return parsed;
    }
  }
  return 0.10; // 10% neto + IVA (19%) = 11.9% bruto
})();

/** Cargo al comprador final: 0% (precio transparente sin recargos sorpresa en checkout). */
export const DEFAULT_BUYER_SERVICE_FEE_RATE = 0;

/** Tarifa neta referencial de Mercado Pago Chile (3.19% + IVA ≈ 3.80% bruto). */
export const DEFAULT_MERCADOPAGO_NET_RATE = 0.0319;

/** Tarifa neta referencial de Transbank Webpay Plus crédito (2.29% + IVA). */
export const DEFAULT_TRANSBANK_CREDIT_NET_RATE = 0.0229;

/** Tasa PPM referencial Régimen Pro-Pyme 14D N°3 Chile (0.25% sobre ventas netas). */
export const DEFAULT_PPM_PROPYME_RATE = 0.0025;

/** Duración oficial de la reserva atómica de inventario durante checkout (15 minutos). */
export const STOCK_RESERVATION_TTL_MINUTES = 15;
export const STOCK_RESERVATION_TTL_MS = STOCK_RESERVATION_TTL_MINUTES * 60 * 1000;

/**
 * Calcula el factor multiplicador exacto de Gross-Up cuando la tienda decide trasladar
 * las comisiones de TapTrade (constante única + IVA) y Mercado Pago (~3.19% + IVA) al
 * precio final del comprador, de modo que la tienda reciba el 100% íntegro de su precio base.
 *
 * Fórmula: PVP = Base / (1 - tasaTapTrade - tasaMP * (1 + IVA))
 * Nota: (PVP / 1.19) * tasaTapTrade * 1.19 = PVP * tasaTapTrade cuando la base de comisión es NET.
 */
export function getCommissionTransferMultiplier(
  commissionRate: number = DEFAULT_SELLER_COMMISSION_RATE,
  mpNetRate: number = DEFAULT_MERCADOPAGO_NET_RATE,
  vatRate: number = 0.19,
): number {
  const effectiveDeductionRate = commissionRate + mpNetRate * (1 + vatRate);
  const denominator = Math.max(0.05, 1 - effectiveDeductionRate);
  return 1 / denominator;
}
