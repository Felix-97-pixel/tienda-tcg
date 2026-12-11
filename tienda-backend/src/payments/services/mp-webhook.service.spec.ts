import * as crypto from 'crypto';
import { ForbiddenException } from '@nestjs/common';
import { Payment } from 'mercadopago';
import { MpWebhookService } from './mp-webhook.service';

const mockPaymentGet = jest.fn();

jest.mock('mercadopago', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({})),
  Payment: jest.fn().mockImplementation(() => ({
    get: (...args: any[]) => mockPaymentGet(...args),
  })),
}));

describe('MpWebhookService (Idempotencia de Correos, Reembolsos, Firma x-signature y Anti-IDOR)', () => {
  const originalWebhookSecret = process.env.MERCADOPAGO_WEBHOOK_SECRET;

  beforeEach(() => {
    delete process.env.MERCADOPAGO_WEBHOOK_SECRET;
    (Payment as unknown as jest.Mock).mockClear();
    mockPaymentGet.mockReset();
    mockPaymentGet.mockResolvedValue({
      id: 'MP-PAY-999',
      status: 'approved',
      external_reference: 'vo-1',
      transaction_amount: 13690,
    });
  });

  afterAll(() => {
    if (originalWebhookSecret !== undefined) {
      process.env.MERCADOPAGO_WEBHOOK_SECRET = originalWebhookSecret;
    } else {
      delete process.env.MERCADOPAGO_WEBHOOK_SECRET;
    }
  });

  const buildService = (overrides?: {
    vendorOrder?: any;
    txFreshStatus?: string;
    txSiblings?: Array<{ status: string }>;
    orderForCancel?: any;
  }) => {
    const mailMock: any = {
      sendBuyerOrderConfirmationEmail: jest.fn().mockResolvedValue(undefined),
      sendStoreNewSaleEmail: jest.fn().mockResolvedValue(undefined),
    };

    const mpTokenMock: any = {
      getValidStoreAccessToken: jest.fn().mockResolvedValue({
        accessToken: 'TEST-SELLER-TOKEN',
        mpUserId: '12345',
      }),
    };

    const txMock: any = {
      vendorOrder: {
        findUnique: jest.fn().mockResolvedValue({ status: overrides?.txFreshStatus ?? 'PENDING' }),
        update: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue(overrides?.txSiblings ?? [{ status: 'PAID' }]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      stockReservation: {
        findMany: jest.fn().mockResolvedValue([]),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      inventoryItem: {
        findUnique: jest.fn().mockResolvedValue({ stock: 5, reservedStock: 1 }),
        update: jest.fn().mockResolvedValue({}),
      },
      order: {
        update: jest.fn().mockResolvedValue({}),
      },
      wishlistItem: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };

    const prismaMock: any = {
      vendorOrder: {
        findUnique: jest.fn().mockResolvedValue(
          overrides?.vendorOrder ?? {
            id: 'vo-1',
            orderId: 'ord-1',
            storeId: 'store-1',
            status: 'PENDING',
            mpPaymentId: null,
            subtotal: 10000,
            shippingCost: 3690,
            shippingCourier: 'STARKEN',
            items: [
              {
                id: 'item-1',
                productId: 'prod-real-1',
                inventoryItemId: 'inv-1',
                productName: 'Sheoldred, the Apocalypse',
                quantity: 1,
                unitPrice: 10000,
                storageLocationName: 'Carpeta Negra A',
                storageLocationCode: 'B-01',
              },
            ],
            store: {
              id: 'store-1',
              name: 'Blood Moon Games',
              owner: { email: 'owner@bloodmoon.cl' },
              company: { dteEmail: 'ventas@bloodmoon.cl' },
            },
            order: {
              id: 'ord-1',
              buyOrder: 'ORD-12345',
              userId: 'user-buyer-1',
              email: 'buyer@test.cl',
              name: 'Juan Jugador',
            },
          },
        ),
      },
      order: {
        findUnique: jest.fn().mockResolvedValue(
          overrides?.orderForCancel ?? {
            id: 'ord-1',
            userId: 'user-buyer-1',
            status: 'PENDING',
            vendorOrders: [{ id: 'vo-1', status: 'PENDING' }],
          },
        ),
      },
      $transaction: jest.fn((cb: any) => cb(txMock)),
    };

    const service = new MpWebhookService(prismaMock, mpTokenMock, mailMock);
    return { service, prismaMock, mailMock, txMock };
  };

  it('envía correos al comprador y a la tienda exactamente 1 vez al transicionar PENDING -> PAID', async () => {
    const { service, mailMock } = buildService();

    const res = await service.processPaymentNotification('vo-1', 'MP-PAY-999');
    expect(res).toEqual({ processed: true, status: 'PAID' });

    // Permitir que se resuelva la promesa asíncrona no bloqueante
    await new Promise((r) => setImmediate(r));

    expect(mailMock.sendBuyerOrderConfirmationEmail).toHaveBeenCalledTimes(1);
    expect(mailMock.sendStoreNewSaleEmail).toHaveBeenCalledTimes(1);
    expect(mailMock.sendStoreNewSaleEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        storeEmail: 'ventas@bloodmoon.cl',
        buyOrder: 'ORD-12345',
        items: [
          expect.objectContaining({
            storageLocationName: 'Carpeta Negra A',
            storageLocationCode: 'B-01',
          }),
        ],
      }),
    );
  });

  it('NO envía correos duplicados si la VendorOrder ya estaba PAID (idempotencia concurrente)', async () => {
    const { service, mailMock } = buildService({ txFreshStatus: 'PAID' });

    const res = await service.processPaymentNotification('vo-1', 'MP-PAY-999');
    expect(res).toEqual({ processed: true, status: 'PAID' });
    await new Promise((r) => setImmediate(r));

    expect(mailMock.sendBuyerOrderConfirmationEmail).not.toHaveBeenCalled();
    expect(mailMock.sendStoreNewSaleEmail).not.toHaveBeenCalled();
  });

  it('rechaza con 403 Forbidden si un tercero intenta cancelar una orden ajena sin sessionToken válido (Anti-IDOR)', async () => {
    const { service } = buildService();

    await expect(
      service.cancelPendingVendorOrders('ord-1', {
        userId: 'otro-usuario',
        role: 'USER',
        sessionToken: 'token-invalido',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('permite cancelar reservas pendientes cuando se presenta sessionToken HMAC válido (Guest Checkout)', async () => {
    const { service } = buildService({
      orderForCancel: {
        id: 'ord-guest-1',
        userId: null,
        status: 'PENDING',
        vendorOrders: [{ id: 'vo-1', status: 'PENDING' }],
      },
    });

    const validToken = service.generateSessionToken('ord-guest-1');
    const res = await service.cancelPendingVendorOrders('ord-guest-1', {
      sessionToken: validToken,
    });

    expect(res).toEqual({ cancelledCount: 1, orderStatus: 'CANCELLED' });
  });

  it('valida correctamente la firma HMAC x-signature de Mercado Pago y rechaza firmas alteradas (SPEC-008)', () => {
    const { service } = buildService();
    process.env.MERCADOPAGO_WEBHOOK_SECRET = 'super-secret-mp-key';

    const ts = '1733930000';
    const requestId = 'req-uuid-123';
    const dataId = '987654321';
    const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
    const validHash = crypto
      .createHmac('sha256', 'super-secret-mp-key')
      .update(manifest)
      .digest('hex');

    expect(
      service.verifyWebhookSignature({
        xSignature: `ts=${ts},v1=${validHash}`,
        xRequestId: requestId,
        dataId,
      }),
    ).toBe(true);

    expect(
      service.verifyWebhookSignature({
        xSignature: `ts=${ts},v1=deadbeef`,
        xRequestId: requestId,
        dataId,
      }),
    ).toBe(false);

    expect(
      service.verifyWebhookSignature({
        xSignature: undefined,
        xRequestId: requestId,
        dataId,
      }),
    ).toBe(false);
  });

  it('transiciona PAID -> REFUNDED ante reembolso MP sin tocar el stock físico (Opción A, SPEC-008)', async () => {
    mockPaymentGet.mockResolvedValueOnce({
      id: 'MP-PAY-999',
      status: 'refunded',
      external_reference: 'vo-1',
      transaction_amount: 13690,
    });

    const { service, txMock } = buildService({
      vendorOrder: {
        id: 'vo-1',
        orderId: 'ord-1',
        storeId: 'store-1',
        status: 'PAID',
        mpPaymentId: 'MP-PAY-999',
        subtotal: 10000,
        shippingCost: 3690,
        shippingCourier: 'STARKEN',
        items: [{ id: 'item-1', productId: 'p1', inventoryItemId: 'inv-1', quantity: 1 }],
        store: { id: 'store-1', name: 'Blood Moon Games', owner: { email: 'o@b.cl' }, company: { dteEmail: 'v@b.cl' } },
        order: { id: 'ord-1', buyOrder: 'ORD-12345', userId: 'u1', email: 'b@t.cl', name: 'Juan' },
      },
      txFreshStatus: 'PAID',
      txSiblings: [{ status: 'REFUNDED' }],
    });

    const res = await service.processPaymentNotification('vo-1', 'MP-PAY-999');

    expect(res).toEqual({
      processed: true,
      idempotent: false,
      status: 'REFUNDED',
      settlementStatus: 'REFUNDED',
    });
    expect(txMock.vendorOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'vo-1' },
        data: expect.objectContaining({
          status: 'REFUNDED',
          settlementStatus: 'REFUNDED',
          mpPaymentStatus: 'refunded',
        }),
      }),
    );
    expect(txMock.order.update).toHaveBeenCalledWith({
      where: { id: 'ord-1' },
      data: { status: 'REFUNDED' },
    });
    // Opción A: jamás restaurar stock automáticamente
    expect(txMock.inventoryItem.update).not.toHaveBeenCalled();
  });

  it('marca DISPUTED y mantiene orden maestra en PARTIALLY_PAID ante contracargo de una sola tienda (SPEC-008)', async () => {
    mockPaymentGet.mockResolvedValueOnce({
      id: 'MP-PAY-999',
      status: 'charged_back',
      external_reference: 'vo-1',
      transaction_amount: 13690,
    });

    const { service, txMock } = buildService({
      vendorOrder: {
        id: 'vo-1',
        orderId: 'ord-1',
        storeId: 'store-1',
        status: 'PAID',
        mpPaymentId: 'MP-PAY-999',
        subtotal: 10000,
        shippingCost: 3690,
        shippingCourier: 'STARKEN',
        items: [],
        store: { id: 'store-1', name: 'Blood Moon Games', owner: { email: 'o@b.cl' }, company: { dteEmail: 'v@b.cl' } },
        order: { id: 'ord-1', buyOrder: 'ORD-12345', userId: 'u1', email: 'b@t.cl', name: 'Juan' },
      },
      txFreshStatus: 'PAID',
      txSiblings: [{ status: 'REFUNDED' }, { status: 'PAID' }],
    });

    const res = await service.processPaymentNotification('vo-1', 'MP-PAY-999');

    expect(res).toEqual({
      processed: true,
      idempotent: false,
      status: 'REFUNDED',
      settlementStatus: 'DISPUTED',
    });
    expect(txMock.order.update).toHaveBeenCalledWith({
      where: { id: 'ord-1' },
      data: { status: 'PARTIALLY_PAID' },
    });
    expect(txMock.inventoryItem.update).not.toHaveBeenCalled();
  });

  it('es idempotente si la VendorOrder ya está en estado terminal REFUNDED', async () => {
    const { service, prismaMock } = buildService({
      vendorOrder: {
        id: 'vo-1',
        orderId: 'ord-1',
        storeId: 'store-1',
        status: 'REFUNDED',
        mpPaymentId: 'MP-PAY-999',
        items: [],
        store: { id: 'store-1', name: 'Blood Moon Games' },
        order: { id: 'ord-1', buyOrder: 'ORD-12345' },
      },
    });

    const res = await service.processPaymentNotification('vo-1', 'MP-PAY-999');
    expect(res).toEqual({ processed: true, idempotent: true, status: 'REFUNDED' });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(Payment).not.toHaveBeenCalled();
  });
});
