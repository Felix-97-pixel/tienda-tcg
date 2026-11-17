import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { StoreRegistrationService } from './store-registration.service';
import { ConfirmRegistrationDto, InitStoreRegistrationDto } from './dto/store-registration.dto';
import { UfService } from './uf.service';
import { PrismaService } from '../prisma/prisma.service';

@Controller('store-registration')
export class StoreRegistrationController {
  constructor(
    private readonly registrationService: StoreRegistrationService,
    private readonly ufService: UfService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Consulta los planes estándar disponibles y calcula el valor en CLP según la UF actual.
   */
  @Get('plans')
  async getPublicPlans() {
    const plans = await this.prisma.subscriptionPlan.findMany({
      where: { isStandard: true },
      orderBy: { price: 'asc' },
    });

    const ufData = await this.ufService.getCurrentUf();

    const enriched = await Promise.all(
      plans.map(async (p) => {
        const quote1Month = await this.ufService.calculateCheckoutTotals(Number(p.price), 1);
        const quote6Months = await this.ufService.calculateCheckoutTotals(Number(p.price), 6);
        const quote12Months = await this.ufService.calculateCheckoutTotals(Number(p.price), 12);
        return {
          ...p,
          priceUf: Number(p.price),
          quotes: {
            monthly: quote1Month,
            semiannual: quote6Months,
            annual: quote12Months,
          },
        };
      }),
    );

    return {
      uf: ufData,
      plans: enriched,
    };
  }

  /**
   * Cotiza un plan y periodo específico en CLP con desglose de IVA y descuentos.
   */
  @Get('quote')
  async getQuote(
    @Query('planId') planId: string,
    @Query('periodMonths') periodMonths: string,
  ) {
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: planId },
    });
    if (!plan) return { error: 'Plan no encontrado' };

    const months = parseInt(periodMonths, 10) || 1;
    return this.ufService.calculateCheckoutTotals(Number(plan.price), months);
  }

  /**
   * Comprueba si un subdominio está libre para ser registrado.
   */
  @Get('check-subdomain/:subdomain')
  async checkSubdomain(@Param('subdomain') subdomain: string) {
    const available = await this.registrationService.isSubdomainAvailable(subdomain);
    const clean = this.registrationService.sanitizeSubdomain(subdomain);
    return {
      subdomain: clean,
      available,
    };
  }

  /**
   * Inicia el registro de una tienda y genera la orden de pago en Webpay.
   */
  @Post('init')
  async init(@Body() dto: InitStoreRegistrationDto) {
    return this.registrationService.initRegistration(dto);
  }

  /**
   * Confirma la orden de pago de Webpay y aprovisiona la cuenta de la tienda.
   */
  @Post('confirm')
  async confirm(@Body() dto: ConfirmRegistrationDto) {
    return this.registrationService.confirmRegistration(dto.token_ws);
  }
}
