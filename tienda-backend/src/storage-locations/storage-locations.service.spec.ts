import { ConflictException, NotFoundException } from '@nestjs/common';
import { StorageLocationsService } from './storage-locations.service';

describe('StorageLocationsService (SPEC-002)', () => {
  let service: StorageLocationsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      storageLocation: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      inventoryItem: {
        findMany: jest.fn(),
        updateMany: jest.fn(),
      },
      store: {
        findFirst: jest.fn(),
      },
    };
    service = new StorageLocationsService(mockPrisma);
  });

  it('rejects duplicate folder names within the same branch', async () => {
    mockPrisma.storageLocation.findFirst.mockResolvedValue({ id: 'loc-1', name: 'Carpeta Roja #1' });

    await expect(
      service.create('store-1', { name: 'Carpeta Roja #1' }),
    ).rejects.toThrow(ConflictException);
  });

  it('relocates cards in bulk strictly scoped to the branch (INV-6)', async () => {
    mockPrisma.storageLocation.findFirst.mockResolvedValue({ id: 'loc-target' });
    mockPrisma.inventoryItem.updateMany.mockResolvedValue({ count: 3 });

    const res = await service.assignBulk('store-1', {
      inventoryItemIds: ['inv-1', 'inv-2', 'inv-3'],
      storageLocationId: 'loc-target',
    });

    expect(mockPrisma.inventoryItem.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['inv-1', 'inv-2', 'inv-3'] }, storeId: 'store-1' },
      data: { storageLocationId: 'loc-target' },
    });
    expect(res).toEqual({ updatedCount: 3, storageLocationId: 'loc-target' });
  });

  it('rejects bulk move if target folder does not belong to the branch', async () => {
    mockPrisma.storageLocation.findFirst.mockResolvedValue(null);

    await expect(
      service.assignBulk('store-1', {
        inventoryItemIds: ['inv-1'],
        storageLocationId: 'other-store-loc',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('auto-detects BOX type when creating a folder from CSV column', async () => {
    mockPrisma.storageLocation.findFirst.mockResolvedValue(null);
    mockPrisma.storageLocation.create.mockResolvedValue({ id: 'loc-box-1' });

    const id = await service.findOrCreateByName('store-1', 'Caja Bulk Azul A3');
    expect(id).toBe('loc-box-1');
    expect(mockPrisma.storageLocation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          storeId: 'store-1',
          name: 'Caja Bulk Azul A3',
          type: 'BOX',
        }),
      }),
    );
  });

  it('removes a folder without deleting cards and returns unassigned count (INV-2)', async () => {
    mockPrisma.storageLocation.findFirst.mockResolvedValue({
      id: 'loc-1',
      _count: { items: 7 },
    });
    mockPrisma.storageLocation.delete.mockResolvedValue({ id: 'loc-1' });

    const res = await service.remove('store-1', 'loc-1');
    expect(res).toEqual({ deleted: true, id: 'loc-1', unassignedItemsCount: 7 });
  });
});
