import {
  Controller,
  Get,
  Query,
  Req,
  Res,
  UseGuards,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { Response, Request } from 'express';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/constants/permissions.enum';
import { MpTokenService } from './services/mp-token.service';

interface AuthenticatedAdminRequest extends Request {
  user: {
    userId: string;
    activeStoreId?: string;
  };
}

@Controller('payments/mp')
export class MpOAuthController {
  private readonly logger = new Logger(MpOAuthController.name);

  constructor(
    private readonly config: ConfigService,
    private readonly mpTokenService: MpTokenService,
  ) {}

  @Get('connect')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LOCAL_STORE_SETTINGS)
  async connect(
    @Req() req: AuthenticatedAdminRequest,
    @Query('storeId') requestedStoreId: string | undefined,
    @Res() res: Response,
  ) {
    const userId = req.user.userId;
    const headerBranchId =
      (req.headers['x-store-id'] as string) ||
      (req.headers['x-branch-id'] as string) ||
      undefined;
    const storeId = await this.mpTokenService.resolveStoreIdForUser(
      userId,
      requestedStoreId || headerBranchId || req.user.activeStoreId,
    );

    if (!storeId) {
      return res.status(400).send('No se encontró una tienda asociada a tu cuenta.');
    }

    const appId = this.config.get<string>('MERCADOPAGO_APP_ID');
    const backendUrl = this.config
      .get<string>('BACKEND_URL', 'http://localhost:3001/api/v1')
      .replace(/\/$/, '');
    const redirectUri = `${backendUrl}/payments/mp/callback`;

    if (!appId) {
      this.logger.error('MERCADOPAGO_APP_ID is not configured');
      return res.status(500).send('MERCADOPAGO_APP_ID no configurado en el servidor');
    }

    // Generar state token firmado con HMAC-SHA256 para prevenir OAuth State Fixation
    const secret = this.config.get<string>('JWT_SECRET', 'fallback_secret');
    const timestamp = Date.now().toString();
    const payload = `${storeId}:${userId}:${timestamp}`;
    const hmac = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    const secureState = Buffer.from(`${payload}:${hmac}`).toString('base64url');

    const url = `https://auth.mercadopago.com/authorization?client_id=${appId}&response_type=code&platform_id=mp&state=${secureState}&redirect_uri=${encodeURIComponent(redirectUri)}`;

    return res.redirect(url);
  }

  @Get('callback')
  async callback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Res() res: Response,
  ) {
    const frontendUrl = this.config
      .get<string>('FRONTEND_URL', 'http://localhost:3000')
      .replace(/\/$/, '');

    if (!code || !state) {
      return res.redirect(`${frontendUrl}/admin/profile?error=invalid_callback`);
    }

    const secret = this.config.get<string>('JWT_SECRET', 'fallback_secret');
    let storeId: string;
    try {
      const decoded = Buffer.from(state, 'base64url').toString('utf8');
      const [decodedStoreId, userId, timestampStr, signature] = decoded.split(':');
      if (!decodedStoreId || !userId || !timestampStr || !signature) {
        throw new Error('Malformed state');
      }

      const timestamp = parseInt(timestampStr, 10);
      if (Date.now() - timestamp > 15 * 60 * 1000) {
        throw new Error('State token expired');
      }

      const expectedPayload = `${decodedStoreId}:${userId}:${timestampStr}`;
      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(expectedPayload)
        .digest('hex');

      if (
        signature.length !== expectedSignature.length ||
        !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))
      ) {
        throw new Error('Invalid state signature');
      }

      storeId = decodedStoreId;
    } catch (err: any) {
      this.logger.error(`OAuth state validation failed: ${err.message}`);
      return res.redirect(`${frontendUrl}/admin/profile?error=invalid_oauth_state`);
    }

    const appId = this.config.get<string>('MERCADOPAGO_APP_ID');
    const clientSecret =
      this.config.get<string>('MERCADOPAGO_CLIENT_SECRET') ||
      this.config.get<string>('MERCADOPAGO_ACCESS_TOKEN');
    const backendUrl = this.config
      .get<string>('BACKEND_URL', 'http://localhost:3001/api/v1')
      .replace(/\/$/, '');
    const redirectUri = `${backendUrl}/payments/mp/callback`;

    try {
      const tokenResponse = await fetch('https://api.mercadopago.com/oauth/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Bearer ${clientSecret}`,
        },
        body: new URLSearchParams({
          client_secret: clientSecret!,
          client_id: appId!,
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
          ...(clientSecret?.startsWith('TEST-') ? { test_token: 'true' } : {}),
        }),
      });

      const data = await tokenResponse.json();
      if (!tokenResponse.ok || !data.access_token) {
        this.logger.error(`Error exchanging MP code: ${JSON.stringify(data)}`);
        return res.redirect(`${frontendUrl}/admin/profile?error=exchange_failed`);
      }

      const expiresInSec = Number(data.expires_in || 15552000); // 180 días por defecto
      const expiresAt = String(Date.now() + expiresInSec * 1000);

      // Guardar credenciales cifradas con AES-256-GCM en StoreSetting
      await this.mpTokenService.saveStoreCredentials(storeId, {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        publicKey: data.public_key || '',
        mpUserId: String(data.user_id),
        expiresAt,
      });

      this.logger.log(`Mercado Pago vinculado y cifrado exitosamente para store=${storeId}`);
      return res.redirect(`${frontendUrl}/admin/profile?success=mp_linked`);
    } catch (error) {
      this.logger.error('Error in MP callback', error);
      return res.redirect(`${frontendUrl}/admin/profile?error=internal_error`);
    }
  }

  @Get('status')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LOCAL_STORE_SETTINGS)
  async getStatus(
    @Req() req: AuthenticatedAdminRequest,
    @Query('storeId') requestedStoreId?: string,
  ) {
    const headerBranchId =
      (req.headers['x-store-id'] as string) ||
      (req.headers['x-branch-id'] as string) ||
      undefined;
    const storeId = await this.mpTokenService.resolveStoreIdForUser(
      req.user.userId,
      requestedStoreId || headerBranchId || req.user.activeStoreId,
    );

    if (!storeId) {
      throw new BadRequestException('No se encontró una tienda asociada.');
    }

    return this.mpTokenService.getStoreLinkStatus(storeId);
  }
}
