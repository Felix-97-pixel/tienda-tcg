import {
  BadRequestException,
  ConflictException,
  Injectable,
  Inject,
  forwardRef,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { WebpayProvider } from '../payments/providers/webpay.provider';
import { UfService } from './uf.service';
import { InitStoreRegistrationDto, RegisterFreeStoreDto } from './dto/store-registration.dto';
import { Role } from '@prisma/client';
import { ROLE_PERMISSIONS } from '../auth/constants/permissions.enum';
import { formatChileanRut } from '../tax/seller-tax-profile.service';

@Injectable()
export class StoreRegistrationService {
  private readonly logger = new Logger(StoreRegistrationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ufService: UfService,
    @Inject(forwardRef(() => WebpayProvider))
    private readonly webpayProvider: WebpayProvider,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Sanitiza el subdominio: minúsculas, solo alfanumérico y guiones.
   */
  sanitizeSubdomain(raw: string): string {
    return raw
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-+/g, '-');
  }

  /**
   * Verifica si un subdominio está disponible en Store y en pendientes activos.
   */
  async isSubdomainAvailable(subdomain: string): Promise<boolean> {
    const clean = this.sanitizeSubdomain(subdomain);
    if (!clean || clean.length < 3) return false;

    // Subdominios reservados del sistema
    const reserved = ['admin', 'api', 'www', 'app', 'mail', 'vault', 'shop', 'root', 'superadmin'];
    if (reserved.includes(clean)) return false;

    // Buscar en tiendas existentes
    const existingStore = await this.prisma.store.findUnique({
      where: { subdomain: clean },
    });
    if (existingStore) return false;

    // Buscar en registros pendientes de pago que no hayan expirado
    const existingPending = await this.prisma.pendingStoreRegistration.findFirst({
      where: {
        subdomain: clean,
        status: 'INITIATED',
        expiresAt: { gt: new Date() },
      },
    });

    return !existingPending;
  }

  /**
   * Registro gratuito de tienda ($0/mes, modelo comisión por venta vía Mercado Pago Split).
   * Crea inmediatamente la cuenta de administrador, empresa (PENDING_VERIFICATION para revisión SII)
   * y sucursal casa matriz para que el dueño pueda entrar a /admin y vincular su Mercado Pago.
   */
  async registerFreeStore(dto: RegisterFreeStoreDto) {
    const cleanSubdomain = this.sanitizeSubdomain(dto.subdomain);
    if (!cleanSubdomain || cleanSubdomain.length < 3) {
      throw new BadRequestException('El subdominio debe contener al menos 3 caracteres alfanuméricos.');
    }

    const available = await this.isSubdomainAvailable(cleanSubdomain);
    if (!available) {
      throw new ConflictException(`El subdominio '${cleanSubdomain}' ya está en uso o reservado.`);
    }

    const cleanEmail = dto.ownerEmail.toLowerCase().trim();
    const existingUser = await this.prisma.user.findUnique({
      where: { email: cleanEmail },
    });
    if (existingUser) {
      throw new ConflictException('Ya existe una cuenta registrada con este correo electrónico.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const formattedRut = formatChileanRut(dto.rut) || dto.rut.trim();

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: cleanEmail,
          password: passwordHash,
          name: dto.ownerName.trim(),
          role: Role.ADMIN,
          isVerified: true,
        },
      });

      const company = await tx.company.create({
        data: {
          name: dto.companyName.trim(),
          legalName: dto.companyName.trim(),
          rut: formattedRut,
          ownerId: user.id,
          verificationStatus: 'PENDING_VERIFICATION',
        },
      });

      const store = await tx.store.create({
        data: {
          name: dto.companyName.trim(),
          subdomain: cleanSubdomain,
          companyId: company.id,
          ownerId: user.id,
          isMainBranch: true,
          address: dto.address?.trim() || null,
          originCommuneId: dto.communeId || null,
          originRegionId: dto.regionId || null,
        },
      });

      await tx.companyMember.create({
        data: {
          companyId: company.id,
          userId: user.id,
          role: 'OWNER',
        },
      });

      await tx.storeMember.create({
        data: {
          storeId: store.id,
          userId: user.id,
          role: 'BRANCH_MANAGER',
        },
      });

      return { user, company, store };
    });

    const sessionType = 'COMPANY_OWNER';
    const permissions = ROLE_PERMISSIONS[sessionType] || [];
    const jwtPayload = {
      sub: result.user.id,
      email: result.user.email,
      role: result.user.role,
      sessionType,
      activeStoreId: result.store.id,
      companyId: result.company.id,
      permissions,
    };

    const accessToken = await this.jwtService.signAsync(jwtPayload);

    this.logger.log(
      `Solicitud gratuita de tienda creada: company=${result.company.name}, subdomain=${result.store.subdomain}, status=PENDING_VERIFICATION`,
    );

    return {
      success: true,
      access_token: accessToken,
      verificationStatus: result.company.verificationStatus,
      user: {
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
        role: result.user.role,
        sessionType,
        company: result.company,
        activeStore: result.store,
        permissions,
      },
      store: result.store,
    };
  }

  /**
   * Inicia el registro de una tienda y genera la orden de pago en Webpay Plus.
   */
  async initRegistration(dto: InitStoreRegistrationDto) {
    const cleanSubdomain = this.sanitizeSubdomain(dto.subdomain);
    if (!cleanSubdomain || cleanSubdomain.length < 3) {
      throw new BadRequestException('El subdominio debe contener al menos 3 caracteres alfanuméricos.');
    }

    const available = await this.isSubdomainAvailable(cleanSubdomain);
    if (!available) {
      throw new ConflictException(`El subdominio '${cleanSubdomain}' ya está en uso o reservado.`);
    }

    // Verificar si el correo ya existe en User
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.ownerEmail.toLowerCase().trim() },
    });
    if (existingUser) {
      throw new ConflictException('Ya existe una cuenta registrada con este correo electrónico.');
    }

    // Buscar el plan contratado
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: dto.planId },
    });
    if (!plan) {
      throw new NotFoundException('El plan seleccionado no existe.');
    }

    // Calcular montos en UF y CLP con IVA y descuentos
    const periodMonths = dto.periodMonths || 1;
    const quote = await this.ufService.calculateCheckoutTotals(Number(plan.price), periodMonths);

    // Identificador único de orden para Webpay
    const buyOrder = `REG-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
    const sessionId = `SES-${Date.now()}`;

    // URL de retorno del frontend
    const frontendUrl =
      this.configService.get<string>('FRONTEND_URL') ||
      this.configService.get<string>('NEXT_PUBLIC_APP_URL') ||
      'http://localhost:3000';
    const returnUrl = `${frontendUrl}/register-store/confirm`;

    // Iniciar transacción en Transbank Webpay Plus
    const txResponse = await this.webpayProvider.transaction.create(
      buyOrder,
      sessionId,
      quote.totalClp,
      returnUrl,
    );

    // Hashear la contraseña para persistirla de forma segura en el registro pendiente
    const passwordHash = await bcrypt.hash(dto.password, 10);

    // Crear registro temporal pendiente de confirmación de pago (expira en 35 minutos)
    const expiresAt = new Date(Date.now() + 35 * 60 * 1000);
    await this.prisma.pendingStoreRegistration.create({
      data: {
        buyOrder,
        planId: plan.id,
        periodMonths,
        ownerEmail: dto.ownerEmail.toLowerCase().trim(),
        ownerName: dto.ownerName.trim(),
        passwordHash,
        companyName: dto.companyName.trim(),
        rut: dto.rut.trim(),
        subdomain: cleanSubdomain,
        address: dto.address || null,
        communeId: dto.communeId || null,
        regionId: dto.regionId || null,
        grossUf: quote.grossUf,
        discountPercentage: quote.discountPercentage,
        discountUf: Number((quote.grossUf - quote.netUf).toFixed(4)),
        netUf: quote.netUf,
        netClp: quote.netClp,
        vatClp: quote.vatClp,
        amountClp: quote.totalClp,
        amountUf: quote.netUf,
        ufValueApplied: quote.ufValue,
        webpayToken: txResponse.token,
        status: 'INITIATED',
        expiresAt,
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
   * Confirma la transacción en Webpay Plus y aprovisiona atómicamente la tienda.
   */
  async confirmRegistration(tokenWs: string) {
    if (!tokenWs) {
      throw new BadRequestException('Token de transacción no proporcionado.');
    }

    const pending = await this.prisma.pendingStoreRegistration.findFirst({
      where: { webpayToken: tokenWs },
    });

    if (!pending) {
      throw new NotFoundException('Registro de orden no encontrado o ya procesado.');
    }

    if (pending.status === 'COMPLETED') {
      throw new BadRequestException('Esta orden de registro ya fue aprovisionada previamente.');
    }

    // Confirmar pago con Transbank
    let commitResponse: any;
    try {
      commitResponse = await this.webpayProvider.transaction.commit(tokenWs);
    } catch (err: any) {
      this.logger.error('Error al confirmar transacción en Webpay:', err);
      await this.prisma.pendingStoreRegistration.update({
        where: { id: pending.id },
        data: { status: 'FAILED' },
      }).catch(() => {});
      throw new BadRequestException('Error en la pasarela de pago o transacción anulada.');
    }

    if (commitResponse.response_code !== 0) {
      await this.prisma.pendingStoreRegistration.update({
        where: { id: pending.id },
        data: { status: 'FAILED' },
      }).catch(() => {});
      throw new BadRequestException(
        `Pago rechazado por el banco emisor (Código: ${commitResponse.response_code}).`,
      );
    }

    // Pago APROBADO: Aprovisionamiento atómico completo
    const now = new Date();
    const currentPeriodEnd = new Date(now.getTime() + pending.periodMonths * 30 * 24 * 60 * 60 * 1000);

    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Crear Usuario Administrador (email verificado automáticamente por pago)
      const user = await tx.user.create({
        data: {
          email: pending.ownerEmail,
          password: pending.passwordHash,
          name: pending.ownerName,
          role: Role.ADMIN,
          isVerified: true,
        },
      });

      // 2. Crear Empresa (Holding)
      const company = await tx.company.create({
        data: {
          name: pending.companyName,
          rut: pending.rut,
          ownerId: user.id,
          planId: pending.planId,
          verificationStatus: 'ENABLED',
          verifiedAt: now,
        },
      });

      // 3. Crear Sucursal Casa Matriz de la Tienda
      const store = await tx.store.create({
        data: {
          name: pending.companyName,
          subdomain: pending.subdomain,
          companyId: company.id,
          ownerId: user.id,
          isMainBranch: true,
          address: pending.address,
          originCommuneId: pending.communeId,
          originRegionId: pending.regionId,
        },
      });

      // 4. Crear Membresías de Administrador/Dueño
      await tx.companyMember.create({
        data: {
          companyId: company.id,
          userId: user.id,
          role: 'OWNER',
        },
      });

      await tx.storeMember.create({
        data: {
          storeId: store.id,
          userId: user.id,
          role: 'BRANCH_MANAGER',
        },
      });

      // 5. Crear Registro de Suscripción Activa
      const subscription = await tx.companySubscription.create({
        data: {
          companyId: company.id,
          planId: pending.planId,
          status: 'ACTIVE',
          currentPeriodStart: now,
          currentPeriodEnd,
          autoRenew: true,
        },
      });

      // 6. Registrar la Factura / Comprobante de Pago
      await tx.subscriptionInvoice.create({
        data: {
          subscriptionId: subscription.id,
          companyId: company.id,
          planId: pending.planId,
          grossUf: pending.grossUf,
          discountPercentage: pending.discountPercentage,
          discountUf: pending.discountUf,
          netUf: pending.netUf,
          netClp: pending.netClp,
          vatClp: pending.vatClp,
          amountClp: pending.amountClp,
          amountUf: pending.amountUf,
          ufValueApplied: pending.ufValueApplied,
          periodMonths: pending.periodMonths,
          paymentMethod: 'WEBPAY',
          gatewayBuyOrder: pending.buyOrder,
          gatewayToken: tokenWs,
          gatewayAuthCode: String(commitResponse.authorization_code || ''),
          status: 'PAID',
          paidAt: now,
          periodStart: now,
          periodEnd: currentPeriodEnd,
        },
      });

      // 7. Marcar registro temporal como completado
      await tx.pendingStoreRegistration.update({
        where: { id: pending.id },
        data: { status: 'COMPLETED' },
      });

      return { user, company, store, subscription };
    });

    // Generar JWT administrativo
    const sessionType = 'COMPANY_OWNER';
    const permissions = ROLE_PERMISSIONS[sessionType] || [];
    const jwtPayload = {
      sub: result.user.id,
      email: result.user.email,
      role: result.user.role,
      sessionType,
      activeStoreId: result.store.id,
      companyId: result.company.id,
      permissions,
    };

    const accessToken = await this.jwtService.signAsync(jwtPayload);

    return {
      success: true,
      access_token: accessToken,
      user: {
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
        role: result.user.role,
        sessionType,
        company: result.company,
        activeStore: result.store,
        permissions,
      },
      store: result.store,
      subscription: result.subscription,
      paymentDetails: {
        amountClp: pending.amountClp,
        authorizationCode: commitResponse.authorization_code,
        paymentTypeCode: commitResponse.payment_type_code,
        cardLastFour: commitResponse.card_detail?.card_number,
        transactionDate: commitResponse.transaction_date,
      },
    };
  }
}
