import { WithdrawalsService } from './withdrawals.service';
import {
  DEFAULT_MERCADOPAGO_NET_RATE,
  DEFAULT_SELLER_COMMISSION_RATE,
  getCommissionTransferMultiplier,
} from '../tax/platform-fees.constants';

describe('F29 Tax Summary (MP Direct Split) & Gross-Up Commission Formula', () => {
  it('computes exact Gross-Up multiplier so store receives >= 100% of base price after TapTrade + MP fees', () => {
    const base = 10000;
    const multiplier = getCommissionTransferMultiplier(
      DEFAULT_SELLER_COMMISSION_RATE,
      DEFAULT_MERCADOPAGO_NET_RATE,
      0.19,
    );

    // PVP redondeado hacia arriba a la decena (Ley 20.956)
    const pvp = Math.ceil((base * multiplier) / 10) * 10;
    const netSale = Math.round(pvp / 1.19);
    const taptradeNet = Math.round(netSale * DEFAULT_SELLER_COMMISSION_RATE);
    const taptradeVat = Math.round(taptradeNet * 0.19);
    const taptradeGross = taptradeNet + taptradeVat;
    const mpGross = Math.round(pvp * DEFAULT_MERCADOPAGO_NET_RATE * 1.19);

    const netReceivedInMp = pvp - taptradeGross - mpGross;
    expect(netReceivedInMp).toBeGreaterThanOrEqual(base);
    expect(netReceivedInMp - base).toBeLessThanOrEqual(20);
  });

  it('computes F29 summary accurately for DIRECT_SPLIT online order + POS order including MP VAT credit and PPM', async () => {
    const prismaMock: any = {
      store: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'store-1',
          name: 'Tienda Central',
          subdomain: 'central',
          company: {
            id: 'comp-1',
            name: 'Central SpA',
            legalName: 'Central TCG SpA',
            fantasyName: 'Central TCG',
            rut: '77.123.456-7',
            taxActivity: 'Venta al por menor de juegos',
            taxAddress: 'Av. Providencia 1234',
            dteEmail: 'dte@central.cl',
            taxClassification: 'PRIMERA_CATEGORIA_AFECTO',
            siiActivityStarted: true,
            verificationStatus: 'ENABLED',
            customCommissionRate: null,
            plan: { commissionRate: 0.10 },
            stores: [{ id: 'store-1', name: 'Tienda Central', subdomain: 'central', isMainBranch: true }],
          },
        }),
      },
      vendorOrder: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'vo-online-1',
            storeId: 'store-1',
            status: 'PAID',
            subtotal: 11900,
            shippingCost: 0,
            taxableNet: 10000,
            vatAmount: 1900,
            sellerCommissionNet: 1000,
            sellerCommissionVat: 190,
            sellerCommissionGross: 1190,
            sellerNetPayout: 10710,
            settlementStatus: 'DIRECT_SPLIT',
            mpPaymentId: 'MP-99887766',
            deliveryStatus: 'PENDING_DISPATCH',
            createdAt: new Date('2026-12-05T15:00:00Z'),
            paidAt: new Date('2026-12-05T15:05:00Z'),
            sellerRut: '77.123.456-7',
            sellerLegalName: 'Central TCG SpA',
            buyerDteType: null,
            buyerDteFolio: null,
            store: { id: 'store-1', name: 'Tienda Central', company: { rut: '77.123.456-7', legalName: 'Central TCG SpA', taxActivity: 'TCG' } },
            order: {
              id: 'ord-1',
              buyOrder: 'TT-1001',
              createdAt: new Date('2026-12-05T15:00:00Z'),
              name: 'Juan Perez',
              email: 'juan@test.cl',
              origin: 'ONLINE',
              posPaymentMethod: null,
              posVoucherRef: null,
              payment: null,
            },
            items: [{ quantity: 2 }],
          },
          {
            id: 'vo-pos-1',
            storeId: 'store-1',
            status: 'PAID',
            subtotal: 5950,
            shippingCost: 0,
            taxableNet: 5000,
            vatAmount: 950,
            sellerCommissionNet: 0,
            sellerCommissionVat: 0,
            sellerCommissionGross: 0,
            sellerNetPayout: 5950,
            settlementStatus: 'AVAILABLE',
            mpPaymentId: null,
            deliveryStatus: 'DELIVERED',
            createdAt: new Date('2026-12-06T12:00:00Z'),
            paidAt: null,
            sellerRut: '77.123.456-7',
            sellerLegalName: 'Central TCG SpA',
            buyerDteType: null,
            buyerDteFolio: null,
            store: { id: 'store-1', name: 'Tienda Central', company: { rut: '77.123.456-7', legalName: 'Central TCG SpA', taxActivity: 'TCG' } },
            order: {
              id: 'ord-2',
              buyOrder: 'POS-2001',
              createdAt: new Date('2026-12-06T12:00:00Z'),
              name: 'Cliente Mostrador',
              email: '',
              origin: 'POS_IN_STORE',
              posPaymentMethod: 'CASH',
              posVoucherRef: 'BOLETA-44',
              payment: null,
            },
            items: [{ quantity: 1 }],
          },
        ]),
      },
      storeSetting: {
        findMany: jest.fn().mockResolvedValue([
          { storeId: 'store-1', key: 'MP_ACCESS_TOKEN', value: 'enc-token' },
          { storeId: 'store-1', key: 'MP_USER_ID', value: '123456' },
        ]),
      },
    };

    const service = new WithdrawalsService(prismaMock, {} as any);
    const summary = await service.getStoreTaxSummary('user-1', { period: 'current_month' });

    expect(summary.mpConnected).toBe(true);
    expect(summary.totalGross).toBe(17850);
    expect(summary.onlineGross).toBe(11900);
    expect(summary.posGross).toBe(5950);
    expect(summary.taxableNet).toBe(15000);
    expect(summary.vatDebit).toBe(2850);
    expect(summary.platformFeeNet).toBe(1000);
    expect(summary.platformFeeVat).toBe(190);

    const expectedMpNet = Math.round(11900 * DEFAULT_MERCADOPAGO_NET_RATE);
    const expectedMpVat = Math.round(expectedMpNet * 0.19);
    const expectedMpGross = expectedMpNet + expectedMpVat;

    expect(summary.mpFeeNet).toBe(expectedMpNet);
    expect(summary.mpFeeVat).toBe(expectedMpVat);
    expect(summary.totalVatCreditEstimate).toBe(190 + expectedMpVat);
    expect(summary.netVatPayableEstimate).toBe(2850 - 190 - expectedMpVat);
    expect(summary.ppmEstimate).toBe(Math.round(15000 * 0.0025));
    expect(summary.estimatedNetReceivedInMp).toBe(11900 - 1190 - expectedMpGross);
    expect(summary.totalLiquidRevenue).toBe(summary.estimatedNetReceivedInMp + 5950);
    expect(summary.orders[0].paymentMethod).toBe('MERCADOPAGO_SPLIT');
    expect(summary.orders[0].authCode).toBe('MP-99887766');

    const csv = await service.generateStoreTaxSalesCsv('user-1', { period: 'current_month' });
    expect(csv.csvContent).toContain('IVA Credito Est. Mercado Pago F29 Cod.520 (CLP)');
    expect(csv.csvContent).toContain('MERCADOPAGO_SPLIT');
    expect(csv.csvContent).toContain('POS_MOSTRADOR');
  });
});
