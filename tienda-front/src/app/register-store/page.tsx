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
  IconPhone,
  IconGlobe,
  IconMapPin,
} from "@/components/ui/Icons";

const TCG_GAME_OPTIONS = [
  "Magic: The Gathering",
  "Pokémon TCG",
  "One Piece TCG",
  "Disney Lorcana",
  "Riftbound TCG",
  "Gundam Card Game",
  "Yu-Gi-Oh!",
  "Otros TCG",
];

function StoreApplicationForm() {
  const t = useTranslations("register_store");

  const [applicantName, setApplicantName] = useState("");
  const [applicantEmail, setApplicantEmail] = useState("");
  const [applicantPhone, setApplicantPhone] = useState("");
  const [storeName, setStoreName] = useState("");
  const [desiredSubdomain, setDesiredSubdomain] = useState("");
  const [businessType, setBusinessType] = useState<"PHYSICAL_STORE" | "ONLINE_STORE" | "SPECIALIZED_DEALER">("PHYSICAL_STORE");
  const [hasSiiActivity, setHasSiiActivity] = useState(true);
  const [rut, setRut] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [socialUrl, setSocialUrl] = useState("");
  const [gamesOfInterest, setGamesOfInterest] = useState<string[]>(["Magic: The Gathering"]);
  const [estimatedInventory, setEstimatedInventory] = useState("1.000 - 5.000");
  const [message, setMessage] = useState("");
  const [acceptedModel, setAcceptedModel] = useState(false);

  // Verificación opcional de disponibilidad de subdominio deseado
  const [subdomainChecking, setSubdomainChecking] = useState(false);
  const [subdomainAvailable, setSubdomainAvailable] = useState<boolean | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedApplication, setSubmittedApplication] = useState<{
    id: string;
    storeName: string;
  } | null>(null);

  useEffect(() => {
    const clean = desiredSubdomain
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
          setSubdomainAvailable(null);
        }
      } catch {
        setSubdomainAvailable(null);
      } finally {
        setSubdomainChecking(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [desiredSubdomain]);

  const toggleGame = (game: string) => {
    setGamesOfInterest((prev) =>
      prev.includes(game) ? prev.filter((g) => g !== game) : [...prev, game],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!acceptedModel) {
      setErrorMessage(t("app_error_accept_terms"));
      return;
    }

    if (desiredSubdomain.trim() && subdomainAvailable === false) {
      setErrorMessage(t("error_subdomain_taken"));
      return;
    }

    setSubmitting(true);
    try {
      const cleanSubdomain = desiredSubdomain
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9-]/g, "");

      const res = await fetch(`${API_URL}/store-applications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicantName: applicantName.trim(),
          applicantEmail: applicantEmail.trim(),
          applicantPhone: applicantPhone.trim(),
          storeName: storeName.trim(),
          desiredSubdomain: cleanSubdomain || undefined,
          businessType,
          hasSiiActivity,
          rut: rut.trim() || undefined,
          city: city.trim() || undefined,
          address: address.trim() || undefined,
          socialUrl: socialUrl.trim() || undefined,
          gamesOfInterest,
          estimatedInventory,
          message: message.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = Array.isArray(data?.message)
          ? data.message.join(", ")
          : data?.message || t("error_generic");
        throw new Error(msg);
      }

      setSubmittedApplication({
        id: data.id,
        storeName: data.storeName || storeName.trim(),
      });
    } catch (err: any) {
      setErrorMessage(err.message || t("error_network"));
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedApplication) {
    return (
      <div className="min-h-screen bg-[var(--tt-bg-canvas)] text-[var(--tt-text-main)] flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-lg w-full bg-[var(--tt-bg-surface)] border border-emerald-500/30 rounded-3xl p-8 shadow-2xl space-y-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mx-auto">
            <IconCheckCircle className="w-9 h-9" />
          </div>
          <div className="space-y-2">
            <span className="inline-block text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
              {t("app_success_badge")}
            </span>
            <h1 className="text-2xl font-black text-[var(--tt-text-main)]">
              {t("app_success_title", { store: submittedApplication.storeName })}
            </h1>
            <p className="text-sm text-[var(--tt-text-muted)] leading-relaxed">
              {t("app_success_desc")}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)] text-left text-xs space-y-2">
            <p className="font-bold text-[var(--tt-text-main)]">
              {t("app_success_next_title")}
            </p>
            <ul className="space-y-1.5 text-[var(--tt-text-muted)]">
              <li className="flex items-start gap-2">
                <IconCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{t("app_success_step1")}</span>
              </li>
              <li className="flex items-start gap-2">
                <IconCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{t("app_success_step2")}</span>
              </li>
              <li className="flex items-start gap-2">
                <IconCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{t("app_success_step3")}</span>
              </li>
            </ul>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              href="/landing"
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-xs font-bold text-[var(--tt-text-main)] hover:border-red/50 transition-colors"
            >
              <span>{t("app_back_landing")}</span>
            </Link>
            <Link
              href="/shop"
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-red hover:bg-red-light text-white text-xs font-bold transition-colors"
            >
              <span>{t("app_explore_marketplace")}</span>
              <IconArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[var(--tt-bg-canvas)] text-[var(--tt-text-main)] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Hero / Titulo */}
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[11px] font-black uppercase tracking-widest">
            <IconSparkles className="w-3.5 h-3.5" />
            <span>{t("app_eyebrow")}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--tt-text-main)]">
            {t("app_title")}
          </h1>
          <p className="text-sm sm:text-base text-[var(--tt-text-muted)] leading-relaxed">
            {t("app_subtitle", { pct: PLATFORM_SELLER_COMMISSION_PERCENT })}
          </p>
        </div>

        {/* Layout 2 columnas: Resumen del Modelo + Formulario de Solicitud */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Columna Izquierda: Beneficios y Proceso de Admisión */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-3xl p-6 shadow-lg space-y-5">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-red block mb-1">
                  {t("app_model_badge")}
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-black font-mono text-emerald-600 dark:text-emerald-400">
                    $0
                  </span>
                  <span className="text-xs font-bold text-[var(--tt-text-muted)]">
                    {t("app_per_month_free")}
                  </span>
                </div>
                <p className="text-xs text-[var(--tt-text-muted)] mt-2 leading-relaxed">
                  {t("app_model_desc", { pct: PLATFORM_SELLER_COMMISSION_PERCENT })}
                </p>
              </div>

              <ul className="space-y-3 text-xs text-[var(--tt-text-main)] border-t border-[var(--tt-border-subtle)] pt-4">
                <li className="flex items-start gap-2.5">
                  <IconCheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{t("app_benefit_1")}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <IconCheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{t("app_benefit_2", { pct: PLATFORM_SELLER_COMMISSION_PERCENT })}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <IconCheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{t("app_benefit_3")}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <IconCheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{t("app_benefit_4")}</span>
                </li>
              </ul>

              <div className="p-3.5 rounded-2xl bg-amber-500/[0.08] border border-amber-500/30 space-y-1.5">
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-bold text-xs">
                  <IconShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{t("app_filter_notice_title")}</span>
                </div>
                <p className="text-[11px] text-[var(--tt-text-muted)] leading-relaxed">
                  {t("app_filter_notice_desc")}
                </p>
              </div>
            </div>
          </aside>

          {/* Columna Derecha: Formulario de Solicitud */}
          <div className="lg:col-span-8 bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-3xl p-6 sm:p-8 shadow-xl">
            <form onSubmit={handleSubmit} className="space-y-6">
              {errorMessage && (
                <div className="p-4 rounded-2xl bg-red/10 border border-red/30 text-red text-xs font-semibold flex items-start gap-2.5">
                  <IconAlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Bloque 1: Datos de Contacto */}
              <div className="space-y-4">
                <h2 className="text-sm font-black uppercase tracking-wider text-[var(--tt-text-main)] flex items-center gap-2 border-b border-[var(--tt-border-subtle)] pb-2">
                  <IconUser className="w-4 h-4 text-red" />
                  <span>{t("app_section_contact")}</span>
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--tt-text-muted)] mb-1.5">
                      {t("app_field_name")} *
                    </label>
                    <input
                      type="text"
                      required
                      value={applicantName}
                      onChange={(e) => setApplicantName(e.target.value)}
                      placeholder={t("app_ph_name")}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] focus:outline-none focus:border-red"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--tt-text-muted)] mb-1.5">
                      {t("app_field_email")} *
                    </label>
                    <input
                      type="email"
                      required
                      value={applicantEmail}
                      onChange={(e) => setApplicantEmail(e.target.value)}
                      placeholder={t("app_ph_email")}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] focus:outline-none focus:border-red"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[var(--tt-text-muted)] mb-1.5 flex items-center gap-1.5">
                      <IconPhone className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{t("app_field_phone")} *</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={applicantPhone}
                      onChange={(e) => setApplicantPhone(e.target.value)}
                      placeholder="+56 9 1234 5678"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] font-mono focus:outline-none focus:border-red"
                    />
                  </div>
                </div>
              </div>

              {/* Bloque 2: Datos de la Tienda */}
              <div className="space-y-4">
                <h2 className="text-sm font-black uppercase tracking-wider text-[var(--tt-text-main)] flex items-center gap-2 border-b border-[var(--tt-border-subtle)] pb-2">
                  <IconStore className="w-4 h-4 text-red" />
                  <span>{t("app_section_store")}</span>
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--tt-text-muted)] mb-1.5">
                      {t("app_field_store_name")} *
                    </label>
                    <input
                      type="text"
                      required
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      placeholder={t("app_ph_store_name")}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] focus:outline-none focus:border-red"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--tt-text-muted)] mb-1.5">
                      {t("app_field_subdomain")}
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={desiredSubdomain}
                        onChange={(e) =>
                          setDesiredSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
                        }
                        placeholder="mitienda"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] font-mono focus:outline-none focus:border-red"
                      />
                    </div>
                    {subdomainChecking && (
                      <p className="text-[11px] text-[var(--tt-text-muted)] mt-1">
                        {t("checking_subdomain")}
                      </p>
                    )}
                    {!subdomainChecking && subdomainAvailable === true && (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                        {t("subdomain_available")}
                      </p>
                    )}
                    {!subdomainChecking && subdomainAvailable === false && (
                      <p className="text-[11px] text-red font-semibold mt-1">
                        {t("error_subdomain_taken")}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--tt-text-muted)] mb-1.5">
                      {t("app_field_business_type")}
                    </label>
                    <select
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] focus:outline-none focus:border-red"
                    >
                      <option value="PHYSICAL_STORE">{t("app_type_physical")}</option>
                      <option value="ONLINE_STORE">{t("app_type_online")}</option>
                      <option value="SPECIALIZED_DEALER">{t("app_type_dealer")}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--tt-text-muted)] mb-1.5">
                      {t("app_field_inventory")}
                    </label>
                    <select
                      value={estimatedInventory}
                      onChange={(e) => setEstimatedInventory(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] focus:outline-none focus:border-red"
                    >
                      <option value="< 1.000">{t("app_inv_under_1k")}</option>
                      <option value="1.000 - 5.000">{t("app_inv_1k_5k")}</option>
                      <option value="5.000 - 20.000">{t("app_inv_5k_20k")}</option>
                      <option value="20.000+">{t("app_inv_over_20k")}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--tt-text-muted)] mb-1.5 flex items-center gap-1.5">
                      <IconGlobe className="w-3.5 h-3.5 text-sky-500" />
                      <span>{t("app_field_social")}</span>
                    </label>
                    <input
                      type="text"
                      value={socialUrl}
                      onChange={(e) => setSocialUrl(e.target.value)}
                      placeholder="https://instagram.com/tutienda"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] focus:outline-none focus:border-red"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--tt-text-muted)] mb-1.5 flex items-center gap-1.5">
                      <IconMapPin className="w-3.5 h-3.5 text-amber-500" />
                      <span>{t("app_field_city")}</span>
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder={t("app_ph_city")}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] focus:outline-none focus:border-red"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[var(--tt-text-muted)] mb-1.5">
                      {t("app_field_address")}
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={t("app_ph_address")}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] focus:outline-none focus:border-red"
                    />
                  </div>

                  <div className="sm:col-span-2 p-4 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)] space-y-3">
                    <label className="inline-flex items-center gap-2.5 cursor-pointer text-xs font-bold text-[var(--tt-text-main)]">
                      <input
                        type="checkbox"
                        checked={hasSiiActivity}
                        onChange={(e) => setHasSiiActivity(e.target.checked)}
                        className="w-4 h-4 rounded accent-red"
                      />
                      <span>{t("app_field_has_sii")}</span>
                    </label>
                    <div>
                      <label className="block text-[11px] font-bold text-[var(--tt-text-muted)] mb-1">
                        {t("app_field_rut_optional")}
                      </label>
                      <input
                        type="text"
                        value={rut}
                        onChange={(e) => setRut(e.target.value)}
                        placeholder="76.123.456-7"
                        className="w-full sm:w-64 px-3 py-2 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-sm font-mono text-[var(--tt-text-main)] focus:outline-none focus:border-red"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Bloque 3: Juegos TCG y Mensaje */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--tt-text-muted)] mb-2">
                    {t("app_field_games")}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {TCG_GAME_OPTIONS.map((game) => {
                      const active = gamesOfInterest.includes(game);
                      return (
                        <button
                          key={game}
                          type="button"
                          onClick={() => toggleGame(game)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            active
                              ? "bg-red/15 border-red text-red"
                              : "bg-[var(--tt-bg-subtle)] border-[var(--tt-border-medium)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                          }`}
                        >
                          {game}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--tt-text-muted)] mb-1.5">
                    {t("app_field_message")}
                  </label>
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={t("app_ph_message")}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] focus:outline-none focus:border-red resize-none"
                  />
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[var(--tt-text-muted)] leading-relaxed">
                  <input
                    type="checkbox"
                    checked={acceptedModel}
                    onChange={(e) => setAcceptedModel(e.target.checked)}
                    className="w-4 h-4 rounded accent-red mt-0.5 shrink-0"
                  />
                  <span>
                    {t("app_accept_terms", { pct: PLATFORM_SELLER_COMMISSION_PERCENT })}
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#E10E0E] to-[#FF2E2E] hover:brightness-110 text-white font-black text-sm shadow-lg shadow-red/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <IconLoader className="w-4 h-4 animate-spin" />
                    <span>{t("app_submitting")}</span>
                  </>
                ) : (
                  <>
                    <span>{t("app_submit_btn")}</span>
                    <IconArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RegisterStorePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[var(--tt-bg-canvas)]">
          <div className="w-10 h-10 border-4 border-red border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <StoreApplicationForm />
    </Suspense>
  );
}
