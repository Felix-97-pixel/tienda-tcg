import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePosSaleDto } from './dto/create-pos-sale.dto';
import { OpenShiftDto, CloseShiftDto } from './dto/pos-shift.dto';
import { SyncOfflineSalesDto } from './dto/sync-offline-sales.dto';
import { PosBuyOperationDto, PosBuyPayoutMethod } from './dto/pos-buy-operation.dto';
import {
  breakdownFromGross,
  calculateProductPriceCLP,
  exemptBreakdown,
  resolveExchangeRateFromLists,
  roundToCLP,
} from '../tax/tax-calculator';

@Injectable()
export class PosService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Transforma y normaliza un producto para el POS:
   * Convierte los precios de USD a CLP y aplica el redondeo comercial a la decena (Ley Nº 20.956)
   * usando la función canónica `calculateProductPriceCLP` y `resolveExchangeRateFromLists` de `tax-calculator`.
   * Garantiza 100% de paridad con Tienda Online (`/shop-details`), Inventario (`/admin/products`) y Checkout.
   */
  private formatProductForPos(
    product: any,
    storeRates: { gameId: string; rate: any }[],
    globalRates: { gameId: string; rate: any }[],
  ) {
    const isTcg = Boolean(product.category?.isTcg || product.cardDetail);
    const gameId = product.cardDetail?.gameId;
    const rate = isTcg ? resolveExchangeRateFromLists(gameId, storeRates, globalRates) : 1;

    const items = (product.items || []).map((item: any) => {
      const rawPrice = Number(item.price || 0);
      const convertedPrice = calculateProductPriceCLP(rawPrice, isTcg, rate);
      return {
        ...item,
        rawPriceUsd: isTcg ? rawPrice : undefined,
        exchangeRateApplied: isTcg ? rate : undefined,
        price: convertedPrice, // Precio normalizado en CLP redondeado a la decena ($10)
      };
    });

    return {
      ...product,
      isTcg,
      exchangeRateApplied: isTcg ? rate : undefined,
      items,
    };
  }

  /**
   * Búsqueda híbrida para el POS:
   * 1. Si coincide exactamente con un código de barras (barcode), retorna el producto sellado de inmediato.
   * 2. Si es texto, busca en nombre, sku o edición/número de cartas singles que pertenezcan a la tienda.
   * Aplica la tasa de cambio vigente a los singles para retornar precios en CLP.
   */
  async searchProducts(storeId: string, query: string) {
    const trimmed = (query || '').trim();

    const [storeRates, globalRates] = await Promise.all([
      this.prisma.storeGameExchangeRate.findMany({ where: { storeId } }),
      this.prisma.globalGameExchangeRate.findMany({ where: { currencyCode: 'CLP' } }),
    ]);

    // 1. Verificación por código de barras exacto (EAN-13, UPC)
    if (trimmed.length >= 6) {
      const barcodeMatch = await this.prisma.product.findFirst({
        where: {
          barcode: trimmed,
          isDeleted: false,
          OR: [{ storeId: null }, { storeId }],
          items: {
            some: {
              storeId,
            },
          },
        },
        include: {
          category: true,
          brand: true,
          cardDetail: true,
          items: {
            where: { storeId },
            include: {
              condition: true,
              language: true,
              finish: true,
              storageLocation: { select: { id: true, name: true, code: true, type: true, color: true } },
            },
            orderBy: [{ stock: 'desc' }, { price: 'asc' }],
          },
        },
      });

      if (barcodeMatch) {
        return {
          type: 'BARCODE_MATCH',
          products: [this.formatProductForPos(barcodeMatch, storeRates, globalRates)],
        };
      }
    }

    // 2. Búsqueda por texto (nombre, SKU, set, número de coleccionista)
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const whereClause: any = {
      isDeleted: false,
      items: {
        some: {
          storeId,
        },
      },
      OR: [{ storeId: null }, { storeId }],
    };

    if (tokens.length > 0) {
      whereClause.AND = tokens.map((token) => ({
        OR: [
          { name: { contains: token, mode: 'insensitive' } },
          { sku: { contains: token, mode: 'insensitive' } },
          { barcode: { contains: token, mode: 'insensitive' } },
          { cardDetail: { expansion: { contains: token, mode: 'insensitive' } } },
          { cardDetail: { collectorNum: { contains: token, mode: 'insensitive' } } },
        ],
      }));
    }

    const products = await this.prisma.product.findMany({
      where: whereClause,
      take: 30,
      include: {
        category: true,
        brand: true,
        cardDetail: true,
        items: {
          where: { storeId },
          include: {
            condition: true,
            language: true,
            finish: true,
            storageLocation: { select: { id: true, name: true, code: true, type: true, color: true } },
          },
          orderBy: [{ stock: 'desc' }, { price: 'asc' }],
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return {
      type: 'SEARCH_RESULTS',
      products: products.map((p) => this.formatProductForPos(p, storeRates, globalRates)),
    };
  }

  /**
   * Procesa la venta presencial de forma atómica:
   * - Valida y descuenta stock en tiempo real de InventoryItem (sin permitir negativos).
   * - Si se usó Store Credit, debita el saldo y crea StoreCreditTransaction.
   * - Crea la orden con origin: POS_IN_STORE, entrega inmediata (DELIVERED) y courier presencial ($0).
   * - Acumula las ventas en el turno de caja activo (CashShift).
   * - NO abona a WalletTransaction en custodia (el dinero lo percibió la tienda físicamente).
   */
  async processSale(storeId: string, cashierName: string, dto: CreatePosSaleDto) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('El ticket de venta debe contener al menos un producto.');
    }

    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      include: { company: true },
    });
    if (!store) {
      throw new NotFoundException('Tienda no encontrada');
    }

    // Obtener turno de caja abierto o inicializar uno automáticamente
    let currentShift = await this.prisma.cashShift.findFirst({
      where: { storeId, status: 'OPEN' },
    });

    if (!currentShift) {
      currentShift = await this.prisma.cashShift.create({
        data: {
          storeId,
          cashierName: cashierName || dto.cashierName || 'Cajero',
          initialCash: 0,
          expectedCash: 0,
          status: 'OPEN',
        },
      });
    }

    // Ejecutar transacción atómica en PostgreSQL
    return await this.prisma.$transaction(async (tx) => {
      // 1. Validar y decrementar stock de cada ítem
      for (const item of dto.items) {
        const invItem = await tx.inventoryItem.findFirst({
          where: { id: item.inventoryItemId, storeId },
        });

        if (!invItem) {
          throw new BadRequestException(`Ítem de inventario no encontrado para "${item.name}".`);
        }

        if (invItem.stock < item.quantity) {
          throw new BadRequestException(
            `Stock insuficiente para "${item.name}". Solicitado: ${item.quantity}, Disponible: ${invItem.stock}`,
          );
        }

        await tx.inventoryItem.update({
          where: { id: item.inventoryItemId },
          data: { stock: { decrement: item.quantity } },
        });
      }

      // 2. Si se utilizó Store Credit, debitar saldo del usuario registrado
      if (dto.paymentMethod === 'STORE_CREDIT' || (dto.storeCreditAmount && dto.storeCreditAmount > 0)) {
        const creditAmount = Number(dto.storeCreditAmount || dto.totalAmount || 0);

        // Resolver targetUserId a partir de userId explícito o buscando por email/RUT/nombre
        let targetUserId = dto.userId;
        const queryTerm = (dto.customerEmail || dto.customerRut || '').trim();

        if (!targetUserId && queryTerm) {
          const user = await tx.user.findFirst({
            where: {
              OR: [
                { email: { equals: queryTerm, mode: 'insensitive' } },
                { phone: { equals: queryTerm, mode: 'insensitive' } },
              ],
            },
          });

          if (user) {
            targetUserId = user.id;
          } else {
            // Buscar si existe un StoreCredit en esta tienda asociado al usuario por coincidencia de email o nombre
            const sc = await tx.storeCredit.findFirst({
              where: {
                storeId,
                user: {
                  OR: [
                    { email: { equals: queryTerm, mode: 'insensitive' } },
                    { name: { contains: queryTerm, mode: 'insensitive' } },
                  ],
                },
              },
            });
            if (sc) {
              targetUserId = sc.userId;
            }
          }
        }

        if (!targetUserId) {
          throw new BadRequestException(
            'Para pagar con Crédito en Tienda debes seleccionar un cliente registrado o indicar su email/RUT con saldo activo en tu tienda.',
          );
        }

        const creditRecord = await tx.storeCredit.findUnique({
          where: { storeId_userId: { storeId, userId: targetUserId } },
          include: { user: true },
        });

        const currentBalance = Number(creditRecord?.balance || 0);
        if (currentBalance < creditAmount) {
          throw new BadRequestException(
            `El cliente no tiene suficiente crédito en tienda. Saldo disponible: $${currentBalance.toLocaleString('es-CL')}, requerido: $${creditAmount.toLocaleString('es-CL')}`,
          );
        }

        await tx.storeCredit.update({
          where: { storeId_userId: { storeId, userId: targetUserId } },
          data: { balance: { decrement: creditAmount } },
        });

        await tx.storeCreditTransaction.create({
          data: {
            storeId,
            userId: targetUserId,
            amount: -creditAmount,
            type: 'PURCHASE',
            reference: `Compra POS Mostrador #${currentShift.id.slice(0, 8)}`,
          },
        });

        // Asegurar que el ID y los datos del cliente se asocien a la orden
        dto.userId = targetUserId;
        if (!dto.customerEmail && creditRecord?.user?.email) {
          dto.customerEmail = creditRecord.user.email;
        }
        if (!dto.customerName && creditRecord?.user?.name) {
          dto.customerName = creditRecord.user.name;
        }
      }

      // 3. Crear Orden Maestra y Sub-orden de tienda (0% comisión TapTrade, 0% recargo pasarela, IVA 19% tienda calculado)
      const buyOrder = `POS-${Date.now()}`.slice(0, 26);
      const totalNum = roundToCLP(Number(dto.totalAmount));
      const isVatExempt =
        store.company?.taxClassification === 'VAT_EXEMPT' ||
        store.company?.taxClassification === 'EXENTO_IVA' ||
        store.company?.taxClassification === 'NON_TAXABLE';
      const taxBreakdown = isVatExempt ? exemptBreakdown(totalNum) : breakdownFromGross(totalNum);
      const taxableNet = taxBreakdown.net;
      const vatAmount = taxBreakdown.vat;

      const order = await tx.order.create({
        data: {
          buyOrder,
          userId: dto.userId || null,
          email: dto.customerEmail || `pos@${store.subdomain}.taptrade.cl`,
          name: dto.customerName || 'Cliente Mostrador',
          phone: dto.customerRut || null,
          totalAmount: totalNum,
          productsTotal: totalNum,
          shippingTotal: 0,
          serviceFeeNet: 0,
          serviceFeeVat: 0,
          serviceFeeGross: 0,
          sellerCommissionNet: 0,
          sellerCommissionVat: 0,
          sellerCommissionGross: 0,
          transbankFeeEstimate: 0,
          currencyCode: 'CLP',
          status: 'PAID',
          origin: 'POS_IN_STORE',
          posPaymentMethod: dto.paymentMethod,
          posVoucherRef: dto.voucherRef || null,
          posCashierName: cashierName || dto.cashierName || 'Cajero',
          cashShiftId: currentShift.id,
          vendorOrders: {
            create: {
              storeId,
              subtotal: totalNum,
              shippingCost: 0,
              taxableNet,
              vatAmount,
              commissionRateApplied: 0,
              commissionCalcBase: 'NET',
              sellerCommissionNet: 0,
              sellerCommissionVat: 0,
              sellerCommissionGross: 0,
              sellerNetPayout: totalNum,
              settlementStatus: 'SETTLED',
              sellerRut: store.company?.rut || null,
              sellerLegalName: store.company?.legalName || store.company?.name || store.name,
              status: 'PAID',
              deliveryStatus: 'DELIVERED',
              shippingCourier: 'POS_PRESENCIAL',
              trackingNumber: 'VENTA-MOSTRADOR',
              dispatchedAt: new Date(),
              items: {
                create: dto.items.map((i) => ({
                  productId: i.productId,
                  inventoryItemId: i.inventoryItemId,
                  productName: i.name,
                  quantity: i.quantity,
                  unitPrice: i.unitPrice,
                })),
              },
            },
          },
        },
        include: {
          vendorOrders: {
            include: { items: true },
          },
        },
      });

      // 4. Actualizar acumuladores del turno de caja activo
      const shiftUpdate: any = {};
      if (dto.paymentMethod === 'CASH') {
        shiftUpdate.expectedCash = { increment: totalNum };
      } else if (dto.paymentMethod === 'CARD_POS') {
        shiftUpdate.cardTotal = { increment: totalNum };
      } else if (dto.paymentMethod === 'TRANSFER') {
        shiftUpdate.transferTotal = { increment: totalNum };
      } else if (dto.paymentMethod === 'STORE_CREDIT') {
        shiftUpdate.creditTotal = { increment: totalNum };
      } else if (dto.paymentMethod === 'MIXED') {
        const creditPart = Number(dto.storeCreditAmount || 0);
        const cardPart = Math.max(0, totalNum - creditPart);
        if (creditPart > 0) shiftUpdate.creditTotal = { increment: creditPart };
        if (cardPart > 0) shiftUpdate.cardTotal = { increment: cardPart };
      }

      await tx.cashShift.update({
        where: { id: currentShift.id },
        data: shiftUpdate,
      });

      return {
        success: true,
        order,
        shiftId: currentShift.id,
      };
    });
  }

  /**
   * Consulta el estado del turno actual y métricas de venta acumuladas.
   */
  async getCurrentShift(storeId: string) {
    const shift = await this.prisma.cashShift.findFirst({
      where: { storeId, status: 'OPEN' },
      include: {
        orders: {
          select: {
            id: true,
            buyOrder: true,
            totalAmount: true,
            posPaymentMethod: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        cashPurchases: {
          select: {
            id: true,
            code: true,
            totalAmount: true,
            customerName: true,
            cashierName: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        _count: {
          select: { orders: true, cashPurchases: true },
        },
      },
    });

    return shift;
  }

  /**
   * Abre un nuevo turno de caja con fondo inicial en efectivo para vuelto.
   */
  async openShift(storeId: string, cashierName: string, dto: OpenShiftDto) {
    const existing = await this.prisma.cashShift.findFirst({
      where: { storeId, status: 'OPEN' },
    });

    if (existing) {
      return existing;
    }

    return await this.prisma.cashShift.create({
      data: {
        storeId,
        cashierName: cashierName || dto.cashierName || 'Cajero',
        initialCash: dto.initialCash,
        expectedCash: dto.initialCash,
        status: 'OPEN',
      },
    });
  }

  /**
   * Cierra el turno de caja actual y genera el arqueo:
   * Calcula descuadre entre efectivo esperado vs. contado físicamente.
   */
  async closeShift(storeId: string, dto: CloseShiftDto) {
    const shift = await this.prisma.cashShift.findFirst({
      where: { storeId, status: 'OPEN' },
    });

    if (!shift) {
      throw new BadRequestException('No hay ningún turno de caja abierto para cerrar.');
    }

    const expectedCashNum = Number(shift.expectedCash || shift.initialCash);
    const actualCashNum = Number(dto.actualCash);
    const difference = actualCashNum - expectedCashNum;

    return await this.prisma.cashShift.update({
      where: { id: shift.id },
      data: {
        actualCash: actualCashNum,
        difference,
        notes: dto.notes,
        status: 'CLOSED',
        closedAt: new Date(),
      },
    });
  }

  /**
   * Genera el snapshot liviano del catálogo para almacenar en IndexedDB en el navegador.
   * Aplica la tasa de cambio vigente de la tienda / juego para guardar precios en CLP.
   */
  async getCatalogCache(storeId: string) {
    const [storeRates, globalRates] = await Promise.all([
      this.prisma.storeGameExchangeRate.findMany({ where: { storeId } }),
      this.prisma.globalGameExchangeRate.findMany({ where: { currencyCode: 'CLP' } }),
    ]);

    const products = await this.prisma.product.findMany({
      where: {
        isDeleted: false,
        OR: [{ storeId: null }, { storeId }],
        items: {
          some: {
            storeId,
          },
        },
      },
      select: {
        id: true,
        name: true,
        barcode: true,
        sku: true,
        imageUrl: true,
        category: {
          select: { id: true, name: true, isTcg: true },
        },
        cardDetail: {
          select: {
            expansion: true,
            rarity: true,
            collectorNum: true,
            gameId: true,
          },
        },
        items: {
          where: { storeId },
          select: {
            id: true,
            price: true,
            stock: true,
            condition: { select: { id: true, name: true, displayName: true } },
            language: { select: { id: true, name: true, code: true } },
            finish: { select: { id: true, name: true } },
          },
          orderBy: [{ stock: 'desc' }, { price: 'asc' }],
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const formattedProducts = products.map((p) =>
      this.formatProductForPos(p, storeRates, globalRates),
    );

    return {
      timestamp: Date.now(),
      storeId,
      totalProducts: formattedProducts.length,
      products: formattedProducts,
    };
  }

  /**
   * Sincroniza un lote de ventas realizadas en modo desconectado (sin internet).
   * Procesa cada venta de forma idempotente, actualiza el inventario y audita turnos.
   */
  async syncOfflineSales(storeId: string, cashierName: string, dto: SyncOfflineSalesDto) {
    if (!dto.sales || dto.sales.length === 0) {
      return { success: true, processedCount: 0, syncedOrders: [], warnings: [] };
    }

    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      include: { company: true },
    });
    if (!store) throw new NotFoundException('Tienda no encontrada');

    let currentShift = await this.prisma.cashShift.findFirst({
      where: { storeId, status: 'OPEN' },
    });

    if (!currentShift) {
      currentShift = await this.prisma.cashShift.create({
        data: {
          storeId,
          cashierName: cashierName || 'Cajero',
          initialCash: 0,
          expectedCash: 0,
          status: 'OPEN',
        },
      });
    }

    const syncedOrders: any[] = [];
    const warnings: string[] = [];

    // Procesar cada venta del lote
    for (const sale of dto.sales) {
      // 1. Idempotencia: evitar procesar la misma venta dos veces si se reintenta
      const buyOrder = `POS-OFF-${sale.offlineId}`.slice(0, 26);
      const existingOrder = await this.prisma.order.findUnique({
        where: { buyOrder },
      });

      if (existingOrder) {
        syncedOrders.push(existingOrder);
        continue;
      }

      const totalNum = Number(sale.totalAmount);
      const offlineDate = sale.offlineCreatedAt ? new Date(sale.offlineCreatedAt) : new Date();

      try {
        await this.prisma.$transaction(async (tx) => {
          // Descontar stock
          for (const item of sale.items) {
            const inv = await tx.inventoryItem.findFirst({
              where: { id: item.inventoryItemId, storeId },
            });

            if (!inv) {
              warnings.push(`Ítem ${item.name} no encontrado en inventario online.`);
              continue;
            }

            if (inv.stock < item.quantity) {
              warnings.push(
                `Discrepancia offline: "${item.name}" tenía ${inv.stock} en línea pero se vendieron ${item.quantity} presencialmente. Stock ajustado a 0.`,
              );
            }

            await tx.inventoryItem.update({
              where: { id: item.inventoryItemId },
              data: { stock: Math.max(0, inv.stock - item.quantity) },
            });
          }

          // Descontar saldo de Store Credit si aplica
          if (sale.paymentMethod === 'STORE_CREDIT' || (sale.storeCreditAmount && sale.storeCreditAmount > 0)) {
            const creditAmount = Number(sale.storeCreditAmount || totalNum);
            let targetUserId = sale.userId;
            const queryTerm = (sale.customerEmail || sale.customerRut || '').trim();

            if (!targetUserId && queryTerm) {
              const u = await tx.user.findFirst({
                where: {
                  OR: [
                    { email: { equals: queryTerm, mode: 'insensitive' } },
                    { phone: { equals: queryTerm, mode: 'insensitive' } },
                  ],
                },
              });
              if (u) targetUserId = u.id;
            }

            if (targetUserId) {
              const sc = await tx.storeCredit.findUnique({
                where: { storeId_userId: { storeId, userId: targetUserId } },
              });
              if (sc) {
                await tx.storeCredit.update({
                  where: { storeId_userId: { storeId, userId: targetUserId } },
                  data: { balance: Math.max(0, Number(sc.balance) - creditAmount) },
                });
                await tx.storeCreditTransaction.create({
                  data: {
                    storeId,
                    userId: targetUserId,
                    amount: -creditAmount,
                    type: 'PURCHASE',
                    reference: `Venta POS Offline Sincronizada (${sale.offlineId})`,
                  },
                });
              }
            }
          }

          // Crear la orden con los metadatos de sincronización offline y desglose tributario F29 (0% comisión TapTrade)
          const totalRounded = roundToCLP(totalNum);
          const isVatExempt =
            store.company?.taxClassification === 'VAT_EXEMPT' ||
            store.company?.taxClassification === 'EXENTO_IVA' ||
            store.company?.taxClassification === 'NON_TAXABLE';
          const taxBreakdown = isVatExempt ? exemptBreakdown(totalRounded) : breakdownFromGross(totalRounded);
          const taxableNet = taxBreakdown.net;
          const vatAmount = taxBreakdown.vat;

          const order = await tx.order.create({
            data: {
              buyOrder,
              userId: sale.userId || null,
              email: sale.customerEmail || `pos@${store.subdomain}.taptrade.cl`,
              name: sale.customerName || 'Cliente Mostrador (Offline)',
              phone: sale.customerRut || null,
              totalAmount: totalRounded,
              productsTotal: totalRounded,
              shippingTotal: 0,
              serviceFeeNet: 0,
              serviceFeeVat: 0,
              serviceFeeGross: 0,
              sellerCommissionNet: 0,
              sellerCommissionVat: 0,
              sellerCommissionGross: 0,
              transbankFeeEstimate: 0,
              currencyCode: 'CLP',
              status: 'PAID',
              origin: 'POS_IN_STORE',
              posPaymentMethod: sale.paymentMethod,
              posVoucherRef: sale.voucherRef || null,
              posCashierName: cashierName || sale.cashierName || 'Cajero',
              cashShiftId: currentShift.id,
              isOfflineSync: true,
              offlineCreatedAt: offlineDate,
              vendorOrders: {
                create: {
                  storeId,
                  subtotal: totalRounded,
                  shippingCost: 0,
                  taxableNet,
                  vatAmount,
                  commissionRateApplied: 0,
                  commissionCalcBase: 'NET',
                  sellerCommissionNet: 0,
                  sellerCommissionVat: 0,
                  sellerCommissionGross: 0,
                  sellerNetPayout: totalRounded,
                  settlementStatus: 'SETTLED',
                  sellerRut: store.company?.rut || null,
                  sellerLegalName: store.company?.legalName || store.company?.name || store.name,
                  status: 'PAID',
                  deliveryStatus: 'DELIVERED',
                  shippingCourier: 'POS_PRESENCIAL',
                  trackingNumber: 'VENTA-MOSTRADOR-OFFLINE',
                  dispatchedAt: offlineDate,
                  items: {
                    create: sale.items.map((i) => ({
                      productId: i.productId,
                      inventoryItemId: i.inventoryItemId,
                      productName: i.name,
                      quantity: i.quantity,
                      unitPrice: i.unitPrice,
                    })),
                  },
                },
              },
            },
          });

          // Actualizar acumuladores del turno de caja
          const shiftUpdate: any = {};
          if (sale.paymentMethod === 'CASH') {
            shiftUpdate.expectedCash = { increment: totalNum };
          } else if (sale.paymentMethod === 'CARD_POS') {
            shiftUpdate.cardTotal = { increment: totalNum };
          } else if (sale.paymentMethod === 'TRANSFER') {
            shiftUpdate.transferTotal = { increment: totalNum };
          } else if (sale.paymentMethod === 'STORE_CREDIT') {
            shiftUpdate.creditTotal = { increment: totalNum };
          } else if (sale.paymentMethod === 'MIXED') {
            const creditPart = Number(sale.storeCreditAmount || 0);
            const cardPart = Math.max(0, totalNum - creditPart);
            if (creditPart > 0) shiftUpdate.creditTotal = { increment: creditPart };
            if (cardPart > 0) shiftUpdate.cardTotal = { increment: cardPart };
          }

          await tx.cashShift.update({
            where: { id: currentShift.id },
            data: shiftUpdate,
          });

          syncedOrders.push(order);
        });
      } catch (err: any) {
        warnings.push(`Error procesando venta offline ${sale.offlineId}: ${err.message}`);
      }
    }

    return {
      success: true,
      processedCount: syncedOrders.length,
      syncedOrders,
      warnings,
    };
  }

  /**
   * Procesa la compra / trade-in de cartas a un cliente:
   * 1. Si payoutMethod === 'STORE_CREDIT', abona al saldo de la cuenta del usuario.
   * 2. Si payoutMethod === 'CASH', descuenta del expectedCash de la caja y registra la orden de egreso en base de datos.
   * 3. Registra la transacción con snapshot de items.
   */
  async processBuyOperation(storeId: string, cashierName: string, dto: PosBuyOperationDto) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Debe incluir al menos un producto para la compra');
    }

    const totalNum = Number(dto.totalAmount);
    if (totalNum <= 0) {
      throw new BadRequestException('El monto total a pagar debe ser mayor a 0');
    }

    const currentShift = await this.getCurrentShift(storeId);
    if (!currentShift) {
      throw new BadRequestException('No hay un turno de caja abierto para registrar esta compra.');
    }

    let targetUserId = dto.userId;
    if (!targetUserId && (dto.customerEmail || dto.customerRut)) {
      const term = (dto.customerEmail || dto.customerRut || '').trim();
      const user = await this.prisma.user.findFirst({
        where: {
          OR: [
            { email: { equals: term, mode: 'insensitive' } },
            { phone: { equals: term, mode: 'insensitive' } },
          ],
        },
      });
      if (user) targetUserId = user.id;
    }

    if (dto.payoutMethod === PosBuyPayoutMethod.STORE_CREDIT && !targetUserId) {
      throw new BadRequestException('Para abonar en Crédito de Tienda debes seleccionar o registrar un cliente.');
    }

    return await this.prisma.$transaction(async (tx) => {
      let finalBalance = 0;

      // 1. PAGO EN CRÉDITO DE TIENDA
      if (dto.payoutMethod === PosBuyPayoutMethod.STORE_CREDIT && targetUserId) {
        const sc = await tx.storeCredit.upsert({
          where: { storeId_userId: { storeId, userId: targetUserId } },
          create: {
            storeId,
            userId: targetUserId,
            balance: totalNum,
          },
          update: {
            balance: { increment: totalNum },
          },
        });
        finalBalance = Number(sc.balance);

        const itemsSnapshot = (dto.items || []).map((item) => ({
          product: {
            id: item.productId,
            name: item.name,
            imageUrl: item.imageUrl,
          },
          quantity: item.quantity,
          price: Number(item.creditPrice || item.cashPrice || 0),
          condition: item.condition,
          language: item.language,
          finish: item.finish,
        }));

        await tx.storeCreditTransaction.create({
          data: {
            storeId,
            userId: targetUserId,
            amount: totalNum,
            type: 'BUYLIST_TRADE',
            reference: 'Trade-in POS (Cajero: ' + (cashierName || 'Cajero') + ')',
            itemsData: itemsSnapshot as any,
          },
        });
      }

      // 2. PAGO EN EFECTIVO (EGRESO DE CAJA Y REGISTRO EN TABLA EXCLUSIVA CashPurchase)
      if (dto.payoutMethod === PosBuyPayoutMethod.CASH) {
        await tx.cashShift.update({
          where: { id: currentShift.id },
          data: {
            expectedCash: { decrement: totalNum },
            cashOutTotal: { increment: totalNum },
          },
        });

        const itemsSnapshot = (dto.items || []).map((item) => ({
          product: {
            id: item.productId,
            name: item.name,
            imageUrl: item.imageUrl,
          },
          quantity: item.quantity,
          price: Number(item.cashPrice || 0),
          condition: item.condition,
          language: item.language,
          finish: item.finish,
        }));

        const purchaseCode = ('BUY-CASH-' + Date.now()).slice(0, 26);
        await tx.cashPurchase.create({
          data: {
            code: purchaseCode,
            storeId,
            userId: targetUserId || null,
            customerName: dto.customerName || 'Cliente Mostrador (Trade-In)',
            customerEmail: dto.customerEmail || null,
            customerRut: dto.customerRut || null,
            totalAmount: totalNum,
            cashierName: cashierName || dto.cashierName || 'Cajero',
            cashShiftId: currentShift.id,
            itemsData: itemsSnapshot as any,
            notes: dto.notes || null,
          },
        });
      }

      // 3. ACTUALIZACIÓN AUTOMÁTICA DE BUYLIST E INGRESO A INVENTARIO
      for (const item of dto.items) {
        // A) Descontar o pausar de la Buylist si la carta estaba configurada en la tienda
        const buylistItem = await tx.buyListItem.findFirst({
          where: {
            storeId,
            productId: item.productId,
            ...(item.conditionId ? { conditionId: item.conditionId } : {}),
            isActive: true,
          },
        });

        if (buylistItem) {
          const newQtyWanted = buylistItem.quantityWanted - item.quantity;
          if (newQtyWanted <= 0) {
            // Ya se completó la cuota requerida: pausar o eliminar de la buylist activa
            await tx.buyListItem.update({
              where: { id: buylistItem.id },
              data: {
                quantityWanted: 0,
                isActive: false,
              },
            });
          } else {
            // Descontar la cantidad restante buscada
            await tx.buyListItem.update({
              where: { id: buylistItem.id },
              data: {
                quantityWanted: newQtyWanted,
              },
            });
          }
        }

        // B) Ingresar la carta adquirida al inventario de la tienda para que quede disponible para venta
        let targetConditionId = item.conditionId;
        let targetLanguageId = item.languageId;

        // Validar si targetConditionId existe como UUID real en la tabla Condition
        if (targetConditionId) {
          const condExists = await tx.condition.findUnique({ where: { id: targetConditionId } });
          if (!condExists) {
            const condByName = await tx.condition.findFirst({
              where: {
                OR: [
                  { name: { equals: targetConditionId, mode: 'insensitive' } },
                  { displayName: { equals: targetConditionId, mode: 'insensitive' } },
                ],
              },
            });
            targetConditionId = condByName?.id;
          }
        }

        if (!targetConditionId) {
          const defaultCond = await tx.condition.findFirst({ where: { name: 'near_mint' } }) || await tx.condition.findFirst();
          targetConditionId = defaultCond?.id;
        }

        // Validar si targetLanguageId existe como UUID real en la tabla Language (evitar códigos sueltos como 'es' o 'en')
        if (targetLanguageId) {
          const langExists = await tx.language.findUnique({ where: { id: targetLanguageId } });
          if (!langExists) {
            const langByCode = await tx.language.findFirst({
              where: {
                OR: [
                  { code: { equals: targetLanguageId, mode: 'insensitive' } },
                  { name: { equals: targetLanguageId, mode: 'insensitive' } },
                ],
              },
            });
            targetLanguageId = langByCode?.id;
          }
        }

        if (!targetLanguageId) {
          const defaultLang = await tx.language.findFirst({ where: { code: 'es' } }) || await tx.language.findFirst({ where: { code: 'en' } }) || await tx.language.findFirst();
          targetLanguageId = defaultLang?.id;
        }

        if (targetConditionId && targetLanguageId) {
          let validBuyStorageLocId: string | null = null;
          if (dto.storageLocationId) {
            const cleanLocId = dto.storageLocationId.trim();
            if (cleanLocId) {
              const foundLoc = await tx.storageLocation.findFirst({
                where: { id: cleanLocId, storeId },
                select: { id: true },
              });
              if (foundLoc) validBuyStorageLocId = foundLoc.id;
            }
          }

          const existingInv = await tx.inventoryItem.findFirst({
            where: {
              storeId,
              productId: item.productId,
              conditionId: targetConditionId,
              languageId: targetLanguageId,
              finishId: item.finishId || null,
            },
          });

          if (existingInv) {
            // Ya existe un ítem configurado para la MISMA carta, MISMA condición y MISMO idioma.
            // Si no tenía carpeta previa y el cajero eligió una, se asigna sin sobreescribir ubicaciones previas (INV-6).
            const hasConfiguredPrice = Number(existingInv.price) > 0;
            await tx.inventoryItem.update({
              where: { id: existingInv.id },
              data: {
                stock: { increment: item.quantity },
                isPublished: hasConfiguredPrice,
                ...(!existingInv.storageLocationId && validBuyStorageLocId
                  ? { storageLocationId: validBuyStorageLocId }
                  : {}),
              },
            });
          } else {
            // No existe para esta combinación exacta de (carta + condición + idioma):
            // Se ingresa con precio 0, PAUSADO y en la carpeta opcional elegida (o null = "Asignar después").
            await tx.inventoryItem.create({
              data: {
                storeId,
                productId: item.productId,
                conditionId: targetConditionId,
                languageId: targetLanguageId,
                finishId: item.finishId || null,
                storageLocationId: validBuyStorageLocId,
                price: 0,
                stock: item.quantity,
                isPublished: false,
              },
            });
          }
        }
      }

      return {
        success: true,
        payoutMethod: dto.payoutMethod,
        totalPaid: totalNum,
        newBalance: finalBalance,
        shiftId: currentShift.id,
      };
    });
  }

  /**
   * Lista el historial de compras de cartas en efectivo (CashPurchase) de la tienda.
   */
  async getCashPurchases(storeId: string, limit = 50) {
    return this.prisma.cashPurchase.findMany({
      where: { storeId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  /**
   * Obtiene el libro mayor unificado de la tienda:
   * - Ventas pagadas (Online y POS)
   * - Compras de cartas en efectivo (CashPurchase)
   * - Movimientos de Crédito de Tienda (Trade-in por crédito y canjes en compras)
   * - Historial de turnos y cierres de caja (CashShift) con sus operaciones asociadas
   * - Analítica de horarios y días más productivos
   */
  async getTransactionsLedger(storeId: string) {
    const [vendorOrders, cashPurchases, creditTransactions, cashShifts] =
      await Promise.all([
        this.prisma.vendorOrder.findMany({
          where: {
            storeId,
            status: 'PAID',
          },
          include: {
            order: {
              select: {
                id: true,
                buyOrder: true,
                name: true,
                email: true,
                phone: true,
                origin: true,
                posPaymentMethod: true,
                posVoucherRef: true,
                posCashierName: true,
                cashShiftId: true,
                createdAt: true,
                notes: true,
              },
            },
            items: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 200,
        }),
        this.prisma.cashPurchase.findMany({
          where: { storeId },
          orderBy: { createdAt: 'desc' },
          take: 200,
        }),
        this.prisma.storeCreditTransaction.findMany({
          where: { storeId },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 200,
        }),
        this.prisma.cashShift.findMany({
          where: { storeId },
          include: {
            orders: {
              include: {
                vendorOrders: {
                  where: { storeId },
                  include: { items: true },
                },
              },
              orderBy: { createdAt: 'desc' },
            },
            cashPurchases: {
              orderBy: { createdAt: 'desc' },
            },
          },
          orderBy: { openedAt: 'desc' },
          take: 60,
        }),
      ]);

    const dayNames = [
      'Domingo',
      'Lunes',
      'Martes',
      'Miércoles',
      'Jueves',
      'Viernes',
      'Sábado',
    ];

    const hourlyDistribution = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      label: `${String(hour).padStart(2, '0')}:00`,
      salesCount: 0,
      salesAmount: 0,
      purchasesCount: 0,
      purchasesAmount: 0,
    }));

    const dailyDistribution = dayNames.map((dayName, dayIndex) => ({
      dayIndex,
      dayName,
      salesCount: 0,
      salesAmount: 0,
      purchasesCount: 0,
      purchasesAmount: 0,
    }));

    for (const vo of vendorOrders) {
      const dt = new Date(vo.createdAt);
      const hr = dt.getHours();
      const day = dt.getDay();
      const amt = Number(vo.subtotal || 0) + Number(vo.shippingCost || 0);
      hourlyDistribution[hr].salesCount += 1;
      hourlyDistribution[hr].salesAmount += amt;
      dailyDistribution[day].salesCount += 1;
      dailyDistribution[day].salesAmount += amt;
    }

    for (const cp of cashPurchases) {
      const dt = new Date(cp.createdAt);
      const hr = dt.getHours();
      const day = dt.getDay();
      const amt = Number(cp.totalAmount || 0);
      hourlyDistribution[hr].purchasesCount += 1;
      hourlyDistribution[hr].purchasesAmount += amt;
      dailyDistribution[day].purchasesCount += 1;
      dailyDistribution[day].purchasesAmount += amt;
    }

    for (const ct of creditTransactions) {
      if (ct.type === 'BUYLIST_TRADE') {
        const dt = new Date(ct.createdAt);
        const hr = dt.getHours();
        const day = dt.getDay();
        const amt = Math.abs(Number(ct.amount || 0));
        hourlyDistribution[hr].purchasesCount += 1;
        hourlyDistribution[hr].purchasesAmount += amt;
        dailyDistribution[day].purchasesCount += 1;
        dailyDistribution[day].purchasesAmount += amt;
      }
    }

    const bestHourSlot = [...hourlyDistribution].sort(
      (a, b) =>
        b.salesAmount +
        b.purchasesAmount -
        (a.salesAmount + a.purchasesAmount) ||
        b.salesCount + b.purchasesCount - (a.salesCount + a.purchasesCount),
    )[0];

    const bestDaySlot = [...dailyDistribution].sort(
      (a, b) =>
        b.salesAmount +
        b.purchasesAmount -
        (a.salesAmount + a.purchasesAmount) ||
        b.salesCount + b.purchasesCount - (a.salesCount + a.purchasesCount),
    )[0];

    const hasActivity =
      bestHourSlot &&
      (bestHourSlot.salesCount > 0 || bestHourSlot.purchasesCount > 0);

    return {
      sales: vendorOrders.map((vo) => ({
        id: vo.id,
        orderId: vo.orderId,
        buyOrder: vo.order?.buyOrder || vo.id.slice(0, 8),
        customerName: vo.order?.name || 'Cliente Mostrador',
        customerEmail: vo.order?.email || null,
        origin: vo.order?.origin || 'ONLINE_MARKETPLACE',
        paymentMethod:
          vo.order?.origin === 'POS_IN_STORE'
            ? vo.order?.posPaymentMethod || 'CASH'
            : 'ONLINE_GATEWAY',
        voucherRef: vo.order?.posVoucherRef || null,
        cashierName: vo.order?.posCashierName || 'Tienda Online',
        cashShiftId: vo.order?.cashShiftId || null,
        subtotal: Number(vo.subtotal || 0),
        shippingCost: Number(vo.shippingCost || 0),
        totalAmount: Number(vo.subtotal || 0) + Number(vo.shippingCost || 0),
        createdAt: vo.createdAt,
        notes: vo.order?.notes || null,
        items: (vo.items || []).map((it) => ({
          id: it.id,
          productId: it.productId,
          name: it.productName,
          quantity: it.quantity,
          unitPrice: Number(it.unitPrice || 0),
        })),
      })),
      cashPurchases: cashPurchases.map((cp) => ({
        id: cp.id,
        code: cp.code,
        customerName: cp.customerName || 'Cliente Mostrador',
        customerEmail: cp.customerEmail || null,
        customerRut: cp.customerRut || null,
        totalAmount: Number(cp.totalAmount || 0),
        cashierName: cp.cashierName || 'Cajero',
        cashShiftId: cp.cashShiftId || null,
        itemsData: Array.isArray(cp.itemsData) ? cp.itemsData : [],
        notes: cp.notes || null,
        createdAt: cp.createdAt,
      })),
      creditTransactions: creditTransactions.map((ct) => ({
        id: ct.id,
        userId: ct.userId,
        customerName: ct.user?.name || 'Cliente Registrado',
        customerEmail: ct.user?.email || null,
        amount: Number(ct.amount || 0),
        type: ct.type,
        reference: ct.reference || null,
        itemsData: Array.isArray(ct.itemsData) ? ct.itemsData : [],
        createdAt: ct.createdAt,
      })),
      cashShifts: cashShifts.map((shift) => {
        const initialCash = Number(shift.initialCash || 0);
        const expectedCash = Number(shift.expectedCash ?? shift.initialCash ?? 0);
        const cashOutTotal = Number(shift.cashOutTotal || 0);
        const cashSalesTotal = Math.max(
          0,
          expectedCash - initialCash + cashOutTotal,
        );
        return {
          id: shift.id,
          cashierName: shift.cashierName,
          status: shift.status,
          openedAt: shift.openedAt,
          closedAt: shift.closedAt,
          initialCash,
          cashSalesTotal,
          cardTotal: Number(shift.cardTotal || 0),
          transferTotal: Number(shift.transferTotal || 0),
          creditTotal: Number(shift.creditTotal || 0),
          cashOutTotal,
          expectedCash,
          actualCash: shift.actualCash !== null ? Number(shift.actualCash) : null,
          difference: shift.difference !== null ? Number(shift.difference) : null,
          notes: shift.notes || null,
          ordersCount: shift.orders?.length || 0,
          cashPurchasesCount: shift.cashPurchases?.length || 0,
          orders: (shift.orders || []).map((ord) => {
            const vo = ord.vendorOrders?.[0];
            return {
              id: ord.id,
              buyOrder: ord.buyOrder,
              customerName: ord.name,
              paymentMethod: ord.posPaymentMethod || 'CASH',
              totalAmount: Number(vo?.subtotal ?? ord.totalAmount ?? 0),
              createdAt: ord.createdAt,
              items: (vo?.items || []).map((it) => ({
                name: it.productName,
                quantity: it.quantity,
                unitPrice: Number(it.unitPrice || 0),
              })),
            };
          }),
          cashPurchases: (shift.cashPurchases || []).map((cp) => ({
            id: cp.id,
            code: cp.code,
            customerName: cp.customerName || 'Cliente Mostrador',
            totalAmount: Number(cp.totalAmount || 0),
            createdAt: cp.createdAt,
            itemsData: Array.isArray(cp.itemsData) ? cp.itemsData : [],
          })),
        };
      }),
      analytics: {
        peakHour: hasActivity
          ? `${String(bestHourSlot.hour).padStart(2, '0')}:00 - ${String(
              (bestHourSlot.hour + 1) % 24,
            ).padStart(2, '0')}:00`
          : 'Sin datos aún',
        peakDay: hasActivity ? bestDaySlot.dayName : 'Sin datos aún',
        hourlyDistribution,
        dailyDistribution,
      },
    };
  }
}
