import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AddBinderItemDto } from './dto/add-binder-item.dto';
import { UpdateBinderItemDto } from './dto/update-binder-item.dto';
import { CommunityBinderQueryDto } from './dto/community-binder-query.dto';

export const MAX_BINDER_SLOTS = 50;

@Injectable()
export class BinderService {
  constructor(private prisma: PrismaService) {}

  /**
   * Obtiene la carpeta de venta del usuario comprador autenticado
   */
  async getUserBinder(userId: string) {
    const [items, globalRates, clpCurrency] = await Promise.all([
      this.prisma.userBinderItem.findMany({
        where: { userId },
        include: {
          product: {
            include: {
              category: true,
              cardDetail: {
                include: {
                  gameRel: true,
                  expansionRel: true,
                },
              },
              marketPrices: {
                take: 1,
                orderBy: { updatedAt: 'desc' },
              },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.globalGameExchangeRate.findMany({
        where: { currencyCode: 'CLP' },
      }),
      this.prisma.currency.findUnique({ where: { code: 'CLP' } }),
    ]);

    const defaultClpRate = Number(clpCurrency?.exchangeRate || 1000) || 1000;
    const globalRateByGame = new Map<string, number>();
    for (const r of globalRates) {
      globalRateByGame.set(r.gameId, Number(r.rate));
    }

    const totalSlots = items.length;
    const totalCopies = items.reduce((acc, it) => acc + (it.quantity || 1), 0);

    let estimatedTotalValueUsd = 0;
    let estimatedTotalValueClp = 0;

    const mappedItems = items.map((it) => {
      const refPriceUsd =
        it.product.marketPrices && it.product.marketPrices.length > 0
          ? Number(it.product.marketPrices[0].price)
          : 0;
      const gameId = it.product.cardDetail?.gameId || '';
      const exchangeRateClp =
        (gameId && globalRateByGame.get(gameId)) || defaultClpRate;
      const refPriceClp = Math.round(refPriceUsd * exchangeRateClp);
      const qty = it.quantity || 1;
      const targetPriceClp = it.priceTarget ? Number(it.priceTarget) : null;

      estimatedTotalValueUsd += refPriceUsd * qty;
      estimatedTotalValueClp +=
        (targetPriceClp !== null ? targetPriceClp : refPriceClp) * qty;

      return {
        id: it.id,
        productId: it.productId,
        quantity: it.quantity,
        condition: it.condition,
        language: it.language,
        isFoil: it.isFoil,
        priceTarget: targetPriceClp,
        referencePrice: refPriceUsd,
        referencePriceUsd: refPriceUsd,
        referencePriceClp: refPriceClp,
        exchangeRateClp,
        acceptsCredit: it.acceptsCredit,
        acceptsCash: it.acceptsCash,
        notes: it.notes,
        createdAt: it.createdAt,
        updatedAt: it.updatedAt,
        product: {
          id: it.product.id,
          name: it.product.name,
          imageUrl: it.product.imageUrl,
          category: it.product.category?.name || 'Singles',
          game: it.product.cardDetail?.gameRel?.name || 'TCG',
          expansion:
            it.product.cardDetail?.expansionRel?.name ||
            it.product.cardDetail?.expansion ||
            '',
          rarity: it.product.cardDetail?.rarity || '',
          collectorNum: it.product.cardDetail?.collectorNum || '',
        },
      };
    });

    return {
      items: mappedItems,
      totalSlots,
      maxSlots: MAX_BINDER_SLOTS,
      availableSlots: Math.max(0, MAX_BINDER_SLOTS - totalSlots),
      totalCopies,
      estimatedTotalValue: estimatedTotalValueClp,
      estimatedTotalValueUsd: Number(estimatedTotalValueUsd.toFixed(2)),
      estimatedTotalValueClp,
    };
  }

  /**
   * Agrega una carta a la carpeta de venta del usuario
   */
  async addItem(userId: string, dto: AddBinderItemDto) {
    const condition = dto.condition || 'NM';
    const language = dto.language || 'es';
    const isFoil = dto.isFoil ?? false;
    const quantity = Math.max(1, Math.min(50, dto.quantity || 1));

    // Verificar si ya existe este slot exacto (mismo producto, condición, idioma, foil)
    const existing = await this.prisma.userBinderItem.findUnique({
      where: {
        userId_productId_condition_language_isFoil: {
          userId,
          productId: dto.productId,
          condition,
          language,
          isFoil,
        },
      },
    });

    if (existing) {
      // Si ya existe, actualizamos cantidad y opciones
      const updated = await this.prisma.userBinderItem.update({
        where: { id: existing.id },
        data: {
          quantity: Math.min(50, existing.quantity + quantity),
          priceTarget: dto.priceTarget !== undefined ? dto.priceTarget : existing.priceTarget,
          acceptsCredit: dto.acceptsCredit !== undefined ? dto.acceptsCredit : existing.acceptsCredit,
          acceptsCash: dto.acceptsCash !== undefined ? dto.acceptsCash : existing.acceptsCash,
          notes: dto.notes !== undefined ? dto.notes : existing.notes,
        },
        include: {
          product: {
            include: {
              cardDetail: {
                include: { gameRel: true, expansionRel: true },
              },
            },
          },
        },
      });
      return updated;
    }

    // Si es un nuevo slot, verificar que no supere los 50 slots máximos
    const currentCount = await this.prisma.userBinderItem.count({
      where: { userId },
    });

    if (currentCount >= MAX_BINDER_SLOTS) {
      throw new BadRequestException(
        `Has alcanzado el límite máximo de ${MAX_BINDER_SLOTS} cartas distintas en tu carpeta de venta. Puedes aumentar la cantidad de copias de tus cartas existentes o quitar alguna para añadir otra.`,
      );
    }

    // Verificar que el producto exista
    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
    });
    if (!product) {
      throw new NotFoundException('El producto seleccionado no existe en el catálogo.');
    }

    const created = await this.prisma.userBinderItem.create({
      data: {
        userId,
        productId: dto.productId,
        quantity,
        condition,
        language,
        isFoil,
        priceTarget: dto.priceTarget !== undefined ? dto.priceTarget : null,
        acceptsCredit: dto.acceptsCredit ?? true,
        acceptsCash: dto.acceptsCash ?? true,
        notes: dto.notes || null,
      },
      include: {
        product: {
          include: {
            cardDetail: {
              include: { gameRel: true, expansionRel: true },
            },
          },
        },
      },
    });

    return created;
  }

  /**
   * Actualiza cantidad o datos de una carta en la carpeta
   */
  async updateItem(userId: string, itemId: string, dto: UpdateBinderItemDto) {
    const existing = await this.prisma.userBinderItem.findFirst({
      where: { id: itemId, userId },
    });

    if (!existing) {
      throw new NotFoundException('Carta no encontrada en tu carpeta de venta.');
    }

    if (dto.quantity !== undefined && dto.quantity <= 0) {
      await this.prisma.userBinderItem.delete({
        where: { id: itemId },
      });
      return { deleted: true, id: itemId };
    }

    const updated = await this.prisma.userBinderItem.update({
      where: { id: itemId },
      data: {
        quantity: dto.quantity !== undefined ? Math.min(50, dto.quantity) : undefined,
        condition: dto.condition !== undefined ? dto.condition : undefined,
        language: dto.language !== undefined ? dto.language : undefined,
        isFoil: dto.isFoil !== undefined ? dto.isFoil : undefined,
        priceTarget: dto.priceTarget !== undefined ? dto.priceTarget : undefined,
        acceptsCredit: dto.acceptsCredit !== undefined ? dto.acceptsCredit : undefined,
        acceptsCash: dto.acceptsCash !== undefined ? dto.acceptsCash : undefined,
        notes: dto.notes !== undefined ? dto.notes : undefined,
      },
      include: {
        product: {
          include: {
            cardDetail: {
              include: { gameRel: true, expansionRel: true },
            },
          },
        },
      },
    });

    return updated;
  }

  /**
   * Elimina un slot de la carpeta
   */
  async removeItem(userId: string, itemId: string) {
    const existing = await this.prisma.userBinderItem.findFirst({
      where: { id: itemId, userId },
    });

    if (!existing) {
      throw new NotFoundException('Carta no encontrada en tu carpeta de venta.');
    }

    await this.prisma.userBinderItem.delete({
      where: { id: itemId },
    });

    return { success: true, id: itemId };
  }

  /**
   * Radar de Sourcing para Tiendas (Community Binder)
   * Permite a las tiendas explorar las cartas que los jugadores locales tienen en venta
   */
  async getCommunityBinder(adminUserId: string, query: CommunityBinderQueryDto) {
    // 1. Obtener la tienda activa o asignada al admin para cálculo de cercanía y contexto
    const store = await this.prisma.store.findFirst({
      where: {
        OR: [
          { ownerId: adminUserId },
          { members: { some: { userId: adminUserId } } },
        ],
      },
      include: {
        company: true,
        originRegion: true,
        originCommune: true,
      },
    });

    const storeCommuneName = store?.originCommune?.name || store?.company?.taxCommune || '';
    const storeRegionCode = store?.originRegion?.code || store?.company?.taxRegion || '';
    const storeCity = storeCommuneName.toLowerCase().trim();
    const storeRegion = storeRegionCode.toLowerCase().trim();

    // 2. Construir filtros dinámicos
    const where: any = {
      quantity: { gt: 0 },
      // No mostrar cartas puestas por el propio usuario admin si este tuviese
      userId: { not: adminUserId },
    };

    if (query.search && query.search.trim() !== '') {
      where.product = {
        name: {
          contains: query.search.trim(),
          mode: 'insensitive',
        },
      };
    }

    if (query.gameId && query.gameId.trim() !== '') {
      where.product = {
        ...(where.product || {}),
        cardDetail: {
          gameId: query.gameId.trim(),
        },
      };
    }

    if (query.city && query.city.trim() !== '') {
      where.user = {
        city: {
          contains: query.city.trim(),
          mode: 'insensitive',
        },
      };
    }

    if (query.onlyNearMe && storeRegionCode) {
      where.user = {
        ...(where.user || {}),
        regionCode: storeRegionCode,
      };
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.max(1, Math.min(100, query.limit || 20));
    const skip = (page - 1) * limit;

    const [total, rawItems, storeRates, globalRates, clpCurrency] = await Promise.all([
      this.prisma.userBinderItem.count({ where }),
      this.prisma.userBinderItem.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              phone: true,
              city: true,
              regionCode: true,
              addresses: {
                where: { isDefault: true },
                take: 1,
                select: { phone: true, city: true, regionCode: true },
              },
            },
          },
          product: {
            include: {
              category: true,
              cardDetail: {
                include: {
                  gameRel: true,
                  expansionRel: true,
                },
              },
              marketPrices: {
                take: 1,
                orderBy: { updatedAt: 'desc' },
              },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      store?.id
        ? this.prisma.storeGameExchangeRate.findMany({
            where: { storeId: store.id },
          })
        : Promise.resolve([]),
      this.prisma.globalGameExchangeRate.findMany({
        where: { currencyCode: 'CLP' },
      }),
      this.prisma.currency.findUnique({ where: { code: 'CLP' } }),
    ]);

    const defaultClpRate = Number(clpCurrency?.exchangeRate || 1000) || 1000;
    const storeRateByGame = new Map(
      storeRates.map((r) => [
        r.gameId,
        {
          rate: Number(r.rate),
          buyPercentage: Number(r.buyPercentage),
          creditPercentage: Number(r.creditPercentage),
        },
      ]),
    );
    const globalRateByGame = new Map(
      globalRates.map((r) => [
        r.gameId,
        {
          rate: Number(r.rate),
          buyPercentage: Number(r.buyPercentage),
          creditPercentage: Number(r.creditPercentage),
        },
      ]),
    );

    const formattedItems = rawItems.map((item) => {
      const defaultAddr = item.user.addresses && item.user.addresses.length > 0 ? item.user.addresses[0] : null;
      const contactPhone = item.user.phone || defaultAddr?.phone || null;
      const userCity = (item.user.city || defaultAddr?.city || '').trim();
      const userRegion = (item.user.regionCode || defaultAddr?.regionCode || '').trim();

      const isSameCity = Boolean(storeCity && userCity && userCity.toLowerCase() === storeCity);
      const isSameRegion = Boolean(storeRegion && userRegion && userRegion.toLowerCase() === storeRegion);

      const marketPrice =
        item.product.marketPrices && item.product.marketPrices.length > 0
          ? Number(item.product.marketPrices[0].price)
          : 0;

      const gameId = item.product.cardDetail?.gameId || '';
      const storeRateObj = gameId ? storeRateByGame.get(gameId) : undefined;
      const globalRateObj = gameId ? globalRateByGame.get(gameId) : undefined;
      const effectiveRate = storeRateObj?.rate ?? globalRateObj?.rate ?? defaultClpRate;
      const buyPercentage = storeRateObj?.buyPercentage ?? globalRateObj?.buyPercentage ?? 50;
      const creditPercentage = storeRateObj?.creditPercentage ?? globalRateObj?.creditPercentage ?? 70;
      const inventoryPriceClp = Math.round(marketPrice * effectiveRate);
      const cashOfferClp = Math.round(inventoryPriceClp * (buyPercentage / 100));
      const creditOfferClp = Math.round(inventoryPriceClp * (creditPercentage / 100));

      const targetPrice = item.priceTarget ? Number(item.priceTarget) : null;

      // Limpieza de teléfono para WhatsApp
      let cleanPhone = contactPhone ? contactPhone.replace(/[^\d+]/g, '') : null;
      if (cleanPhone && !cleanPhone.startsWith('+')) {
        if (cleanPhone.startsWith('56')) {
          cleanPhone = '+' + cleanPhone;
        } else if (cleanPhone.length === 9) {
          cleanPhone = '+56' + cleanPhone;
        }
      }

      const cardName = item.product.name;
      const expansionName =
        item.product.cardDetail?.expansionRel?.name || item.product.cardDetail?.expansion || '';
      const storeName = store?.name || 'nuestra tienda';
      const storeCityName = storeCommuneName || 'la ciudad';

      const waMessage = `Hola ${item.user.name || 'estimado/a'}! Te saludamos desde la tienda ${storeName} en ${storeCityName} a través de TapTrade. Vimos que tienes disponible en tu Carpeta de Venta ${item.quantity}x ${cardName} (${expansionName}) [${item.condition}]. Nos interesa comprártelas. ¿Las tienes disponibles para coordinar la compra?`;

      const whatsappUrl = cleanPhone
        ? `https://wa.me/${cleanPhone.replace('+', '')}?text=${encodeURIComponent(waMessage)}`
        : null;

      return {
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        condition: item.condition,
        language: item.language,
        isFoil: item.isFoil,
        priceTarget: targetPrice,
        marketPrice,
        marketPriceUsd: marketPrice,
        exchangeRateClp: effectiveRate,
        inventoryPriceClp,
        cashOfferClp,
        creditOfferClp,
        buyPercentage,
        creditPercentage,
        usesStoreRate: Boolean(storeRateObj),
        acceptsCredit: item.acceptsCredit,
        acceptsCash: item.acceptsCash,
        notes: item.notes,
        updatedAt: item.updatedAt,
        product: {
          id: item.product.id,
          name: item.product.name,
          imageUrl: item.product.imageUrl,
          category: item.product.category?.name || 'Singles',
          game: item.product.cardDetail?.gameRel?.name || 'TCG',
          gameId: item.product.cardDetail?.gameId || '',
          expansion: expansionName,
          rarity: item.product.cardDetail?.rarity || '',
          collectorNum: item.product.cardDetail?.collectorNum || '',
        },
        seller: {
          id: item.user.id,
          name: item.user.name || 'Coleccionista TapTrade',
          phone: contactPhone,
          cleanPhone,
          city: userCity || 'Chile',
          regionCode: userRegion || '',
          isSameCity,
          isSameRegion,
        },
        whatsappUrl,
      };
    });

    return {
      items: formattedItems,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      storeContext: {
        name: store?.name || null,
        city: storeCommuneName || null,
        regionCode: storeRegionCode || null,
      },
    };
  }
}
