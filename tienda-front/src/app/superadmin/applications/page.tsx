"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { adminFetch } from "@/utils/api";
import { Button } from "@/components/ui/Button";
import Loader from "@/components/ui/Loader";
import { useToast } from "@/hooks/useToast";
import {
  IconStore,
  IconSearch,
  IconRefresh,
  IconWhatsApp,
  IconMail,
  IconGlobe,
  IconMapPin,
  IconClock,
  IconCheckCircle,
  IconShieldCheck,
  IconSparkles,
  IconExternalLink,
  IconArrowRight,
  IconPhone,
} from "@/components/ui/Icons";

type ApplicationStatus = "NEW" | "IN_PROGRESS" | "CLOSED";

interface StoreApplicationItem {
  id: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  storeName: string;
  desiredSubdomain: string | null;
  businessType: string;
  hasSiiActivity: boolean;
  rut: string | null;
  city: string | null;
  address: string | null;
  socialUrl: string | null;
  gamesOfInterest: string[];
  estimatedInventory: string | null;
  message: string | null;
  status: ApplicationStatus;
  adminNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

interface ApplicationCounts {
  NEW: number;
  IN_PROGRESS: number;
  CLOSED: number;
  ALL: number;
}

function formatWhatsAppLink(phone: string, storeName: string): string {
  const digits = phone.replace(/\D/g, "");
  const full = digits.length === 9 && digits.startsWith("9") ? `56${digits}` : digits;
  const text = encodeURIComponent(
    `Hola! Te contactamos desde TapTrade respecto a tu solicitud de cuenta para la tienda "${storeName}".`,
  );
  return `https://wa.me/${full}?text=${text}`;
}

export default function SuperAdminApplicationsPage() {
  const t = useTranslations("applications_page");
  const tc = useTranslations("common");
  const router = useRouter();
  const { showToast } = useToast();

  const [statusFilter, setStatusFilter] = useState<string>("NEW");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<StoreApplicationItem[]>([]);
  const [counts, setCounts] = useState<ApplicationCounts>({
    NEW: 0,
    IN_PROGRESS: 0,
    CLOSED: 0,
    ALL: 0,
  });

  // Edición local de notas por solicitud
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchApplications = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter && statusFilter !== "ALL") params.set("status", statusFilter);
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());

      const res = await adminFetch(`/store-applications?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const list: StoreApplicationItem[] = Array.isArray(data.items) ? data.items : [];
        setItems(list);
        if (data.counts) setCounts(data.counts);
        setNotesDraft((prev) => {
          const next = { ...prev };
          for (const item of list) {
            if (next[item.id] === undefined) {
              next[item.id] = item.adminNotes || "";
            }
          }
          return next;
        });
      }
    } catch (err) {
      console.error("Error cargando solicitudes de tiendas:", err);
      showToast(t("error_load"), "error");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedSearch, showToast, t]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  const handleUpdate = async (
    id: string,
    payload: { status?: ApplicationStatus; adminNotes?: string },
  ) => {
    setSavingId(id);
    try {
      const res = await adminFetch(`/store-applications/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        showToast(t("updated_ok"), "success");
        await fetchApplications();
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.message || t("error_update"), "error");
      }
    } catch {
      showToast(t("error_update"), "error");
    } finally {
      setSavingId(null);
    }
  };

  const handleCreateStoreFromApplication = (app: StoreApplicationItem) => {
    const params = new URLSearchParams();
    params.set("fromApplication", app.id);
    params.set("storeName", app.storeName);
    params.set("ownerName", app.applicantName);
    params.set("ownerEmail", app.applicantEmail);
    if (app.desiredSubdomain) params.set("subdomain", app.desiredSubdomain);
    if (app.rut) params.set("rut", app.rut);
    router.push(`/superadmin/stores?${params.toString()}`);
  };

  const renderStatusBadge = (status: ApplicationStatus) => {
    switch (status) {
      case "NEW":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            <IconSparkles className="w-3 h-3" />
            <span>{t("status_new")}</span>
          </span>
        );
      case "IN_PROGRESS":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
            <IconClock className="w-3 h-3" />
            <span>{t("status_in_progress")}</span>
          </span>
        );
      case "CLOSED":
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            <IconCheckCircle className="w-3 h-3" />
            <span>{t("status_closed")}</span>
          </span>
        );
    }
  };

  const renderBusinessTypeLabel = (type: string) => {
    if (type === "ONLINE_STORE") return t("type_online");
    if (type === "SPECIALIZED_DEALER") return t("type_dealer");
    return t("type_physical");
  };

  const tabs: { key: string; label: string; count: number }[] = [
    { key: "NEW", label: t("tab_new"), count: counts.NEW },
    { key: "IN_PROGRESS", label: t("tab_in_progress"), count: counts.IN_PROGRESS },
    { key: "CLOSED", label: t("tab_closed"), count: counts.CLOSED },
    { key: "ALL", label: t("tab_all"), count: counts.ALL },
  ];

  return (
    <div className="space-y-6 pb-20 text-[var(--tt-text-main)]">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--tt-border-subtle)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-red" />
            <span className="text-[10px] font-black uppercase tracking-widest text-red">
              {t("badge")}
            </span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-[var(--tt-text-main)]">
            {t("title")}
          </h1>
          <p className="text-xs text-[var(--tt-text-muted)] mt-0.5">
            {t("subtitle")}
          </p>
        </div>

        <Button
          variant="secondary"
          onClick={fetchApplications}
          className="inline-flex items-center gap-2 text-xs self-start sm:self-auto"
        >
          <IconRefresh className="w-4 h-4" />
          <span>{tc("refresh")}</span>
        </Button>
      </div>

      {/* Tabs de Estados (Nuevas / Gestionando / Cerrada / Todas) + Buscador */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  active
                    ? "bg-red text-white border-red shadow-md shadow-red/20"
                    : "bg-[var(--tt-bg-surface)] text-[var(--tt-text-muted)] border-[var(--tt-border-medium)] hover:text-[var(--tt-text-main)]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-black ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-[var(--tt-bg-subtle)] text-[var(--tt-text-main)]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-80">
          <IconSearch className="w-4 h-4 text-[var(--tt-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("search_placeholder")}
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-xs text-[var(--tt-text-main)] focus:outline-none focus:border-red"
          />
        </div>
      </div>

      {/* Listado de Solicitudes */}
      {loading ? (
        <Loader text={tc("loading")} className="min-h-[30vh] bg-transparent py-12" />
      ) : items.length === 0 ? (
        <div className="bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-3xl p-12 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] flex items-center justify-center text-[var(--tt-text-muted)] mx-auto mb-2">
            <IconStore className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-[var(--tt-text-main)]">
            {t("empty_title")}
          </h3>
          <p className="text-xs text-[var(--tt-text-muted)] max-w-md mx-auto">
            {t("empty_desc")}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((app) => {
            const isSaving = savingId === app.id;
            return (
              <div
                key={app.id}
                className="bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-2xl p-5 shadow-lg space-y-4"
              >
                {/* Fila Superior: Tienda + Estado + Acciones de Contacto */}
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[var(--tt-border-subtle)] pb-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-black text-[var(--tt-text-main)]">
                        {app.storeName}
                      </h2>
                      {renderStatusBadge(app.status)}
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-[var(--tt-text-muted)]">
                        {renderBusinessTypeLabel(app.businessType)}
                      </span>
                      {app.hasSiiActivity && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                          <IconShieldCheck className="w-3 h-3" />
                          <span>{t("sii_badge")}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--tt-text-muted)]">
                      <span>
                        <strong className="text-[var(--tt-text-main)]">{app.applicantName}</strong>
                      </span>
                      <span className="font-mono">{app.applicantEmail}</span>
                      <span className="inline-flex items-center gap-1 font-mono text-[var(--tt-text-main)]">
                        <IconPhone className="w-3.5 h-3.5 text-emerald-500" />
                        {app.applicantPhone}
                      </span>
                      <span className="font-mono text-[11px]">
                        {new Date(app.createdAt).toLocaleString("es-CL")}
                      </span>
                    </div>
                  </div>

                  {/* Acciones directas de contacto */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={formatWhatsAppLink(app.applicantPhone, app.storeName)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition-colors"
                    >
                      <IconWhatsApp className="w-4 h-4" />
                      <span>WhatsApp</span>
                    </a>
                    <a
                      href={`mailto:${app.applicantEmail}?subject=${encodeURIComponent(`Solicitud TapTrade - ${app.storeName}`)}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--tt-bg-subtle)] hover:bg-[var(--tt-border-medium)] border border-[var(--tt-border-medium)] text-[var(--tt-text-main)] text-xs font-bold transition-colors"
                    >
                      <IconMail className="w-4 h-4" />
                      <span>Email</span>
                    </a>
                    {app.socialUrl && (
                      <a
                        href={
                          app.socialUrl.startsWith("http")
                            ? app.socialUrl
                            : `https://${app.socialUrl}`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-700 dark:text-sky-300 text-xs font-bold transition-colors"
                      >
                        <IconGlobe className="w-4 h-4" />
                        <span>{t("btn_social")}</span>
                        <IconExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Detalles comerciales */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)]">
                    <span className="text-[10px] font-bold uppercase text-[var(--tt-text-muted)] block">
                      {t("label_subdomain")}
                    </span>
                    <span className="font-mono font-bold text-[var(--tt-text-main)]">
                      {app.desiredSubdomain ? `${app.desiredSubdomain}.taptrade.cl` : "-"}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)]">
                    <span className="text-[10px] font-bold uppercase text-[var(--tt-text-muted)] block">
                      {t("label_rut")}
                    </span>
                    <span className="font-mono font-bold text-[var(--tt-text-main)]">
                      {app.rut || t("not_provided")}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)]">
                    <span className="text-[10px] font-bold uppercase text-[var(--tt-text-muted)] block">
                      {t("label_location")}
                    </span>
                    <span className="text-[var(--tt-text-main)] inline-flex items-center gap-1">
                      <IconMapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>
                        {[app.city, app.address].filter(Boolean).join(" · ") || t("not_provided")}
                      </span>
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)]">
                    <span className="text-[10px] font-bold uppercase text-[var(--tt-text-muted)] block">
                      {t("label_inventory")}
                    </span>
                    <span className="font-mono font-bold text-[var(--tt-text-main)]">
                      {app.estimatedInventory || "-"}
                    </span>
                  </div>
                </div>

                {app.gamesOfInterest && app.gamesOfInterest.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {app.gamesOfInterest.map((game) => (
                      <span
                        key={game}
                        className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-red/10 text-red border border-red/20"
                      >
                        {game}
                      </span>
                    ))}
                  </div>
                )}

                {app.message && (
                  <div className="p-3.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)] text-xs text-[var(--tt-text-main)] leading-relaxed">
                    <span className="text-[10px] font-black uppercase text-[var(--tt-text-muted)] block mb-1">
                      {t("label_message")}
                    </span>
                    {app.message}
                  </div>
                )}

                {/* Controles de Gestión: Notas internas + Cambio de Estado (Nuevas / Gestionando / Cerrada) + Crear Tienda */}
                <div className="pt-3 border-t border-[var(--tt-border-subtle)] flex flex-col lg:flex-row gap-3 items-stretch lg:items-end justify-between">
                  <div className="flex-1 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={notesDraft[app.id] ?? app.adminNotes ?? ""}
                      onChange={(e) =>
                        setNotesDraft((prev) => ({ ...prev, [app.id]: e.target.value }))
                      }
                      placeholder={t("notes_placeholder")}
                      className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-xs text-[var(--tt-text-main)] focus:outline-none focus:border-red"
                    />
                    <Button
                      variant="secondary"
                      disabled={isSaving}
                      onClick={() =>
                        handleUpdate(app.id, {
                          adminNotes: notesDraft[app.id] ?? app.adminNotes ?? "",
                        })
                      }
                      className="text-xs shrink-0"
                    >
                      {t("btn_save_notes")}
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {app.status !== "NEW" && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          handleUpdate(app.id, {
                            status: "NEW",
                            adminNotes: notesDraft[app.id] ?? app.adminNotes ?? "",
                          })
                        }
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 transition-colors cursor-pointer"
                      >
                        {t("action_mark_new")}
                      </button>
                    )}
                    {app.status !== "IN_PROGRESS" && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          handleUpdate(app.id, {
                            status: "IN_PROGRESS",
                            adminNotes: notesDraft[app.id] ?? app.adminNotes ?? "",
                          })
                        }
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 border border-sky-500/30 transition-colors cursor-pointer"
                      >
                        {t("action_mark_in_progress")}
                      </button>
                    )}
                    {app.status !== "CLOSED" && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          handleUpdate(app.id, {
                            status: "CLOSED",
                            adminNotes: notesDraft[app.id] ?? app.adminNotes ?? "",
                          })
                        }
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 transition-colors cursor-pointer"
                      >
                        {t("action_mark_closed")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCreateStoreFromApplication(app)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-red hover:bg-red-light text-white shadow-sm transition-colors cursor-pointer"
                    >
                      <span>{t("action_create_store")}</span>
                      <IconArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
