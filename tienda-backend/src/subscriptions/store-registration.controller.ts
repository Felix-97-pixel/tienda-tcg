import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { StoreRegistrationService } from './store-registration.service';
import {
  ConfirmRegistrationDto,
  InitStoreRegistrationDto,
  RegisterFreeStoreDto,
} from './dto/store-registration.dto';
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

  /* SELF_SIGNUP_DISABLED_MVP (SPEC-004):
   * La creación directa de cuentas de tienda desde el público queda desactivada.
   * Las tiendas interesadas deben postular vía POST /store-applications y pasar el filtro
   * manual del Superadministrador en /superadmin/applications.
   *
  @Post('register-free')
  async registerFree(
    @Body() dto: RegisterFreeStoreDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.registrationService.registerFreeStore(dto);
    const isProduction = process.env.NODE_ENV === 'production';

    if (result.access_token) {
      res.cookie('admin_access_token', result.access_token, {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? 'none' : 'lax',
        maxAge: 24 * 60 * 60 * 1000,
        path: '/',
      });
    }

    return result;
  }
  */

  /* WEBPAY_DISABLED_MVP: Endpoints de suscripción mensual con Webpay Plus comentados
   * durante el lanzamiento gratuito ($0/mes + comisión por venta Mercado Pago Split).
   *
  @Post('init')
  async init(@Body() dto: InitStoreRegistrationDto) {
    return this.registrationService.initRegistration(dto);
  }

  @Post('confirm')
  async confirm(@Body() dto: ConfirmRegistrationDto) {
    return this.registrationService.confirmRegistration(dto.token_ws);
  }
  */
}
