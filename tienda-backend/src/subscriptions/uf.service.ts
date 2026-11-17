import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface UfQuoteResult {
  ufValue: number;
  ufDate: string;
  isManualOverride: boolean;
  months: number;
  discountPercentage: number;
  grossUf: number;
  netUf: number;
  netClp: number;
  vatClp: number;
  totalClp: number;
}

@Injectable()
export class UfService {
  private readonly logger = new Logger(UfService.name);
  private cachedUf: { value: number; date: string; timestamp: number } | null = null;
  private readonly FALLBACK_UF = 41350; // Fallback de contingencia ante cortes de red externa

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Obtiene la UF oficial del día:
   * 1. Revisa si Superadmin fijó una UF manual en SystemSetting ('MANUAL_UF_OVERRIDE').
   * 2. Si no, revisa el caché en memoria (hasta 12 horas).
   * 3. Consulta la API oficial https://mindicador.cl/api/uf (Banco Central).
   * 4. Persiste en SystemSetting ('LAST_OFFICIAL_UF') para alta disponibilidad.
   * 5. Si la API falla, recurre a la BD o al fallback.
   */
  async getCurrentUf(): Promise<{ value: number; date: string; isManualOverride: boolean }> {
    // 1. Revisar override manual de Superadmin en la BD
    try {
      const manualSetting = await this.prisma.systemSetting.findUnique({
        where: { key: 'MANUAL_UF_OVERRIDE' },
      });

      if (manualSetting && manualSetting.value) {
        const manualVal = parseFloat(manualSetting.value);
        if (!isNaN(manualVal) && manualVal > 0) {
          return {
            value: manualVal,
            date: new Date().toISOString().split('T')[0],
            isManualOverride: true,
          };
        }
      }
    } catch (err) {
      this.logger.warn('Error leyendo MANUAL_UF_OVERRIDE:', err);
    }

    // 2. Caché en memoria (12 horas)
    const twelveHoursMs = 12 * 60 * 60 * 1000;
    if (this.cachedUf && Date.now() - this.cachedUf.timestamp < twelveHoursMs) {
      return {
        value: this.cachedUf.value,
        date: this.cachedUf.date,
        isManualOverride: false,
      };
    }

    // 3. Consulta en vivo a mindicador.cl
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);

      const res = await fetch('https://mindicador.cl/api/uf', {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const json = await res.json();
        const latestSerie = json?.serie?.[0];
        const ufNumber = typeof latestSerie?.valor === 'number' ? latestSerie.valor : null;
        const ufDate = latestSerie?.fecha
          ? latestSerie.fecha.split('T')[0]
          : new Date().toISOString().split('T')[0];

        if (ufNumber && ufNumber > 0) {
          this.cachedUf = { value: ufNumber, date: ufDate, timestamp: Date.now() };

          // Persistir último valor oficial en base de datos para alta disponibilidad
          await this.prisma.systemSetting.upsert({
            where: { key: 'LAST_OFFICIAL_UF' },
            create: { key: 'LAST_OFFICIAL_UF', value: ufNumber.toString() },
            update: { value: ufNumber.toString() },
          }).catch(() => {});

          return { value: ufNumber, date: ufDate, isManualOverride: false };
        }
      }
    } catch (err) {
      this.logger.warn('Consulta a mindicador.cl falló, recurriendo a persistencia local:', err);
    }

    // 4. Fallback al último valor oficial guardado en base de datos
    try {
      const dbLastUf = await this.prisma.systemSetting.findUnique({
        where: { key: 'LAST_OFFICIAL_UF' },
      });

      if (dbLastUf && dbLastUf.value) {
        const val = parseFloat(dbLastUf.value);
        if (!isNaN(val) && val > 0) {
          return {
            value: val,
            date: new Date().toISOString().split('T')[0],
            isManualOverride: false,
          };
        }
      }
    } catch (err) {
      this.logger.warn('Error leyendo LAST_OFFICIAL_UF:', err);
    }

    // 5. Fallback final estático
    return {
      value: this.FALLBACK_UF,
      date: new Date().toISOString().split('T')[0],
      isManualOverride: false,
    };
  }

  /**
   * Calcula el desglose financiero exacto para cobro en Webpay en pesos chilenos.
   */
  async calculateCheckoutTotals(
    planUfPrice: number,
    months: number = 1,
    extraBranches: number = 0,
  ): Promise<UfQuoteResult> {
    const ufData = await this.getCurrentUf();
    const ufValue = ufData.value;

    let discountPercentage = 0;
    if (months >= 12) discountPercentage = 20; // 20% descuento por 1 año
    else if (months >= 6) discountPercentage = 10; // 10% descuento por 6 meses

    const monthlyUf = planUfPrice + extraBranches * 2.5;
    const grossUf = monthlyUf * months;
    const discountUf = grossUf * (discountPercentage / 100);
    const netUf = grossUf - discountUf;

    // Conversión a CLP con redondeo chileno
    const netClp = Math.round(netUf * ufValue);
    const vatClp = Math.round(netClp * 0.19); // 19% IVA
    const totalClp = netClp + vatClp;

    return {
      ufValue,
      ufDate: ufData.date,
      isManualOverride: ufData.isManualOverride,
      months,
      discountPercentage,
      grossUf: Number(grossUf.toFixed(4)),
      netUf: Number(netUf.toFixed(4)),
      netClp,
      vatClp,
      totalClp,
    };
  }
}
