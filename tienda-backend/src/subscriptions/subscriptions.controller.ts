import {
  Body,
  Controller,
  Get,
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
   */
  @Post('renew')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.HOLDING_SETTINGS)
  async renewSubscription(@Req() req: any, @Body() dto: RenewSubscriptionDto) {
    const companyId = req.user?.companyId;
    return this.subscriptionsService.initRenewal(companyId, dto);
  }

  /**
   * Confirma la orden de pago de renovación de Webpay.
   */
  @Post('renew/confirm')
  async confirmRenewal(@Body() dto: ConfirmRenewalDto) {
    return this.subscriptionsService.confirmRenewal(dto.token_ws);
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
