import {
  Body,
  Controller,
  Get,
  GoneException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SubscriptionsService } from './subscriptions.service';
import { ConfirmRenewalDto, RenewSubscriptionDto } from './dto/subscription.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/constants/permissions.enum';

@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  /**
   * Consulta el estado de suscripción de la empresa del usuario autenticado.
   */
  @Get('me')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.HOLDING_SETTINGS)
  async getMySubscription(@Req() req: any) {
    const companyId = req.user?.companyId;
    return this.subscriptionsService.getCompanySubscription(companyId);
  }

  /**
   * Inicia la orden de renovación / extensión anticipada de suscripción vía Webpay.
   * Deshabilitado en modelo vigente ($0/mes + comisión por venta vía Mercado Pago Split, SPEC-014).
   */
  @Post('renew')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.HOLDING_SETTINGS)
  async renewSubscription(@Req() _req: any, @Body() _dto: RenewSubscriptionDto) {
    throw new GoneException(
      'Las suscripciones mensuales están deshabilitadas en el modelo actual ($0/mes + comisión por venta).',
    );
  }

  /**
   * Confirma la orden de pago de renovación de Webpay.
   * Protegido y deshabilitado en modelo vigente (SPEC-014).
   */
  @Post('renew/confirm')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.HOLDING_SETTINGS)
  async confirmRenewal(@Body() _dto: ConfirmRenewalDto) {
    throw new GoneException(
      'La confirmación de renovaciones vía Webpay está deshabilitada en el modelo actual.',
    );
  }

  /**
   * Historial de facturas y pagos realizados por la empresa.
   */
  @Get('invoices')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.HOLDING_SETTINGS)
  async getInvoices(@Req() req: any) {
    const companyId = req.user?.companyId;
    return this.subscriptionsService.getInvoices(companyId);
  }
}
