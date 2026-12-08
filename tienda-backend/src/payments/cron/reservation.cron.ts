import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ReservationCronService {
  private readonly logger = new Logger(ReservationCronService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Libera reservas de stock vencidas (15 minutos) de forma granular por VendorOrder (INV-5 & INV-6).
   * Si en una orden multi-tienda una tienda fue pagada (PAID) y otra expiró (PENDING),
   * solo cancela la sub-orden expirada y mantiene intacta la compra pagada (Order -> PARTIALLY_PAID).
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async releaseExpiredReservations() {
    const expired = await this.prisma.stockReservation.findMany({
      where: { expiresAt: { lte: new Date() } },
    });

    if (expired.length === 0) return;

    this.logger.log(`Liberando ${expired.length} reservas de stock vencidas.`);

    await this.prisma.$transaction(async (tx) => {
      const affectedVendorOrderIds = new Set<string>();
      const affectedOrderIds = new Set<string>();

      for (const res of expired) {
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
        if (res.vendorOrderId) affectedVendorOrderIds.add(res.vendorOrderId);
        affectedOrderIds.add(res.orderId);
      }

      await tx.stockReservation.deleteMany({
        where: { id: { in: expired.map((r) => r.id) } },
      });

      if (affectedVendorOrderIds.size > 0) {
        await tx.vendorOrder.updateMany({
          where: {
            id: { in: [...affectedVendorOrderIds] },
            status: 'PENDING',
          },
          data: { status: 'CANCELLED' },
        });
      }

      for (const orderId of affectedOrderIds) {
        const vos = await tx.vendorOrder.findMany({
          where: { orderId },
          select: { status: true },
        });
        if (vos.length === 0) continue;

        const allPaid = vos.every((v) => v.status === 'PAID');
        const somePaid = vos.some((v) => v.status === 'PAID');
        const allCancelled = vos.every((v) => v.status === 'CANCELLED');

        const nextStatus = allPaid
          ? 'PAID'
          : somePaid
          ? 'PARTIALLY_PAID'
          : allCancelled
          ? 'CANCELLED'
          : 'PENDING';

        await tx.order.update({
          where: { id: orderId },
          data: { status: nextStatus },
        });
      }
    });
  }
}
