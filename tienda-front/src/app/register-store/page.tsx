"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { API_URL } from "@/utils/api";
import { PLATFORM_SELLER_COMMISSION_PERCENT } from "@/utils/paymentFees";
import {
  IconStore,
  IconCheck,
  IconCheckCircle,
  IconAlertTriangle,
  IconShieldCheck,
  IconLoader,
  IconSparkles,
  IconArrowRight,
  IconUser,
} from "@/components/ui/Icons";

function RegisterStoreForm() {
  const t = useTranslations("register_store");

  // Formulario de solicitud / registro gratuito ($0/mes + comisión por venta Mercado Pago Split)
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [rut, setRut] = useState("");
  const [subdomain, setSubdomain] = useState("");
  const [address, setAddress] = useState("");

  // Verificación de subdominio
  const [subdomainChecking, setSubdomainChecking] = useState(false);
  const [subdomainAvailable, setSubdomainAvailable] = useState<boolean | null>(null);

  // Estado de envío
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdStoreSubdomain, setCreatedStoreSubdomain] = useState<string | null>(null);

  /* WEBPAY_DISABLED_MVP: Selección de planes mensuales pagados en UF y checkout Webpay Plus
   * desactivados temporalmente para el lanzamiento gratuito ($0/mes + comisión por venta vía MP Split).
   * Reactivar desde git/store-registration cuando se habiliten suscripciones PRO opcionales.
   */

  useEffect(() => {
    const clean = subdomain
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, "");

    if (!clean || clean.length < 3) {
      setSubdomainAvailable(null);
      return;
    }

    setSubdomainChecking(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`${API_URL}/store-registration/check-subdomain/${clean}`);
        if (res.ok) {
          const data = await res.json();
          setSubdomainAvailable(Boolean(data.available));
        } else {
          setSubdomainAvailable(false);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setSubdomainChecking(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [subdomain]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (subdomainAvailable === false) {
      setErrorMessage(t("error_subdomain_taken"));
      return;
    }

    setSubmitting(true);
    try {
      const cleanSubdomain = subdomain
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9-]/g, "");

      const payload = {
        ownerEmail: ownerEmail.trim(),
        ownerName: ownerName.trim(),
        password,
        companyName: companyName.trim(),
        rut: rut.trim(),
        subdomain: cleanSubdomain,
        address: address.trim() || undefined,
      };

      const res = await fetch(`${API_URL}/store-registration/register-free`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || t("error_generic"));
      }

      setCreatedStoreSubdomain(data.store?.subdomain || cleanSubdomain);
    } catch (err: any) {
      setErrorMessage(err.message || t("error_generic"));
    } finally {
      setSubmitting(false);
    }
  };

  if (createdStoreSubdomain) {
    return (
      <div className="py-16 px-4 max-w-2xl mx-auto">
        <div className="p-8 sm:p-10 rounded-3xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] shadow-2xl text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-500">
            <IconCheckCircle className="w-9 h-9" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-black text-[var(--tt-text-main)]">
              {t("success_title")}
            </h1>
            <p className="text-sm text-[var(--tt-text-muted)] leading-relaxed">
              {t("success_desc")}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/admin/profile"
              className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 text-white font-bold text-sm shadow-lg flex items-center justify-center gap-2 hover:opacity-95 transition-all"
            >
              <span>{t("success_cta_mp")}</span>
              <IconArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/admin"
              className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-[var(--tt-text-main)] font-bold text-sm hover:border-red-500/50 transition-all"
            >
              {t("success_cta_admin")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
      {/* Header de la página */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-xs font-bold text-[var(--tt-text-muted)] mb-4 shadow-sm">
          <IconSparkles className="w-3.5 h-3.5 text-red-500" />
          <span>{t("badge")}</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-[var(--tt-text-main)] mb-3">
          {t("title")}
        </h1>
        <p className="text-sm sm:text-base text-[var(--tt-text-muted)] max-w-2xl mx-auto">
          {t("subtitle", { pct: PLATFORM_SELLER_COMMISSION_PERCENT })}
        </p>
      </div>

      {/* Banner Modelo Comercial Transparente ($0/mes + Mercado Pago Split) */}
      <div className="mb-8 p-5 sm:p-6 rounded-2xl bg-[var(--tt-bg-surface)] border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500 shrink-0">
            <IconShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              {t("free_model_tag")}
            </span>
            <p className="text-sm text-[var(--tt-text-muted)] mt-0.5 leading-relaxed">
              {t("free_model_desc", { pct: PLATFORM_SELLER_COMMISSION_PERCENT })}
            </p>
          </div>
        </div>
        <div className="px-4 py-2 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-right shrink-0">
          <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400 block">
            {t("free_model_price")}
          </span>
        </div>
      </div>

      {errorMessage && (
        <div className="mb-8 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 flex items-center gap-3 text-sm font-semibold">
          <IconAlertTriangle className="w-5 h-5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* SECCIÓN 1: DATOS DEL ADMINISTRADOR */}
        <div className="p-6 sm:p-8 rounded-3xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] shadow-lg space-y-5">
          <div className="flex items-center gap-2.5 pb-2 border-b border-[var(--tt-border-subtle)]">
            <IconUser className="w-5 h-5 text-red-500" />
            <h2 className="text-lg font-bold text-[var(--tt-text-main)]">{t("section_account")}</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
                {t("owner_name_label")} *
              </label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder={t("owner_name_placeholder")}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
                {t("owner_email_label")} *
              </label>
              <input
                type="email"
                required
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder={t("owner_email_placeholder")}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red-500"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
              {t("password_label")} *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("password_placeholder")}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red-500"
            />
          </div>
        </div>

        {/* SECCIÓN 2: DATOS DE LA TIENDA / EMPRESA */}
        <div className="p-6 sm:p-8 rounded-3xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] shadow-lg space-y-5">
          <div className="flex items-center gap-2.5 pb-2 border-b border-[var(--tt-border-subtle)]">
            <IconStore className="w-5 h-5 text-red-500" />
            <h2 className="text-lg font-bold text-[var(--tt-text-main)]">{t("section_company")}</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
                {t("company_name_label")} *
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder={t("company_name_placeholder")}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
                {t("rut_label")} *
              </label>
              <input
                type="text"
                required
                value={rut}
                onChange={(e) => setRut(e.target.value)}
                placeholder={t("rut_placeholder")}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
                {t("subdomain_label")} *
              </label>
              <div className="flex items-center rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] focus-within:border-red-500 overflow-hidden">
                <input
                  type="text"
                  required
                  minLength={3}
                  value={subdomain}
                  onChange={(e) => setSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                  placeholder={t("subdomain_placeholder")}
                  className="w-full px-3.5 py-2.5 bg-transparent text-sm text-[var(--tt-text-main)] outline-none"
                />
                <span className="px-3 py-2.5 text-xs font-mono text-[var(--tt-text-muted)] border-l border-[var(--tt-border-medium)] bg-[var(--tt-bg-surface)]">
                  .taptrade.cl
                </span>
              </div>
              {subdomainChecking ? (
                <span className="text-[11px] text-[var(--tt-text-muted)] mt-1 flex items-center gap-1">
                  <IconLoader className="w-3 h-3 animate-spin" /> {t("subdomain_checking")}
                </span>
              ) : subdomainAvailable === true ? (
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1 font-semibold">
                  <IconCheck className="w-3 h-3" /> {t("subdomain_available")}
                </span>
              ) : subdomainAvailable === false ? (
                <span className="text-[11px] text-red-600 dark:text-red-400 mt-1 flex items-center gap-1 font-semibold">
                  <IconAlertTriangle className="w-3 h-3" /> {t("subdomain_taken")}
                </span>
              ) : null}
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
                {t("address_label")}
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t("address_placeholder")}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red-500"
              />
            </div>
          </div>
        </div>

        {/* SECCIÓN 3: RESUMEN Y REGISTRO GRATUITO */}
        <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-b from-[var(--tt-bg-surface)] to-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1.5">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              {t("summary_tag")}
            </span>
            <h3 className="text-2xl sm:text-3xl font-black text-[var(--tt-text-main)] font-mono">
              {t("summary_title")}
            </h3>
            <p className="text-xs text-[var(--tt-text-muted)] max-w-md">
              {t("summary_subtitle")}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
            <Link
              href="/"
              className="w-full sm:w-auto text-center px-4 py-3.5 rounded-xl text-xs font-bold text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] transition-colors"
            >
              {t("back_home")}
            </Link>

            <button
              type="submit"
              disabled={submitting || subdomainAvailable === false}
              className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 hover:opacity-95 text-white font-extrabold text-sm shadow-xl active:scale-95 transition-all flex items-center justify-center gap-3 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <IconLoader className="w-5 h-5 animate-spin" />
                  <span>{t("submitting")}</span>
                </>
              ) : (
                <>
                  <IconStore className="w-5 h-5" />
                  <span>{t("submit_btn")}</span>
                  <IconArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export default function RegisterStorePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <IconLoader className="w-10 h-10 text-red-500 animate-spin" />
        </div>
      }
    >
      <RegisterStoreForm />
    </Suspense>
  );
}
