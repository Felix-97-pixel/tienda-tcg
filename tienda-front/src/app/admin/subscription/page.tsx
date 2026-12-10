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
 * SUBSCRIPTION_DISABLED_MVP:
 * Durante el lanzamiento con modelo gratuito ($0/mes + comisión por venta Mercado Pago Split),
 * las suscripciones mensuales y renovaciones Webpay Plus están desactivadas.
 */
export default function SubscriptionPage() {
  const t = useTranslations("admin.subscription_free_mvp");

  return (
    <div className="max-w-3xl mx-auto py-10 px-4 space-y-6 text-[var(--tt-text-main)]">
      <div className="bg-[var(--tt-bg-surface)] border border-emerald-500/30 rounded-3xl p-8 shadow-xl space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <IconCheckCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-block text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
              {t("badge")}
            </span>
            <h1 className="text-2xl font-black tracking-tight text-[var(--tt-text-main)]">
              {t("title")}
            </h1>
            <p className="text-sm text-[var(--tt-text-muted)] leading-relaxed">
              {t("desc", { pct: PLATFORM_SELLER_COMMISSION_PERCENT })}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="p-4 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)] space-y-1">
            <p className="text-[11px] font-black uppercase tracking-wider text-[var(--tt-text-muted)]">
              {t("monthly_cost_label")}
            </p>
            <p className="text-2xl font-black font-mono text-emerald-700 dark:text-emerald-400">
              $0 CLP
            </p>
            <p className="text-xs text-[var(--tt-text-muted)]">
              {t("monthly_cost_hint")}
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)] space-y-1">
            <p className="text-[11px] font-black uppercase tracking-wider text-[var(--tt-text-muted)]">
              {t("commission_label")}
            </p>
            <p className="text-2xl font-black font-mono text-[var(--tt-text-main)]">
              {PLATFORM_SELLER_COMMISSION_PERCENT}% + IVA
            </p>
            <p className="text-xs text-[var(--tt-text-muted)]">
              {t("commission_hint")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--tt-border-subtle)]">
          <Link
            href="/admin/wallet"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red hover:bg-red-light text-white text-xs font-bold transition-colors"
          >
            <IconWallet className="w-4 h-4" />
            <span>{t("btn_go_finances")}</span>
            <IconArrowRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/admin/profile"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] hover:border-red/50 text-[var(--tt-text-main)] text-xs font-bold transition-colors"
          >
            <IconStore className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <span>{t("btn_manage_mp")}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
