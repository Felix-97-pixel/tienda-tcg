import { Injectable, Inject, forwardRef } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UfService } from '../subscriptions/uf.service';

export interface AccountingSummaryFilter {
  startDate?: string;
  endDate?: string;
  storeId?: string;
  status?: string;
  page?: number;
  limit?: number;
}

@Injectable()
export class AccountingService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => UfService))
    private readonly ufService: UfService,
  ) {}

  /**
   * Obtiene el consolidado tributario y financiero para el Superadministrador / Contador.
   * Separa estrictamente los ingresos propios de TapTrade (F29) de los fondos de terceros (custodia).
   */
  async getAccountingSummary(filter: AccountingSummaryFilter) {
    const page = Math.max(1, Number(filter.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(filter.limit) || 20));
    const skip = (page - 1) * limit;

    // Excluir ventas presenciales de mostrador (POS_IN_STORE): su recaudación es física en el local de la tienda
    // y no ingresa a la cuenta bancaria central de TapTrade (se monetiza vía suscripción SaaS UF).
    const whereOrder: any = {
      origin: 'ONLINE_MARKETPLACE',
    };

    // Filtro por estado (por defecto órdenes pagadas o parcialmente pagadas en Split Multi-Tienda)
    if (filter.status && filter.status !== 'ALL') {
      whereOrder.status = filter.status;
    } else if (!filter.status) {
      whereOrder.status = { in: ['PAID', 'PARTIALLY_PAID'] };
    }

    // Filtro por fecha
    if (filter.startDate || filter.endDate) {
      whereOrder.createdAt = {};
      if (filter.startDate) {
        whereOrder.createdAt.gte = new Date(filter.startDate);
      }
      if (filter.endDate) {
        const end = new Date(filter.endDate);
        end.setHours(23, 59, 59, 999);
        whereOrder.createdAt.lte = end;
      }
    }

    // Filtro por tienda vendedora específica
    if (filter.storeId && filter.storeId !== 'ALL') {
      whereOrder.vendorOrders = {
        some: { storeId: filter.storeId },
      };
    }

    // 1. Obtener todas las órdenes que coinciden para calcular métricas acumuladas
    const allMatchingOrders = await this.prisma.order.findMany({
      where: whereOrder,
      select: {
        id: true,
        totalAmount: true,
        productsTotal: true,
        shippingTotal: true,
        serviceFeeGross: true,
        serviceFeeNet: true,
        serviceFeeVat: true,
        sellerCommissionNet: true,
        sellerCommissionVat: true,
        sellerCommissionGross: true,
        transbankFeeEstimate: true,
        vendorOrders: {
          where: { status: 'PAID' },
          select: {
            subtotal: true,
            shippingCost: true,
            settlementStatus: true,
            sellerCommissionNet: true,
            sellerCommissionVat: true,
            sellerCommissionGross: true,
            sellerNetPayout: true,
          },
        },
      },
    });

    const totalOrdersCount = allMatchingOrders.length;

    // Acumuladores contables (considerando sub-órdenes efectivamente pagadas y separando DIRECT_SPLIT de ESCROW)
    const totalCollected = allMatchingOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
    const totalProductsGross = allMatchingOrders.reduce((sum, o) => sum + Number(o.productsTotal || 0), 0);
    const totalShippingGross = allMatchingOrders.reduce((sum, o) => sum + Number(o.shippingTotal || 0), 0);

    // Comisiones al Vendedor + Cargo por Servicio al Comprador = Ingresos Propios Marketplace de TapTrade (Base F29)
    const buyerFeeGross = allMatchingOrders.reduce((sum, o) => sum + Number(o.serviceFeeGross || 0), 0);
    const buyerFeeNet = allMatchingOrders.reduce((sum, o) => sum + Number(o.serviceFeeNet || 0), 0);
    const buyerFeeVat = allMatchingOrders.reduce((sum, o) => sum + Number(o.serviceFeeVat || 0), 0);

    let sellerCommGross = 0;
    let sellerCommNet = 0;
    let sellerCommVat = 0;
    let thirdPartyFunds = 0;

    for (const o of allMatchingOrders) {
      if (o.vendorOrders && o.vendorOrders.length > 0) {
        for (const vo of o.vendorOrders) {
          const voCommGross = Number(vo.sellerCommissionGross || 0);
          sellerCommGross += voCommGross;
          sellerCommNet += Number(vo.sellerCommissionNet || 0);
          sellerCommVat += Number(vo.sellerCommissionVat || 0);

          // INV-4: En DIRECT_SPLIT el dinero fue directo a la cuenta MP de la tienda (0 fondos de terceros en banco TapTrade)
          if (vo.settlementStatus !== 'DIRECT_SPLIT') {
            const voGross = Number(vo.subtotal || 0) + Number(vo.shippingCost || 0);
            thirdPartyFunds += Math.max(0, voGross - voCommGross);
          }
        }
      } else {
        const commG = Number((o as any).sellerCommissionGross || 0);
        sellerCommGross += commG;
        sellerCommNet += Number((o as any).sellerCommissionNet || 0);
        sellerCommVat += Number((o as any).sellerCommissionVat || 0);
        thirdPartyFunds += Math.max(
          0,
          Number(o.productsTotal || 0) + Number(o.shippingTotal || 0) - commG,
        );
      }
    }

    const platformServiceFeeGross = buyerFeeGross + sellerCommGross;
    const platformServiceFeeNet = buyerFeeNet + sellerCommNet;
    const platformVatDebit = buyerFeeVat + sellerCommVat;
    const transbankFeeEstimate = allMatchingOrders.reduce((sum, o) => sum + Number(o.transbankFeeEstimate || 0), 0);
    const transbankVatCreditEstimate = Math.round((transbankFeeEstimate * 0.19) / 1.19);
    const netPlatformMargin = platformServiceFeeNet;

    // 2. Fondos en Custodia de Tiendas (Ledger WalletTransaction) & Facturación SaaS Real (SubscriptionInvoice)
    const whereInvoice: any = {
      status: 'PAID',
    };

    if (filter.startDate || filter.endDate) {
      whereInvoice.paidAt = {};
      if (filter.startDate) {
        whereInvoice.paidAt.gte = new Date(filter.startDate);
      }
      if (filter.endDate) {
        const end = new Date(filter.endDate);
        end.setHours(23, 59, 59, 999);
        whereInvoice.paidAt.lte = end;
      }
    }

    if (filter.storeId && filter.storeId !== 'ALL') {
      whereInvoice.company = {
        stores: { some: { id: filter.storeId } },
      };
    }

    const [
      companiesWithPlan,
      currentUfData,
      heldSalesSum,
      releasedEscrowSum,
      storeBalancesSum,
      totalWithdrawnSum,
      paidInvoices,
    ] = await Promise.all([
      this.prisma.company.findMany({
        where: { planId: { not: null } },
        include: {
          plan: true,
          stores: {
            include: {
              members: {
                where: { role: 'CASHIER' },
              },
            },
          },
        },
      }),
      this.ufService.getCurrentUf(),
      this.prisma.walletTransaction.aggregate({
        where: { type: 'SALE', isWithdrawable: false },
        _sum: { amount: true },
      }),
      this.prisma.walletTransaction.aggregate({
        where: { type: 'ESCROW_RELEASE' as any },
        _sum: { amount: true },
      }),
      this.prisma.store.aggregate({
        _sum: { balance: true },
      }),
      this.prisma.withdrawalRequest.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { amount: true },
      }),
      this.prisma.subscriptionInvoice.findMany({
        where: whereInvoice,
        include: {
          subscription: { include: { plan: true } },
          company: {
            select: { id: true, name: true, rut: true },
          },
        },
        orderBy: { paidAt: 'desc' },
      }),
    ]);

    const ufValueClp = currentUfData.value;

    let saasGrossUf = 0;
    let saasDiscountUf = 0;
    let saasNetUf = 0;
    let saasNetRevenue = 0;   // Base Imponible Neta de Ventas SaaS (con descuento comercial aplicado)
    let saasVatDebit = 0;     // Débito Fiscal IVA 19%
    let saasGrossRevenue = 0; // Total efectivamente recaudado vía Webpay (Neto + IVA)
    let saasDiscountClp = 0;  // Total descuentos otorgados en pesos chilenos

    if (paidInvoices.length > 0) {
      for (const inv of paidInvoices) {
        const ufRate = Number(inv.ufValueApplied || ufValueClp);
        const grossUfItem = Number(inv.grossUf || 0) > 0 ? Number(inv.grossUf) : Number(inv.amountUf || 0);
        const netUfItem = Number(inv.netUf || 0) > 0 ? Number(inv.netUf) : Number(inv.amountUf || 0);
        const discountUfItem = Number(inv.discountUf || 0) > 0 ? Number(inv.discountUf) : Math.max(0, grossUfItem - netUfItem);

        saasGrossUf += grossUfItem;
        saasDiscountUf += discountUfItem;
        saasNetUf += netUfItem;

        // Base neta y Débito IVA
        const netClpItem = Number(inv.netClp || 0) > 0 
          ? Number(inv.netClp) 
          : Math.round(Number(inv.amountClp || 0) / 1.19);
        const vatClpItem = Number(inv.vatClp || 0) > 0 
          ? Number(inv.vatClp) 
          : Math.round(Number(inv.amountClp || 0) - netClpItem);
        const grossClpItem = Number(inv.amountClp || 0);

        saasNetRevenue += netClpItem;
        saasVatDebit += vatClpItem;
        saasGrossRevenue += grossClpItem;

        // Descuento en pesos: (Subtotal bruto sin descuento) - (Base neta facturada)
        const itemDiscountClp = Math.max(0, Math.round(grossUfItem * ufRate) - netClpItem);
        saasDiscountClp += itemDiscountClp;
      }
    } else {
      // Proyección teórica si no hay facturas pagadas en el rango de fechas seleccionado
      const extraBranchUfRate = 2.50; // +2.50 UF/mes por sucursal física adicional
      const extraCashierUfRate = 0.35; // +0.35 UF/mes por cajero POS extra

      let totalSaaSPlanUf = 0;
      let totalSaaSExtraBranchesUf = 0;
      let totalSaaSExtraCashiersUf = 0;

      for (const c of companiesWithPlan) {
        if (c.plan) {
          totalSaaSPlanUf += Number(c.plan.price || 0);
        }
        const branchCount = c.stores?.length || (c.extraBranchesCount ? c.extraBranchesCount + 1 : 1);
        const extraBranches = Math.max(0, branchCount - 1);
        if (extraBranches > 0) {
          totalSaaSExtraBranchesUf += extraBranches * extraBranchUfRate;
        }

        if (c.stores && c.stores.length > 0) {
          for (const s of c.stores) {
            const cashiersCount = s.members?.length || 0;
            if (cashiersCount > 1) {
              totalSaaSExtraCashiersUf += (cashiersCount - 1) * extraCashierUfRate;
            }
          }
        }
      }

      saasGrossUf = Number((totalSaaSPlanUf + totalSaaSExtraBranchesUf + totalSaaSExtraCashiersUf).toFixed(2));
      saasNetUf = saasGrossUf;
      saasDiscountUf = 0;
      saasDiscountClp = 0;
      saasNetRevenue = Math.round(saasNetUf * ufValueClp);
      saasVatDebit = Math.round(saasNetRevenue * 0.19);
      saasGrossRevenue = saasNetRevenue + saasVatDebit;
    }

    // Consolidación Liquidación F29 Total (Marketplace + Suscripciones SaaS Facturadas)
    const totalNetSales = Math.round(platformServiceFeeNet + saasNetRevenue);
    const totalVatDebit = Math.round(platformVatDebit + saasVatDebit);
    const netVatToPay = Math.max(0, totalVatDebit - transbankVatCreditEstimate);
    const ppmRate = 0.0025; // 0.25% Régimen Pro-Pyme primer año
    const ppmAmount = Math.round(totalNetSales * ppmRate);
    const totalF29ToPay = netVatToPay + ppmAmount;

    const escrowHeld = Math.max(
      0,
      Number(heldSalesSum._sum.amount || 0) - Number(releasedEscrowSum._sum.amount || 0),
    );
    const escrowAvailable = Number(storeBalancesSum._sum.balance || 0);
    const totalWithdrawn = Number(totalWithdrawnSum._sum.amount || 0);

    // 3. Obtener órdenes paginadas con detalle tributario completo
    const pagedOrders = await this.prisma.order.findMany({
      where: whereOrder,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      include: {
        payment: true,
        vendorOrders: {
          include: {
            store: {
              select: {
                id: true,
                name: true,
                subdomain: true,
                company: {
                  select: {
                    rut: true,
                    legalName: true,
                    taxActivity: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    return {
      kpis: {
        totalOrdersCount,
        totalCollected: Math.round(totalCollected),
        thirdPartyFunds: Math.round(thirdPartyFunds),
        platform: {
          serviceFeeGross: Math.round(platformServiceFeeGross),
          serviceFeeNet: Math.round(platformServiceFeeNet),
          vatDebit: Math.round(platformVatDebit),
          transbankFeeEstimate: Math.round(transbankFeeEstimate),
          transbankVatCreditEstimate: Math.round(transbankVatCreditEstimate),
          netPlatformMargin: Math.round(netPlatformMargin),
        },
        saas: {
          activeCompaniesCount: companiesWithPlan.length,
          paidInvoicesCount: paidInvoices.length,
          totalUf: Number(saasNetUf.toFixed(2)),
          grossUf: Number(saasGrossUf.toFixed(2)),
          discountUf: Number(saasDiscountUf.toFixed(2)),
          discountClp: Math.round(saasDiscountClp),
          ufValueClp,
          netRevenue: Math.round(saasNetRevenue),
          vatDebit: Math.round(saasVatDebit),
          grossRevenue: Math.round(saasGrossRevenue),
          isProjected: paidInvoices.length === 0,
        },
        f29: {
          marketplaceNet: Math.round(platformServiceFeeNet),
          marketplaceVatDebit: Math.round(platformVatDebit),
          saasNet: Math.round(saasNetRevenue),
          saasVatDebit: Math.round(saasVatDebit),
          saasDiscountClp: Math.round(saasDiscountClp),
          totalNetSales,
          totalVatDebit,
          transbankVatCredit: Math.round(transbankVatCreditEstimate),
          netVatToPay,
          ppmRate,
          ppmAmount,
          totalF29ToPay,
        },
        escrow: {
          held: Math.round(escrowHeld),
          available: Math.round(escrowAvailable),
          withdrawn: Math.round(totalWithdrawn),
        },
      },
      saasInvoices: paidInvoices.map((inv) => ({
        id: inv.id,
        buyOrder: inv.gatewayBuyOrder,
        companyName: inv.company?.name || 'Empresa',
        rut: inv.company?.rut || 'Sin RUT',
        periodMonths: inv.periodMonths,
        grossUf: Number(inv.grossUf),
        discountPercentage: inv.discountPercentage,
        discountUf: Number(inv.discountUf),
        netUf: Number(inv.netUf),
        netClp: Number(inv.netClp),
        vatClp: Number(inv.vatClp),
        amountClp: Number(inv.amountClp),
        ufValueApplied: Number(inv.ufValueApplied),
        paidAt: inv.paidAt,
        status: inv.status,
      })),
      pagination: {
        page,
        limit,
        totalPages: Math.ceil(totalOrdersCount / limit),
        totalItems: totalOrdersCount,
      },
      orders: pagedOrders.map((o) => {
        const primaryVendor = o.vendorOrders[0];
        const storeName = primaryVendor?.store?.name || 'Multi-tienda';
        const sellerRut = primaryVendor?.sellerRut || primaryVendor?.store?.company?.rut || 'Sin RUT';
        const sellerLegalName = primaryVendor?.sellerLegalName || primaryVendor?.store?.company?.legalName || primaryVendor?.store?.name || 'Tienda Asociada';

        return {
          id: o.id,
          buyOrder: o.buyOrder,
          createdAt: o.createdAt,
          status: o.status,
          buyerName: o.name,
          buyerEmail: o.email,
          paymentMethod: o.payment?.paymentType || 'WEBPAY',
          paymentToken: o.payment?.token || o.payment?.authCode || 'N/A',
          storeCount: o.vendorOrders.length,
          storeName,
          sellerRut,
          sellerLegalName,
          productsGross: Number(o.productsTotal || 0),
          shippingGross: Number(o.shippingTotal || 0),
          vendorPayout: Math.max(
            0,
            Number(o.productsTotal || 0) +
              Number(o.shippingTotal || 0) -
              Number((o as any).sellerCommissionGross || 0),
          ),
          serviceFeeNet:
            Number(o.serviceFeeNet || 0) + Number((o as any).sellerCommissionNet || 0),
          serviceFeeVat:
            Number(o.serviceFeeVat || 0) + Number((o as any).sellerCommissionVat || 0),
          serviceFeeGross:
            Number(o.serviceFeeGross || 0) + Number((o as any).sellerCommissionGross || 0),
          buyerServiceFeeGross: Number(o.serviceFeeGross || 0),
          sellerCommissionGross: Number((o as any).sellerCommissionGross || 0),
          transbankFeeEstimate: Number(o.transbankFeeEstimate || 0),
          totalAmount: Number(o.totalAmount || 0),
          vatRate: Number(o.vatRateSnapshot || 0.19),
          vendors: o.vendorOrders.map((vo) => {
            const voGross = Number(vo.subtotal) + Number(vo.shippingCost);
            const voCommGross = Number((vo as any).sellerCommissionGross || 0);
            const voNetPayout =
              Number((vo as any).sellerNetPayout) > 0
                ? Number((vo as any).sellerNetPayout)
                : Math.max(0, voGross - voCommGross);
            return {
              storeId: vo.storeId,
              storeName: vo.store.name,
              subtotal: Number(vo.subtotal),
              shippingCost: Number(vo.shippingCost),
              sellerCommissionNet: Number((vo as any).sellerCommissionNet || 0),
              sellerCommissionVat: Number((vo as any).sellerCommissionVat || 0),
              sellerCommissionGross: voCommGross,
              totalPayout: voNetPayout,
              deliveryStatus: vo.deliveryStatus,
              settlementStatus: (vo as any).settlementStatus || 'HELD_ESCROW',
              buyerDteFolio: (vo as any).buyerDteFolio || null,
              taxableNet: Number(vo.taxableNet || 0),
              vatAmount: Number(vo.vatAmount || 0),
              sellerRut: vo.sellerRut || vo.store.company?.rut || null,
              sellerLegalName: vo.sellerLegalName || vo.store.company?.legalName || null,
            };
          }),
        };
      }),
    };
  }

  /**
   * Genera el contenido CSV estructurado para exportación a Excel / software contable.
   */
  async generateAccountingCsv(filter: AccountingSummaryFilter): Promise<string> {
    // Para exportación completa traer todas las órdenes sin paginar
    const summary = await this.getAccountingSummary({ ...filter, page: 1, limit: 10000 });

    const headers = [
      'Fecha',
      'Hora',
      'Nro Orden (BuyOrder)',
      'Estado',
      'Cliente',
      'Email Cliente',
      'Pasarela',
      'Token / AuthCode',
      'Tienda Vendedora',
      'RUT Tienda',
      'Razon Social Tienda',
      'Bruto Productos (CLP)',
      'Costo Envio (CLP)',
      'Abono Tienda 100% (CLP)',
      'Comision Neta TapTrade (CLP)',
      'IVA Debito TapTrade 19% (CLP)',
      'Comision Bruta TapTrade (CLP)',
      'Costo Estimado Pasarela (CLP)',
      'Total Cobrado Comprador (CLP)',
    ];

    const rows: string[] = [headers.join(';')];

    for (const o of summary.orders) {
      const dateObj = new Date(o.createdAt);
      const fecha = dateObj.toLocaleDateString('es-CL');
      const hora = dateObj.toLocaleTimeString('es-CL');

      const row = [
        fecha,
        hora,
        `"${o.buyOrder}"`,
        o.status,
        `"${(o.buyerName || '').replace(/"/g, '""')}"`,
        `"${(o.buyerEmail || '').replace(/"/g, '""')}"`,
        o.paymentMethod,
        `"${o.paymentToken}"`,
        `"${o.storeName.replace(/"/g, '""')}"`,
        `"${o.sellerRut}"`,
        `"${o.sellerLegalName.replace(/"/g, '""')}"`,
        o.productsGross,
        o.shippingGross,
        o.vendorPayout,
        o.serviceFeeNet,
        o.serviceFeeVat,
        o.serviceFeeGross,
        o.transbankFeeEstimate,
        o.totalAmount,
      ];

      rows.push(row.join(';'));
    }

    // Fila final de Totales
    const kpis = summary.kpis;
    const totalsRow = [
      'TOTALES CONSOLIDADOS',
      '',
      `${kpis.totalOrdersCount} ordenes`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      kpis.thirdPartyFunds,
      '',
      kpis.thirdPartyFunds,
      kpis.platform.serviceFeeNet,
      kpis.platform.vatDebit,
      kpis.platform.serviceFeeGross,
      kpis.platform.transbankFeeEstimate,
      kpis.totalCollected,
    ];
    rows.push(totalsRow.join(';'));

    return '\uFEFF' + rows.join('\r\n'); // \uFEFF añade BOM UTF-8 para que Excel lo abra perfecto en Windows/Mac
  }
}

