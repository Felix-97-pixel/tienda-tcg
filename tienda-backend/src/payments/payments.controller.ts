import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { CreateOrderDto } from './dto/create-order.dto';
import { DispatchVendorOrderDto } from './dto/dispatch-vendor-order.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { MpWebhookService } from './services/mp-webhook.service';

import { GetOrderStatusQuery } from './queries/impl/get-order-status.query';
import { ListOrdersQuery } from './queries/impl/list-orders.query';
import { GetSalesStatsQuery } from './queries/impl/get-sales-stats.query';
import { GetAdvancedReportsQuery } from './queries/impl/get-advanced-reports.query';
import { ExportReportsQuery } from './queries/impl/export-reports.query';
import { GetTopProductsQuery } from './queries/impl/get-top-products.query';

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly mpWebhookService: MpWebhookService,
  ) {}

  /**
   * PATCH /payments/vendor-orders/:id/dispatch
   * Registra despacho e ingresa número de seguimiento oficial.
   */
  @Patch('vendor-orders/:id/dispatch')
  @UseGuards(JwtAuthGuard)
  async dispatchVendorOrder(
    @Param('id') vendorOrderId: string,
    @Body() dto: DispatchVendorOrderDto,
    @Req() req: Request & { user: { userId: string } },
  ) {
    const { DispatchVendorOrderCommand } = await import(
      './commands/impl/dispatch-vendor-order.command'
    );
    return this.commandBus.execute(
      new DispatchVendorOrderCommand(vendorOrderId, dto, req.user.userId),
    );
  }

  /**
   * POST /payments/mp/split-checkout
   * SPEC-001: Crea Orden Maestra + Reserva Atómica de Stock (15 min) + Preferencias Mercado Pago Split
   * usando el access_token de cada tienda vendedora y `marketplace_fee` (constante única 10% + IVA) a TapTrade.
   */
  @Post('mp/split-checkout')
  @UseGuards(OptionalJwtAuthGuard)
  async createSplitCheckout(
    @Body() dto: CreateOrderDto,
    @Req() req: Request & { user?: { userId: string } },
  ) {
    const userId = req.user?.userId ?? null;
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const backendUrl = process.env.BACKEND_URL || 'http://localhost:3001/api/v1';
    const { CreateSplitCheckoutCommand } = await import(
      './commands/impl/create-split-checkout.command'
    );
    return this.commandBus.execute(
      new CreateSplitCheckoutCommand(dto, userId, frontendUrl, backendUrl),
    );
  }

  /**
   * GET /payments/mp/checkout-session/:orderId
   * Retorna el estado en vivo de una sesión de Split Checkout Multi-Tienda (timer 15m + links por tienda).
   */
  @Get('mp/checkout-session/:orderId')
  @UseGuards(OptionalJwtAuthGuard)
  getSplitCheckoutSession(
    @Param('orderId') orderId: string,
    @Req() req: Request & { user?: { userId?: string; role?: string } },
  ) {
    return this.mpWebhookService.getCheckoutSession(
      orderId,
      req.user?.userId,
      req.user?.role,
    );
  }

  /**
   * POST /payments/mp/verify-return
   * Verifica server-side un pago cuando el comprador retorna desde Mercado Pago Checkout Pro.
   */
  @Post('mp/verify-return')
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async verifyMercadoPagoReturn(
    @Body() body: { paymentId?: string; vendorOrderId?: string },
  ) {
    if (!body?.paymentId || !body?.vendorOrderId) {
      throw new BadRequestException('paymentId y vendorOrderId son requeridos.');
    }
    return this.mpWebhookService.processPaymentNotification(
      body.vendorOrderId,
      String(body.paymentId),
    );
  }

  /**
   * POST /payments/mp/webhook
   * Receptor oficial de Webhooks/IPN de Mercado Pago (idempotente, firma x-signature HMAC y verificación server-side).
   */
  @Post('mp/webhook')
  @HttpCode(HttpStatus.OK)
  async handleMercadoPagoWebhook(
    @Query('vendorOrderId') vendorOrderId: string | undefined,
    @Query('data.id') queryDataId: string | undefined,
    @Query('id') queryId: string | undefined,
    @Query('topic') topic: string | undefined,
    @Headers('x-signature') xSignature: string | undefined,
    @Headers('x-request-id') xRequestId: string | undefined,
    @Body() body: any,
  ) {
    const eventType = body?.type || topic;
    const paymentId = body?.data?.id || queryDataId || queryId;

    if (eventType && eventType !== 'payment') {
      return { received: true, ignored: true };
    }
    if (!vendorOrderId || !paymentId) {
      return { received: true, ignored: true };
    }

    const validSignature = this.mpWebhookService.verifyWebhookSignature({
      xSignature,
      xRequestId,
      dataId: String(paymentId),
    });

    if (!validSignature) {
      throw new UnauthorizedException('Firma x-signature de Mercado Pago inválida.');
    }

    return this.mpWebhookService.processPaymentNotification(
      vendorOrderId,
      String(paymentId),
    );
  }

  /**
   * POST /payments/mp/cancel-pending/:orderId
   * Cancela sub-órdenes aún PENDING y libera su StockReservation al instante.
   * Protegido contra IDOR: requiere ser el usuario dueño de la orden, SUPERADMIN o presentar sessionToken HMAC válido.
   */
  @Post('mp/cancel-pending/:orderId')
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  cancelPendingSplitOrder(
    @Param('orderId') orderId: string,
    @Body() body: { sessionToken?: string } = {},
    @Req() req: Request & { user?: { userId?: string; role?: string } },
  ) {
    return this.mpWebhookService.cancelPendingVendorOrders(orderId, {
      userId: req.user?.userId,
      role: req.user?.role,
      sessionToken: body?.sessionToken,
    });
  }

  /* LEGACY_PAYMENT_DISABLED_MVP: Endpoints heredados de cobro centralizado desactivados.
   * El único flujo oficial en producción es Mercado Pago Split (`POST /payments/mp/split-checkout`).
   *
  @Post('create-preference')
  @UseGuards(OptionalJwtAuthGuard)
  async createPreference(
    @Body() dto: CreateOrderDto,
    @Req() req: Request & { user?: { userId: string } },
  ) {
    const userId = req.user?.userId ?? null;
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const returnUrl = `${frontendUrl}/checkout/result`;
    const { CreateMpPreferenceCommand } = await import(
      './commands/impl/create-mp-preference.command'
    );
    return this.commandBus.execute(
      new CreateMpPreferenceCommand(dto, userId, returnUrl),
    );
  }

  @Post('process')
  @UseGuards(OptionalJwtAuthGuard)
  async processTransaction(
    @Body() dto: CreateOrderDto,
    @Req() req: Request & { user?: { userId: string } },
  ) {
    const userId = req.user?.userId ?? null;
    const { ProcessPaymentCommand } = await import(
      './commands/impl/process-payment.command'
    );
    return this.commandBus.execute(new ProcessPaymentCommand(dto, userId));
  }
  */

  /* WEBPAY_DISABLED_MVP: Endpoints de Transbank Webpay Plus comentados temporalmente
   * para lanzamiento exclusivo con Mercado Pago Split (0% fondos de terceros en cuenta TapTrade).
   * Reactivar cuando se habilite Webpay Plus Mall en Fase 2.
   *
  @Post('init-transaction')
  @UseGuards(OptionalJwtAuthGuard)
  async initTransaction(
    @Body() dto: CreateOrderDto,
    @Req() req: Request & { user?: { userId: string } },
  ) {
    const userId = req.user?.userId ?? null;
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const returnUrl = `${frontendUrl}/checkout/result`;
    const { InitTransactionCommand } = await import(
      './commands/impl/init-transaction.command'
    );
    return this.commandBus.execute(
      new InitTransactionCommand(dto, userId, returnUrl),
    );
  }

  @Post('commit-transaction')
  async commitTransaction(@Body() body: { token_ws: string }) {
    if (!body?.token_ws) {
      throw new BadRequestException('token_ws es requerido para confirmar la transacción');
    }
    const { CommitTransactionCommand } = await import(
      './commands/impl/commit-transaction.command'
    );
    return this.commandBus.execute(
      new CommitTransactionCommand(body.token_ws),
    );
  }
  */

  /**
   * GET /payments/order/:orderId
   * Estado de una orden (para la página de resultado)
   */
  @Get('order/:orderId')
  @UseGuards(OptionalJwtAuthGuard)
  getOrderStatus(
    @Param('orderId') orderId: string,
    @Req() req: Request & { user?: { userId: string; role?: string } },
  ) {
    return this.queryBus.execute(
      new GetOrderStatusQuery(orderId, req.user?.userId, req.user?.role),
    );
  }

  /**
   * GET /payments/orders  (Admin)
   */
  @Get('orders')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPERADMIN)
  listOrders(
    @Req() req: Request & { user?: { userId: string; role?: string; activeStoreId?: string } },
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('status') status?: string,
    @Query('deliveryStatus') deliveryStatus?: string,
  ) {
    const requestedStoreId = (req.headers['x-store-id'] as string) || req.user?.activeStoreId;
    return this.queryBus.execute(
      new ListOrdersQuery(
        +page,
        +limit,
        req.user?.userId,
        req.user?.role,
        status,
        deliveryStatus,
        requestedStoreId,
      ),
    );
  }

  /**
   * GET /payments/stats  (Admin)
   */
  @Get('stats')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPERADMIN)
  getSalesStats(
    @Req() req: Request & { user?: { userId: string; role?: string; activeStoreId?: string } },
  ) {
    const requestedStoreId = (req.headers['x-store-id'] as string) || req.user?.activeStoreId;
    return this.queryBus.execute(
      new GetSalesStatsQuery(req.user?.userId, req.user?.role, requestedStoreId),
    );
  }

  /**
   * GET /payments/stats/top-products (Admin)
   */
  @Get('stats/top-products')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPERADMIN)
  getTopProducts(
    @Req() req: Request & { user?: { userId: string; role?: string; activeStoreId?: string } },
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const requestedStoreId = (req.headers['x-store-id'] as string) || req.user?.activeStoreId;
    return this.queryBus.execute(
      new GetTopProductsQuery(startDate, endDate, req.user?.userId, req.user?.role, requestedStoreId),
    );
  }

  /**
   * GET /payments/reports/advanced (Admin)
   */
  @Get('reports/advanced')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPERADMIN)
  getAdvancedReports(
    @Req() req: Request & { user?: { userId: string; role?: string; activeStoreId?: string } },
  ) {
    const requestedStoreId = (req.headers['x-store-id'] as string) || req.user?.activeStoreId;
    return this.queryBus.execute(
      new GetAdvancedReportsQuery(req.user?.userId, req.user?.role, requestedStoreId),
    );
  }

  /**
   * GET /payments/reports/export/:type (Admin)
   */
  @Get('reports/export/:type')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPERADMIN)
  exportReports(
    @Param('type') type: 'inventory' | 'deadstock' | 'transactions' | 'lowstock',
    @Req() req: Request & { user?: { userId: string; role?: string; activeStoreId?: string } },
  ) {
    const requestedStoreId = (req.headers['x-store-id'] as string) || req.user?.activeStoreId;
    return this.queryBus.execute(
      new ExportReportsQuery(type, req.user?.userId, req.user?.role, requestedStoreId),
    );
  }
}
