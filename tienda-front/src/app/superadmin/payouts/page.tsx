"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { PLATFORM_SELLER_COMMISSION_PERCENT } from "@/utils/paymentFees";
import {
  IconCheckCircle,
  IconWallet,
  IconStore,
  IconArrowRight,
} from "@/components/ui/Icons";

/**
 * ESCROW_DISABLED_MVP (SPEC-014):
 * Los retiros manuales y liquidaciones desde cuenta central (Escrow/Webpay) están deshabilitados.
 * Las ventas online se liquidan directamente en la cuenta Mercado Pago de cada tienda vía Split.
 */
export default function SuperAdminPayoutsPage() {
  const t = useTranslations("admin.legacy_disabled_mvp");

  return (
    <div className="max-w-3xl mx-auto py-10 px-4 space-y-6 text-[var(--tt-text-main)]">
      <div className="bg-[var(--tt-bg-surface)] border border-emerald-500/30 rounded-3xl p-8 shadow-xl space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500 shrink-0">
            <IconCheckCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-block text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              {t("payouts_badge")}
            </span>
            <h1 className="text-2xl font-black tracking-tight text-[var(--tt-text-main)]">
              {t("payouts_title")}
            </h1>
            <p className="text-sm text-[var(--tt-text-muted)] leading-relaxed">
              {t("payouts_desc", { pct: PLATFORM_SELLER_COMMISSION_PERCENT })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--tt-border-subtle)]">
          <Link
            href="/superadmin/accounting"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red hover:bg-red-light text-white text-xs font-bold transition-colors"
          >
            <IconWallet className="w-4 h-4" />
            <span>{t("btn_go_accounting")}</span>
            <IconArrowRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/superadmin/stores"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] hover:border-red/50 text-[var(--tt-text-main)] text-xs font-bold transition-colors"
          >
            <IconStore className="w-4 h-4 text-sky-400" />
            <span>{t("btn_go_stores")}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
