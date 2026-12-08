import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import * as crypto from 'crypto';

export interface StoreMpCredentials {
  accessToken: string;
  mpUserId: string;
  publicKey?: string;
}

@Injectable()
export class MpTokenService {
  private readonly logger = new Logger(MpTokenService.name);
  private readonly algo = 'aes-256-gcm';

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private getEncryptionKey(): Buffer {
    const raw =
      this.config.get<string>('MP_TOKEN_ENCRYPTION_KEY') ||
      this.config.get<string>('JWT_SECRET', 'fallback_dev_secret');
    return crypto.createHash('sha256').update(raw).digest();
  }

  encrypt(plainText: string): string {
    if (!plainText) return '';
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(this.algo, this.getEncryptionKey(), iv);
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  decrypt(storedValue: string): string {
    if (!storedValue) return '';
    if (!storedValue.startsWith('enc:v1:')) {
      // Compatibilidad temporal con tokens guardados en texto plano antes de la migración
      return storedValue;
    }
    const parts = storedValue.split(':');
    if (parts.length !== 5) {
      throw new BadRequestException('Formato de credencial Mercado Pago corrupto. Revincula tu cuenta.');
    }
    const [, , ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(
      this.algo,
      this.getEncryptionKey(),
      Buffer.from(ivHex, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  /**
   * Resuelve el storeId activo para un usuario (priorizando activeStoreId del JWT/header,
   * luego membresía directa de tienda o propiedad).
   */
  async resolveStoreIdForUser(userId: string, activeStoreId?: string | null): Promise<string | null> {
    if (activeStoreId) {
      const store = await this.prisma.store.findFirst({
        where: {
          id: activeStoreId,
          OR: [
            { ownerId: userId },
            { members: { some: { userId } } },
            { company: { ownerId: userId } },
            { company: { members: { some: { userId } } } },
          ],
        },
        select: { id: true },
      });
      if (store) return store.id;
    }

    const fallbackStore = await this.prisma.store.findFirst({
      where: {
        OR: [
          { ownerId: userId },
          { members: { some: { userId } } },
          { company: { ownerId: userId } },
          { company: { members: { some: { userId } } } },
        ],
      },
      orderBy: [{ isMainBranch: 'desc' }, { createdAt: 'asc' }],
      select: { id: true },
    });

    return fallbackStore?.id ?? null;
  }

  async saveStoreCredentials(
    storeId: string,
    creds: {
      accessToken: string;
      refreshToken?: string;
      publicKey?: string;
      mpUserId: string;
      expiresAt: string;
    },
  ): Promise<void> {
    const rows = [
      { key: 'MP_ACCESS_TOKEN', value: this.encrypt(creds.accessToken) },
      { key: 'MP_PUBLIC_KEY', value: creds.publicKey || '' },
      { key: 'MP_USER_ID', value: creds.mpUserId },
      { key: 'MP_TOKEN_EXPIRES_AT', value: creds.expiresAt },
    ];

    if (creds.refreshToken) {
      rows.push({ key: 'MP_REFRESH_TOKEN', value: this.encrypt(creds.refreshToken) });
    }

    await this.prisma.$transaction(
      rows.map((r) =>
        this.prisma.storeSetting.upsert({
          where: { key_storeId: { key: r.key, storeId } },
          update: { value: r.value },
          create: { storeId, key: r.key, value: r.value },
        }),
      ),
    );
  }

  async getStoreLinkStatus(storeId: string): Promise<{
    isConfigured: boolean;
    mpUserId: string | null;
    expiresAt: string | null;
  }> {
    const settings = await this.prisma.storeSetting.findMany({
      where: {
        storeId,
        key: { in: ['MP_ACCESS_TOKEN', 'MP_USER_ID', 'MP_TOKEN_EXPIRES_AT'] },
      },
    });
    const map = new Map(settings.map((s) => [s.key, s.value]));
    const isConfigured = Boolean(map.get('MP_ACCESS_TOKEN') && map.get('MP_USER_ID'));
    return {
      isConfigured,
      mpUserId: map.get('MP_USER_ID') || null,
      expiresAt: map.get('MP_TOKEN_EXPIRES_AT') || null,
    };
  }

  /**
   * Obtiene un access_token válido de Mercado Pago para una tienda específica.
   * Si faltan menos de 24 horas para expirar, ejecuta renovación automática vía refresh_token.
   */
  async getValidStoreAccessToken(
    storeId: string,
    storeName?: string,
  ): Promise<StoreMpCredentials> {
    const settings = await this.prisma.storeSetting.findMany({
      where: {
        storeId,
        key: {
          in: ['MP_ACCESS_TOKEN', 'MP_REFRESH_TOKEN', 'MP_USER_ID', 'MP_PUBLIC_KEY', 'MP_TOKEN_EXPIRES_AT'],
        },
      },
    });

    const map = new Map(settings.map((s) => [s.key, s.value]));
    const encAccess = map.get('MP_ACCESS_TOKEN');
    const mpUserId = map.get('MP_USER_ID');

    if (!encAccess || !mpUserId) {
      const label = storeName ? `"${storeName}"` : 'seleccionada';
      throw new BadRequestException(
        `La tienda ${label} aún no tiene su cuenta de Mercado Pago vinculada para recibir pagos directos.`,
      );
    }

    const expiresAtStr = map.get('MP_TOKEN_EXPIRES_AT');
    const encRefresh = map.get('MP_REFRESH_TOKEN');
    const needsRefresh =
      Boolean(expiresAtStr && encRefresh) &&
      Date.now() > Number(expiresAtStr) - 24 * 60 * 60 * 1000;

    if (needsRefresh && encRefresh) {
      return this.refreshStoreToken(storeId, this.decrypt(encRefresh), mpUserId, storeName);
    }

    return {
      accessToken: this.decrypt(encAccess),
      mpUserId,
      publicKey: map.get('MP_PUBLIC_KEY') || undefined,
    };
  }

  private async refreshStoreToken(
    storeId: string,
    refreshToken: string,
    mpUserId: string,
    storeName?: string,
  ): Promise<StoreMpCredentials> {
    const appId = this.config.get<string>('MERCADOPAGO_APP_ID');
    const clientSecret =
      this.config.get<string>('MERCADOPAGO_CLIENT_SECRET') ||
      this.config.get<string>('MERCADOPAGO_ACCESS_TOKEN');

    if (!appId || !clientSecret) {
      throw new BadRequestException('Credenciales de aplicación Mercado Pago no configuradas en el servidor.');
    }

    const res = await fetch('https://api.mercadopago.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: appId,
        client_secret: clientSecret,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.access_token) {
      this.logger.error(`Error renovando token MP para store=${storeId}: ${JSON.stringify(data)}`);
      const label = storeName ? `"${storeName}"` : 'seleccionada';
      throw new BadRequestException(
        `La vinculación de Mercado Pago de la tienda ${label} expiró. El vendedor debe reconectar su cuenta.`,
      );
    }

    const expiresInSeconds = Number(data.expires_in || 15552000); // 180 días por defecto
    const expiresAt = String(Date.now() + expiresInSeconds * 1000);
    const resolvedMpUserId = String(data.user_id || mpUserId);

    await this.saveStoreCredentials(storeId, {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      publicKey: data.public_key || '',
      mpUserId: resolvedMpUserId,
      expiresAt,
    });

    this.logger.log(`Token Mercado Pago renovado automáticamente para store=${storeId}`);

    return {
      accessToken: data.access_token,
      mpUserId: resolvedMpUserId,
      publicKey: data.public_key || undefined,
    };
  }
}
