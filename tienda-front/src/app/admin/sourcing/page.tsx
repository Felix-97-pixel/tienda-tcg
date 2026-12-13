"use client";

import React, { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { adminFetch } from "@/utils/api";
import {
  IconBookOpen,
  IconSearch,
  IconWhatsApp,
  IconCard,
  IconCoins,
  IconUsers,
  IconMapPin,
  IconCheck,
  IconAlertTriangle,
  IconLoader,
  IconSparkles,
} from "@/components/ui/Icons";

type SourcingItem = {
  id: string;
  productId: string;
  quantity: number;
  condition: string;
  language: string;
  isFoil: boolean;
  priceTarget: number | null;
  marketPrice: number;
  marketPriceUsd?: number;
  exchangeRateClp?: number;
  inventoryPriceClp?: number;
  cashOfferClp?: number;
  creditOfferClp?: number;
  buyPercentage?: number;
  creditPercentage?: number;
  usesStoreRate?: boolean;
  acceptsCredit: boolean;
  acceptsCash: boolean;
  notes: string | null;
  product: {
    id: string;
    name: string;
    imageUrl: string | null;
    category: string;
    game: string;
    gameId: string;
    expansion: string;
    rarity: string;
    collectorNum: string;
  };
  seller: {
    id: string;
    name: string;
    phone: string | null;
    cleanPhone: string | null;
    city: string;
    regionCode: string;
    isSameCity: boolean;
    isSameRegion: boolean;
  };
  whatsappUrl: string | null;
};

type SourcingResponse = {
  items: SourcingItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  storeContext: {
    name: string | null;
    city: string | null;
    regionCode: string | null;
  };
};

export default function AdminSourcingPage() {
  const t = useTranslations("admin.sourcing");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<SourcingResponse | null>(null);
  const [search, setSearch] = useState("");
  const [onlyNearMe, setOnlyNearMe] = useState(false);
  const [page, setPage] = useState(1);

  const fetchSourcingData = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (onlyNearMe) params.set("onlyNearMe", "true");
      params.set("page", page.toString());
      params.set("limit", "25");

      const res = await adminFetch(`/binder/community?${params.toString()}`);

      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error("Error cargando radar de adquisición:", err);
    } finally {
      setLoading(false);
    }
  }, [search, onlyNearMe, page]);

  useEffect(() => {
    fetchSourcingData();
  }, [fetchSourcingData]);

  const items = data?.items || [];
  const totalListings = data?.total || 0;
  const totalCopies = items.reduce((acc, it) => acc + (it.quantity || 1), 0);
  const uniqueSellers = new Set(items.map((it) => it.seller.id)).size;
  const storeRegion = data?.storeContext?.regionCode || "";

  return (
    <div className="space-y-6 pb-24 text-[var(--tt-text-main)]">
      {/* Header */}
      <div className="flex flex-col gap-2 pb-4 border-b border-[var(--tt-border-medium)]">
        <div className="flex items-center gap-2 mb-1">
          <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
          <span className="text-[10px] font-black uppercase tracking-widest text-emerald-500">
            Sourcing & Buylist P2P
          </span>
        </div>
        <h1 className="text-2xl font-black text-[var(--tt-text-main)] tracking-tight">
          {t("title")}
        </h1>
        <p className="text-[var(--tt-text-muted)] text-xs max-w-2xl">
          {t("subtitle")}
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-2xl p-6 shadow-xl relative overflow-hidden group">
          <div className="absolute -right-6 -top-6 w-32 h-32 bg-emerald-500/5 rounded-full blur-2xl group-hover:bg-emerald-500/10 transition-all duration-500" />
          <p className="text-xs font-bold text-[var(--tt-text-muted)] uppercase tracking-wider mb-2">
            {t("total_listings")}
          </p>
          <div className="flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-[var(--tt-text-main)]">
              {totalListings}
            </h3>
          </div>
        </div>

        <div className="bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-2xl p-6 shadow-xl relative overflow-hidden group">
          <div className="absolute -right-6 -top-6 w-32 h-32 bg-blue-500/5 rounded-full blur-2xl group-hover:bg-blue-500/10 transition-all duration-500" />
          <p className="text-xs font-bold text-[var(--tt-text-muted)] uppercase tracking-wider mb-2">
            {t("total_copies")}
          </p>
          <div className="flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-[var(--tt-text-main)]">
              {totalCopies}
            </h3>
          </div>
        </div>

        <div className="bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-2xl p-6 shadow-xl relative overflow-hidden group">
          <div className="absolute -right-6 -top-6 w-32 h-32 bg-purple-500/5 rounded-full blur-2xl group-hover:bg-purple-500/10 transition-all duration-500" />
          <p className="text-xs font-bold text-[var(--tt-text-muted)] uppercase tracking-wider mb-2">
            {t("sellers_count")}
          </p>
          <div className="flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-[var(--tt-text-main)]">
              {uniqueSellers}
            </h3>
          </div>
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)]">
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("search_placeholder")}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] placeholder:text-[var(--tt-text-muted)] focus:outline-none focus:border-red-500"
          />
          <IconSearch className="w-4 h-4 absolute left-3.5 top-3 text-[var(--tt-text-muted)]" />
        </div>

        {storeRegion && (
          <button
            data-tour="sourcing-region-filter"
            type="button"
            onClick={() => setOnlyNearMe((v) => !v)}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors flex items-center gap-2 ${
              onlyNearMe
                ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/40"
                : "bg-[var(--tt-bg-subtle)] text-[var(--tt-text-muted)] border-[var(--tt-border-medium)] hover:text-[var(--tt-text-main)]"
            }`}
          >
            <IconMapPin className="w-3.5 h-3.5" />
            <span>
              {onlyNearMe
                ? t("filter_same_region", { region: storeRegion })
                : t("filter_all_regions")}
            </span>
          </button>
        )}
      </div>

      {/* Tabla de Cartas en Venta */}
      {loading ? (
        <div className="flex flex-col items-center justify-center p-16">
          <IconLoader className="w-8 h-8 text-emerald-500 animate-spin mb-3" />
          <span className="text-xs text-[var(--tt-text-muted)]">
            Escaneando carpetas de venta de jugadores...
          </span>
        </div>
      ) : items.length === 0 ? (
        <div className="p-16 text-center rounded-2xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)]">
          <div className="inline-flex p-4 rounded-2xl bg-[var(--tt-bg-subtle)] text-[var(--tt-text-muted)] mb-3">
            <IconBookOpen className="w-8 h-8" />
          </div>
          <p className="text-sm font-semibold text-[var(--tt-text-muted)]">
            {t("no_cards_found")}
          </p>
        </div>
      ) : (
        <div data-tour="sourcing-cards-grid" className="rounded-2xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--tt-bg-subtle)] text-xs font-semibold text-[var(--tt-text-muted)] uppercase tracking-wider border-b border-[var(--tt-border-medium)]">
                <tr>
                  <th className="py-4 px-4">{t("col_card")}</th>
                  <th className="py-4 px-4">{t("col_game")}</th>
                  <th className="py-4 px-4 text-center">{t("col_quantity")}</th>
                  <th className="py-4 px-4">{t("col_condition")}</th>
                  <th className="py-4 px-4">{t("col_market_usd")}</th>
                  <th className="py-4 px-4">{t("col_store_valuation")}</th>
                  <th className="py-4 px-4">{t("col_target_price")}</th>
                  <th className="py-4 px-4">{t("col_seller")}</th>
                  <th className="py-4 px-4 text-right">{t("col_action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--tt-border-medium)]">
                {items.map((item) => {
                  const isPlayset = item.quantity === 4;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-[var(--tt-bg-subtle)]/40 transition-colors"
                    >
                      {/* Carta y Expansión */}
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-3">
                          <div className="relative w-11 h-16 rounded overflow-hidden bg-[var(--tt-bg-subtle)] flex-shrink-0 border border-[var(--tt-border-medium)]">
                            {item.product.imageUrl ? (
                              <Image
                                src={item.product.imageUrl}
                                alt={item.product.name}
                                fill
                                sizes="44px"
                                className="object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[var(--tt-text-muted)]">
                                <IconCard className="w-5 h-5" />
                              </div>
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-[var(--tt-text-main)] flex items-center gap-2">
                              <span>{item.product.name}</span>
                              {item.isFoil && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/30 font-medium">
                                  Foil
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-[var(--tt-text-muted)] block">
                              {item.product.expansion || item.product.category}
                              {item.product.collectorNum ? ` #${item.product.collectorNum}` : ""}
                            </span>
                            {item.notes && (
                              <span className="text-[11px] text-amber-400 italic block mt-1">
                                &quot;{item.notes}&quot;
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Juego */}
                      <td className="py-4 px-4 text-[var(--tt-text-muted)] text-xs">
                        <span className="px-2 py-1 rounded bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] font-medium">
                          {item.product.game}
                        </span>
                      </td>

                      {/* Copias Disponibles con Badge Destacado */}
                      <td className="py-4 px-4 text-center">
                        <div className="inline-flex flex-col items-center gap-1">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-black tracking-wide ${
                              isPlayset
                                ? "bg-blue-500/20 text-blue-400 border border-blue-500/40"
                                : item.quantity > 1
                                ? "bg-purple-500/20 text-purple-400 border border-purple-500/40"
                                : "bg-[var(--tt-bg-subtle)] text-[var(--tt-text-main)] border border-[var(--tt-border-medium)]"
                            }`}
                          >
                            {item.quantity}x copias
                          </span>
                          {isPlayset && (
                            <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider">
                              Playset
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Condición e Idioma */}
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            {item.condition}
                          </span>
                          <span className="text-xs uppercase text-[var(--tt-text-muted)]">
                            [{item.language}]
                          </span>
                        </div>
                      </td>

                      {/* Referencia Mercado USD */}
                      <td className="py-4 px-4">
                        {(item.marketPriceUsd ?? item.marketPrice) > 0 ? (
                          <div>
                            <span className="font-mono font-bold text-[var(--tt-text-main)]">
                              ${(item.marketPriceUsd ?? item.marketPrice).toFixed(2)} USD
                            </span>
                            {item.exchangeRateClp && (
                              <span className="text-[10px] text-[var(--tt-text-muted)] block mt-0.5">
                                {t("rate_prefix", { rate: item.exchangeRateClp.toLocaleString("es-CL") })}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--tt-text-muted)]">—</span>
                        )}
                      </td>

                      {/* Valoración Tienda CLP (Inventario / Efectivo / Crédito) */}
                      <td className="py-4 px-4">
                        {(item.inventoryPriceClp ?? 0) > 0 ? (
                          <div className="space-y-0.5 text-[11px]">
                            <div className="font-bold text-[var(--tt-text-main)]">
                              {t("inv_label")}: ${(item.inventoryPriceClp ?? 0).toLocaleString("es-CL")} CLP
                            </div>
                            <div className="text-emerald-400 font-medium">
                              {t("cash_offer_label", { pct: item.buyPercentage ?? 50 })}: ${(item.cashOfferClp ?? 0).toLocaleString("es-CL")}
                            </div>
                            <div className="text-sky-400 font-medium">
                              {t("credit_offer_label", { pct: item.creditPercentage ?? 70 })}: ${(item.creditOfferClp ?? 0).toLocaleString("es-CL")}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--tt-text-muted)]">—</span>
                        )}
                      </td>

                      {/* Precio Sugerido por Jugador */}
                      <td className="py-4 px-4">
                        {item.priceTarget ? (
                          <div>
                            <span className="font-bold text-[var(--tt-text-main)]">
                              ${item.priceTarget.toLocaleString("es-CL")} CLP
                            </span>
                            <span className="text-[10px] text-[var(--tt-text-muted)] block">
                              c/u (${(item.priceTarget * item.quantity).toLocaleString("es-CL")} lote)
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--tt-text-muted)] italic">
                            {t("open_to_offers")}
                          </span>
                        )}
                      </td>

                      {/* Vendedor y Ubicación */}
                      <td className="py-4 px-4">
                        <div>
                          <span className="font-semibold text-xs text-[var(--tt-text-main)] block">
                            {item.seller.name}
                          </span>
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className="text-[11px] text-[var(--tt-text-muted)]">
                              {item.seller.city} {item.seller.regionCode ? `(${item.seller.regionCode})` : ""}
                            </span>
                            {item.seller.isSameCity && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold">
                                {t("same_city_badge")}
                              </span>
                            )}
                            {item.seller.isSameRegion && !item.seller.isSameCity && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-500/15 text-blue-400 border border-blue-500/30 font-bold">
                                {t("same_region_badge")}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Botón WhatsApp */}
                      <td className="py-4 px-4 text-right">
                        {item.whatsappUrl ? (
                          <a
                            href={item.whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30 transition-colors font-bold text-xs shadow-sm"
                          >
                            <IconWhatsApp className="w-3.5 h-3.5 text-emerald-400" />
                            <span>WhatsApp</span>
                          </a>
                        ) : (
                          <span className="text-xs text-[var(--tt-text-muted)] inline-flex items-center gap-1">
                            <IconAlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                            <span>{t("no_phone")}</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
