import { ConfigService } from '@nestjs/config';
import { MpTokenService } from './mp-token.service';
import { DEFAULT_SELLER_COMMISSION_RATE } from '../../tax/platform-fees.constants';

describe('MpTokenService & Centralized Commission Spec (SPEC-001)', () => {
  let service: MpTokenService;
  const mockPrisma: any = {
    storeSetting: {
      findMany: jest.fn(),
      upsert: jest.fn(),
    },
    store: {
      findFirst: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(() => {
    const mockConfig = {
      get: jest.fn((key: string, fallback?: string) => {
        if (key === 'MP_TOKEN_ENCRYPTION_KEY') return 'unit-test-encryption-secret-key-32bytes';
        if (key === 'JWT_SECRET') return 'unit-test-jwt-secret';
        return fallback;
      }),
    } as unknown as ConfigService;

    service = new MpTokenService(mockPrisma, mockConfig);
  });

  it('uses centralized DEFAULT_SELLER_COMMISSION_RATE = 0.10 (10% + IVA) by default', () => {
    expect(DEFAULT_SELLER_COMMISSION_RATE).toBe(0.10);
  });

  it('encrypts and decrypts Mercado Pago OAuth tokens using AES-256-GCM', () => {
    const rawToken = 'APP_USR-1234567890-abcdef-seller-token';
    const encrypted = service.encrypt(rawToken);

    expect(encrypted.startsWith('enc:v1:')).toBe(true);
    expect(encrypted).not.toContain(rawToken);
    expect(service.decrypt(encrypted)).toBe(rawToken);
  });

  it('maintains backward compatibility for legacy plaintext tokens', () => {
    const legacy = 'APP_USR-legacy-plaintext-token';
    expect(service.decrypt(legacy)).toBe(legacy);
  });

  it('throws clear BadRequestException when store has no linked Mercado Pago credentials', async () => {
    mockPrisma.storeSetting.findMany.mockResolvedValue([]);
    await expect(service.getValidStoreAccessToken('store-1', 'Dragón TCG')).rejects.toThrow(
      'La tienda "Dragón TCG" aún no tiene su cuenta de Mercado Pago vinculada',
    );
  });
});
