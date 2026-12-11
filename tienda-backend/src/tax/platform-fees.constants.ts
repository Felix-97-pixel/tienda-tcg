/**
 * ÚNICA FUENTE DE VERDAD (Backend) para tasas de comisión de plataforma y pasarelas.
 *
 * Para cambiar la comisión globalmente en el futuro:
 *   1. Modificar el valor por defecto abajo (actualmente 0.10 = 10% neto íntegro sobre PVP + IVA 19% = 11.9% bruto), O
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
  return 0.10; // 10% neto íntegro + IVA (19%) = 11.9% bruto sobre PVP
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

export interface CommissionTransferOptions {
  passTapTradeFee?: boolean;
  passMercadoPagoFee?: boolean;
  commissionRate?: number;
  mpNetRate?: number;
  vatRate?: number;
}

/**
 * Calcula el factor multiplicador exacto de Gross-Up cuando la tienda decide trasladar
 * de forma independiente la comisión de TapTrade (10% neto íntegro + 19% IVA = 11.9% bruto)
 * y/o la tarifa de Mercado Pago (~3.19% + 19% IVA ≈ 3.80% bruto) al precio final (PVP).
 *
 * Fórmula (base GROSS):
 *   rTT = passTapTradeFee ? commissionRate * (1 + vatRate) : 0
 *   rMP = passMercadoPagoFee ? mpNetRate * (1 + vatRate) : 0
 *   PVP = Base / (1 - rTT - rMP)
 */
export function getCommissionTransferMultiplier(
  optionsOrRate: CommissionTransferOptions | number = {},
  mpNetRateArg: number = DEFAULT_MERCADOPAGO_NET_RATE,
  vatRateArg: number = 0.19,
): number {
  const isLegacyNumber = typeof optionsOrRate === 'number';
  const passTapTradeFee = isLegacyNumber ? true : Boolean(optionsOrRate.passTapTradeFee);
  const passMercadoPagoFee = isLegacyNumber ? true : Boolean(optionsOrRate.passMercadoPagoFee);
  const commissionRate = isLegacyNumber
    ? optionsOrRate
    : (optionsOrRate.commissionRate ?? DEFAULT_SELLER_COMMISSION_RATE);
  const mpNetRate = isLegacyNumber
    ? mpNetRateArg
    : (optionsOrRate.mpNetRate ?? DEFAULT_MERCADOPAGO_NET_RATE);
  const vatRate = isLegacyNumber ? vatRateArg : (optionsOrRate.vatRate ?? 0.19);

  if (!passTapTradeFee && !passMercadoPagoFee) {
    return 1;
  }

  const tapTradeGrossRate = passTapTradeFee ? commissionRate * (1 + vatRate) : 0;
  const mpGrossRate = passMercadoPagoFee ? mpNetRate * (1 + vatRate) : 0;
  const denominator = Math.max(0.05, 1 - tapTradeGrossRate - mpGrossRate);
  return 1 / denominator;
}
