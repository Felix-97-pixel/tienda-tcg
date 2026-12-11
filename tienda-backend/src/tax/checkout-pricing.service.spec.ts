import { BadRequestException } from '@nestjs/common';
import { CheckoutPricingService } from './checkout-pricing.service';

describe('CheckoutPricingService (Comisión 10% Neto Íntegro + IVA = 11.9% Bruto y Normativa SII)', () => {
  let service: CheckoutPricingService;
  let mockPrisma: any;
  let mockSellerTaxProfile: any;

  beforeEach(() => {
    mockPrisma = {
      globalSetting: {
        findUnique: jest.fn().mockResolvedValue(null), // usa valores por defecto (0.10)
      },
    };

    mockSellerTaxProfile = {
      getForStores: jest.fn().mockResolvedValue(
        new Map([
          [
            'store-1',
            {
              storeId: 'store-1',
              storeName: 'Blood Moon Games',
              sellerRut: '76.123.456-7',
              sellerLegalName: 'Blood Moon SpA',
              taxClassification: 'PRIMERA_CATEGORIA_AFECTO',
              siiActivityStarted: true,
              verificationStatus: 'ENABLED',
              customCommissionRate: null,
              planCommissionRate: 0, // Legacy SaaS plan 0% debe ignorarse (SUBSCRIPTION_DISABLED_MVP)
              commissionCalcBase: 'GROSS',
            },
          ],
        ]),
      ),
      assertSellerEnabledForSale: jest.fn((profile: any) => {
        if (profile.verificationStatus !== 'ENABLED' || !profile.siiActivityStarted) {
          throw new BadRequestException('Tienda no habilitada');
        }
      }),
    };

    service = new CheckoutPricingService(mockPrisma, mockSellerTaxProfile);
  });

  it('debe cobrar 10% neto íntegro + 19% IVA ($1.190) SOLO sobre productos ($10.000) y $0 comisión sobre el envío ($3.690), ignorando planCommissionRate legacy 0%', async () => {
    const quote = await service.buildQuote(
      [
        {
          storeId: 'store-1',
          productsGross: 10000,
          shippingGross: 3690,
        },
      ],
      'MERCADOPAGO',
    );

    const v = quote.vendors[0];
    expect(quote.productsTotal).toBe(10000);
    expect(quote.shippingTotal).toBe(3690);
    expect(quote.baseTotal).toBe(13690);

    // 10% neto íntegro SOLO sobre productsGross ($10.000), NUNCA sobre shippingGross ($3.690):
    // $1.000 netos + $190 IVA = $1.190 marketplace_fee
    expect(v.commissionRateApplied).toBe(0.1);
    expect(v.commissionCalcBase).toBe('GROSS');
    expect(v.sellerCommission.net).toBe(1000);
    expect(v.sellerCommission.vat).toBe(190);
    expect(v.sellerCommission.gross).toBe(1190);
    // La tienda recibe ($10.000 - $1.190) + $3.690 íntegros de envío = $12.500
    expect(v.sellerNetPayout).toBe(12500);

    // Al comprador final se le cobra $0 recargos sorpresa en checkout
    expect(quote.serviceFee.net).toBe(0);
    expect(quote.serviceFee.vat).toBe(0);
    expect(quote.serviceFee.gross).toBe(0);
    expect(quote.gatewayFee).toBe(0);
    expect(quote.amountToCharge).toBe(13690);
  });

  it('debe respetar customCommissionRate explícita (ej: 0%) cuando el SuperAdmin la configura', async () => {
    mockSellerTaxProfile.getForStores.mockResolvedValue(
      new Map([
        [
          'store-custom-0',
          {
            storeId: 'store-custom-0',
            storeName: 'Tienda Convenio 0%',
            sellerRut: '76.123.456-7',
            sellerLegalName: 'Convenio SpA',
            taxClassification: 'PRIMERA_CATEGORIA_AFECTO',
            siiActivityStarted: true,
            verificationStatus: 'ENABLED',
            customCommissionRate: 0,
            planCommissionRate: null,
            commissionCalcBase: 'GROSS',
          },
        ],
      ]),
    );

    const quote = await service.buildQuote([
      {
        storeId: 'store-custom-0',
        productsGross: 10000,
        shippingGross: 3690,
      },
    ]);

    expect(quote.vendors[0].sellerCommission.gross).toBe(0);
    expect(quote.vendors[0].sellerNetPayout).toBe(13690);
    expect(quote.amountToCharge).toBe(13690);
  });

  it('debe soportar cálculo explícito sobre NET cuando una empresa tiene commissionCalcBase=NET', async () => {
    mockSellerTaxProfile.getForStores.mockResolvedValue(
      new Map([
        [
          'store-10pct-net',
          {
            storeId: 'store-10pct-net',
            storeName: 'Tienda Especializada',
            sellerRut: '77.111.222-3',
            sellerLegalName: 'Comercial TCG SpA',
            taxClassification: 'PRIMERA_CATEGORIA_AFECTO',
            siiActivityStarted: true,
            verificationStatus: 'ENABLED',
            customCommissionRate: 0.1,
            planCommissionRate: 0,
            commissionCalcBase: 'NET',
          },
        ],
      ]),
    );

    const quote = await service.buildQuote([
      {
        storeId: 'store-10pct-net',
        productsGross: 119000,
        shippingGross: 0,
      },
    ]);

    const v = quote.vendors[0];
    expect(v.tax.net).toBe(100000);
    expect(v.tax.vat).toBe(19000);
    expect(v.tax.gross).toBe(119000);
    expect(v.commissionCalcBase).toBe('NET');
    expect(v.sellerCommission.net).toBe(10000);
    expect(v.sellerCommission.vat).toBe(1900);
    expect(v.sellerCommission.gross).toBe(11900);
    expect(v.sellerNetPayout).toBe(107100);
  });

  it('debe rechazar ventas si la tienda se encuentra en estado PENDING_VERIFICATION o SUSPENDED', async () => {
    mockSellerTaxProfile.getForStores.mockResolvedValue(
      new Map([
        [
          'store-unverified',
          {
            storeId: 'store-unverified',
            storeName: 'Tienda Sin Verificar',
            sellerRut: null,
            sellerLegalName: null,
            taxClassification: 'PRIMERA_CATEGORIA_AFECTO',
            siiActivityStarted: false,
            verificationStatus: 'PENDING_VERIFICATION',
            customCommissionRate: null,
            planCommissionRate: 0,
            commissionCalcBase: 'GROSS',
          },
        ],
      ]),
    );

    await expect(
      service.buildQuote([
        {
          storeId: 'store-unverified',
          productsGross: 10000,
          shippingGross: 0,
        },
      ]),
    ).rejects.toThrow(BadRequestException);
  });
});
