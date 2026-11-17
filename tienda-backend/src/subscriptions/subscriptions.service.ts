import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { WebpayProvider } from '../payments/providers/webpay.provider';
import { UfService } from './uf.service';
import { RenewSubscriptionDto } from './dto/subscription.dto';

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ufService: UfService,
    private readonly webpayProvider: WebpayProvider,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Consulta el estado de la suscripción, los días restantes y la capacidad de catálogo usada.
   */
  async getCompanySubscription(companyId: string) {
    if (!companyId) {
      throw new BadRequestException('ID de empresa no proporcionado');
    }

    let sub = await this.prisma.companySubscription.findUnique({
      where: { companyId },
      include: {
        plan: true,
        company: {
          select: { id: true, name: true, rut: true, planId: true },
        },
      },
    });

    // Si la empresa es previa a este módulo, aprovisionar suscripción predeterminada
    if (!sub) {
      const defaultPlan =
        (await this.prisma.subscriptionPlan.findFirst({ where: { isStandard: true } })) ||
        (await this.prisma.subscriptionPlan.findFirst());

      if (!defaultPlan) {
        throw new NotFoundException('No hay planes de suscripción configurados en el sistema.');
      }

      const now = new Date();
      sub = await this.prisma.companySubscription.create({
        data: {
          companyId,
          planId: defaultPlan.id,
          status: 'ACTIVE',
          currentPeriodStart: now,
          currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), // 30 días base
        },
        include: {
          plan: true,
          company: {
            select: { id: true, name: true, rut: true, planId: true },
          },
        },
      });
    }

    const now = new Date();
    const msRemaining = sub.currentPeriodEnd.getTime() - now.getTime();
    const daysRemaining = Math.ceil(msRemaining / (1000 * 60 * 60 * 24));
    const monthsRemaining = Number((Math.max(0, daysRemaining) / 30).toFixed(1));

    // Determinar estado dinámico
    let computedStatus = sub.status;
    if (daysRemaining <= 0) {
      computedStatus = 'EXPIRED';
      if (sub.status !== 'EXPIRED') {
        await this.prisma.companySubscription.update({
          where: { id: sub.id },
          data: { status: 'EXPIRED' },
        }).catch(() => {});
      }
    }

    // Porcentaje de tiempo transcurrido en el periodo actual
    const totalPeriodMs = sub.currentPeriodEnd.getTime() - sub.currentPeriodStart.getTime();
    const elapsedMs = now.getTime() - sub.currentPeriodStart.getTime();
    const progressPercentage = Math.min(
      100,
      Math.max(0, Math.round((elapsedMs / (totalPeriodMs || 1)) * 100)),
    );

    // Contar total de SKUs únicos en inventario de todas las sucursales de la empresa
    const currentSkusCount = await this.prisma.inventoryItem.count({
      where: {
        store: { companyId },
      },
    });

    return {
      subscription: {
        id: sub.id,
        companyId: sub.companyId,
        planId: sub.planId,
        status: computedStatus,
        currentPeriodStart: sub.currentPeriodStart,
        currentPeriodEnd: sub.currentPeriodEnd,
        extraBranchesCount: sub.extraBranchesCount,
        autoRenew: sub.autoRenew,
      },
      plan: {
        id: sub.plan.id,
        name: sub.plan.name,
        description: sub.plan.description,
        priceUf: Number(sub.plan.price),
        skuLimit: sub.plan.skuLimit,
      },
      stats: {
        daysRemaining: Math.max(0, daysRemaining),
        monthsRemaining,
        isExpiringSoon: daysRemaining <= 7 && daysRemaining > 0,
        isExpired: daysRemaining <= 0,
        progressPercentage,
        currentSkusCount,
        skuLimit: sub.plan.skuLimit,
        isOverLimit: sub.plan.skuLimit !== -1 && currentSkusCount > sub.plan.skuLimit,
      },
    };
  }

  /**
   * Inicia el proceso de renovación o extensión anticipada de suscripción vía Webpay.
   */
  async initRenewal(companyId: string, dto: RenewSubscriptionDto) {
    const subInfo = await this.getCompanySubscription(companyId);
    const sub = subInfo.subscription;

    const targetPlanId = dto.planId || sub.planId;
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: targetPlanId },
    });
    if (!plan) throw new NotFoundException('Plan no encontrado');

    const months = dto.periodMonths || 1;
    const quote = await this.ufService.calculateCheckoutTotals(
      Number(plan.price),
      months,
      sub.extraBranchesCount,
    );

    const buyOrder = `REN-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
    const sessionId = `SES-REN-${Date.now()}`;

    const frontendUrl =
      this.configService.get<string>('FRONTEND_URL') ||
      this.configService.get<string>('NEXT_PUBLIC_APP_URL') ||
      'http://localhost:3000';
    const returnUrl = `${frontendUrl}/admin/subscription/confirm`;

    const txResponse = await this.webpayProvider.transaction.create(
      buyOrder,
      sessionId,
      quote.totalClp,
      returnUrl,
    );

    // Calcular fechas del periodo a contratar
    const now = new Date();
    const periodStart = subInfo.stats.isExpired ? now : sub.currentPeriodEnd;
    const periodEnd = new Date(periodStart.getTime() + months * 30 * 24 * 60 * 60 * 1000);

    // Registrar factura en estado pendiente
    await this.prisma.subscriptionInvoice.create({
      data: {
        subscriptionId: sub.id,
        companyId,
        planId: plan.id,
        grossUf: quote.grossUf,
        discountPercentage: quote.discountPercentage,
        discountUf: Number((quote.grossUf - quote.netUf).toFixed(4)),
        netUf: quote.netUf,
        netClp: quote.netClp,
        vatClp: quote.vatClp,
        amountClp: quote.totalClp,
        amountUf: quote.netUf,
        ufValueApplied: quote.ufValue,
        periodMonths: months,
        paymentMethod: 'WEBPAY',
        gatewayBuyOrder: buyOrder,
        gatewayToken: txResponse.token,
        status: 'PENDING',
        periodStart,
        periodEnd,
      },
    });

    return {
      token: txResponse.token,
      url: txResponse.url,
      buyOrder,
      quote,
    };
  }

  /**
   * Confirma el pago de renovación y extiende el periodo activo de la suscripción.
   */
  async confirmRenewal(tokenWs: string) {
    if (!tokenWs) {
      throw new BadRequestException('Token de transacción no proporcionado.');
    }

    const invoice = await this.prisma.subscriptionInvoice.findFirst({
      where: { gatewayToken: tokenWs },
      include: { subscription: true },
    });

    if (!invoice) {
      throw new NotFoundException('Factura de suscripción no encontrada.');
    }

    if (invoice.status === 'PAID') {
      return { success: true, message: 'La renovación ya fue aplicada previamente.', invoice };
    }

    let commitResponse: any;
    try {
      commitResponse = await this.webpayProvider.transaction.commit(tokenWs);
    } catch (err: any) {
      this.logger.error('Error confirmando renovación con Webpay:', err);
      await this.prisma.subscriptionInvoice.update({
        where: { id: invoice.id },
        data: { status: 'FAILED' },
      });
      throw new BadRequestException('Transacción de renovación anulada o fallida.');
    }

    if (commitResponse.response_code !== 0) {
      await this.prisma.subscriptionInvoice.update({
        where: { id: invoice.id },
        data: { status: 'FAILED' },
      });
      throw new BadRequestException(
        `Pago rechazado por el banco (Código: ${commitResponse.response_code}).`,
      );
    }

    // Pago exitoso: Extender suscripción
    const now = new Date();
    const currentSub = invoice.subscription;
    const isExpired = currentSub.currentPeriodEnd.getTime() < now.getTime();

    // Si aún está activa, suma el tiempo al final actual; si está vencida, arranca desde hoy
    const newPeriodStart = isExpired ? now : currentSub.currentPeriodStart;
    const baseDate = isExpired ? now : currentSub.currentPeriodEnd;
    const newPeriodEnd = new Date(
      baseDate.getTime() + invoice.periodMonths * 30 * 24 * 60 * 60 * 1000,
    );

    await this.prisma.$transaction([
      this.prisma.subscriptionInvoice.update({
        where: { id: invoice.id },
        data: {
          status: 'PAID',
          paidAt: now,
          gatewayAuthCode: String(commitResponse.authorization_code || ''),
          periodStart: baseDate,
          periodEnd: newPeriodEnd,
        },
      }),
      this.prisma.companySubscription.update({
        where: { id: currentSub.id },
        data: {
          status: 'ACTIVE',
          planId: invoice.planId,
          currentPeriodStart: newPeriodStart,
          currentPeriodEnd: newPeriodEnd,
        },
      }),
      this.prisma.company.update({
        where: { id: invoice.companyId },
        data: { planId: invoice.planId },
      }),
    ]);

    return {
      success: true,
      message: 'Suscripción extendida exitosamente.',
      newPeriodEnd,
      paymentDetails: {
        amountClp: invoice.amountClp,
        authorizationCode: commitResponse.authorization_code,
        paymentTypeCode: commitResponse.payment_type_code,
        cardLastFour: commitResponse.card_detail?.card_number,
      },
    };
  }

  /**
   * Consulta el historial de facturas y pagos realizados por la empresa.
   */
  async getInvoices(companyId: string) {
    return this.prisma.subscriptionInvoice.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}
