import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { StoreApplicationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateStoreApplicationDto,
  UpdateStoreApplicationDto,
} from './dto/store-application.dto';

@Injectable()
export class StoreApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

  private sanitizeSubdomain(raw?: string): string | null {
    if (!raw) return null;
    const clean = raw
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-]/g, '')
      .replace(/^-+|-+$/g, '');
    return clean || null;
  }

  /**
   * Registra una postulación pública de cuenta de tienda (SIN crear usuario ni tienda automáticamente).
   * Queda en estado NEW para revisión y filtro manual del Superadministrador.
   */
  async createApplication(dto: CreateStoreApplicationDto) {
    const email = dto.applicantEmail.trim().toLowerCase();
    const storeName = dto.storeName.trim();
    const desiredSubdomain = this.sanitizeSubdomain(dto.desiredSubdomain);

    // Evitar spam de múltiples solicitudes abiertas con el mismo correo
    const existingOpen = await this.prisma.storeApplication.findFirst({
      where: {
        applicantEmail: email,
        status: { in: [StoreApplicationStatus.NEW, StoreApplicationStatus.IN_PROGRESS] },
      },
      select: { id: true, status: true },
    });

    if (existingOpen) {
      throw new BadRequestException(
        'Ya tenemos una solicitud activa en revisión para este correo. Nuestro equipo se pondrá en contacto contigo a la brevedad.',
      );
    }

    const application = await this.prisma.storeApplication.create({
      data: {
        applicantName: dto.applicantName.trim(),
        applicantEmail: email,
        applicantPhone: dto.applicantPhone.trim(),
        storeName,
        desiredSubdomain,
        businessType: dto.businessType || 'PHYSICAL_STORE',
        hasSiiActivity: Boolean(dto.hasSiiActivity),
        rut: dto.rut?.trim() || null,
        city: dto.city?.trim() || null,
        address: dto.address?.trim() || null,
        socialUrl: dto.socialUrl?.trim() || null,
        gamesOfInterest: Array.isArray(dto.gamesOfInterest)
          ? dto.gamesOfInterest.map((g) => String(g).trim()).filter(Boolean)
          : [],
        estimatedInventory: dto.estimatedInventory?.trim() || null,
        message: dto.message?.trim() || null,
        status: StoreApplicationStatus.NEW,
      },
    });

    return {
      id: application.id,
      status: application.status,
      storeName: application.storeName,
      createdAt: application.createdAt,
    };
  }

  /**
   * Lista todas las solicitudes de tiendas para el panel de Superadministrador con contadores por estado.
   */
  async listApplications(query: { status?: string; search?: string }) {
    const where: any = {};

    if (
      query.status &&
      query.status !== 'ALL' &&
      Object.values(StoreApplicationStatus).includes(
        query.status as StoreApplicationStatus,
      )
    ) {
      where.status = query.status as StoreApplicationStatus;
    }

    if (query.search && query.search.trim()) {
      const q = query.search.trim();
      where.OR = [
        { storeName: { contains: q, mode: 'insensitive' } },
        { applicantName: { contains: q, mode: 'insensitive' } },
        { applicantEmail: { contains: q, mode: 'insensitive' } },
        { applicantPhone: { contains: q, mode: 'insensitive' } },
        { city: { contains: q, mode: 'insensitive' } },
        { rut: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [items, grouped] = await Promise.all([
      this.prisma.storeApplication.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
      }),
      this.prisma.storeApplication.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    const counts = {
      NEW: 0,
      IN_PROGRESS: 0,
      CLOSED: 0,
      ALL: 0,
    };
    for (const row of grouped) {
      counts[row.status] = row._count._all;
      counts.ALL += row._count._all;
    }

    return {
      counts,
      items,
    };
  }

  /**
   * Actualiza estado (NEW | IN_PROGRESS | CLOSED) y notas internas de seguimiento de una solicitud.
   */
  async updateApplication(
    id: string,
    dto: UpdateStoreApplicationDto,
    reviewerUserId: string,
  ) {
    const existing = await this.prisma.storeApplication.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Solicitud de tienda no encontrada.');
    }

    return this.prisma.storeApplication.update({
      where: { id },
      data: {
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.adminNotes !== undefined ? { adminNotes: dto.adminNotes.trim() || null } : {}),
        reviewedByUserId: reviewerUserId,
        reviewedAt: new Date(),
      },
    });
  }
}
