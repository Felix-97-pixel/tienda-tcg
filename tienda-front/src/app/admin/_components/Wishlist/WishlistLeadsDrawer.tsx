"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { API_URL } from "@/utils/api";
import {
  IconWhatsApp,
  IconUsers,
  IconMapPin,
  IconCheck,
  IconCopy,
  IconX,
  IconSend,
  IconAlertTriangle,
  IconLoader,
  IconExternalLink,
  IconPhone,
  IconArrowLeft,
} from "@/components/ui/Icons";

export interface WishlistLead {
  userId: string;
  name: string;
  email: string;
  phone: string | null;
  city: string | null;
  isLocal: boolean;
  hasBoughtBefore: boolean;
  addedAt: string;
  daysAgo?: number;
  freshness?: "HOT" | "WARM" | "COLD";
}

export interface WishlistLeadsData {
  productId: string;
  productName: string;
  expansion: string;
  imageUrl: string | null;
  storeName: string;
  storeSubdomain: string;
  storePrice: number;
  availableStock: number;
  condition: string | { id?: string; name?: string; displayName?: string };
  leads: WishlistLead[];
}

interface WishlistLeadsDrawerProps {
  productId: string | null;
  isOpen: boolean;
  onClose: () => void;
}

export const WishlistLeadsDrawer: React.FC<WishlistLeadsDrawerProps> = ({
  productId,
  isOpen,
  onClose,
}) => {
  const t = useTranslations("admin.wishlist");

  const [mounted, setMounted] = useState(false);
  const [data, setData] = useState<WishlistLeadsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [templateType, setTemplateType] = useState<"STOCK" | "DISCOUNT" | "PICKUP">("STOCK");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [freshnessFilter, setFreshnessFilter] = useState<"ALL" | "HOT" | "WARM">("ALL");

  // Montaje en cliente para Portal
  useEffect(() => {
    setMounted(true);
  }, []);

  // Bloqueo de scroll en body mientras el drawer esté abierto
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  // Estado del Asistente de Difusión en Cola
  const [isQueueActive, setIsQueueActive] = useState(false);
  const [queueIndex, setQueueIndex] = useState(0);

  const fetchLeads = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/wishlist/products/${productId}/leads`, {
        credentials: "include",
      });
      if (res.ok) {
        setData(await res.json());
      }
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    if (isOpen && productId) {
      fetchLeads();
      setIsQueueActive(false);
      setQueueIndex(0);
      setFreshnessFilter("ALL");
    }
  }, [isOpen, productId, fetchLeads]);

  // Conteos por frescura
  const hotCount = useMemo(() => {
    return data?.leads.filter((l) => l.freshness === "HOT" || (l.daysAgo !== undefined && l.daysAgo <= 30)).length || 0;
  }, [data?.leads]);

  const warmCount = useMemo(() => {
    return data?.leads.filter((l) => l.freshness === "WARM" || (l.daysAgo !== undefined && l.daysAgo > 30 && l.daysAgo <= 90)).length || 0;
  }, [data?.leads]);

  // Leads filtrados según temporalidad
  const filteredLeads = useMemo(() => {
    if (!data?.leads) return [];
    if (freshnessFilter === "HOT") {
      return data.leads.filter((l) => l.freshness === "HOT" || (l.daysAgo !== undefined && l.daysAgo <= 30));
    }
    if (freshnessFilter === "WARM") {
      return data.leads.filter((l) => l.freshness === "WARM" || (l.daysAgo !== undefined && l.daysAgo > 30 && l.daysAgo <= 90));
    }
    return data.leads;
  }, [data?.leads, freshnessFilter]);

  // Leads filtrados que cuentan con teléfono válido para WhatsApp
  const phoneLeads = useMemo(() => {
    return filteredLeads.filter((l) => !!l.phone);
  }, [filteredLeads]);

  // Obtención segura del nombre de condición para evitar colisiones con objetos Prisma
  const conditionLabel = useMemo(() => {
    if (!data?.condition) return "Near Mint";
    if (typeof data.condition === "object") {
      return data.condition.displayName || data.condition.name || "Near Mint";
    }
    return String(data.condition);
  }, [data?.condition]);

  // Generador de Mensaje de WhatsApp Dinámico
  const generateMessage = useCallback(
    (leadName: string, leadCity?: string | null) => {
      if (!data) return "";
      const storeName = data.storeName;
      const card = data.productName;
      const expansion = data.expansion ? ` (${data.expansion})` : "";
      const priceFmt = data.storePrice > 0 ? `$${data.storePrice.toLocaleString("es-CL")} CLP` : "precio de catálogo";
      const siteUrl = typeof window !== "undefined" ? window.location.origin : "https://taptrade.cl";
      const productLink = data.storeSubdomain
        ? `${siteUrl}/store/${data.storeSubdomain}`
        : `${siteUrl}/shop`;

      if (templateType === "DISCOUNT") {
        return `¡Hola ${leadName}! Te saludamos desde ${storeName} en TapTrade. Vimos que tienes en tu Lista de Deseos la carta "${card}${expansion}". Tenemos una oferta especial disponible para ti a ${priceFmt}. Puedes revisarla directamente aquí: ${productLink} ¡Saludos!`;
      }

      if (templateType === "PICKUP" && leadCity) {
        return `¡Hola ${leadName}! Te escribimos de ${storeName} en TapTrade. Vimos que eres de ${leadCity} y tienes en tu Wishlist la carta "${card}${expansion}". Te avisamos que la tenemos disponible en stock en estado ${conditionLabel} lista para retiro presencial hoy mismo en nuestro local. ¿Te gustaría coordinar el retiro?`;
      }

      // Default: STOCK
      return `¡Hola ${leadName}! Te saludamos desde la tienda ${storeName} en TapTrade. Vemos que guardaste en tu Lista de Deseos la carta "${card}${expansion}". Te avisamos que la tenemos en stock disponible (${conditionLabel}) a ${priceFmt}. Puedes comprarla con envío o retiro aquí: ${productLink} ¡Esperamos que te sirva!`;
    },
    [data, templateType, conditionLabel]
  );

  const handleCopyMessage = (lead: WishlistLead) => {
    const text = generateMessage(lead.name, lead.city);
    navigator.clipboard.writeText(text);
    setCopiedId(lead.userId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleOpenSingleWhatsapp = (lead: WishlistLead) => {
    if (!lead.phone) return;
    const text = generateMessage(lead.name, lead.city);
    const url = `https://wa.me/${lead.phone}?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleStartQueue = () => {
    setQueueIndex(0);
    setIsQueueActive(true);
  };

  const handleQueueNext = () => {
    const currentLead = phoneLeads[queueIndex];
    if (currentLead && currentLead.phone) {
      const text = generateMessage(currentLead.name, currentLead.city);
      const url = `https://wa.me/${currentLead.phone}?text=${encodeURIComponent(text)}`;
      window.open(url, "_blank", "noopener,noreferrer");
    }

    if (queueIndex + 1 < phoneLeads.length) {
      setQueueIndex((prev) => prev + 1);
    } else {
      setQueueIndex(phoneLeads.length);
    }
  };

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[999999] overflow-hidden">
      {/* Telón de fondo oscuro */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
      />

      {/* Panel lateral del Drawer: anclado directamente desde top-0 hasta bottom-0 */}
      <aside
        onClick={(e) => e.stopPropagation()}
        className="fixed top-0 right-0 bottom-0 w-full max-w-2xl h-screen max-h-screen bg-[var(--tt-bg-surface)] border-l border-[var(--tt-border-medium)] shadow-2xl flex flex-col text-left z-10 overflow-hidden"
      >
        {/* Cabecera del Drawer con Botón para Volver */}
        <div className="p-4 sm:p-5 border-b border-[var(--tt-border-medium)] flex items-center justify-between gap-3 bg-[var(--tt-bg-subtle)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--tt-border-medium)] bg-[var(--tt-bg-surface)] hover:bg-[var(--tt-bg-canvas)] text-[var(--tt-text-main)] hover:text-red text-xs font-black transition-all shadow-sm cursor-pointer group shrink-0"
              title={t("btn_back_to_wishlist")}
            >
              <IconArrowLeft className="w-4 h-4 text-[var(--tt-text-muted)] group-hover:text-red group-hover:-translate-x-0.5 transition-all" />
              <span>{t("btn_back_to_wishlist")}</span>
            </button>

            <div className="h-5 w-px bg-[var(--tt-border-medium)] hidden sm:block shrink-0" />

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="p-1 rounded-lg bg-emerald-500/10 text-emerald-500 shrink-0">
                  <IconWhatsApp className="w-4 h-4" />
                </span>
                <h2 className="text-base font-black text-[var(--tt-text-main)] tracking-tight truncate">
                  {t("drawer_title")}
                </h2>
              </div>
              <p className="text-[11px] text-[var(--tt-text-muted)] truncate hidden sm:block">
                {t("drawer_subtitle")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] hover:bg-[var(--tt-bg-canvas)] border border-transparent hover:border-[var(--tt-border-medium)] transition-colors cursor-pointer shrink-0"
            title="Cerrar"
          >
            <IconX className="w-5 h-5" />
          </button>
        </div>

        {/* Contenido con Scroll */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-24 space-y-3">
              <div className="w-8 h-8 rounded-full border-2 border-red border-t-transparent animate-spin" />
              <p className="text-xs text-[var(--tt-text-muted)]">{t("loading_leads")}</p>
            </div>
          ) : !data ? (
            <div className="py-20 text-center text-xs text-[var(--tt-text-muted)]">
              {t("no_leads_found")}
            </div>
          ) : (
            <>
              {/* Resumen del Producto */}
              <div className="p-4 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-16 rounded-xl bg-[var(--tt-bg-canvas)] overflow-hidden border border-[var(--tt-border-medium)] shrink-0 flex items-center justify-center">
                    {data.imageUrl ? (
                      <img src={data.imageUrl} alt={data.productName} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-[var(--tt-text-muted)] font-bold">
                        TCG
                      </div>
                    )}
                  </div>
                  <div className="space-y-1 min-w-0">
                    <h3 className="font-black text-sm text-[var(--tt-text-main)] truncate">
                      {data.productName}
                    </h3>
                    <p className="text-xs text-[var(--tt-text-muted)] flex items-center gap-1.5 flex-wrap">
                      <span>{data.expansion || "Single"}</span>
                      <span>·</span>
                      <span>Estado: <strong className="text-[var(--tt-text-main)]">{conditionLabel}</strong></span>
                    </p>
                    <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                      {data.availableStock > 0 ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                          En Stock ({data.availableStock})
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red/15 text-red border border-red/30">
                          Agotado
                        </span>
                      )}
                      {data.storePrice > 0 && (
                        <span className="font-mono text-xs font-bold text-[var(--tt-text-main)]">
                          ${data.storePrice.toLocaleString("es-CL")} CLP
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="sm:text-right shrink-0">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red/10 text-red border border-red/20 font-black text-xs">
                    <IconUsers className="w-3.5 h-3.5" />
                    <span>
                      {data.leads.length === 1
                        ? t("leads_count_single")
                        : t("leads_count_plural", { count: data.leads.length })}
                    </span>
                  </span>
                </div>
              </div>

              {/* Selector de Plantilla WhatsApp */}
              <div className="space-y-2.5 p-4 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-xs">
                <label className="font-bold text-[var(--tt-text-main)] block">
                  {t("template_selector_label")}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setTemplateType("STOCK")}
                    className={`px-3 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer text-center flex items-center justify-center border ${
                      templateType === "STOCK"
                        ? "bg-emerald-500/15 border-emerald-500 text-emerald-600 dark:text-emerald-400 shadow-sm"
                        : "bg-[var(--tt-bg-surface)] border-[var(--tt-border-medium)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                    }`}
                  >
                    <span>{t("template_stock")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTemplateType("DISCOUNT")}
                    className={`px-3 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer text-center flex items-center justify-center border ${
                      templateType === "DISCOUNT"
                        ? "bg-purple-500/15 border-purple-500 text-purple-600 dark:text-purple-400 shadow-sm"
                        : "bg-[var(--tt-bg-surface)] border-[var(--tt-border-medium)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                    }`}
                  >
                    <span>{t("template_discount")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTemplateType("PICKUP")}
                    className={`px-3 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer text-center flex items-center justify-center border ${
                      templateType === "PICKUP"
                        ? "bg-blue-500/15 border-blue-500 text-blue-600 dark:text-blue-400 shadow-sm"
                        : "bg-[var(--tt-bg-surface)] border-[var(--tt-border-medium)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                    }`}
                  >
                    <span>{t("template_pickup")}</span>
                  </button>
                </div>
              </div>

              {/* Botón de Difusión Asistida en Cola */}
              {phoneLeads.length > 0 && (
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border border-emerald-500/30">
                  <div className="space-y-0.5">
                    <p className="font-bold text-xs text-[var(--tt-text-main)] flex items-center gap-1.5">
                      <IconSend className="w-4 h-4 text-emerald-500" />
                      <span>Campaña Rápida de WhatsApp</span>
                    </p>
                    <p className="text-[11px] text-[var(--tt-text-muted)]">
                      Abre secuencialmente el chat de cada cliente con 1 clic por mensaje.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleStartQueue}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs transition-all shadow-md shadow-emerald-950/40 flex items-center gap-2 cursor-pointer shrink-0"
                  >
                    <IconWhatsApp className="w-4 h-4" />
                    <span>{t("btn_whatsapp_queue", { count: phoneLeads.length })}</span>
                  </button>
                </div>
              )}

              {/* Listado de Coleccionistas con Filtro de Relevancia Temporal */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--tt-border-medium)] pb-2.5">
                  <h4 className="text-xs font-bold text-[var(--tt-text-muted)] uppercase tracking-wider">
                    Listado de Clientes ({filteredLeads.length})
                  </h4>

                  {/* Selector de Frescura / Antigüedad del Lead */}
                  <div className="inline-flex p-1 rounded-xl bg-[var(--tt-bg-canvas)] border border-[var(--tt-border-medium)] text-[11px] font-bold self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setFreshnessFilter("ALL")}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        freshnessFilter === "ALL"
                          ? "bg-red text-white shadow-sm"
                          : "text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                      }`}
                    >
                      Todos ({data.leads.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFreshnessFilter("HOT")}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                        freshnessFilter === "HOT"
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                      }`}
                    >
                      <span>Activos &lt; 30d</span>
                      <span className="font-mono text-[10px]">({hotCount})</span>
                    </button>
                    {warmCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setFreshnessFilter("WARM")}
                        className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                          freshnessFilter === "WARM"
                            ? "bg-blue-600 text-white shadow-sm"
                            : "text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                        }`}
                      >
                        <span>1 a 3 meses</span>
                        <span className="font-mono text-[10px]">({warmCount})</span>
                      </button>
                    )}
                  </div>
                </div>

                {filteredLeads.length === 0 ? (
                  <p className="text-xs text-[var(--tt-text-muted)] italic py-4">
                    {t("no_leads_found")}
                  </p>
                ) : (
                  filteredLeads.map((lead) => {
                    const messagePreview = generateMessage(lead.name, lead.city);

                    return (
                      <div
                        key={lead.userId}
                        className="p-4 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] hover:border-emerald-500/40 transition-all space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--tt-border-medium)] pb-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-black text-sm text-[var(--tt-text-main)]">
                                {lead.name}
                              </span>
                              {lead.freshness === "HOT" && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                  <span>{lead.daysAgo === 0 ? "Guardada hoy" : `Activo (hace ${lead.daysAgo}d)`}</span>
                                </span>
                              )}
                              {lead.freshness === "WARM" && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-500 border border-blue-500/30">
                                  <span>{lead.daysAgo}d atrás</span>
                                </span>
                              )}
                              {lead.freshness === "COLD" && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--tt-bg-surface)] text-[var(--tt-text-muted)] border border-[var(--tt-border-medium)]">
                                  <span>Histórico (+90d)</span>
                                </span>
                              )}
                              {lead.isLocal && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-500 border border-blue-500/30">
                                  <IconMapPin className="w-3 h-3" />
                                  <span>{t("badge_local_buyer")}</span>
                                </span>
                              )}
                              {lead.hasBoughtBefore && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-400 border border-purple-500/30">
                                  <IconCheck className="w-3 h-3" />
                                  <span>{t("badge_repeat_customer")}</span>
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[var(--tt-text-muted)]">
                              {lead.city ? `${lead.city} · ` : ""}Guardada el{" "}
                              {new Date(lead.addedAt).toLocaleDateString("es-CL")}
                            </p>
                          </div>

                          {/* Acciones de Contacto */}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(lead)}
                              className="px-3 py-1.5 rounded-xl border border-[var(--tt-border-medium)] bg-[var(--tt-bg-surface)] hover:bg-[var(--tt-bg-canvas)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                              title={t("btn_copy_text")}
                            >
                              {copiedId === lead.userId ? (
                                <>
                                  <IconCheck className="w-3.5 h-3.5 text-emerald-500" />
                                  <span className="text-emerald-500 font-bold">{t("copied")}</span>
                                </>
                              ) : (
                                <>
                                  <IconCopy className="w-3.5 h-3.5" />
                                  <span>{t("btn_copy_text")}</span>
                                </>
                              )}
                            </button>

                            {lead.phone ? (
                              <button
                                type="button"
                                onClick={() => handleOpenSingleWhatsapp(lead)}
                                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition-all shadow-md shadow-emerald-950/30 flex items-center gap-1.5 cursor-pointer"
                              >
                                <IconWhatsApp className="w-3.5 h-3.5" />
                                <span>{t("btn_whatsapp_single")}</span>
                              </button>
                            ) : (
                              <span className="text-[10px] font-semibold text-amber-500 bg-amber-500/10 px-2.5 py-1.5 rounded-xl border border-amber-500/20">
                                {t("no_phone_warning")}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Vista previa del mensaje */}
                        <div className="p-3.5 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-xs text-[var(--tt-text-main)] leading-relaxed italic select-all">
                          &ldquo;{messagePreview}&rdquo;
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>

        {/* Modal Flotante: Asistente de Difusión en Cola */}
        {isQueueActive && (
          <div className="absolute inset-0 z-20 bg-black/85 backdrop-blur-md p-6 flex flex-col items-center justify-center text-center space-y-5 animate-fadeIn">
            {queueIndex < phoneLeads.length ? (
              <div className="w-full max-w-md bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-2xl p-6 shadow-2xl space-y-5 text-left">
                <div className="flex items-center justify-between border-b border-[var(--tt-border-medium)] pb-3">
                  <div className="flex items-center gap-2">
                    <IconSend className="w-4 h-4 text-emerald-500" />
                    <h3 className="font-black text-sm text-[var(--tt-text-main)]">
                      {t("queue_modal_title")}
                    </h3>
                  </div>
                  <span className="text-[10px] font-mono text-[var(--tt-text-muted)] px-2 py-0.5 rounded bg-[var(--tt-bg-subtle)]">
                    {t("queue_progress", {
                      current: queueIndex + 1,
                      total: phoneLeads.length,
                    })}
                  </span>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-[var(--tt-text-muted)]">
                    Destinatario Actual:
                  </span>
                  <p className="font-bold text-base text-[var(--tt-text-main)]">
                    {phoneLeads[queueIndex].name}
                  </p>
                  <p className="text-xs text-emerald-500 font-mono">
                    +{phoneLeads[queueIndex].phone}
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-[var(--tt-text-muted)]">
                    Mensaje que se enviará:
                  </span>
                  <div className="p-3 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-xs text-[var(--tt-text-muted)] leading-relaxed italic max-h-32 overflow-y-auto">
                    &quot;{generateMessage(phoneLeads[queueIndex].name, phoneLeads[queueIndex].city)}&quot;
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsQueueActive(false)}
                    className="px-4 py-2 rounded-xl border border-[var(--tt-border-medium)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] text-xs font-semibold cursor-pointer"
                  >
                    Detener
                  </button>
                  <button
                    type="button"
                    onClick={handleQueueNext}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition-all shadow-md shadow-emerald-950/40 flex items-center gap-2 cursor-pointer"
                  >
                    <IconWhatsApp className="w-4 h-4" />
                    <span>{t("btn_open_chat_next")}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="w-full max-w-md bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-2xl p-8 shadow-2xl space-y-4 text-center">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
                  <IconCheck className="w-6 h-6" />
                </div>
                <h3 className="font-black text-lg text-[var(--tt-text-main)]">
                  {t("queue_completed")}
                </h3>
                <p className="text-xs text-[var(--tt-text-muted)] leading-relaxed">
                  {t("queue_completed_desc")}
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setIsQueueActive(false)}
                    className="px-6 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] hover:bg-[var(--tt-bg-canvas)] border border-[var(--tt-border-medium)] text-[var(--tt-text-main)] font-black text-xs cursor-pointer transition-all"
                  >
                    Cerrar Asistente
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>,
    document.body
  );
};
