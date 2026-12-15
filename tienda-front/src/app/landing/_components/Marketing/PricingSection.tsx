"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { PLATFORM_SELLER_COMMISSION_PERCENT } from "@/utils/paymentFees";
import {
  Reveal,
  StaggerContainer,
  StaggerItem,
} from "@/app/landing/_components/Marketing/MotionPrimitives";
import {
  IconPosTerminal,
  IconCheckCircle,
  IconSparkles,
  IconStore,
  IconShieldCheck,
  IconTrendingUp,
  IconWallet,
  IconSearch,
  IconArrowRight,
  IconReceipt,
  IconHeadphones,
  IconUsers,
} from "@/components/ui/Icons";

export default function PricingSection() {
  const t = useTranslations("landing.pricing");
  const commissionPct = PLATFORM_SELLER_COMMISSION_PERCENT;

  const includedModules = [
    {
      title: t("modules.items.pos.title"),
      desc: t("modules.items.pos.desc"),
      icon: <IconPosTerminal className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />,
    },
    {
      title: t("modules.items.buylist.title"),
      desc: t("modules.items.buylist.desc"),
      icon: <IconSparkles className="w-5 h-5 text-amber-500 dark:text-amber-400" />,
    },
    {
      title: t("modules.items.wishlist.title"),
      desc: t("modules.items.wishlist.desc"),
      icon: <IconSearch className="w-5 h-5 text-purple-500 dark:text-purple-400" />,
    },
    {
      title: t("modules.items.wallet.title"),
      desc: t("modules.items.wallet.desc"),
      icon: <IconWallet className="w-5 h-5 text-cyan-500 dark:text-cyan-400" />,
    },
    {
      title: t("modules.items.tax.title"),
      desc: t("modules.items.tax.desc"),
      icon: <IconTrendingUp className="w-5 h-5 text-sky-500 dark:text-sky-400" />,
    },
    {
      title: t("modules.items.shield.title"),
      desc: t("modules.items.shield.desc"),
      icon: <IconShieldCheck className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />,
    },
  ];

  const pillars = [
    {
      title: t("pillars.unlimited_skus_title"),
      desc: t("pillars.unlimited_skus_desc"),
      icon: <IconStore className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />,
    },
    {
      title: t("pillars.zero_pos_title"),
      desc: t("pillars.zero_pos_desc"),
      icon: <IconPosTerminal className="w-5 h-5 text-sky-500 dark:text-sky-400" />,
    },
    {
      title: t("pillars.unlimited_team_title"),
      desc: t("pillars.unlimited_team_desc"),
      icon: <IconUsers className="w-5 h-5 text-purple-500 dark:text-purple-400" />,
    },
    {
      title: t("pillars.direct_mp_title"),
      desc: t("pillars.direct_mp_desc"),
      icon: <IconWallet className="w-5 h-5 text-amber-500 dark:text-amber-400" />,
    },
  ];

  return (
    <section
      id="pricing"
      className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 border-t border-[var(--tt-border-subtle)]"
    >
      {/* Header Section */}
      <Reveal className="text-center mb-14">
        <div className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-[var(--tt-text-muted)] text-xs font-bold mb-4 shadow-sm backdrop-blur-md">
          <IconCheckCircle className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
          <span>{t("pill_free")}</span>
          <span className="text-[var(--tt-text-muted)]">•</span>
          <span>{t("pill_tools")}</span>
          <span className="text-[var(--tt-text-muted)]">•</span>
          <span>{t("pill_support")}</span>
        </div>
        <span className="text-xs font-mono font-bold uppercase tracking-widest text-[#E10E0E] block mb-3">
          {t("eyebrow")}
        </span>
        <h2 className="text-3xl md:text-5xl font-black text-[var(--tt-text-main)] tracking-tight mb-4">
          {t("title")}
        </h2>
        <p className="text-[var(--tt-text-muted)] text-base md:text-lg max-w-3xl mx-auto leading-relaxed">
          {t("description", { pct: commissionPct })}
        </p>
      </Reveal>

      {/* Tarjeta Principal Única: $0/mes + Comisión solo por Venta Online */}
      <Reveal delay={0.08} className="relative rounded-3xl p-6 sm:p-10 bg-[var(--tt-bg-surface)] border-2 border-[#E10E0E]/60 shadow-[0_0_60px_rgba(225,14,14,0.12)] overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Columna Izquierda: Estructura Transparente */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-mono font-bold uppercase tracking-wider">
              <IconSparkles className="w-3.5 h-3.5" />
              <span>{t("single_model_badge")}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Costo Mensual Fijo */}
              <div className="p-5 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)]">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block mb-1">
                  {t("fixed_cost_label")}
                </span>
                <div className="flex items-baseline gap-1.5 font-mono">
                  <span className="text-4xl sm:text-5xl font-black text-[var(--tt-text-main)] tracking-tight">
                    $0
                  </span>
                  <span className="text-xs font-bold text-[var(--tt-text-muted)]">
                    {t("per_month")}
                  </span>
                </div>
                <p className="text-xs text-[var(--tt-text-muted)] mt-2 leading-relaxed">
                  {t("fixed_cost_desc")}
                </p>
              </div>

              {/* Comisión por Venta Online */}
              <div className="p-5 rounded-2xl bg-[var(--tt-bg-subtle)] border border-red/30">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-red block mb-1">
                  {t("commission_label")}
                </span>
                <div className="flex items-baseline gap-1.5 font-mono">
                  <span className="text-4xl sm:text-5xl font-black text-[var(--tt-text-main)] tracking-tight">
                    {commissionPct}%
                  </span>
                  <span className="text-sm font-black text-red">
                    + IVA
                  </span>
                </div>
                <p className="text-xs text-[var(--tt-text-muted)] mt-2 leading-relaxed">
                  {t("commission_desc")}
                </p>
              </div>
            </div>

            {/* Pilares del Modelo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {pillars.map((pillar, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)] flex items-start gap-3"
                >
                  <div className="w-9 h-9 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] flex items-center justify-center shrink-0">
                    {pillar.icon}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[var(--tt-text-main)] mb-0.5">
                      {pillar.title}
                    </h4>
                    <p className="text-[11px] text-[var(--tt-text-muted)] leading-relaxed">
                      {pillar.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Columna Derecha: CTA de Postulación Curada */}
          <div className="lg:col-span-5">
            <div className="p-6 sm:p-8 rounded-3xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] space-y-5 shadow-inner">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-red/15 border border-red/30 flex items-center justify-center text-red shrink-0">
                  <IconShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-red block">
                    {t("admission.eyebrow")}
                  </span>
                  <h3 className="text-lg font-black text-[var(--tt-text-main)]">
                    {t("admission.title")}
                  </h3>
                </div>
              </div>

              <p className="text-xs text-[var(--tt-text-muted)] leading-relaxed">
                {t("admission.desc")}
              </p>

              <ul className="space-y-2.5 text-xs text-[var(--tt-text-main)]">
                <li className="flex items-start gap-2">
                  <IconCheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{t("admission.step1")}</span>
                </li>
                <li className="flex items-start gap-2">
                  <IconCheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{t("admission.step2")}</span>
                </li>
                <li className="flex items-start gap-2">
                  <IconCheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{t("admission.step3")}</span>
                </li>
              </ul>

              <Link
                href="/register-store"
                className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#E10E0E] to-[#FF2E2E] hover:from-[#F21A1A] hover:to-[#FF4D4D] text-white font-black text-sm shadow-lg shadow-[#E10E0E]/30 transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
              >
                <span>{t("admission.cta")}</span>
                <IconArrowRight className="w-4 h-4" />
              </Link>

              <p className="text-[11px] text-center text-[var(--tt-text-muted)]">
                {t("admission.footnote")}
              </p>
            </div>
          </div>
        </div>
      </Reveal>

      {/* Bloques de Soporte y Cumplimiento Tributario F29 */}
      <StaggerContainer className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Bloque Cumplimiento Tributario F29 y Pago Directo MP Split */}
        <StaggerItem className="p-6 md:p-7 rounded-3xl bg-[var(--tt-bg-surface)] border border-cyan-500/30 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-600 dark:text-cyan-400 shrink-0">
              <IconReceipt className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
                  {t("billing.eyebrow")}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                  {t("billing.badge")}
                </span>
              </div>
              <h4 className="text-base md:text-lg font-bold text-[var(--tt-text-main)] mb-1.5">
                {t("billing.title")}
              </h4>
              <p className="text-[var(--tt-text-muted)] text-xs leading-relaxed">
                {t("billing.desc", { pct: commissionPct })}
              </p>
            </div>
          </div>
        </StaggerItem>

        {/* Bloque Soporte Directo e Igualitario */}
        <StaggerItem className="p-6 md:p-7 rounded-3xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-[#E10E0E]/15 border border-[#E10E0E]/30 flex items-center justify-center text-[#E10E0E] shrink-0">
              <IconHeadphones className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#E10E0E]">
                  {t("support_block.eyebrow")}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#E10E0E]/15 text-red-600 dark:text-red-300 border border-[#E10E0E]/25">
                  {t("support_block.badge")}
                </span>
              </div>
              <h4 className="text-base md:text-lg font-bold text-[var(--tt-text-main)] mb-1.5">
                {t("support_block.title")}
              </h4>
              <p className="text-[var(--tt-text-muted)] text-xs leading-relaxed">
                {t("support_block.desc")}
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <Link
              href="mailto:soporte@taptrade.cl"
              className="px-4 py-2 rounded-xl bg-[var(--tt-bg-subtle)] hover:bg-[var(--tt-bg-canvas)] text-[var(--tt-text-main)] font-bold text-xs uppercase tracking-wider transition-all inline-flex items-center gap-2 border border-[var(--tt-border-medium)]"
            >
              <span>{t("support_block.cta")}</span>
              <IconArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </StaggerItem>
      </StaggerContainer>

      {/* Grid de Todos los Módulos Incluidos sin Costo Adicional */}
      <Reveal className="mt-14 bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-3xl p-8 md:p-12 shadow-xl">
        <div className="text-center mb-10">
          <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#E10E0E] block mb-2">
            {t("modules.eyebrow")}
          </span>
          <h3 className="text-2xl sm:text-3xl font-black text-[var(--tt-text-main)] mb-2">
            {t("modules.title")}
          </h3>
          <p className="text-[var(--tt-text-muted)] text-sm max-w-2xl mx-auto">
            {t("modules.desc")}
          </p>
        </div>

        <StaggerContainer className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {includedModules.map((module, idx) => (
            <StaggerItem
              key={idx}
              className="bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] rounded-2xl p-5 flex gap-4 items-start hover:border-red-500/40 hover:-translate-y-0.5 transition-all group shadow-sm"
            >
              <div className="w-11 h-11 shrink-0 rounded-xl flex items-center justify-center bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] group-hover:scale-105 transition-transform shadow-inner">
                {module.icon}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between mb-1 gap-2">
                  <h4 className="text-sm font-bold text-[var(--tt-text-main)] truncate">
                    {module.title}
                  </h4>
                  <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded shrink-0">
                    {t("modules.included_badge")}
                  </span>
                </div>
                <p className="text-[var(--tt-text-muted)] text-xs leading-relaxed">
                  {module.desc}
                </p>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>

        <div className="mt-8 pt-8 border-t border-[var(--tt-border-subtle)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--tt-text-muted)]">
          <div className="flex items-center gap-2">
            <IconStore className="w-4 h-4 text-red shrink-0" />
            <span>{t("modules.custom_holding")}</span>
          </div>
          <Link
            href="/register-store"
            className="text-[var(--tt-text-main)] hover:text-red font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <span>{t("modules.talk_advisor")}</span>
            <IconArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </Reveal>
    </section>
  );
}
