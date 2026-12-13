"use client";

import React, { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import { API_URL } from "@/utils/api";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import SearchableSelect from "@/components/ui/SearchableSelect";
import {
  IconBookOpen,
  IconPlus,
  IconTrash,
  IconSearch,
  IconCoins,
  IconCheck,
  IconAlertTriangle,
  IconLoader,
  IconSparkles,
  IconX,
  IconPencil,
  IconCard,
  IconMinus,
  IconArrowLeft,
} from "@/components/ui/Icons";
import { useTranslations } from "next-intl";

type BinderItem = {
  id: string;
  productId: string;
  quantity: number;
  condition: string;
  language: string;
  isFoil: boolean;
  priceTarget: number | null;
  referencePrice: number;
  referencePriceUsd?: number;
  referencePriceClp?: number;
  exchangeRateClp?: number;
  acceptsCredit: boolean;
  acceptsCash: boolean;
  notes: string | null;
  product: {
    id: string;
    name: string;
    imageUrl: string | null;
    category: string;
    game: string;
    expansion: string;
    rarity: string;
    collectorNum: string;
  };
};

type BinderResponse = {
  items: BinderItem[];
  totalSlots: number;
  maxSlots: number;
  availableSlots: number;
  totalCopies: number;
  estimatedTotalValue: number;
  estimatedTotalValueUsd?: number;
  estimatedTotalValueClp?: number;
};

export default function SellBinderTab() {
  const t = useTranslations("account");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<BinderResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Modal para agregar nueva carta
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);

  // Filtro por juego en buscador
  const [games, setGames] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [selectedGame, setSelectedGame] = useState<string>("");
  const [hoveredImage, setHoveredImage] = useState<string | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  // Formulario de nueva carta
  const [formQuantity, setFormQuantity] = useState(1);
  const [formCondition, setFormCondition] = useState("NM");
  const [formLanguage, setFormLanguage] = useState("es");
  const [formIsFoil, setFormIsFoil] = useState(false);
  const [formPriceTarget, setFormPriceTarget] = useState("");
  const [formAcceptsCash, setFormAcceptsCash] = useState(true);
  const [formAcceptsCredit, setFormAcceptsCredit] = useState(true);
  const [formNotes, setFormNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchBinder = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_URL}/binder/me`, {
        credentials: "include",
      });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      } else {
        const errJson = await res.json().catch(() => ({}));
        setError(errJson.message || "Error al cargar la carpeta de venta");
      }
    } catch (err: any) {
      setError(err?.message || "Error de red al consultar tu carpeta");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBinder();
    // Cargar juegos disponibles para el filtro
    fetch(`${API_URL}/products/meta/games`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setGames(data);
      })
      .catch((err) => console.error("Error cargando juegos:", err));
  }, [fetchBinder]);

  // Búsqueda en catálogo con debounce (inStockOnly=false para cualquier carta del catálogo maestro)
  useEffect(() => {
    if (!searchQuery.trim() || searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const params = new URLSearchParams();
        params.set("search", searchQuery.trim());
        params.set("inStockOnly", "false"); // ¡Permite buscar cualquier carta, lo tenga o no la tienda!
        params.set("limit", "16");
        if (selectedGame) {
          params.set("game", selectedGame);
        }

        const res = await fetch(`${API_URL}/products?${params.toString()}`, {
          credentials: "include",
        });
        if (res.ok) {
          const json = await res.json();
          // json puede ser { data: [...] } o array directamente
          const list = Array.isArray(json) ? json : json.data || [];
          setSearchResults(list);
        }
      } catch (err) {
        console.error("Error buscando cartas:", err);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, selectedGame]);

  const handleUpdateQuantity = async (itemId: string, newQty: number) => {
    if (newQty <= 0) {
      if (!confirm(t("binder_delete_confirm"))) return;
    }
    setUpdatingId(itemId);
    try {
      const res = await fetch(`${API_URL}/binder/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ quantity: newQty }),
      });
      if (res.ok) {
        await fetchBinder();
      }
    } catch (err) {
      console.error("Error actualizando cantidad:", err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!confirm(t("binder_delete_confirm"))) return;
    setUpdatingId(itemId);
    try {
      const res = await fetch(`${API_URL}/binder/${itemId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        await fetchBinder();
      }
    } catch (err) {
      console.error("Error eliminando carta:", err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveNewCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;

    setSubmitting(true);
    try {
      const payload: any = {
        productId: selectedProduct.id,
        quantity: Math.max(1, formQuantity),
        condition: formCondition,
        language: formLanguage,
        isFoil: formIsFoil,
        acceptsCash: formAcceptsCash,
        acceptsCredit: formAcceptsCredit,
      };

      if (formPriceTarget.trim() !== "") {
        const p = parseFloat(formPriceTarget.replace(/\./g, "").replace(",", "."));
        if (!isNaN(p) && p >= 0) {
          payload.priceTarget = p;
        }
      }
      if (formNotes.trim() !== "") {
        payload.notes = formNotes.trim();
      }

      const res = await fetch(`${API_URL}/binder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsAddModalOpen(false);
        setSelectedProduct(null);
        setSearchQuery("");
        setFormQuantity(1);
        setFormPriceTarget("");
        setFormNotes("");
        await fetchBinder();
      } else {
        const errJson = await res.json().catch(() => ({}));
        alert(errJson.message || "Error al agregar carta a la carpeta");
      }
    } catch (err: any) {
      alert(err?.message || "Error de red al guardar");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center">
        <IconLoader className="w-8 h-8 text-[var(--tt-accent-main)] animate-spin mb-4" />
        <p className="text-[var(--tt-text-muted)] text-sm">{t("loading_orders")}</p>
      </div>
    );
  }

  const totalSlots = data?.totalSlots || 0;
  const maxSlots = data?.maxSlots || 50;
  const totalCopies = data?.totalCopies || 0;
  const estimatedTotalValueClp = data?.estimatedTotalValueClp ?? data?.estimatedTotalValue ?? 0;
  const estimatedTotalValueUsd = data?.estimatedTotalValueUsd ?? 0;
  const items = data?.items || [];
  const slotPercentage = Math.min(100, Math.round((totalSlots / maxSlots) * 100));

  return (
    <div className="space-y-6">
      {/* Encabezado y Métricas */}
      <div className="p-6 rounded-2xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-subtle)] shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[var(--tt-border-subtle)]">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-red-500/10 text-red-500">
                <IconBookOpen className="w-5 h-5" />
              </span>
              <h2 className="text-xl font-bold text-[var(--tt-text-main)]">
                {t("sell_binder")}
              </h2>
            </div>
            <p className="text-sm text-[var(--tt-text-muted)] mt-1">
              {t("sell_binder_subtitle")}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedProduct(null);
              setSearchQuery("");
              setIsAddModalOpen(true);
            }}
            disabled={totalSlots >= maxSlots}
            className="w-10 h-10 rounded-xl bg-gradient-to-r from-red-dark to-red text-white flex items-center justify-center transition-all duration-200 shadow-lg shadow-red/25 border border-red/40 hover:scale-105 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            title={t("binder_add_card")}
            aria-label={t("binder_add_card")}
          >
            <IconPlus className="w-5 h-5" />
          </button>
        </div>

        {/* Tarjetas de Métricas & Barra de Slots */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          {/* Slots Ocupados */}
          <div className="p-4 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[var(--tt-text-muted)]">
                Capacidad de la Carpeta
              </span>
              <span className="text-xs font-bold text-[var(--tt-text-main)]">
                {totalSlots} / {maxSlots}
              </span>
            </div>
            <div className="w-full bg-[var(--tt-bg-canvas)] h-2.5 rounded-full overflow-hidden border border-[var(--tt-border-subtle)]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  totalSlots >= maxSlots ? "bg-amber-500" : "bg-red-500"
                }`}
                style={{ width: `${slotPercentage}%` }}
              />
            </div>
            <span className="text-[11px] text-[var(--tt-text-muted)] mt-2 block">
              {t("binder_slots_used", { used: totalSlots, max: maxSlots })}
            </span>
          </div>

          {/* Copias Totales */}
          <div className="p-4 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)] flex items-center gap-3">
            <span className="p-2.5 rounded-xl bg-blue-500/10 text-blue-500">
              <IconCard className="w-5 h-5" />
            </span>
            <div>
              <span className="text-xs font-medium text-[var(--tt-text-muted)] block">
                {t("binder_total_copies")}
              </span>
              <span className="text-xl font-bold text-[var(--tt-text-main)]">
                {totalCopies}
              </span>
            </div>
          </div>

          {/* Valor Estimado Total */}
          <div className="p-4 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)] flex items-center gap-3">
            <span className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-500">
              <IconCoins className="w-5 h-5" />
            </span>
            <div>
              <span className="text-xs font-medium text-[var(--tt-text-muted)] block">
                {t("binder_estimated_value")}
              </span>
              <span className="text-xl font-bold text-[var(--tt-text-main)] block leading-tight">
                ${estimatedTotalValueClp.toLocaleString("es-CL")} CLP
              </span>
              {estimatedTotalValueUsd > 0 && (
                <span className="text-xs font-mono text-[var(--tt-text-muted)] block mt-0.5">
                  ${estimatedTotalValueUsd.toFixed(2)} USD
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Listado de Cartas o Estado Vacío */}
      {items.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-subtle)]">
          <div className="inline-flex p-4 rounded-2xl bg-[var(--tt-bg-subtle)] text-[var(--tt-text-muted)] mb-4">
            <IconBookOpen className="w-10 h-10" />
          </div>
          <h3 className="text-base font-bold text-[var(--tt-text-main)]">
            {t("binder_empty_title")}
          </h3>
          <p className="text-sm text-[var(--tt-text-muted)] max-w-md mx-auto mt-2">
            {t("binder_empty_desc")}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-subtle)] overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--tt-bg-subtle)] text-xs font-semibold text-[var(--tt-text-muted)] uppercase tracking-wider border-b border-[var(--tt-border-subtle)]">
                <tr>
                  <th className="py-3.5 px-4">{t("binder_col_card")}</th>
                  <th className="py-3.5 px-4">{t("binder_col_game")}</th>
                  <th className="py-3.5 px-4 text-center">{t("binder_col_copies")}</th>
                  <th className="py-3.5 px-4">{t("binder_col_condition")}</th>
                  <th className="py-3.5 px-4">{t("binder_col_ref_usd")}</th>
                  <th className="py-3.5 px-4">{t("binder_col_price")}</th>
                  <th className="py-3.5 px-4">{t("binder_col_payment_opts")}</th>
                  <th className="py-3.5 px-4 text-right">{t("binder_col_actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--tt-border-subtle)]">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-[var(--tt-bg-subtle)]/50 transition-colors"
                  >
                    {/* Carta y Expansión */}
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-3">
                        <div className="relative w-10 h-14 rounded overflow-hidden bg-[var(--tt-bg-subtle)] flex-shrink-0 border border-[var(--tt-border-subtle)]">
                          {item.product.imageUrl ? (
                            <Image
                              src={item.product.imageUrl}
                              alt={item.product.name}
                              fill
                              sizes="40px"
                              className="object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[var(--tt-text-muted)]">
                              <IconCard className="w-5 h-5" />
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="font-semibold text-[var(--tt-text-main)] flex items-center gap-2">
                            <span>{item.product.name}</span>
                            {item.isFoil && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/30 font-medium">
                                {t("binder_foil")}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-[var(--tt-text-muted)] block">
                            {item.product.expansion || item.product.category}
                            {item.product.collectorNum ? ` #${item.product.collectorNum}` : ""}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Juego */}
                    <td className="py-4 px-4 text-[var(--tt-text-muted)] text-xs">
                      <span className="px-2 py-1 rounded bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)]">
                        {item.product.game}
                      </span>
                    </td>

                    {/* Copias con Selector Rápido */}
                    <td className="py-4 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5 p-1 rounded-lg bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)]">
                        <button
                          type="button"
                          onClick={() => handleUpdateQuantity(item.id, item.quantity - 1)}
                          disabled={updatingId === item.id}
                          className="w-6 h-6 rounded flex items-center justify-center text-[var(--tt-text-main)] hover:bg-[var(--tt-bg-canvas)] transition-colors disabled:opacity-50"
                          aria-label="Restar copia"
                        >
                          <IconMinus className="w-3 h-3" />
                        </button>
                        <span className="w-8 text-center font-bold text-sm text-[var(--tt-text-main)]">
                          {updatingId === item.id ? (
                            <IconLoader className="w-3.5 h-3.5 animate-spin mx-auto text-red-500" />
                          ) : (
                            `${item.quantity}x`
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateQuantity(item.id, item.quantity + 1)}
                          disabled={updatingId === item.id || item.quantity >= 50}
                          className="w-6 h-6 rounded flex items-center justify-center text-[var(--tt-text-main)] hover:bg-[var(--tt-bg-canvas)] transition-colors disabled:opacity-50"
                          aria-label="Sumar copia"
                        >
                          <IconPlus className="w-3 h-3" />
                        </button>
                      </div>
                    </td>

                    {/* Condición e Idioma */}
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                          {item.condition}
                        </span>
                        <span className="text-xs uppercase text-[var(--tt-text-muted)]">
                          [{item.language}]
                        </span>
                      </div>
                    </td>

                    {/* Referencia USD */}
                    <td className="py-4 px-4">
                      {(item.referencePriceUsd ?? item.referencePrice) > 0 ? (
                        <div>
                          <span className="font-mono font-bold text-[var(--tt-text-main)]">
                            ${(item.referencePriceUsd ?? item.referencePrice).toFixed(2)} USD
                          </span>
                          {item.exchangeRateClp && (
                            <span className="text-[10px] text-[var(--tt-text-muted)] block">
                              1 USD = ${item.exchangeRateClp.toLocaleString("es-CL")}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--tt-text-muted)]">—</span>
                      )}
                    </td>

                    {/* Precio Pretendido / Estimado CLP */}
                    <td className="py-4 px-4">
                      {item.priceTarget ? (
                        <div>
                          <span className="font-bold text-[var(--tt-text-main)]">
                            ${item.priceTarget.toLocaleString("es-CL")} CLP
                          </span>
                          <span className="text-[11px] text-[var(--tt-text-muted)] block">
                            c/u
                          </span>
                        </div>
                      ) : (item.referencePriceClp ?? 0) > 0 ? (
                        <div>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            ~${(item.referencePriceClp ?? 0).toLocaleString("es-CL")} CLP
                          </span>
                          <span className="text-[11px] text-[var(--tt-text-muted)] italic block">
                            {t("binder_price_open")}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--tt-text-muted)] italic">
                          {t("binder_price_open")}
                        </span>
                      )}
                    </td>

                    {/* Opciones de Pago */}
                    <td className="py-4 px-4">
                      <div className="flex flex-col gap-1">
                        {item.acceptsCash && (
                          <span className="text-[11px] text-emerald-500 flex items-center gap-1">
                            <IconCheck className="w-3 h-3" />
                            {t("binder_accepts_cash")}
                          </span>
                        )}
                        {item.acceptsCredit && (
                          <span className="text-[11px] text-blue-500 flex items-center gap-1">
                            <IconCheck className="w-3 h-3" />
                            {t("binder_accepts_credit")}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Acciones */}
                    <td className="py-4 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.id)}
                        disabled={updatingId === item.id}
                        className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                        title={t("delete")}
                      >
                        <IconTrash className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL PARA AGREGAR CARTA AL CATÁLOGO GLOBAL */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setSelectedProduct(null);
          setHoveredImage(null);
        }}
        title={
          selectedProduct
            ? "Configurar Carta en Carpeta de Venta"
            : "Buscar Cartas Singles en Catálogo Global"
        }
        maxWidth="xl"
      >
        {!selectedProduct ? (
          <div className="space-y-4">
            {/* Filtros: Dropdown de Juego + Input de Búsqueda por Nombre */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-1">
                <label className="mb-1.5 block text-xs font-medium text-white/70">
                  Filtrar por Juego
                </label>
                <SearchableSelect
                  options={[
                    { label: "Todos", value: "" },
                    ...games.map((g) => ({ label: g.name, value: g.id || g.slug })),
                  ]}
                  value={selectedGame}
                  onChange={setSelectedGame}
                  placeholder="Filtrar por Juego"
                />
              </div>

              <div className="md:col-span-2">
                <Input
                  label="Buscar por nombre"
                  placeholder="Buscar por nombre..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoFocus
                />
              </div>
            </div>

            <p className="text-xs text-gray-4 font-medium">
              Comienza a escribir o selecciona una categoría para buscar.
            </p>

            {/* Lista de Resultados */}
            <div
              className="min-h-[300px] border border-white/10 rounded-xl p-2 bg-[#080B12] overflow-y-auto max-h-[400px]"
              onMouseMove={(e) => setMousePos({ x: e.clientX, y: e.clientY })}
            >
              {searching ? (
                <div className="flex justify-center items-center h-full py-12">
                  <div className="w-8 h-8 border-4 border-red border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : searchResults.length > 0 ? (
                <div className="space-y-2">
                  {searchResults.map((product) => {
                    const isTcgProduct = Boolean(product.cardDetail);
                    const categoryName = product.category?.name || "Singles";

                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => setSelectedProduct(product)}
                        className="w-full flex items-center gap-4 p-3 hover:bg-[#1a1d24] transition-colors rounded-lg text-left group border border-transparent hover:border-stroke"
                      >
                        <div
                          className="w-12 h-16 rounded overflow-hidden flex-shrink-0 bg-gray-800 border border-stroke cursor-zoom-in transition-transform group-hover:scale-105"
                          onMouseEnter={() => product.imageUrl && setHoveredImage(product.imageUrl)}
                          onMouseLeave={() => setHoveredImage(null)}
                        >
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                const target = e.currentTarget;
                                if (target.src && target.src.includes("?")) {
                                  target.src = target.src.split("?")[0];
                                }
                              }}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-gray-5">
                              Sin imagen
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <h4 className="font-bold text-white text-sm group-hover:text-blue transition-colors truncate">
                            {product.name}
                          </h4>
                          <p className="text-xs text-gray-4 mt-0.5 truncate">
                            {isTcgProduct ? (
                              <>
                                {product.cardDetail?.gameRel?.name ? `${product.cardDetail.gameRel.name} • ` : ""}
                                {categoryName} • {product.cardDetail?.expansion || "-"}
                                {product.cardDetail?.collectorNum ? ` #${product.cardDetail.collectorNum}` : ""}
                                {product.cardDetail?.rarity ? ` • ${product.cardDetail.rarity}` : ""}
                              </>
                            ) : (
                              <>
                                {product.brand?.name ? `${product.brand.name} • ` : ""}
                                {categoryName}
                              </>
                            )}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-xs font-bold text-red group-hover:underline">
                            Seleccionar →
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : searchQuery || selectedGame ? (
                <div className="flex flex-col items-center justify-center h-full py-12 text-center text-gray-4">
                  <IconSearch className="w-12 h-12 stroke-current mb-3 opacity-20" />
                  <p className="text-sm">No se encontraron productos coincidentes</p>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full py-16 text-center text-gray-5">
                  <IconSearch className="w-12 h-12 stroke-current mb-2 opacity-20" />
                  <p className="text-sm">Comienza a escribir o selecciona una categoría para buscar.</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Formulario de Configuración de la Carta Seleccionada */
          <form onSubmit={handleSaveNewCard} className="space-y-5">
            {/* Resumen del Producto Seleccionado */}
            <div className="p-3 rounded-2xl bg-[#080B12] border border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-16 rounded overflow-hidden bg-gray-800 border border-white/10 flex-shrink-0">
                  {selectedProduct.imageUrl ? (
                    <img
                      src={selectedProduct.imageUrl}
                      alt={selectedProduct.name}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-5">
                      <IconCard className="w-5 h-5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-sm text-white truncate">
                    {selectedProduct.name}
                  </h4>
                  <p className="text-xs text-gray-4 truncate">
                    {selectedProduct.cardDetail?.gameRel?.name ? `${selectedProduct.cardDetail.gameRel.name} • ` : ""}
                    {selectedProduct.cardDetail?.expansion || selectedProduct.category?.name || "Singles"}
                    {selectedProduct.cardDetail?.collectorNum ? ` #${selectedProduct.cardDetail.collectorNum}` : ""}
                    {selectedProduct.cardDetail?.rarity ? ` • ${selectedProduct.cardDetail.rarity}` : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="text-xs text-red font-semibold hover:underline shrink-0 px-2 py-1"
              >
                ← Cambiar carta
              </button>
            </div>

            {/* Cantidad de Copias */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-white/70 block mb-1.5">
                  Copias Disponibles (Playset)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFormQuantity((q) => Math.max(1, q - 1))}
                    className="w-10 h-10 rounded-xl bg-[#080B12] border border-white/10 flex items-center justify-center text-white hover:bg-white/5 transition-colors"
                    aria-label="Restar copia"
                  >
                    <IconMinus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={formQuantity}
                    onChange={(e) =>
                      setFormQuantity(
                        Math.max(1, Math.min(50, parseInt(e.target.value) || 1))
                      )
                    }
                    className="w-16 h-10 text-center font-bold text-base rounded-xl bg-[#080B12] border border-white/10 text-white outline-none focus:border-red"
                  />
                  <button
                    type="button"
                    onClick={() => setFormQuantity((q) => Math.min(50, q + 1))}
                    className="w-10 h-10 rounded-xl bg-[#080B12] border border-white/10 flex items-center justify-center text-white hover:bg-white/5 transition-colors"
                    aria-label="Sumar copia"
                  >
                    <IconPlus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormQuantity(4)}
                    className="px-2.5 h-10 rounded-xl bg-blue-500/10 text-blue border border-blue/30 text-xs font-bold hover:bg-blue/20 transition-colors"
                  >
                    Playset (4x)
                  </button>
                </div>
              </div>

              {/* Condición / Estado */}
              <div>
                <label className="text-xs font-semibold text-white/70 block mb-1.5">
                  Condición / Estado
                </label>
                <select
                  value={formCondition}
                  onChange={(e) => setFormCondition(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white font-semibold outline-none focus:border-red"
                >
                  <option value="NM" className="bg-[#0E121B] text-white">Near Mint (NM)</option>
                  <option value="LP" className="bg-[#0E121B] text-white">Lightly Played (LP)</option>
                  <option value="MP" className="bg-[#0E121B] text-white">Moderately Played (MP)</option>
                  <option value="HP" className="bg-[#0E121B] text-white">Heavily Played (HP)</option>
                  <option value="DMG" className="bg-[#0E121B] text-white">Damaged (DMG)</option>
                </select>
              </div>
            </div>

            {/* Idioma y Foil */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-white/70 block mb-1.5">
                  Idioma
                </label>
                <select
                  value={formLanguage}
                  onChange={(e) => setFormLanguage(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white font-semibold outline-none focus:border-red"
                >
                  <option value="es" className="bg-[#0E121B] text-white">Español (ES)</option>
                  <option value="en" className="bg-[#0E121B] text-white">Inglés (EN)</option>
                  <option value="jp" className="bg-[#0E121B] text-white">Japonés (JP)</option>
                  <option value="pt" className="bg-[#0E121B] text-white">Portugués (PT)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-white/70 block mb-1.5">
                  Acabado Foil
                </label>
                <button
                  type="button"
                  onClick={() => setFormIsFoil((f) => !f)}
                  className={`w-full h-10 px-4 rounded-xl border flex items-center justify-between font-semibold text-sm transition-colors ${
                    formIsFoil
                      ? "bg-amber-500/15 text-amber-500 border-amber-500/40"
                      : "bg-[#080B12] text-gray-4 border-white/10 hover:border-white/20"
                  }`}
                >
                  <span>{formIsFoil ? "Foil / Holográfica" : "Regular / No Foil"}</span>
                  <IconSparkles className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Precio Esperado por unidad */}
            <div>
              <label className="text-xs font-semibold text-white/70 block mb-1.5">
                Precio Esperado por Copia (CLP - Opcional)
              </label>
              <input
                type="text"
                value={formPriceTarget}
                onChange={(e) => setFormPriceTarget(e.target.value)}
                placeholder="Ej: 5.000 (dejar en blanco si estás abierto a cotizaciones)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white placeholder:text-white/30 outline-none focus:border-red"
              />
            </div>

            {/* Formas de Pago que Acepta */}
            <div>
              <label className="text-xs font-semibold text-white/70 block mb-2">
                ¿Qué modalidad de pago aceptas de las tiendas?
              </label>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm text-white cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formAcceptsCash}
                    onChange={(e) => setFormAcceptsCash(e.target.checked)}
                    className="w-4 h-4 accent-red rounded"
                  />
                  <span>Efectivo / Transferencia</span>
                </label>
                <label className="flex items-center gap-2 text-sm text-white cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formAcceptsCredit}
                    onChange={(e) => setFormAcceptsCredit(e.target.checked)}
                    className="w-4 h-4 accent-red rounded"
                  />
                  <span>Crédito en Tienda</span>
                </label>
              </div>
            </div>

            {/* Botones de acción */}
            <div className="pt-4 border-t border-white/10 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                disabled={submitting}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold text-gray-4 hover:text-white hover:bg-white/5 border border-white/10 transition-colors"
              >
                Volver a Buscar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-red hover:bg-red/90 text-white flex items-center gap-2 shadow-lg shadow-red/20 transition-all disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <IconLoader className="w-4 h-4 animate-spin" />
                    <span>Guardando...</span>
                  </>
                ) : (
                  <>
                    <IconPlus className="w-4 h-4" />
                    <span>Guardar en Carpeta</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Floating Image Preview */}
      {hoveredImage && (
        <div
          className="fixed z-999999 pointer-events-none shadow-2xl rounded-2xl border-2 border-white/20 bg-[#0E121B] shadow-black overflow-hidden transition-all duration-200 animate-in fade-in zoom-in"
          style={{
            top:
              mousePos.y > (typeof window !== "undefined" ? window.innerHeight * 0.6 : 500)
                ? mousePos.y - 440
                : mousePos.y + 20,
            left: mousePos.x + 20,
            maxWidth: "280px",
          }}
        >
          <img
            src={hoveredImage}
            alt="Preview"
            className="w-full h-auto object-contain"
            referrerPolicy="no-referrer"
            onError={(e) => {
              const target = e.currentTarget;
              if (target.src && target.src.includes("?")) {
                target.src = target.src.split("?")[0];
              }
            }}
          />
        </div>
      )}
    </div>
  );
}
