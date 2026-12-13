import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class WishlistService {
  constructor(private prisma: PrismaService) { }

  async getWishlist(userId: string) {
    const items = await this.prisma.wishlistItem.findMany({
      where: { userId },
      include: {
        product: {
          include: {
            category: true,
            cardDetail: true,
            items: true,
          }
        }
      }
    });
    return items.map(item => item.product);
  }

  private async resolveAdminStore(userId: string, requestedStoreId?: string) {
    const ownershipFilter = {
      OR: [
        { ownerId: userId },
        { members: { some: { userId } } },
        { company: { ownerId: userId } },
        { company: { members: { some: { userId } } } },
      ],
    };

    if (requestedStoreId) {
      const scoped = await this.prisma.store.findFirst({
        where: { id: requestedStoreId, ...ownershipFilter },
      });
      if (scoped) return scoped;
    }

    return this.prisma.store.findFirst({
      where: ownershipFilter,
      orderBy: { isMainBranch: 'desc' },
    });
  }

  async getWishlistCount(userId: string, requestedStoreId?: string) {
    // Find store for the admin (including multi-branch & company memberships)
    const store = await this.resolveAdminStore(userId, requestedStoreId);

    const products = await this.prisma.product.findMany({
      where: {
        wishlistedBy: {
          some: {}
        }
      },
      include: {
        category: true,
        cardDetail: true,
        items: store ? {
          where: { storeId: store.id }
        } : false,
        buyListItems: store ? {
          where: { storeId: store.id }
        } : false,
        marketPrices: {
          take: 1,
          orderBy: { updatedAt: 'desc' }
        },
        _count: {
          select: { wishlistedBy: true }
        }
      },
      orderBy: {
        wishlistedBy: {
          _count: 'desc'
        }
      }
    });

    return products.map(p => {
      const { _count, items, buyListItems, marketPrices, ...rest } = p as any;
      
      const totalStock = items ? items.reduce((acc: number, item: any) => acc + item.stock, 0) : 0;
      const inStock = totalStock > 0;
      const isOnBuylist = buyListItems ? buyListItems.length > 0 : false;
      const marketPrice = marketPrices && marketPrices.length > 0 ? Number(marketPrices[0].price) : 0;
      
      // Calculate store price based on first available stock item (assuming they price similarly or just taking first)
      const storePrice = inStock && items[0].price ? Number(items[0].price) : 0;

      return {
        ...rest,
        wishlistCount: _count.wishlistedBy,
        inStock,
        stockCount: totalStock,
        isOnBuylist,
        marketPrice,
        storePrice
      };
    });
  }

  async getProductWishlistLeads(userId: string, productId: string, requestedStoreId?: string) {
    const resolved = await this.resolveAdminStore(userId, requestedStoreId);
    const store = resolved
      ? await this.prisma.store.findUnique({
          where: { id: resolved.id },
          include: { originCommune: true },
        })
      : null;

    const wishlistItems = await this.prisma.wishlistItem.findMany({
      where: { productId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            city: true,
            addresses: {
              select: { phone: true, city: true, regionCode: true, isDefault: true }
            }
          }
        },
        product: {
          select: {
            id: true,
            name: true,
            imageUrl: true,
            cardDetail: {
              select: {
                expansion: true,
                collectorNum: true,
                rarity: true,
              }
            },
            items: store ? {
              where: { storeId: store.id },
              select: { price: true, stock: true, condition: true }
            } : undefined
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const storeCity = (store?.address || store?.originCommune?.name || '').trim().toLowerCase();

    const leads = await Promise.all(
      wishlistItems.map(async (item) => {
        const u = item.user;
        const defaultAddr = u.addresses?.find((a) => a.isDefault) || u.addresses?.[0] || null;

        const rawPhone = (u.phone || defaultAddr?.phone || '').trim();
        const city = (u.city || defaultAddr?.city || '').trim();

        // Limpieza y normalización de teléfono chileno (+569...)
        let cleanPhone = rawPhone.replace(/\D/g, '');
        if (cleanPhone.startsWith('569') && cleanPhone.length === 11) {
          // OK
        } else if (cleanPhone.startsWith('9') && cleanPhone.length === 9) {
          cleanPhone = '56' + cleanPhone;
        } else if (cleanPhone.length === 8) {
          cleanPhone = '569' + cleanPhone;
        }

        const isLocal = storeCity !== '' && city !== '' && (
          storeCity.includes(city.toLowerCase()) || city.toLowerCase().includes(storeCity)
        );

        let hasBoughtBefore = false;
        if (store) {
          const pastOrderCount = await this.prisma.vendorOrder.count({
            where: {
              storeId: store.id,
              order: { userId: u.id, status: 'PAID' }
            }
          });
          hasBoughtBefore = pastOrderCount > 0;
        }

        const daysAgo = Math.max(
          0,
          Math.floor((Date.now() - new Date(item.createdAt).getTime()) / (1000 * 60 * 60 * 24)),
        );
        let freshness: 'HOT' | 'WARM' | 'COLD' = 'HOT';
        if (daysAgo > 90) {
          freshness = 'COLD';
        } else if (daysAgo > 30) {
          freshness = 'WARM';
        }

        return {
          userId: u.id,
          name: u.name || u.email.split('@')[0],
          email: u.email,
          phone: cleanPhone.length >= 8 ? cleanPhone : null,
          city: city || null,
          isLocal,
          hasBoughtBefore,
          addedAt: item.createdAt,
          daysAgo,
          freshness,
        };
      })
    );

    const productInfo = wishlistItems[0]?.product;
    const availableStock = (productInfo?.items as any[])?.reduce((acc: number, it: any) => acc + (it.stock || 0), 0) || 0;
    const firstItem = (productInfo?.items as any[]) && (productInfo?.items as any[]).length > 0 ? (productInfo?.items as any[])[0] : null;
    const storePrice = firstItem ? Number(firstItem.price) : 0;
    const rawCond = firstItem?.condition;
    const condition = typeof rawCond === 'object' && rawCond !== null
      ? (rawCond.displayName || rawCond.name || 'Near Mint')
      : (typeof rawCond === 'string' ? rawCond : 'Near Mint');

    return {
      productId,
      productName: productInfo?.name || '',
      expansion: productInfo?.cardDetail?.expansion || '',
      imageUrl: productInfo?.imageUrl || null,
      storeName: store?.name || 'TapTrade Store',
      storeSubdomain: store?.subdomain || '',
      storePrice,
      availableStock,
      condition,
      leads,
    };
  }


  async addProduct(userId: string, productId: string) {
    try {
      const exists = await this.prisma.wishlistItem.findUnique({
        where: {
          userId_productId: {
            userId,
            productId
          }
        }
      });
      if (exists) return { success: true, message: 'Already in wishlist' };

      await this.prisma.wishlistItem.create({
        data: {
          userId,
          productId
        }
      });

      return { success: true, message: 'Added to wishlist' };
    } catch (error) {
      console.error("Error in addProduct:", error);
      return { success: false, message: 'Internal Server Error when adding to wishlist', error: error.message };
    }
  }

  /**
   * SPEC-010: Inserción idempotente en lote de cartas faltantes en Wishlist (1 sola query SQL).
   */
  async addProductsBulk(userId: string, productIds: string[]) {
    const uniqueIds = Array.from(
      new Set((productIds || []).map((id) => String(id).trim()).filter(Boolean)),
    ).slice(0, 150);

    if (uniqueIds.length === 0) {
      return { success: true, addedCount: 0, requestedCount: 0 };
    }

    const validProducts = await this.prisma.product.findMany({
      where: {
        id: { in: uniqueIds },
        isDeleted: false,
      },
      select: { id: true },
    });

    if (validProducts.length === 0) {
      return { success: true, addedCount: 0, requestedCount: uniqueIds.length };
    }

    const created = await this.prisma.wishlistItem.createMany({
      data: validProducts.map((p) => ({
        userId,
        productId: p.id,
      })),
      skipDuplicates: true,
    });

    return {
      success: true,
      addedCount: created.count,
      requestedCount: uniqueIds.length,
    };
  }

  async removeProduct(userId: string, productId: string) {
    try {
      await this.prisma.wishlistItem.delete({
        where: {
          userId_productId: {
            userId,
            productId
          }
        }
      });
    } catch (e) {
      // Ignorar si no existe
    }
    return { success: true, message: 'Removed from wishlist' };
  }
}
