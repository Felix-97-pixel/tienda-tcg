import { BadRequestException, NotFoundException } from '@nestjs/common';
import { StoreApplicationStatus } from '@prisma/client';
import { StoreApplicationsService } from './store-applications.service';

describe('StoreApplicationsService (SPEC-004)', () => {
  const buildService = () => {
    const prismaMock: any = {
      storeApplication: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        groupBy: jest.fn(),
        update: jest.fn(),
      },
    };
    return { service: new StoreApplicationsService(prismaMock), prismaMock };
  };

  it('creates a NEW store application without creating users or stores and sanitizes subdomain', async () => {
    const { service, prismaMock } = buildService();
    prismaMock.storeApplication.findFirst.mockResolvedValue(null);
    prismaMock.storeApplication.create.mockResolvedValue({
      id: 'app-1',
      status: StoreApplicationStatus.NEW,
      storeName: 'Dragón TCG',
      createdAt: new Date('2026-12-10T20:00:00Z'),
    });

    const result = await service.createApplication({
      applicantName: '  Carlos Soto ',
      applicantEmail: 'Carlos@DragonTCG.cl ',
      applicantPhone: '+56 9 8765 4321',
      storeName: 'Dragón TCG',
      desiredSubdomain: 'Dragón TCG!!',
      businessType: 'PHYSICAL_STORE',
      hasSiiActivity: true,
      gamesOfInterest: ['Magic: The Gathering', 'Pokémon TCG'],
    });

    expect(result.status).toBe(StoreApplicationStatus.NEW);
    expect(prismaMock.storeApplication.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          applicantEmail: 'carlos@dragontcg.cl',
          desiredSubdomain: 'dragontcg',
          status: StoreApplicationStatus.NEW,
        }),
      }),
    );
  });

  it('blocks duplicate open (NEW / IN_PROGRESS) applications for the same email', async () => {
    const { service, prismaMock } = buildService();
    prismaMock.storeApplication.findFirst.mockResolvedValue({
      id: 'app-existing',
      status: StoreApplicationStatus.NEW,
    });

    await expect(
      service.createApplication({
        applicantName: 'Carlos',
        applicantEmail: 'carlos@dragontcg.cl',
        applicantPhone: '+56987654321',
        storeName: 'Dragon TCG',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('lists applications with exact counts for NEW, IN_PROGRESS, and CLOSED', async () => {
    const { service, prismaMock } = buildService();
    prismaMock.storeApplication.findMany.mockResolvedValue([{ id: 'app-1', status: 'NEW' }]);
    prismaMock.storeApplication.groupBy.mockResolvedValue([
      { status: StoreApplicationStatus.NEW, _count: { _all: 3 } },
      { status: StoreApplicationStatus.IN_PROGRESS, _count: { _all: 2 } },
      { status: StoreApplicationStatus.CLOSED, _count: { _all: 5 } },
    ]);

    const res = await service.listApplications({ status: 'NEW' });
    expect(res.counts).toEqual({ NEW: 3, IN_PROGRESS: 2, CLOSED: 5, ALL: 10 });
    expect(res.items).toHaveLength(1);
  });

  it('updates status to IN_PROGRESS / CLOSED and records reviewer audit fields', async () => {
    const { service, prismaMock } = buildService();
    prismaMock.storeApplication.findUnique.mockResolvedValue({ id: 'app-1' });
    prismaMock.storeApplication.update.mockResolvedValue({
      id: 'app-1',
      status: StoreApplicationStatus.IN_PROGRESS,
      adminNotes: 'Contactado por WhatsApp',
    });

    const updated = await service.updateApplication(
      'app-1',
      { status: StoreApplicationStatus.IN_PROGRESS, adminNotes: ' Contactado por WhatsApp ' },
      'superadmin-1',
    );
    expect(updated.status).toBe(StoreApplicationStatus.IN_PROGRESS);
    expect(prismaMock.storeApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: StoreApplicationStatus.IN_PROGRESS,
          adminNotes: 'Contactado por WhatsApp',
          reviewedByUserId: 'superadmin-1',
        }),
      }),
    );

    prismaMock.storeApplication.findUnique.mockResolvedValue(null);
    await expect(
      service.updateApplication('missing', { status: StoreApplicationStatus.CLOSED }, 'superadmin-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
