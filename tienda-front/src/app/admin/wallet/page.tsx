"use client";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import Loader from "@/components/ui/Loader";
import { adminFetch } from "@/utils/api";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/hooks/useToast";
import { PLATFORM_SELLER_COMMISSION_PERCENT } from "@/utils/paymentFees";
import {
  IconInfo,
  IconShieldCheck,
  IconReceipt,
  IconCalendar,
  IconDownload,
  IconStore,
  IconCreditCard,
  IconX,
  IconAlertTriangle,
  IconWallet,
  IconCoins,
  IconCheckCircle,
} from "@/components/ui/Icons";

interface TaxSummaryOrder {
  vendorOrderId: string;
  buyOrder: string;
  channel: "POS_MOSTRADOR" | "ONLINE_MARKETPLACE";
  date: string;
  storeName: string;
  buyerName: string;
  paymentMethod: string;
  authCode: string;
  mpPaymentId: string | null;
  settlementStatus: string;
  buyerDteFolio: string | null;
  itemCount: number;
  productsGross: number;
  shippingGross: number;
  totalGross: number;
  taxableNet: number;
  vatDebit: number;
  platformFeeNet: number;
  platformFeeVat: number;
  platformFeeGross: number;
  mpFeeNet: number;
  mpFeeVat: number;
  mpFeeGross: number;
  sellerNetPayout: number;
  estimatedNetReceived: number;
}

interface TaxSummaryData {
  periodLabel: string;
  startDate: string;
  endDate: string;
  mpConnected: boolean;
  mpRateNetPercent: number;
  ppmRatePercent: number;
  company: {
    id: string | null;
    name: string;
    legalName: string;
    fantasyName: string;
    rut: string | null;
    taxActivity: string | null;
    taxAddress: string | null;
    dteEmail: string | null;
    taxClassification: string;
    siiActivityStarted: boolean;
    verificationStatus: string;
    effectiveCommissionPercent: number;
  } | null;
  availableStores: { id: string; name: string }[];
  selectedStoreId: string;
  orderCount: number;
  onlineOrderCount: number;
  posOrderCount: number;
  onlineGross: number;
  posGross: number;
  productsGross: number;
  shippingGross: number;
  totalGross: number;
  taxableNet: number;
  vatDebit: number;
  platformFeeNet: number;
  platformFeeVat: number;
  platformFeeGross: number;
  mpFeeNet: number;
  mpFeeVat: number;
  mpFeeGross: number;
  totalVatCreditEstimate: number;
  netVatPayableEstimate: number;
  vatCreditRemainderEstimate: number;
  ppmEstimate: number;
  totalNetPayoutToStore: number;
  estimatedNetReceivedInMp: number;
  totalLiquidRevenue: number;
  orders: TaxSummaryOrder[];
}

export default function StoreWalletPage() {
  const t = useTranslations("admin.wallet_page");
  const tCommon = useTranslations("common");
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [taxSummary, setTaxSummary] = useState<TaxSummaryData | null>(null);
  const [loadingTax, setLoadingTax] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<string>("current_month");
  const [selectedBranch, setSelectedBranch] = useState<string>("ALL");
  const [exportingCsv, setExportingCsv] = useState(false);
  const [legacyWithdrawals, setLegacyWithdrawals] = useState<any[]>([]);

  // Panel Desplegable: Ficha Tributaria SII (sin campos bancarios TEF obligatorios bajo MP Split)
  const [showTaxModal, setShowTaxModal] = useState(false);
  const [savingTax, setSavingTax] = useState(false);
  const [taxForm, setTaxForm] = useState({
    rut: "",
    legalName: "",
    fantasyName: "",
    taxActivity: "",
    taxAddress: "",
    dteEmail: "",
    taxClassification: "PRIMERA_CATEGORIA_AFECTO",
    siiActivityStarted: false,
  });

  const currentYear = useMemo(() => new Date().getFullYear(), []);

  const populateTaxFormFromCompany = useCallback((c: any) => {
    if (!c) return;
    const isExempt =
      c.taxClassification === "VAT_EXEMPT" ||
      c.taxClassification === "PRIMERA_CATEGORIA_EXENTO" ||
      c.taxClassification === "EXENTO_IVA";
    setTaxForm({
      rut: c.rut || "",
      legalName: c.legalName || c.name || "",
      fantasyName: c.fantasyName || c.name || "",
      taxActivity: c.taxActivity || "",
      taxAddress: c.taxAddress || "",
      dteEmail: c.dteEmail || c.taxEmail || "",
      taxClassification: isExempt ? "PRIMERA_CATEGORIA_EXENTO" : "PRIMERA_CATEGORIA_AFECTO",
      siiActivityStarted: Boolean(c.siiActivityStarted),
    });
  }, []);

  const fetchTaxSummary = useCallback(
    async (period: string, branch: string) => {
      setLoadingTax(true);
      try {
        const params = new URLSearchParams();
        params.set("period", period);
        if (branch && branch !== "ALL") {
          params.set("storeId", branch);
        }
        const res = await adminFetch(`/withdrawals/tax-summary?${params.toString()}`);
        if (res.ok) {
          const data: TaxSummaryData = await res.json();
          setTaxSummary(data);
          if (data.company) {
            populateTaxFormFromCompany(data.company);
          }
        }
      } catch (err) {
        console.error("Error al obtener resumen tributario F29:", err);
      } finally {
        setLoadingTax(false);
        setLoading(false);
      }
    },
    [populateTaxFormFromCompany],
  );

  // Cargar únicamente historial legacy si existieron liquidaciones previas al modelo MP Split (solo lectura)
  const fetchLegacyHistory = useCallback(async () => {
    try {
      const res = await adminFetch("/withdrawals/history");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.withdrawals) && data.withdrawals.length > 0) {
          setLegacyWithdrawals(data.withdrawals);
        }
      }
    } catch {
      // Silencioso: el flujo principal es MP Direct Split + F29
    }
  }, []);

  useEffect(() => {
    fetchLegacyHistory();
  }, [fetchLegacyHistory]);

  useEffect(() => {
    fetchTaxSummary(selectedPeriod, selectedBranch);
  }, [selectedPeriod, selectedBranch, fetchTaxSummary]);

  const effectiveCommissionRate = useMemo(() => {
    const rate = taxSummary?.company?.effectiveCommissionPercent;
    if (rate !== undefined && rate !== null && !Number.isNaN(Number(rate))) {
      return Number(rate);
    }
    return PLATFORM_SELLER_COMMISSION_PERCENT;
  }, [taxSummary?.company?.effectiveCommissionPercent]);

  const handleSaveTaxProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTax(true);
    try {
      const res = await adminFetch("/stores/me/company-profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(taxForm),
      });
      if (res.ok) {
        showToast(t("tax_bank_saved_ok"), "success");
        setShowTaxModal(false);
        fetchTaxSummary(selectedPeriod, selectedBranch);
      } else {
        const err = await res.json();
        showToast(err.message || t("tax_bank_save_err"), "error");
      }
    } catch {
      showToast(t("connection_error"), "error");
    } finally {
      setSavingTax(false);
    }
  };

  const handleDownloadCsv = async () => {
    setExportingCsv(true);
    try {
      const params = new URLSearchParams();
      params.set("period", selectedPeriod);
      if (selectedBranch && selectedBranch !== "ALL") {
        params.set("storeId", selectedBranch);
      }
      const res = await adminFetch(`/withdrawals/tax-sales-csv?${params.toString()}`);
      if (!res.ok) throw new Error(t("csv_error"));

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const contentDisposition = res.headers.get("content-disposition");
      let filename = `libro_ventas_f29_${selectedPeriod}.csv`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^"]+)"?/);
        if (match && match[1]) filename = match[1];
      }
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast(t("csv_success"), "success");
    } catch {
      showToast(t("csv_export_error"), "error");
    } finally {
      setExportingCsv(false);
    }
  };

  if (loading && !taxSummary) {
    return <Loader text={tCommon("loading")} className="min-h-[40vh] bg-transparent py-10" />;
  }

  const verificationStatus = taxSummary?.company?.verificationStatus || "PENDING_VERIFICATION";
  const mpRateText = String(taxSummary?.mpRateNetPercent ?? 3.19);
  const ppmRateText = String(taxSummary?.ppmRatePercent ?? 0.25);

  return (
    <div className="space-y-6 pb-24 text-[var(--tt-text-main)]">
      {/* Header General + Estado SII + Botón Ficha Tributaria SII */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--tt-border-subtle)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-red shadow-[0_0_8px_rgba(225,14,14,0.8)]" />
            <span className="text-[10px] font-black uppercase tracking-widest text-red">
              {t("badge_f29_direct")}
            </span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-[var(--tt-text-main)]">
            {t("title_f29_direct")}
          </h1>
          <p className="text-[var(--tt-text-muted)] text-xs mt-0.5">
            {t("subtitle_f29_direct")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {verificationStatus === "ENABLED" && taxSummary?.company?.siiActivityStarted ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-bold">
              <IconShieldCheck className="w-4 h-4" />
              <span>{t("sii_status_enabled")}</span>
            </span>
          ) : verificationStatus === "SUSPENDED" || verificationStatus === "BLOCKED" ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red/10 border border-red/30 text-red text-xs font-bold">
              <IconAlertTriangle className="w-4 h-4" />
              <span>{t("sii_status_suspended")}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs font-bold">
              <IconAlertTriangle className="w-4 h-4" />
              <span>{t("sii_status_pending")}</span>
            </span>
          )}

          <Button
            data-tour="open-tax-bank-modal-btn"
            variant="secondary"
            onClick={() => setShowTaxModal((prev) => !prev)}
            className="flex items-center gap-2 text-xs"
          >
            <IconCreditCard className="w-4 h-4 text-red" />
            <span>{t("btn_config_tax_sii")}</span>
          </Button>
        </div>
      </div>

      {/* Panel Desplegable: Antecedentes Tributarios SII */}
      {showTaxModal && (
        <div className="bg-[var(--tt-bg-surface)] rounded-3xl border border-red/30 p-6 shadow-xl space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-[var(--tt-border-subtle)] pb-4">
            <div>
              <h2 className="text-lg font-black text-[var(--tt-text-main)] flex items-center gap-2">
                <IconShieldCheck className="w-5 h-5 text-red" />
                <span>{t("tax_sii_modal_title")}</span>
              </h2>
              <p className="text-xs text-[var(--tt-text-muted)] mt-1">
                {t("tax_sii_modal_desc")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTaxModal(false)}
              className="p-1.5 rounded-lg bg-[var(--tt-bg-subtle)] hover:bg-[var(--tt-border-medium)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] transition-colors cursor-pointer"
            >
              <IconX className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveTaxProfile} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--tt-text-muted)] mb-1">
                  {t("field_rut")}
                </label>
                <input
                  type="text"
                  value={taxForm.rut}
                  onChange={(e) => setTaxForm({ ...taxForm, rut: e.target.value })}
                  placeholder="76.123.456-0"
                  required
                  className="w-full bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] rounded-xl px-3.5 py-2 text-sm text-[var(--tt-text-main)] font-mono focus:border-red focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--tt-text-muted)] mb-1">
                  {t("field_legal_name")}
                </label>
                <input
                  type="text"
                  value={taxForm.legalName}
                  onChange={(e) => setTaxForm({ ...taxForm, legalName: e.target.value })}
                  required
                  className="w-full bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] rounded-xl px-3.5 py-2 text-sm text-[var(--tt-text-main)] focus:border-red focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--tt-text-muted)] mb-1">
                  {t("field_fantasy_name")}
                </label>
                <input
                  type="text"
                  value={taxForm.fantasyName}
                  onChange={(e) => setTaxForm({ ...taxForm, fantasyName: e.target.value })}
                  className="w-full bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] rounded-xl px-3.5 py-2 text-sm text-[var(--tt-text-main)] focus:border-red focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--tt-text-muted)] mb-1">
                  {t("field_tax_activity")}
                </label>
                <input
                  type="text"
                  value={taxForm.taxActivity}
                  onChange={(e) => setTaxForm({ ...taxForm, taxActivity: e.target.value })}
                  required
                  className="w-full bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] rounded-xl px-3.5 py-2 text-sm text-[var(--tt-text-main)] focus:border-red focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--tt-text-muted)] mb-1">
                  {t("field_tax_address")}
                </label>
                <input
                  type="text"
                  value={taxForm.taxAddress}
                  onChange={(e) => setTaxForm({ ...taxForm, taxAddress: e.target.value })}
                  required
                  className="w-full bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] rounded-xl px-3.5 py-2 text-sm text-[var(--tt-text-main)] focus:border-red focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--tt-text-muted)] mb-1">
                  {t("field_tax_email")}
                </label>
                <input
                  type="email"
                  value={taxForm.dteEmail}
                  onChange={(e) => setTaxForm({ ...taxForm, dteEmail: e.target.value })}
                  className="w-full bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] rounded-xl px-3.5 py-2 text-sm text-[var(--tt-text-main)] focus:border-red focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--tt-text-muted)] mb-1">
                  {t("field_tax_classification")}
                </label>
                <select
                  value={taxForm.taxClassification}
                  onChange={(e) => setTaxForm({ ...taxForm, taxClassification: e.target.value })}
                  className="w-full bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] rounded-xl px-3.5 py-2 text-sm text-[var(--tt-text-main)] focus:border-red focus:outline-none"
                >
                  <option value="PRIMERA_CATEGORIA_AFECTO">{t("tax_class_vat_taxable")}</option>
                  <option value="PRIMERA_CATEGORIA_EXENTO">{t("tax_class_vat_exempt")}</option>
                </select>
              </div>
              <div className="sm:col-span-2 flex items-center pt-4">
                <label className="inline-flex items-center gap-2.5 cursor-pointer text-xs text-[var(--tt-text-main)] font-semibold">
                  <input
                    type="checkbox"
                    checked={taxForm.siiActivityStarted}
                    onChange={(e) =>
                      setTaxForm({ ...taxForm, siiActivityStarted: e.target.checked })
                    }
                    className="w-4 h-4 rounded accent-red"
                  />
                  <span>{t("field_sii_activity_started")}</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-[var(--tt-border-subtle)]">
              <Button type="button" variant="secondary" onClick={() => setShowTaxModal(false)}>
                {tCommon("cancel")}
              </Button>
              <Button type="submit" variant="primary" disabled={savingTax}>
                {savingTax ? t("saving_tax_bank") : t("btn_save_tax_sii")}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Banner de Pago Directo Mercado Pago Split (Sin Custodia / Sin Escrow) */}
      <div
        className={`p-4 rounded-2xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
          taxSummary?.mpConnected
            ? "bg-emerald-500/[0.07] border-emerald-500/30"
            : "bg-amber-500/[0.08] border-amber-500/30"
        }`}
      >
        <div className="flex items-start sm:items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              taxSummary?.mpConnected
                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                : "bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-400"
            }`}
          >
            {taxSummary?.mpConnected ? (
              <IconCheckCircle className="w-5 h-5" />
            ) : (
              <IconAlertTriangle className="w-5 h-5" />
            )}
          </div>
          <div>
            <h4 className="text-xs font-black text-[var(--tt-text-main)] uppercase tracking-wider">
              {taxSummary?.mpConnected
                ? t("mp_direct_connected_title", { rate: effectiveCommissionRate })
                : t("mp_direct_disconnected_title")}
            </h4>
            <p className="text-[11px] text-[var(--tt-text-muted)] mt-0.5 leading-relaxed max-w-3xl">
              {taxSummary?.mpConnected
                ? t("mp_direct_connected_desc", {
                    rate: effectiveCommissionRate,
                    mpRate: mpRateText,
                  })
                : t("mp_direct_disconnected_desc")}
            </p>
          </div>
        </div>

        <Link
          href="/admin/profile"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] hover:border-red/50 text-xs font-bold text-[var(--tt-text-main)] transition-colors shrink-0"
        >
          <IconWallet className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          <span>
            {taxSummary?.mpConnected ? t("mp_manage_account_btn") : t("mp_connect_account_btn")}
          </span>
        </Link>
      </div>

      {/* RESUMEN TRIBUTARIO MACRO F29 DEL MES */}
      <div
        data-tour="f29-summary-block"
        className="bg-[var(--tt-bg-surface)] rounded-3xl border border-[var(--tt-border-medium)] p-6 shadow-xl space-y-6 relative overflow-hidden"
      >
        {/* Encabezado con Controles de Período, Sucursal y Exportación */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--tt-border-subtle)] pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.7)]" />
              <span className="text-[11px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">
                {t("f29_badge")}
              </span>
            </div>
            <h2 className="text-xl font-black text-[var(--tt-text-main)] tracking-tight flex items-center gap-2">
              <IconReceipt className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{t("f29_title")}</span>
            </h2>
            <p className="text-xs text-[var(--tt-text-muted)] leading-relaxed max-w-2xl">
              {t("f29_desc")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center rounded-xl bg-[var(--tt-bg-subtle)] p-1 border border-[var(--tt-border-medium)] text-xs">
              <button
                type="button"
                onClick={() => setSelectedPeriod("current_month")}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  selectedPeriod === "current_month"
                    ? "bg-red text-white shadow-sm"
                    : "text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                }`}
              >
                {t("period_current_month")}
              </button>
              <button
                type="button"
                onClick={() => setSelectedPeriod("previous_month")}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  selectedPeriod === "previous_month"
                    ? "bg-red text-white shadow-sm"
                    : "text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                }`}
              >
                {t("period_previous_month")}
              </button>
              <button
                type="button"
                onClick={() => setSelectedPeriod("current_year")}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  selectedPeriod === "current_year"
                    ? "bg-red text-white shadow-sm"
                    : "text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                }`}
              >
                {t("period_current_year_dyn", { year: currentYear })}
              </button>
            </div>

            {taxSummary?.availableStores && taxSummary.availableStores.length > 1 && (
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-[var(--tt-text-main)] rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-red"
              >
                <option value="ALL">{t("all_branches_holding")}</option>
                {taxSummary.availableStores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name}
                  </option>
                ))}
              </select>
            )}

            <Button
              variant="secondary"
              onClick={handleDownloadCsv}
              disabled={exportingCsv || loadingTax}
              className="flex items-center gap-2 border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
            >
              <IconDownload className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{exportingCsv ? t("exporting_csv") : t("download_sales_ledger_csv")}</span>
            </Button>
          </div>
        </div>

        {/* Empresa y Período Activo */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-[var(--tt-bg-subtle)] p-3.5 rounded-2xl border border-[var(--tt-border-subtle)]">
          <div className="flex flex-wrap items-center gap-2 text-[var(--tt-text-muted)]">
            <IconStore className="w-4 h-4 text-red shrink-0" />
            <span>{t("company_legal_name_label")}</span>
            <strong className="text-[var(--tt-text-main)]">
              {taxSummary?.company?.legalName || taxSummary?.company?.name || t("my_store_default")}
            </strong>
            {taxSummary?.company?.rut ? (
              <span className="font-mono text-[var(--tt-text-muted)]">
                (RUT: {taxSummary.company.rut})
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setShowTaxModal(true)}
                className="text-amber-600 dark:text-amber-400 font-bold underline cursor-pointer"
              >
                {t("missing_rut_cta")}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 text-[var(--tt-text-muted)]">
            <IconCalendar className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{t("consulted_period_label")}</span>
            <span className="font-bold text-amber-700 dark:text-amber-300 capitalize">
              {taxSummary?.periodLabel || t("period_current_month")}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-[var(--tt-text-main)]">
              {t("orders_count_badge", { count: taxSummary?.orderCount || 0 })}
            </span>
          </div>
        </div>

        {/* Fila 1: KPIs Principales del Formulario 29 (Débito y Crédito) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[var(--tt-bg-subtle)] p-4 rounded-2xl border border-[var(--tt-border-subtle)] space-y-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-[var(--tt-text-muted)] block">
              {t("kpi_gross_title")}
            </span>
            <p className="text-2xl font-black text-[var(--tt-text-main)] tracking-tight font-mono">
              ${(taxSummary?.totalGross || 0).toLocaleString("es-CL")}
            </p>
            <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
              {t("kpi_gross_channel_breakdown", {
                online: (taxSummary?.onlineGross || 0).toLocaleString("es-CL"),
                onlineCount: taxSummary?.onlineOrderCount || 0,
                pos: (taxSummary?.posGross || 0).toLocaleString("es-CL"),
                posCount: taxSummary?.posOrderCount || 0,
              })}
            </p>
            <p className="text-[11px] text-[var(--tt-text-muted)] leading-snug">
              {t("kpi_gross_desc")}
            </p>
          </div>

          <div className="bg-[var(--tt-bg-subtle)] p-4 rounded-2xl border border-[var(--tt-border-subtle)] space-y-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-[var(--tt-text-muted)] block">
              {t("kpi_net_title")}
            </span>
            <p className="text-2xl font-black text-sky-700 dark:text-sky-400 tracking-tight font-mono">
              ${(taxSummary?.taxableNet || 0).toLocaleString("es-CL")}
            </p>
            <p className="text-[11px] text-[var(--tt-text-muted)] leading-snug">
              {t("kpi_net_desc")}
            </p>
          </div>

          <div className="bg-amber-500/[0.06] p-4 rounded-2xl border border-amber-500/30 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 block">
                {t("kpi_vat_debit_title")}
              </span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold border border-amber-500/30 shrink-0">
                {t("f29_code_538")}
              </span>
            </div>
            <p className="text-2xl font-black text-amber-700 dark:text-amber-400 tracking-tight font-mono">
              ${(taxSummary?.vatDebit || 0).toLocaleString("es-CL")}
            </p>
            <p className="text-[11px] text-[var(--tt-text-muted)] leading-snug">
              {t("kpi_vat_debit_desc")}
            </p>
          </div>

          <div className="bg-emerald-500/[0.06] p-4 rounded-2xl border border-emerald-500/30 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                {t("kpi_vat_credit_total_title")}
              </span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-bold border border-emerald-500/30 shrink-0">
                {t("f29_code_520")}
              </span>
            </div>
            <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 tracking-tight font-mono">
              ${(taxSummary?.totalVatCreditEstimate || 0).toLocaleString("es-CL")}
            </p>
            <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 font-semibold">
              {t("kpi_vat_credit_breakdown", {
                taptradeVat: (taxSummary?.platformFeeVat || 0).toLocaleString("es-CL"),
                mpVat: (taxSummary?.mpFeeVat || 0).toLocaleString("es-CL"),
              })}
            </p>
            <p className="text-[11px] text-[var(--tt-text-muted)] leading-snug">
              {t("kpi_vat_credit_desc_pct", {
                pct: effectiveCommissionRate,
                mpRate: mpRateText,
              })}
            </p>
          </div>
        </div>

        {/* Fila 2: Determinación de Impuesto F29 + Flujo Líquido Directo MP */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* IVA Neto Estimado a Pagar / Remanente */}
          <div className="bg-[var(--tt-bg-subtle)] p-4 rounded-2xl border border-[var(--tt-border-medium)] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-400">
                {(taxSummary?.vatCreditRemainderEstimate || 0) > 0
                  ? t("kpi_vat_remainder_title")
                  : t("kpi_net_vat_payable_title")}
              </span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold border border-rose-500/25">
                {t("f29_code_89")}
              </span>
            </div>
            <p className="text-2xl font-black text-[var(--tt-text-main)] font-mono">
              $
              {(
                (taxSummary?.vatCreditRemainderEstimate || 0) > 0
                  ? taxSummary?.vatCreditRemainderEstimate || 0
                  : taxSummary?.netVatPayableEstimate || 0
              ).toLocaleString("es-CL")}
            </p>
            <p className="text-[11px] text-[var(--tt-text-muted)] leading-snug">
              {(taxSummary?.vatCreditRemainderEstimate || 0) > 0
                ? t("kpi_vat_remainder_desc")
                : t("kpi_net_vat_payable_desc")}
            </p>
          </div>

          {/* PPM Referencial (Pro-Pyme 0.25%) */}
          <div className="bg-[var(--tt-bg-subtle)] p-4 rounded-2xl border border-[var(--tt-border-medium)] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-400">
                {t("kpi_ppm_title", { rate: ppmRateText })}
              </span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-700 dark:text-purple-300 font-bold border border-purple-500/25">
                {t("f29_code_62")}
              </span>
            </div>
            <p className="text-2xl font-black text-[var(--tt-text-main)] font-mono">
              ${(taxSummary?.ppmEstimate || 0).toLocaleString("es-CL")}
            </p>
            <p className="text-[11px] text-[var(--tt-text-muted)] leading-snug">
              {t("kpi_ppm_desc")}
            </p>
          </div>

          {/* Líquido Estimado Recibido en Mercado Pago + POS */}
          <div className="bg-sky-500/[0.06] p-4 rounded-2xl border border-sky-500/30 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-400">
                {t("kpi_mp_net_received_title")}
              </span>
              <IconCoins className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            </div>
            <p className="text-2xl font-black text-sky-700 dark:text-sky-400 font-mono">
              ${(taxSummary?.totalLiquidRevenue || 0).toLocaleString("es-CL")}
            </p>
            <p className="text-[10px] font-mono text-[var(--tt-text-main)] font-semibold">
              {t("kpi_mp_net_breakdown", {
                mpNet: (taxSummary?.estimatedNetReceivedInMp || 0).toLocaleString("es-CL"),
                pos: (taxSummary?.posGross || 0).toLocaleString("es-CL"),
              })}
            </p>
            <p className="text-[11px] text-[var(--tt-text-muted)] leading-snug">
              {t("kpi_mp_net_received_desc", {
                taptradeGross: (taxSummary?.platformFeeGross || 0).toLocaleString("es-CL"),
                mpGross: (taxSummary?.mpFeeGross || 0).toLocaleString("es-CL"),
              })}
            </p>
          </div>
        </div>

        {/* Guía Explicativa F29 para el Contador (Modelo Mercado Pago Split) */}
        <div className="p-4 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)] space-y-2.5 text-xs">
          <p className="font-bold text-[var(--tt-text-main)] flex items-center gap-1.5 text-xs">
            <IconInfo className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>{t("accountant_guide_title")}</span>
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
            <div className="p-3 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-subtle)] space-y-1">
              <span className="font-bold text-[var(--tt-text-main)] block">
                {t("guide_step1_title")}
              </span>
              <p className="text-[var(--tt-text-muted)] leading-relaxed">
                {t("guide_step1_desc_direct")}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-subtle)] space-y-1">
              <span className="font-bold text-amber-700 dark:text-amber-400 block">
                {t("guide_step2_title")}
              </span>
              <p className="text-[var(--tt-text-muted)] leading-relaxed">
                {t("guide_step2_desc")}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-subtle)] space-y-1">
              <span className="font-bold text-emerald-700 dark:text-emerald-400 block">
                {t("guide_step3_title_direct")}
              </span>
              <p className="text-[var(--tt-text-muted)] leading-relaxed">
                {t("guide_step3_desc_direct", {
                  pct: effectiveCommissionRate,
                  mpRate: mpRateText,
                })}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabla de Detalle de Ventas del Período (Libro F29) */}
      <div className="bg-[var(--tt-bg-surface)] rounded-2xl border border-[var(--tt-border-medium)] shadow-lg overflow-hidden">
        <div className="p-5 border-b border-[var(--tt-border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-[var(--tt-text-main)]">
              {t("sales_detail_title")}
            </h2>
            <p className="text-xs text-[var(--tt-text-muted)] mt-0.5">
              {t("sales_detail_subtitle")}
            </p>
          </div>
          <span className="text-xs font-mono text-[var(--tt-text-muted)]">
            {taxSummary?.startDate} → {taxSummary?.endDate}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--tt-bg-subtle)] border-b border-[var(--tt-border-medium)] text-[var(--tt-text-muted)] text-[11px] font-black uppercase tracking-wider">
                <th className="py-3 px-4">{t("col_date")}</th>
                <th className="py-3 px-4">{t("col_order_channel")}</th>
                <th className="py-3 px-4 text-right">{t("col_gross_boleta")}</th>
                <th className="py-3 px-4 text-right">{t("col_net_and_vat")}</th>
                <th className="py-3 px-4 text-right">
                  {t("col_taptrade_fee", { pct: effectiveCommissionRate })}
                </th>
                <th className="py-3 px-4 text-right">{t("col_mp_fee_est")}</th>
                <th className="py-3 px-4 text-right">{t("col_liquid_received")}</th>
              </tr>
            </thead>
            <tbody>
              {!taxSummary?.orders || taxSummary.orders.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-[var(--tt-text-muted)] text-sm"
                  >
                    {t("no_sales_in_period")}
                  </td>
                </tr>
              ) : (
                taxSummary.orders.map((order) => {
                  const isPos = order.channel === "POS_MOSTRADOR";
                  return (
                    <tr
                      key={order.vendorOrderId}
                      className="border-b border-[var(--tt-border-subtle)] hover:bg-[var(--tt-bg-subtle)]/60 transition-colors"
                    >
                      <td className="py-3 px-4 text-xs text-[var(--tt-text-muted)] font-mono whitespace-nowrap">
                        <div>{new Date(order.date).toLocaleDateString("es-CL")}</div>
                        <div className="text-[10px]">
                          {new Date(order.date).toLocaleTimeString("es-CL", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-mono font-bold text-[var(--tt-text-main)]">
                          #{order.buyOrder}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          {isPos ? (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                              {t("channel_pos_badge")}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                              {t("channel_mp_split_badge")}
                            </span>
                          )}
                          {order.authCode && (
                            <span className="text-[10px] font-mono text-[var(--tt-text-muted)]">
                              ID: {order.authCode}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="text-xs font-bold text-[var(--tt-text-main)]">
                          ${order.totalGross.toLocaleString("es-CL")}
                        </div>
                        <div className="text-[10px] text-[var(--tt-text-muted)]">
                          {order.itemCount} {t("items_short")}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="text-xs text-[var(--tt-text-main)]">
                          ${order.taxableNet.toLocaleString("es-CL")}
                        </div>
                        <div className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold">
                          IVA ${order.vatDebit.toLocaleString("es-CL")}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        {isPos ? (
                          <span className="text-xs text-[var(--tt-text-muted)]">$0</span>
                        ) : (
                          <>
                            <div className="text-xs text-rose-700 dark:text-rose-400 font-semibold">
                              -${order.platformFeeGross.toLocaleString("es-CL")}
                            </div>
                            <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                              {t("credit_short")} ${order.platformFeeVat.toLocaleString("es-CL")}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        {isPos ? (
                          <span className="text-xs text-[var(--tt-text-muted)]">$0</span>
                        ) : (
                          <>
                            <div className="text-xs text-sky-700 dark:text-sky-400 font-semibold">
                              -${order.mpFeeGross.toLocaleString("es-CL")}
                            </div>
                            <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                              {t("credit_short")} ${order.mpFeeVat.toLocaleString("es-CL")}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-sm text-emerald-700 dark:text-emerald-400">
                        ${order.estimatedNetReceived.toLocaleString("es-CL")}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ESCROW_DISABLED_MVP:
          Con el modelo de Mercado Pago Split (DIRECT_SPLIT), los fondos de cada venta online
          ingresan directamente a la cuenta de Mercado Pago de la tienda sin custodia (Escrow)
          ni solicitudes de retiro manual. Solo mostramos archivo de solo lectura si existieron
          liquidaciones históricas previas a la migración. */}
      {legacyWithdrawals.length > 0 && (
        <div className="bg-[var(--tt-bg-surface)] rounded-2xl border border-[var(--tt-border-medium)] shadow-md overflow-hidden">
          <div className="p-4 border-b border-[var(--tt-border-subtle)]">
            <h2 className="text-xs font-black uppercase tracking-wider text-[var(--tt-text-muted)]">
              {t("legacy_withdrawals_archive_title")}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--tt-bg-subtle)] border-b border-[var(--tt-border-subtle)] text-[var(--tt-text-muted)] text-[11px] font-black uppercase tracking-wider">
                  <th className="py-2.5 px-4">{t("col_settlement_code")}</th>
                  <th className="py-2.5 px-4">{t("col_request_date")}</th>
                  <th className="py-2.5 px-4">{t("col_status")}</th>
                  <th className="py-2.5 px-4 text-right">{t("col_amount")}</th>
                </tr>
              </thead>
              <tbody>
                {legacyWithdrawals.map((w: any) => (
                  <tr key={w.id} className="border-b border-[var(--tt-border-subtle)] text-xs">
                    <td className="py-2.5 px-4 font-mono font-bold text-[var(--tt-text-main)]">
                      {w.settlementCode || w.id.slice(0, 8)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[var(--tt-text-muted)]">
                      {new Date(w.createdAt).toLocaleDateString("es-CL")}
                    </td>
                    <td className="py-2.5 px-4 text-[var(--tt-text-muted)]">{w.status}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      ${Number(w.amount || 0).toLocaleString("es-CL")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
