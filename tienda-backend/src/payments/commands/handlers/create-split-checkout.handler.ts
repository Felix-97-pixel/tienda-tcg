import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import MercadoPagoConfig, { Preference } from 'mercadopago';
import { PrismaService } from '../../../prisma/prisma.service';
import { ShippingService } from '../../../shipping/shipping.service';
import { PricingService } from '../../../tax/pricing.service';
import { CheckoutPricingService } from '../../../tax/checkout-pricing.service';
import { STOCK_RESERVATION_TTL_MS } from '../../../tax/platform-fees.constants';
import { MpTokenService } from '../../services/mp-token.service';
import { MpWebhookService } from '../../services/mp-webhook.service';
import { CreateSplitCheckoutCommand } from '../impl/create-split-checkout.command';

/**
 * Handler SPEC-001: Split Checkout Nativo de Mercado Pago + Reserva Atómica de Stock (15 min).
 *
 * Invariantes garantizadas:
 * - INV-1: Cada preferencia de pago se crea con el MP_ACCESS_TOKEN de la tienda vendedora
 *          y envía `marketplace_fee = sellerCommissionGross` (constante única 10% + IVA) directo a TapTrade.
 *          Cero fondos de terceros ingresan a la cuenta bancaria de TapTrade.
 * - INV-2: Verificación de stock y bloqueo `reservedStock` atómicos vía `SELECT ... FOR UPDATE` en PostgreSQL.
 * - Rollback automático: Si falla la creación de cualquier preferencia en Mercado Pago, se liberan todas las reservas.
 */
@CommandHandler(CreateSplitCheckoutCommand)
export class CreateSplitCheckoutHandler implements ICommandHandler<CreateSplitCheckoutCommand> {
  private readonly logger = new Logger(CreateSplitCheckoutHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mpTokenService: MpTokenService,
    private readonly mpWebhookService: MpWebhookService,
    private readonly shippingService: ShippingService,
    private readonly pricingService: PricingService,
    private readonly checkoutPricing: CheckoutPricingService,
  ) {}

  async execute(command: CreateSplitCheckoutCommand) {
    const { dto, userId, frontendUrl, backendUrl } = command;

    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('El carrito está vacío.');
    }

    if (!dto.storeShippingProviders || Object.keys(dto.storeShippingProviders).length === 0) {
      throw new BadRequestException('El proveedor de envío es obligatorio para cada tienda.');
    }

    // 1. Resolver datos reales de inventario, productId real y precios BRUTOS en servidor (Zero Trust)
    const itemsWithRealData = await Promise.all(
      dto.items.map(async (item) => {
        let storeId = 'admin-store';
        let realProductId = item.productId;
        let realUnitPrice = 0;
        let productName = item.productName;
        let categoryId: string | null = null;
        let gameId: string | null = null;
        let categoryCommissionRate: number | null = null;
        let storageLocationName: string | null = null;
        let storageLocationCode: string | null = null;

        if (item.inventoryItemId) {
          const inv = await this.prisma.inventoryItem.findUnique({
            where: { id: item.inventoryItemId },
            select: {
              productId: true,
              storeId: true,
              stock: true,
              reservedStock: true,
              price: true,
              storageLocation: {
                select: { name: true, code: true },
              },
              product: {
                select: {
                  id: true,
                  name: true,
                  categoryId: true,
                  category: { select: { commissionRate: true } },
                  cardDetail: { select: { gameId: true } },
                },
              },
            },
          });

          if (!inv) {
            throw new BadRequestException('Un producto del carrito ya no existe en el catálogo.');
          }
          if (inv.storeId) storeId = inv.storeId;
          // INV-2: Sobrescribir siempre con el Product.id real de PostgreSQL (nunca inventoryItemId)
          realProductId = inv.productId || inv.product.id;
          productName = inv.product.name;
          categoryId = inv.product.categoryId ?? null;
          gameId = inv.product.cardDetail?.gameId ?? null;
          storageLocationName = inv.storageLocation?.name ?? null;
          storageLocationCode = inv.storageLocation?.code ?? null;
          if (inv.product.category?.commissionRate !== null && inv.product.category?.commissionRate !== undefined) {
            categoryCommissionRate = Number(inv.product.category.commissionRate);
          }

          realUnitPrice = await this.pricingService.resolveUnitGrossCLP({
            price: inv.price,
            storeId: storeId !== 'admin-store' ? storeId : null,
            gameId,
          });
        } else {
          realUnitPrice = Math.round(Number(item.unitPrice));
        }

        return {
          ...item,
          productId: realProductId,
          storeId,
          categoryId,
          gameId,
          realUnitPrice,
          appliedCouponCode: null as string | null,
          productName,
          categoryCommissionRate,
          storageLocationName,
          storageLocationCode,
        };
      }),
    );

    // 1.5. Validación Zero-Trust de cupones vigentes en PostgreSQL (INV-1)
    const normalizedCouponCodes = Array.isArray(dto.couponCodes)
      ? [...new Set(dto.couponCodes.map((c) => String(c || '').trim().toUpperCase()).filter(Boolean))]
      : [];

    const appliedCouponCodesSet = new Set<string>();
    if (normalizedCouponCodes.length > 0) {
      const now = new Date();
      const cartStoreIds = [...new Set(itemsWithRealData.map((i) => i.storeId))];
      const validCoupons = await this.prisma.coupon.findMany({
        where: {
          storeId: { in: cartStoreIds },
          isActive: true,
          validFrom: { lte: now },
          validUntil: { gte: now },
          OR: normalizedCouponCodes.map((code) => ({
            code: { equals: code, mode: 'insensitive' as const },
          })),
        },
        include: {
          categories: { select: { id: true } },
          games: { select: { id: true } },
        },
      });

      for (const item of itemsWithRealData) {
        const storeCoupons = validCoupons.filter((c) => c.storeId === item.storeId);
        let bestDiscount = 0;
        let bestCode: string | null = null;

        for (const coupon of storeCoupons) {
          let applies = false;
          if (coupon.scope === 'STORE_WIDE') {
            applies = true;
          } else if (coupon.scope === 'CATEGORY_SPECIFIC' && item.categoryId) {
            applies = coupon.categories.some((c) => c.id === item.categoryId);
          } else if (coupon.scope === 'GAME_SPECIFIC' && item.gameId) {
            applies = coupon.games.some((g) => g.id === item.gameId);
          }

          if (applies && Number(coupon.discountPercent) > bestDiscount) {
            bestDiscount = Number(coupon.discountPercent);
            bestCode = coupon.code;
          }
        }

        if (bestDiscount > 0 && bestCode) {
          const clampedDiscount = Math.min(99, Math.max(0, bestDiscount));
          item.realUnitPrice = Math.max(1, Math.round(item.realUnitPrice * (1 - clampedDiscount / 100)));
          item.appliedCouponCode = bestCode;
          appliedCouponCodesSet.add(bestCode);
        }
      }
    }

    // 2. Agrupar por tienda
    const vendorGroups = itemsWithRealData.reduce((acc, item) => {
      if (!acc[item.storeId]) acc[item.storeId] = [];
      acc[item.storeId].push(item);
      return acc;
    }, {} as Record<string, typeof itemsWithRealData>);

    const storeIds = Object.keys(vendorGroups);

    // 3. Pre-validar que TODAS las tiendas existan y tengan Mercado Pago vinculado (INV-1)
    const storeMap = new Map<string, { id: string; name: string; pickupEnabled: boolean }>();
    const storeTokens = new Map<string, { accessToken: string; mpUserId: string }>();

    for (const storeId of storeIds) {
      const store = await this.prisma.store.findUnique({
        where: { id: storeId },
        select: { id: true, name: true, pickupEnabled: true },
      });
      if (!store) {
        throw new NotFoundException(`Tienda ${storeId} no encontrada.`);
      }
      storeMap.set(storeId, store);

      const creds = await this.mpTokenService.getValidStoreAccessToken(storeId, store.name);
      storeTokens.set(storeId, creds);
    }

    // 4. Cotización dinámica de envíos y cálculo tributario oficial
    const defaultCurrency = await this.prisma.currency.findFirst({ where: { isDefault: true } });
    const currencyCode = dto.currency || defaultCurrency?.code || 'CLP';
    const exchangeRate = Number(dto.exchangeRate || defaultCurrency?.exchangeRate || 1);

    let dynamicQuotes: Record<string, any> = {};
    if (dto.cityCode || dto.city) {
      try {
        const quotesResult = await this.shippingService.quoteCartShipping({
          destinationCommune: dto.cityCode || dto.city,
          destinationRegion: dto.regionCode,
          cartItems: itemsWithRealData.map((item) => ({
            productId: item.productId,
            storeId: item.storeId,
            quantity: item.quantity,
            productName: item.productName,
          })),
        });
        dynamicQuotes = quotesResult.stores || {};
      } catch (err: any) {
        this.logger.warn(`No se pudo obtener cotización dinámica en backend: ${err.message}`);
      }
    }

    const vendorOrdersData: any[] = [];
    const quoteGroupInputs: Array<{
      storeId: string;
      productsGross: number;
      shippingGross: number;
      categoryCommissionRate?: number | null;
    }> = [];

    for (const [storeId, items] of Object.entries(vendorGroups)) {
      const store = storeMap.get(storeId)!;
      const shippingProviderId = dto.storeShippingProviders[storeId];
      if (!shippingProviderId) {
        throw new BadRequestException(`No se ha seleccionado método de envío para la tienda ${store.name}.`);
      }

      let storeShippingCost = 0;
      let finalShippingProviderId: string | null = null;
      let shippingCourierName: string | null = null;
      let deliveryStatus = 'PENDING_DISPATCH';

      const isPickup =
        shippingProviderId === 'RETIRO_TIENDA' ||
        shippingProviderId.startsWith('pickup_') ||
        shippingProviderId === 'pickup';

      if (isPickup) {
        if (!store.pickupEnabled) {
          throw new BadRequestException(`La tienda ${store.name} no tiene habilitada la opción de retiro en tienda.`);
        }
        storeShippingCost = 0;
        finalShippingProviderId = null;
        shippingCourierName = 'RETIRO_TIENDA';
        deliveryStatus = 'PENDING_PICKUP';
      } else {
        const provider = await this.prisma.shippingProvider.findUnique({
          where: { id: shippingProviderId },
        });
        if (!provider) {
          throw new BadRequestException(`El proveedor de envío seleccionado para la tienda ${store.name} no es válido.`);
        }
        finalShippingProviderId = provider.id;
        shippingCourierName = provider.name;

        const storeQuote = dynamicQuotes[storeId];
        const matchedOption = storeQuote?.options?.find(
          (opt: any) => opt.id === shippingProviderId || opt.provider === provider.name,
        );
        storeShippingCost =
          matchedOption && typeof matchedOption.price === 'number'
            ? Math.round(matchedOption.price)
            : Number(provider.price);
      }

      const vendorProductsGross = items.reduce((sum, i) => sum + i.realUnitPrice * i.quantity, 0);
      const explicitCategoryRate = items.find((i) => i.categoryCommissionRate !== null)?.categoryCommissionRate ?? null;

      quoteGroupInputs.push({
        storeId,
        productsGross: vendorProductsGross,
        shippingGross: storeShippingCost,
        categoryCommissionRate: explicitCategoryRate,
      });

      vendorOrdersData.push({
        storeId,
        shippingProviderId: finalShippingProviderId,
        shippingCourier: shippingCourierName,
        deliveryStatus,
        shippingCost: storeShippingCost,
        subtotal: vendorProductsGross,
        status: 'PENDING',
        items: {
          create: items.map((item) => ({
            productId: item.productId,
            inventoryItemId: item.inventoryItemId,
            productName: item.productName,
            quantity: item.quantity,
            unitPrice: item.realUnitPrice,
            storageLocationName: item.storageLocationName ?? null,
            storageLocationCode: item.storageLocationCode ?? null,
          })),
        },
      });
    }

    const quote = await this.checkoutPricing.buildQuote(quoteGroupInputs, 'MERCADOPAGO');
    const buyOrder = `ORD-${Date.now()}`.slice(0, 26);
    const expiresAt = new Date(Date.now() + STOCK_RESERVATION_TTL_MS);

    const commissionPctLabel = Math.round((quote.vendors[0]?.commissionRateApplied ?? 0.10) * 100);
    const couponsNote =
      appliedCouponCodesSet.size > 0
        ? ` | Cupones: ${[...appliedCouponCodesSet].join(', ')}`
        : '';
    const feeDetails = `Mercado Pago Split | Comisión TapTrade (${commissionPctLabel}% + IVA): $${quote.sellerCommissionTotal.gross.toLocaleString('es-CL')}${couponsNote}`;
    const orderNotes = dto.notes ? `${dto.notes} | ${feeDetails}` : feeDetails;

    // 5. Transacción Atómica PostgreSQL con bloqueo pesimista SELECT ... FOR UPDATE (INV-2)
    const order = await this.prisma.$transaction(async (tx) => {
      const inventoryIds = itemsWithRealData
        .map((i) => i.inventoryItemId)
        .filter((id): id is string => Boolean(id))
        .sort(); // Orden ascendente determinista para evitar deadlocks

      if (inventoryIds.length > 0) {
        const lockedRows = await tx.$queryRaw<
          Array<{ id: string; stock: number; reservedStock: number }>
        >`
          SELECT id, stock, "reservedStock"
          FROM "InventoryItem"
          WHERE id = ANY(${inventoryIds}::text[])
          FOR UPDATE
        `;

        const lockedMap = new Map(lockedRows.map((r) => [r.id, r]));

        // Sumar cantidades si el carrito incluye el mismo inventoryItemId más de una vez
        const qtyByInvId = new Map<string, { qty: number; name: string }>();
        for (const item of itemsWithRealData) {
          if (!item.inventoryItemId) continue;
          const prev = qtyByInvId.get(item.inventoryItemId);
          qtyByInvId.set(item.inventoryItemId, {
            qty: (prev?.qty || 0) + item.quantity,
            name: item.productName,
          });
        }

        for (const [invId, info] of qtyByInvId.entries()) {
          const row = lockedMap.get(invId);
          const available = row ? row.stock - row.reservedStock : 0;
          if (!row || available < info.qty) {
            throw new BadRequestException(
              `Stock insuficiente para "${info.name}". Otro jugador acaba de reservar las últimas copias disponibles.`,
            );
          }
        }
      }

      // Crear Orden Maestra + Sub-Órdenes marcadas como DIRECT_SPLIT (0% custodia bancaria TapTrade)
      const createdOrder = await tx.order.create({
        data: {
          buyOrder,
          userId,
          email: dto.email,
          name: dto.name,
          phone: dto.phone,
          address: dto.address,
          city: dto.city,
          cityCode: dto.cityCode,
          regionCode: dto.regionCode,
          notes: orderNotes,
          totalAmount: quote.amountToCharge,
          productsTotal: quote.productsTotal,
          shippingTotal: quote.shippingTotal,
          serviceFeeGross: quote.serviceFee.gross,
          serviceFeeNet: quote.serviceFee.net,
          serviceFeeVat: quote.serviceFee.vat,
          sellerCommissionNet: quote.sellerCommissionTotal.net,
          sellerCommissionVat: quote.sellerCommissionTotal.vat,
          sellerCommissionGross: quote.sellerCommissionTotal.gross,
          transbankFeeEstimate: quote.transbankFeeEstimate,
          vatRateSnapshot: quote.vatRate,
          currencyCode,
          exchangeRate,
          status: 'PENDING',
          vendorOrders: {
            create: vendorOrdersData.map((v) => {
              const vQuote = quote.vendors.find((vq) => vq.storeId === v.storeId);
              const fallbackGross = Number(v.subtotal || 0) + Number(v.shippingCost || 0);
              return {
                ...v,
                vatRate: quote.vatRate,
                taxableNet: vQuote?.tax.net ?? 0,
                vatAmount: vQuote?.tax.vat ?? 0,
                commissionRateApplied: vQuote?.commissionRateApplied ?? 0,
                commissionCalcBase: vQuote?.commissionCalcBase ?? 'GROSS',
                sellerCommissionNet: vQuote?.sellerCommission.net ?? 0,
                sellerCommissionVat: vQuote?.sellerCommission.vat ?? 0,
                sellerCommissionGross: vQuote?.sellerCommission.gross ?? 0,
                sellerNetPayout: vQuote?.sellerNetPayout ?? fallbackGross,
                settlementStatus: 'DIRECT_SPLIT',
                sellerRut: vQuote?.sellerRut ?? null,
                sellerLegalName: vQuote?.sellerLegalName ?? null,
              };
            }),
          },
        },
        include: {
          vendorOrders: {
            include: {
              items: true,
              store: { select: { id: true, name: true, subdomain: true } },
            },
          },
        },
      });

      // Crear StockReservations granulares por vendorOrderId e incrementar reservedStock
      for (const vo of createdOrder.vendorOrders) {
        for (const item of vo.items) {
          if (!item.inventoryItemId) continue;
          await tx.stockReservation.create({
            data: {
              inventoryItemId: item.inventoryItemId,
              orderId: createdOrder.id,
              vendorOrderId: vo.id,
              quantity: item.quantity,
              expiresAt,
            },
          });
          await tx.inventoryItem.update({
            where: { id: item.inventoryItemId },
            data: { reservedStock: { increment: item.quantity } },
          });
        }
      }

      return createdOrder;
    });

    // 6. Crear 1 Preferencia Mercado Pago Split por cada VendorOrder usando el TOKEN DE LA TIENDA
    const isMultiStore = order.vendorOrders.length > 1;
    const cleanFrontend = frontendUrl.replace(/\/$/, '');
    const cleanBackend = backendUrl.replace(/\/$/, '');
    const vendorPayments: Array<{
      vendorOrderId: string;
      storeId: string;
      storeName: string;
      subtotal: number;
      shippingCost: number;
      totalGross: number;
      status: string;
      initPoint: string;
      itemsCount: number;
    }> = [];

    try {
      for (const vo of order.vendorOrders) {
        const { accessToken } = storeTokens.get(vo.storeId)!;
        const sellerMpClient = new MercadoPagoConfig({
          accessToken,
          options: { timeout: 10000 },
        });
        const sellerPreference = new Preference(sellerMpClient);

        const mpItems: Array<{
          id: string;
          title: string;
          quantity: number;
          unit_price: number;
          currency_id: string;
        }> = vo.items.map((item) => ({
          id: item.productId,
          title: item.productName || 'Producto TCG',
          quantity: item.quantity,
          unit_price: Math.round(Number(item.unitPrice)),
          currency_id: 'CLP',
        }));

        const shippingGross = Math.round(Number(vo.shippingCost || 0));
        if (shippingGross > 0) {
          mpItems.push({
            id: `SHIPPING-${vo.storeId}`,
            title: `Envío (${vo.shippingCourier || 'Despacho'})`,
            quantity: 1,
            unit_price: shippingGross,
            currency_id: 'CLP',
          });
        }

        const totalGross = Math.round(Number(vo.subtotal || 0) + shippingGross);
        // INV-1: Comisión TapTrade (constante única + IVA) enviada automáticamente como marketplace_fee
        const marketplaceFee = Math.min(
          Math.max(0, Math.round(Number(vo.sellerCommissionGross || 0))),
          Math.max(0, totalGross - 1),
        );

        const backBase = isMultiStore
          ? `${cleanFrontend}/checkout/session/${order.id}`
          : `${cleanFrontend}/checkout/result`;

        const canUseAutoReturn =
          cleanFrontend.startsWith('https://') && !cleanFrontend.includes('localhost');

        const preferenceResponse = await sellerPreference.create({
          body: {
            items: mpItems,
            payer: {
              name: dto.name,
              email: dto.email,
            },
            ...(marketplaceFee > 0 ? { marketplace_fee: marketplaceFee } : {}),
            external_reference: vo.id,
            ...(cleanBackend.startsWith('https://')
              ? { notification_url: `${cleanBackend}/payments/mp/webhook?vendorOrderId=${vo.id}` }
              : {}),
            expires: true,
            expiration_date_to: expiresAt.toISOString(),
            // Dejamos que Mercado Pago inyecte su propio parámetro nativo `status` (approved / pending / rejected)
            // sin colisionar con un `status` artificial en nuestras back_urls.
            back_urls: {
              success: `${backBase}?orderId=${order.id}&vendorOrderId=${vo.id}`,
              failure: `${backBase}?orderId=${order.id}&vendorOrderId=${vo.id}`,
              pending: `${backBase}?orderId=${order.id}&vendorOrderId=${vo.id}`,
            },
            ...(canUseAutoReturn ? { auto_return: 'approved' } : {}),
            statement_descriptor: `TAPTRADE ${vo.store.name}`.slice(0, 22),
          },
        });

        const isTestToken = accessToken.startsWith('TEST-');
        const initPoint =
          (isTestToken && preferenceResponse.sandbox_init_point
            ? preferenceResponse.sandbox_init_point
            : preferenceResponse.init_point || preferenceResponse.sandbox_init_point) || '';

        if (!initPoint) {
          throw new Error(`Mercado Pago no retornó init_point para tienda ${vo.store.name}`);
        }

        await this.prisma.vendorOrder.update({
          where: { id: vo.id },
          data: {
            mpPreferenceId: preferenceResponse.id || null,
            mpInitPoint: initPoint,
            mpPaymentStatus: 'pending',
          },
        });

        vendorPayments.push({
          vendorOrderId: vo.id,
          storeId: vo.storeId,
          storeName: vo.store.name,
          subtotal: Math.round(Number(vo.subtotal || 0)),
          shippingCost: shippingGross,
          totalGross,
          status: vo.status,
          initPoint,
          itemsCount: vo.items.reduce((sum, i) => sum + i.quantity, 0),
        });
      }
    } catch (error: any) {
      // Rollback compensatorio: liberar todas las reservas de stock si falla la comunicación con Mercado Pago
      this.logger.error(
        `Error creando preferencias Split MP para Orden ${order.id}. Liberando reservas: ${error?.message}`,
      );
      await this.rollbackOrderReservations(order.id);
      throw new BadRequestException(
        error?.message || 'No se pudo iniciar la sesión de pago con Mercado Pago. Intenta nuevamente.',
      );
    }

    const sessionToken = this.mpWebhookService.generateSessionToken(order.id);

    this.logger.log(
      `Split Checkout creado: orderId=${order.id}, tiendas=${vendorPayments.length}, expira=${expiresAt.toISOString()}`,
    );

    return {
      orderId: order.id,
      buyOrder: order.buyOrder,
      isMultiStore,
      sessionToken,
      expiresAt: expiresAt.toISOString(),
      totalAmount: quote.amountToCharge,
      appliedCoupons: [...appliedCouponCodesSet],
      vendorPayments,
      quote,
    };
  }

  private async rollbackOrderReservations(orderId: string): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const reservations = await tx.stockReservation.findMany({ where: { orderId } });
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
        await tx.stockReservation.deleteMany({ where: { orderId } });
        await tx.vendorOrder.updateMany({
          where: { orderId, status: 'PENDING' },
          data: { status: 'CANCELLED' },
        });
        await tx.order.update({
          where: { id: orderId },
          data: { status: 'CANCELLED' },
        });
      });
    } catch (rollbackErr: any) {
      this.logger.error(`Error ejecutando rollback de reservas para Order=${orderId}: ${rollbackErr?.message}`);
    }
  }
}
