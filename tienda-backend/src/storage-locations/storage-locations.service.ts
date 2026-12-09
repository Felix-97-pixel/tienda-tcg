import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  AssignBulkStorageLocationDto,
  CreateStorageLocationDto,
  UpdateStorageLocationDto,
} from './dto/storage-location.dto';
import { StorageLocationType } from '@prisma/client';

@Injectable()
export class StorageLocationsService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveStoreId(userId: string, requestedStoreId?: string | null): Promise<string> {
    if (requestedStoreId) {
      const store = await this.prisma.store.findFirst({
        where: {
          id: requestedStoreId,
          OR: [
            { ownerId: userId },
            { members: { some: { userId } } },
            { company: { ownerId: userId } },
            { company: { members: { some: { userId } } } },
          ],
        },
        select: { id: true },
      });
      if (store) return store.id;
    }

    const fallback = await this.prisma.store.findFirst({
      where: {
        OR: [
          { ownerId: userId },
          { members: { some: { userId } } },
          { company: { ownerId: userId } },
          { company: { members: { some: { userId } } } },
        ],
      },
      orderBy: [{ isMainBranch: 'desc' }, { createdAt: 'asc' }],
      select: { id: true },
    });

    if (!fallback) {
      throw new NotFoundException('No se encontró una sucursal asociada a tu cuenta.');
    }
    return fallback.id;
  }

  /**
   * Lista todas las carpetas/cajas de la sucursal junto con el conteo de cartas y copias,
   * además del contador de cartas "Sin asignar" (ej. compras POS pendientes de ordenar).
   */
  async listByStore(storeId: string) {
    const [locations, unassignedItems] = await Promise.all([
      this.prisma.storageLocation.findMany({
        where: { storeId },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: {
          _count: { select: { items: true } },
          items: { select: { stock: true } },
        },
      }),
      this.prisma.inventoryItem.findMany({
        where: { storeId, storageLocationId: null },
        select: { stock: true },
      }),
    ]);

    return {
      locations: locations.map((loc) => ({
        id: loc.id,
        storeId: loc.storeId,
        name: loc.name,
        code: loc.code,
        type: loc.type,
        color: loc.color || 'slate',
        description: loc.description,
        sortOrder: loc.sortOrder,
        skuCount: loc._count.items,
        totalCopies: loc.items.reduce((sum, i) => sum + Number(i.stock || 0), 0),
        createdAt: loc.createdAt,
      })),
      unassigned: {
        skuCount: unassignedItems.length,
        totalCopies: unassignedItems.reduce((sum, i) => sum + Number(i.stock || 0), 0),
      },
    };
  }

  async create(storeId: string, dto: CreateStorageLocationDto) {
    const cleanName = dto.name.trim();
    const existing = await this.prisma.storageLocation.findFirst({
      where: {
        storeId,
        name: { equals: cleanName, mode: 'insensitive' },
      },
    });
    if (existing) {
      throw new ConflictException(`Ya existe una carpeta o caja llamada "${cleanName}" en esta sucursal.`);
    }

    return this.prisma.storageLocation.create({
      data: {
        storeId,
        name: cleanName,
        code: dto.code?.trim() || null,
        type: dto.type || StorageLocationType.BINDER,
        color: dto.color?.trim() || 'slate',
        description: dto.description?.trim() || null,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
  }

  async update(storeId: string, locationId: string, dto: UpdateStorageLocationDto) {
    const current = await this.prisma.storageLocation.findFirst({
      where: { id: locationId, storeId },
    });
    if (!current) {
      throw new NotFoundException('Ubicación física no encontrada en esta sucursal.');
    }

    const cleanName = dto.name !== undefined ? dto.name.trim() : undefined;
    if (cleanName && cleanName.toLowerCase() !== current.name.toLowerCase()) {
      const dup = await this.prisma.storageLocation.findFirst({
        where: {
          storeId,
          id: { not: locationId },
          name: { equals: cleanName, mode: 'insensitive' },
        },
      });
      if (dup) {
        throw new ConflictException(`Ya existe otra ubicación llamada "${cleanName}" en esta sucursal.`);
      }
    }

    return this.prisma.storageLocation.update({
      where: { id: locationId },
      data: {
        ...(cleanName !== undefined ? { name: cleanName } : {}),
        ...(dto.code !== undefined ? { code: dto.code?.trim() || null } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.color !== undefined ? { color: dto.color?.trim() || 'slate' } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      },
    });
  }

  /**
   * INV-2: Al eliminar una ubicación, sus cartas NO se borran ni pierden stock;
   * pasan automáticamente a storageLocationId = null ("Sin asignar").
   */
  async remove(storeId: string, locationId: string) {
    const current = await this.prisma.storageLocation.findFirst({
      where: { id: locationId, storeId },
      include: { _count: { select: { items: true } } },
    });
    if (!current) {
      throw new NotFoundException('Ubicación física no encontrada en esta sucursal.');
    }

    await this.prisma.storageLocation.delete({
      where: { id: locationId },
    });

    return {
      deleted: true,
      id: locationId,
      unassignedItemsCount: current._count.items,
    };
  }

  /**
   * Lista las cartas almacenadas en una carpeta específica (o 'unassigned' para cartas sin ubicación,
   * o 'all' para buscar cualquier carta del inventario de la sucursal y moverla).
   */
  async listItems(
    storeId: string,
    locationKey: string,
    query: { search?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 40));
    const skip = (page - 1) * limit;

    const where: any = { storeId };
    if (locationKey === 'unassigned') {
      where.storageLocationId = null;
    } else if (locationKey !== 'all') {
      where.storageLocationId = locationKey;
    }

    if (query.search && query.search.trim()) {
      const q = query.search.trim();
      where.product = {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { sku: { contains: q, mode: 'insensitive' } },
          { barcode: { contains: q, mode: 'insensitive' } },
          { cardDetail: { expansion: { contains: q, mode: 'insensitive' } } },
          { cardDetail: { collectorNum: { contains: q, mode: 'insensitive' } } },
        ],
      };
    }

    const [items, total] = await Promise.all([
      this.prisma.inventoryItem.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ product: { name: 'asc' } }, { updatedAt: 'desc' }],
        include: {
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
                  gameRel: { select: { name: true } },
                },
              },
            },
          },
          condition: { select: { id: true, name: true, displayName: true } },
          language: { select: { id: true, name: true, code: true } },
          finish: { select: { id: true, name: true } },
          storageLocation: { select: { id: true, name: true, code: true, type: true, color: true } },
        },
      }),
      this.prisma.inventoryItem.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.product.name,
        imageUrl: item.product.imageUrl,
        expansion: item.product.cardDetail?.expansion || null,
        collectorNum: item.product.cardDetail?.collectorNum || null,
        gameName: item.product.cardDetail?.gameRel?.name || null,
        condition: item.condition?.displayName || item.condition?.name || 'NM',
        language: item.language?.name || 'EN',
        languageCode: item.language?.code || 'en',
        finish: item.finish?.name || 'Normal',
        price: Number(item.price || 0),
        stock: item.stock,
        isPublished: item.isPublished,
        storageLocationId: item.storageLocationId,
        storageLocation: item.storageLocation,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * INV-6: Reubica en bloque múltiples variantes hacia una sola carpeta/caja (o null = "Sin asignar").
   * Garantiza pertenencia a la sucursal activa (Zero Trust).
   */
  async assignBulk(storeId: string, dto: AssignBulkStorageLocationDto) {
    if (!dto.inventoryItemIds || dto.inventoryItemIds.length === 0) {
      throw new BadRequestException('Debes seleccionar al menos una carta para reubicar.');
    }

    const targetLocationId = dto.storageLocationId?.trim() || null;

    if (targetLocationId) {
      const targetLoc = await this.prisma.storageLocation.findFirst({
        where: { id: targetLocationId, storeId },
        select: { id: true },
      });
      if (!targetLoc) {
        throw new NotFoundException('La carpeta o caja destino no existe en esta sucursal.');
      }
    }

    const result = await this.prisma.inventoryItem.updateMany({
      where: {
        id: { in: dto.inventoryItemIds },
        storeId,
      },
      data: {
        storageLocationId: targetLocationId,
      },
    });

    return {
      updatedCount: result.count,
      storageLocationId: targetLocationId,
    };
  }

  /**
   * Valida que un storageLocationId opcional pertenezca a la sucursal dada.
   */
  async assertValidForStore(storeId: string, storageLocationId?: string | null): Promise<string | null> {
    const clean = storageLocationId?.trim() || null;
    if (!clean) return null;

    const found = await this.prisma.storageLocation.findFirst({
      where: { id: clean, storeId },
      select: { id: true },
    });
    if (!found) {
      throw new BadRequestException('La ubicación física seleccionada no pertenece a esta sucursal.');
    }
    return found.id;
  }

  /**
   * Busca por nombre (case-insensitive) o crea automáticamente una ubicación en la sucursal.
   * Usado durante la subida masiva CSV cuando el archivo incluye la columna Carpeta/Caja/Location.
   */
  async findOrCreateByName(storeId: string, rawName?: string | null): Promise<string | null> {
    const cleanName = rawName?.trim();
    if (!cleanName) return null;

    const existing = await this.prisma.storageLocation.findFirst({
      where: {
        storeId,
        name: { equals: cleanName, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (existing) return existing.id;

    const isBox = /caja|box|bulk/i.test(cleanName);
    const isDisplay = /vitrina|display|exhibidor/i.test(cleanName);
    const type = isBox
      ? StorageLocationType.BOX
      : isDisplay
      ? StorageLocationType.DISPLAY
      : StorageLocationType.BINDER;

    const created = await this.prisma.storageLocation.create({
      data: {
        storeId,
        name: cleanName.slice(0, 80),
        type,
      },
      select: { id: true },
    });
    return created.id;
  }
}
