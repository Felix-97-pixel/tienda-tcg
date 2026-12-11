/**
 * Utilidades para cálculo de comisiones de plataforma e impuestos (Normativa SII Chile).
 * 
 * En el modelo de marketplace TapTrade:
 * 1. Las tiendas reciben el 100% de sus ventas y envíos (0% comisión a la tienda).
 * 2. Los precios de catálogo y despachos son BRUTOS (IVA 19% incluido por cada tienda).
 * 3. Comisión TapTrade: 3% neto + IVA (19% de la comisión neta) por intermediación y protección al comprador.
 * 4. Costo de Pasarela de Pago: Tarifa de procesamiento bancario (Transbank Webpay Plus o Mercado Pago).
 *    Se calcula mediante gross-up sobre (Base + Comisión TapTrade) para que tiendas y TapTrade reciban
 *    el 100% íntegro de sus fondos sin mermas financieras.
 */

// Nota: paymentFees.ts es módulo hoja (sin importar tcgPrices.ts) para evitar ciclos TDZ en Turbopack/ESM.
const roundToClpTen = (amount: number): number => {
  const num = Number(amount || 0);
  if (!num || Number.isNaN(num) || num <= 0) return 0;
  return Math.round(num / 10) * 10;
};

export type PaymentGatewayType = 'MERCADOPAGO' | 'WEBPAY' | 'DEFAULT';

export const VAT_RATE = 0.19;

/**
 * ÚNICA FUENTE DE VERDAD (Frontend) para la comisión neta de plataforma.
 * Para cambiar la comisión globalmente en el frontend, modificar solo este valor
 * (o configurar NEXT_PUBLIC_PLATFORM_COMMISSION_RATE en .env).
 */
export const PLATFORM_SELLER_COMMISSION_NET: number = (() => {
  const raw = process.env.NEXT_PUBLIC_PLATFORM_COMMISSION_RATE;
  if (raw !== undefined && raw !== '') {
    const parsed = Number(raw);
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed < 1) {
      return parsed;
    }
  }
  return 0.10; // 10% neto + IVA (19%) = 11.9% bruto
})();

/** Porcentaje entero amigable para etiquetas UI (ej: 10 para 0.10). */
export const PLATFORM_SELLER_COMMISSION_PERCENT: number = Math.round(
  PLATFORM_SELLER_COMMISSION_NET * 100,
);

/** Alias de compatibilidad hacia la misma constante única. */
export const TAPTRADE_COMMISSION_NET = PLATFORM_SELLER_COMMISSION_NET;

export const TRANSBANK_CREDIT_RATE_NET = 0.0229; // 2.29% crédito peor caso (referencia)
export const MERCADOPAGO_RATE_NET = 0.0319; // 3.19% + IVA crédito/débito Mercado Pago Chile
/** Porcentaje formateado para etiquetas UI (ej: "3.19"). */
export const MERCADOPAGO_RATE_PERCENT_TEXT = (MERCADOPAGO_RATE_NET * 100).toFixed(2);

export interface DetailedFeeBreakdown {
  /** Monto base imponible (subtotal productos + despachos consolidados) */
  baseAmount: number;

  /** Comisión neta propia de TapTrade (3% de baseAmount) */
  taptradeFeeNet: number;
  /** IVA débito fiscal (19%) sobre la comisión de TapTrade */
  taptradeFeeVat: number;
  /** Comisión bruta total TapTrade (boleta de servicios) */
  taptradeFeeGross: number;

  /** Costo exacto de procesamiento financiero cobrado por la pasarela */
  gatewayFee: number;
  /** Tasa efectiva pasarela con IVA */
  gatewayGrossRate: number;
  /** Identificador de la pasarela */
  gatewayName: PaymentGatewayType;
  /** Nombre comercial amigable */
  gatewayLabel: string;
  /** Texto de tasa para badges */
  gatewayPercentageText: string;
  /** Descripción explicativa para el comprador */
  gatewayDescription: string;

  /** Suma total final a pagar en el terminal bancario */
  finalAmount: number;
}

export interface GatewayFeeConfig {
  rate: number;
  percentageText: string;
  label: string;
  description: string;
}

export const GATEWAY_CONFIGS: Record<PaymentGatewayType, { netRate: number; label: string; description: string }> = {
  WEBPAY: {
    netRate: TRANSBANK_CREDIT_RATE_NET,
    label: 'Webpay Plus',
    description: 'Tarifa bancaria Transbank de recaudación y procesamiento seguro (tarjetas de crédito y débito).',
  },
  MERCADOPAGO: {
    netRate: MERCADOPAGO_RATE_NET,
    label: 'Mercado Pago',
    description: 'Tarifa de procesamiento Mercado Pago (tarjetas de crédito y débito).',
  },
  DEFAULT: {
    netRate: TRANSBANK_CREDIT_RATE_NET,
    label: 'Pasarela Segura',
    description: 'Tarifa de recaudación y procesamiento bancario seguro.',
  },
};

/**
 * Calcula el desglose financiero detallado y transparente para el checkout.
 * Separa explícitamente:
 * 1. Comisión de servicio TapTrade (3% + IVA)
 * 2. Tarifa de la pasarela de pagos (Webpay / MP)
 */
export function calculateDetailedFees(
  baseAmount: number,
  gateway: PaymentGatewayType = 'MERCADOPAGO'
): DetailedFeeBreakdown {
  if (!baseAmount || baseAmount <= 0) {
    return {
      baseAmount: 0,
      taptradeFeeNet: 0,
      taptradeFeeVat: 0,
      taptradeFeeGross: 0,
      gatewayFee: 0,
      gatewayGrossRate: 0,
      gatewayName: gateway,
      gatewayLabel: 'Pasarela de Pago',
      gatewayPercentageText: '0%',
      gatewayDescription: '',
      finalAmount: 0,
    };
  }

  // En la nueva política de TapTrade: el comprador final paga exclusivamente el subtotal de productos + envíos redondeado a la decena.
  // La comisión de la plataforma (3% + IVA) es de cargo de la tienda y se deduce de su liquidación (payout).
  const roundedFinal = roundToClpTen(baseAmount);
  const gwConfig = GATEWAY_CONFIGS[gateway] || GATEWAY_CONFIGS.DEFAULT;

  return {
    baseAmount: roundedFinal,
    taptradeFeeNet: 0,
    taptradeFeeVat: 0,
    taptradeFeeGross: 0,
    gatewayFee: 0,
    gatewayGrossRate: 0,
    gatewayName: gateway,
    gatewayLabel: gwConfig.label,
    gatewayPercentageText: '0%',
    gatewayDescription: gwConfig.description,
    finalAmount: roundedFinal,
  };
}

/**
 * Retorna la suma consolidada de todas las tarifas adicionales al comprador (TapTrade + Pasarela)
 */
export function calculatePaymentFee(
  baseAmount: number,
  gateway: PaymentGatewayType = 'MERCADOPAGO'
): number {
  const detailed = calculateDetailedFees(baseAmount, gateway);
  return detailed.taptradeFeeGross + detailed.gatewayFee;
}

export function getGatewayConfig(gateway: PaymentGatewayType = 'MERCADOPAGO'): GatewayFeeConfig {
  const isMP = gateway === 'MERCADOPAGO';
  const netRate = isMP ? MERCADOPAGO_RATE_NET : TRANSBANK_CREDIT_RATE_NET;
  const grossRate = netRate * (1 + VAT_RATE);
  return {
    rate: grossRate,
    percentageText: `${(netRate * 100).toFixed(2)}% + IVA`,
    label: isMP ? 'Mercado Pago' : 'Webpay Plus',
    description: isMP
      ? 'Tarifa de procesamiento Mercado Pago.'
      : 'Tarifa bancaria Transbank Webpay Plus.',
  };
}
