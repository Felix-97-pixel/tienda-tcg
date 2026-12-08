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

/** Duración oficial de la reserva atómica de inventario durante checkout (15 minutos). */
export const STOCK_RESERVATION_TTL_MINUTES = 15;
export const STOCK_RESERVATION_TTL_MS = STOCK_RESERVATION_TTL_MINUTES * 60 * 1000;
