import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import MercadoPagoConfig, { Payment } from 'mercadopago';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../../mail/mail.service';
import { MpTokenService } from './mp-token.service';

@Injectable()
export class MpWebhookService {
  private readonly logger = new Logger(MpWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mpTokenService: MpTokenService,
    private readonly mailService: MailService,
  ) {}

  /**
   * Genera un token HMAC-SHA256 efímero por orderId para proteger acciones de sesión
   * (ej. cancelar reservas pendientes en Guest Checkout) contra IDOR sin requerir columnas extra.
   */
  generateSessionToken(orderId: string): string {
    const secret = process.env.JWT_SECRET || 'taptrade_fallback_split_secret';
    return crypto
      .createHmac('sha256', secret)
      .update(`split-session:${orderId}`)
      .digest('hex');
  }

  verifySessionToken(orderId: string, token?: string | null): boolean {
    if (!token || typeof token !== 'string') return false;
    const expected = this.generateSessionToken(orderId);
    const a = Buffer.from(token);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  /**
   * Procesa una notificación de pago de Mercado Pago (Webhook IPN o retorno verificado).
   * INV-3: Verifica server-side consultando la API oficial de Mercado Pago con el token de la tienda.
   * INV-4: 100% idempotente (si la VendorOrder ya está PAID, responde OK sin efectos secundarios ni correos duplicados).
   */
  async processPaymentNotification(vendorOrderId: string, mpPaymentId: string) {
    if (!vendorOrderId || !mpPaymentId) {
      return { processed: false, reason: 'missing_params' };
    }

    const vendorOrder = await this.prisma.vendorOrder.findUnique({
      where: { id: vendorOrderId },
      include: {
        items: true,
        store: {
          select: {
            id: true,
            name: true,
            owner: { select: { email: true } },
            company: { select: { dteEmail: true } },
          },
        },
        order: {
          select: {
            id: true,
            buyOrder: true,
            userId: true,
            email: true,
            name: true,
          },
        },
      },
    });

    if (!vendorOrder) {
      this.logger.warn(`Webhook MP ignorado: VendorOrder ${vendorOrderId} no encontrada.`);
      return { processed: false, reason: 'vendor_order_not_found' };
    }

    // Idempotencia rápida
    if (vendorOrder.status === 'PAID' && vendorOrder.mpPaymentId === String(mpPaymentId)) {
      return { processed: true, idempotent: true, status: 'PAID' };
    }

    // Consultar estado real del pago en Mercado Pago usando el access_token de la tienda vendedora
    const { accessToken } = await this.mpTokenService.getValidStoreAccessToken(vendorOrder.storeId);
    const mpClient = new MercadoPagoConfig({ accessToken, options: { timeout: 10000 } });
    const mpPayment = await new Payment(mpClient).get({ id: mpPaymentId });

    if (mpPayment.external_reference && mpPayment.external_reference !== vendorOrder.id) {
      this.logger.error(
        `Alerta seguridad Webhook MP: external_reference=${mpPayment.external_reference} != ${vendorOrder.id}`,
      );
      return { processed: false, reason: 'external_reference_mismatch' };
    }

    const expectedAmount = Math.round(Number(vendorOrder.subtotal) + Number(vendorOrder.shippingCost));
    const paidAmount = Math.round(Number(mpPayment.transaction_amount || 0));

    if (mpPayment.status === 'approved' && paidAmount < expectedAmount) {
      this.logger.error(
        `Monto pagado (${paidAmount}) menor al esperado (${expectedAmount}) en VendorOrder=${vendorOrder.id}`,
      );
      return { processed: false, reason: 'amount_mismatch' };
    }

    if (mpPayment.status !== 'approved') {
      await this.prisma.vendorOrder.update({
        where: { id: vendorOrder.id },
        data: {
          mpPaymentStatus: mpPayment.status || 'pending',
        },
      });
      return { processed: true, status: mpPayment.status || 'pending' };
    }

    // Confirmación atómica e idempotente dentro de transacción PostgreSQL
    let transitionedToPaid = false;

    await this.prisma.$transaction(async (tx) => {
      const freshVo = await tx.vendorOrder.findUnique({
        where: { id: vendorOrder.id },
        select: { status: true },
      });
      if (freshVo?.status === 'PAID') return;

      transitionedToPaid = true;

      // 1. Marcar VendorOrder como PAID (DIRECT_SPLIT — 0% custodia en banco TapTrade)
      await tx.vendorOrder.update({
        where: { id: vendorOrder.id },
        data: {
          status: 'PAID',
          settlementStatus: 'DIRECT_SPLIT',
          mpPaymentId: String(mpPayment.id),
          mpPaymentStatus: 'approved',
          paidAt: new Date(),
          deliveryStatus:
            vendorOrder.shippingCourier === 'RETIRO_TIENDA'
              ? 'PENDING_PICKUP'
              : 'PENDING_DISPATCH',
        },
      });

      // 2. Descontar stock físico y liberar reservedStock de esta VendorOrder
      const reservations = await tx.stockReservation.findMany({
        where: {
          OR: [
            { vendorOrderId: vendorOrder.id },
            { orderId: vendorOrder.orderId, vendorOrderId: null },
          ],
        },
      });

      for (const item of vendorOrder.items) {
        if (!item.inventoryItemId) continue;
        const matchedRes = reservations.find((r) => r.inventoryItemId === item.inventoryItemId);
        const inv = await tx.inventoryItem.findUnique({
          where: { id: item.inventoryItemId },
          select: { stock: true, reservedStock: true },
        });
        if (!inv) continue;

        const nextStock = Math.max(0, inv.stock - item.quantity);
        const nextReserved = matchedRes
          ? Math.max(0, inv.reservedStock - matchedRes.quantity)
          : inv.reservedStock;

        await tx.inventoryItem.update({
          where: { id: item.inventoryItemId },
          data: {
            stock: nextStock,
            reservedStock: nextReserved,
          },
        });
      }

      if (reservations.length > 0) {
        await tx.stockReservation.deleteMany({
          where: { id: { in: reservations.map((r) => r.id) } },
        });
      }

      // 3. Recalcular Order.status maestro (INV-6)
      const siblings = await tx.vendorOrder.findMany({
        where: { orderId: vendorOrder.orderId },
        select: { status: true },
      });

      const allPaid = siblings.every((s) => s.status === 'PAID');
      const somePaid = siblings.some((s) => s.status === 'PAID');
      const nextOrderStatus = allPaid ? 'PAID' : somePaid ? 'PARTIALLY_PAID' : 'PENDING';

      await tx.order.update({
        where: { id: vendorOrder.orderId },
        data: { status: nextOrderStatus },
      });

      // 4. Auto-limpieza de Wishlist del comprador autenticado (usa Product.id real)
      if (vendorOrder.order.userId) {
        const productIds = vendorOrder.items.map((i) => i.productId).filter(Boolean);
        if (productIds.length > 0) {
          await tx.wishlistItem.deleteMany({
            where: {
              userId: vendorOrder.order.userId,
              productId: { in: productIds },
            },
          });
        }
      }
    });

    // 5. Correos automáticos idempotentes y NO bloqueantes (solo si transicionó PENDING -> PAID)
    if (transitionedToPaid) {
      const subtotalNum = Math.round(Number(vendorOrder.subtotal || 0));
      const shippingNum = Math.round(Number(vendorOrder.shippingCost || 0));
      const totalGross = subtotalNum + shippingNum;
      const storeEmail = vendorOrder.store?.company?.dteEmail || vendorOrder.store?.owner?.email || '';
      const storeName = vendorOrder.store?.name || 'Tienda TapTrade';

      const mailItems = vendorOrder.items.map((it) => ({
        productName: it.productName,
        quantity: it.quantity,
        unitPrice: Math.round(Number(it.unitPrice || 0)),
        storageLocationName: it.storageLocationName,
        storageLocationCode: it.storageLocationCode,
      }));

      void Promise.allSettled([
        vendorOrder.order.email
          ? this.mailService.sendBuyerOrderConfirmationEmail({
              buyerEmail: vendorOrder.order.email,
              buyerName: vendorOrder.order.name,
              buyOrder: vendorOrder.order.buyOrder,
              storeName,
              shippingCourier: vendorOrder.shippingCourier,
              shippingCost: shippingNum,
              subtotal: subtotalNum,
              totalPaid: totalGross,
              items: mailItems,
            })
          : Promise.resolve(),
        storeEmail
          ? this.mailService.sendStoreNewSaleEmail({
              storeEmail,
              storeName,
              buyOrder: vendorOrder.order.buyOrder,
              buyerName: vendorOrder.order.name,
              shippingCourier: vendorOrder.shippingCourier,
              shippingCost: shippingNum,
              subtotal: subtotalNum,
              totalGross,
              items: mailItems,
            })
          : Promise.resolve(),
      ]).catch((err) => {
        this.logger.error(`Error no bloqueante enviando correos de orden ${vendorOrder.id}: ${err?.message}`);
      });
    }

    this.logger.log(
      `Pago MP Split confirmado: VendorOrder=${vendorOrder.id}, mpPaymentId=${mpPayment.id}, monto=$${paidAmount} CLP`,
    );
    return { processed: true, status: 'PAID' };
  }

  /**
   * Retorna el estado en vivo de una sesión de Split Checkout Multi-Tienda
   * (countdown de 15 minutos, estado de cada tienda y links de Mercado Pago).
   */
  async getCheckoutSession(
    orderId: string,
    requesterUserId?: string,
    requesterRole?: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        vendorOrders: {
          orderBy: { createdAt: 'asc' },
          include: {
            store: { select: { id: true, name: true, subdomain: true } },
            items: {
              select: {
                id: true,
                productName: true,
                quantity: true,
                unitPrice: true,
              },
            },
            reservations: {
              select: { expiresAt: true },
              orderBy: { expiresAt: 'asc' },
              take: 1,
            },
          },
        },
        reservations: {
          select: { expiresAt: true },
          orderBy: { expiresAt: 'asc' },
          take: 1,
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Sesión de checkout no encontrada.');
    }

    const earliestReservation = order.reservations[0]?.expiresAt ?? null;
    const isAuthorizedOwner =
      (Boolean(requesterUserId) && order.userId === requesterUserId) ||
      requesterRole === 'SUPERADMIN';

    return {
      orderId: order.id,
      buyOrder: order.buyOrder,
      status: order.status,
      totalAmount: Math.round(Number(order.totalAmount || 0)),
      productsTotal: Math.round(Number(order.productsTotal || 0)),
      shippingTotal: Math.round(Number(order.shippingTotal || 0)),
      expiresAt: earliestReservation ? earliestReservation.toISOString() : null,
      ...(isAuthorizedOwner ? { sessionToken: this.generateSessionToken(order.id) } : {}),
      vendorPayments: order.vendorOrders.map((vo) => ({
        vendorOrderId: vo.id,
        storeId: vo.storeId,
        storeName: vo.store.name,
        storeSubdomain: vo.store.subdomain,
        subtotal: Math.round(Number(vo.subtotal || 0)),
        shippingCost: Math.round(Number(vo.shippingCost || 0)),
        totalGross: Math.round(Number(vo.subtotal || 0) + Number(vo.shippingCost || 0)),
        shippingCourier: vo.shippingCourier,
        status: vo.status,
        settlementStatus: vo.settlementStatus,
        mpPaymentStatus: vo.mpPaymentStatus,
        initPoint: vo.status === 'PENDING' ? vo.mpInitPoint : null,
        paidAt: vo.paidAt ? vo.paidAt.toISOString() : null,
        expiresAt: vo.reservations[0]?.expiresAt
          ? vo.reservations[0].expiresAt.toISOString()
          : earliestReservation
          ? earliestReservation.toISOString()
          : null,
        itemsCount: vo.items.reduce((sum, i) => sum + i.quantity, 0),
        items: vo.items.map((i) => ({
          id: i.id,
          productName: i.productName,
          quantity: i.quantity,
          unitPrice: Math.round(Number(i.unitPrice || 0)),
        })),
      })),
    };
  }

  /**
   * Permite cancelar manualmente las sub-órdenes PENDING de una sesión y liberar
   * el stock reservado de inmediato (sin esperar los 15 minutos del cron).
   * INV-3 (Anti-IDOR): exige dueño autenticado, SUPERADMIN o sessionToken HMAC válido.
   */
  async cancelPendingVendorOrders(
    orderId: string,
    requester: { userId?: string; role?: string; sessionToken?: string } = {},
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { vendorOrders: { select: { id: true, status: true } } },
    });

    if (!order) {
      throw new NotFoundException('Orden no encontrada.');
    }

    const isSuperAdmin = requester.role === 'SUPERADMIN';
    const isOwner = Boolean(requester.userId && order.userId && order.userId === requester.userId);
    const hasValidToken = this.verifySessionToken(order.id, requester.sessionToken);

    if (!isSuperAdmin && !isOwner && !hasValidToken) {
      throw new ForbiddenException('No tienes autorización para cancelar esta sesión de pago.');
    }

    const pendingIds = order.vendorOrders
      .filter((vo) => vo.status === 'PENDING')
      .map((vo) => vo.id);

    if (pendingIds.length === 0) {
      return { cancelledCount: 0, orderStatus: order.status };
    }

    await this.prisma.$transaction(async (tx) => {
      const reservations = await tx.stockReservation.findMany({
        where: {
          orderId,
          OR: [{ vendorOrderId: { in: pendingIds } }, { vendorOrderId: null }],
        },
      });

      for (const res of reservations) {
        const inv = await tx.inventoryItem.findUnique({
          where: { id: res.inventoryItemId },
          select: { reservedStock: true },
        });
        if (inv) {
          await tx.inventoryItem.update({
            where: { id: res.inventoryItemId },
            data: { reservedStock: Math.max(0, inv.reservedStock - res.quantity) },
          });
        }
      }

      if (reservations.length > 0) {
        await tx.stockReservation.deleteMany({
          where: { id: { in: reservations.map((r) => r.id) } },
        });
      }

      await tx.vendorOrder.updateMany({
        where: { id: { in: pendingIds }, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });

      const remaining = await tx.vendorOrder.findMany({
        where: { orderId },
        select: { status: true },
      });
      const somePaid = remaining.some((v) => v.status === 'PAID');
      await tx.order.update({
        where: { id: orderId },
        data: { status: somePaid ? 'PARTIALLY_PAID' : 'CANCELLED' },
      });
    });

    return {
      cancelledCount: pendingIds.length,
      orderStatus: order.vendorOrders.some((v) => v.status === 'PAID')
        ? 'PARTIALLY_PAID'
        : 'CANCELLED',
    };
  }
}
