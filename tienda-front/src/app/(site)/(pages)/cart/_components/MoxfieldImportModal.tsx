"use client";
import React, { useState } from "react";
import { useDispatch } from "react-redux";
import { useTranslations } from "next-intl";
import { API_URL } from "@/utils/api";
import { useAppSelector } from "@/redux/store";
import { addItemToCart } from "@/redux/features/cart-slice";
import { addItemToWishlist } from "@/redux/features/wishlist-slice";
import { useToast } from "@/hooks/useToast";
import { parseMoxfieldDeckText } from "@/utils/moxfieldParser";
import {
  IconX,
  IconUpload,
  IconCart,
  IconHeart,
  IconAlertTriangle,
  IconAlertCircle,
  IconCheckCircle,
  IconArrowLeft,
  IconSearch,
  IconSparkles,
} from "@/components/ui/Icons";

interface MatchedCartItem {
  id: string;
  inventoryItemId: string;
  productId: string;
  slug?: string | null;
  title: string;
  price: number;
  discountedPrice: number;
  quantity: number;
  stock: number;
  storeId: string;
  storeName: string;
  language: string;
  condition: string;
  finish: string;
  categoryId?: string;
  gameId?: string;
  expansion?: string;
  imgs: { thumbnails: string[]; previews: string[] };
}

interface WishlistCandidate {
  productId: string;
  slug?: string | null;
  title: string;
  expansion?: string;
  categoryName?: string;
  imageUrl?: string | null;
  requestedQuantity: number;
  foundQuantity: number;
  missingQuantity: number;
}

interface MatchResponse {
  summary: {
    totalRequestedCopies: number;
    totalFoundCopies: number;
    totalMissingCopies: number;
    estimatedCartTotalCLP: number;
    distinctWishlistCards: number;
    notFoundCount: number;
  };
  matchedCartItems: MatchedCartItem[];
  wishlistCandidates: WishlistCandidate[];
  notFoundInCatalog: Array<{ name: string; quantity: number }>;
}

export interface MoxfieldImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function MoxfieldImportModal({ isOpen, onClose }: MoxfieldImportModalProps) {
  const t = useTranslations("cart");
  const dispatch = useDispatch();
  const { showToast } = useToast();
  const isAuthenticated = useAppSelector((state) => state.authReducer?.isAuthenticated);

  const [deckText, setDeckText] = useState("");
  const [includeSideboard, setIncludeSideboard] = useState(true);
  const [preferExactPrinting, setPreferExactPrinting] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [matchResult, setMatchResult] = useState<MatchResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"cart" | "wishlist" | "not_found">("cart");

  if (!isOpen) return null;

  const handleClose = () => {
    setMatchResult(null);
    setActiveTab("cart");
    onClose();
  };

  const handleSearch = async () => {
    const parsed = parseMoxfieldDeckText(deckText, { includeSideboard });
    if (parsed.entries.length === 0) {
      showToast(t("moxfield_empty_text_error"), "error");
      return;
    }

    setIsSearching(true);
    try {
      const res = await fetch(`${API_URL}/products/deck-import/match`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entries: parsed.entries.map((e) => ({
            name: e.name,
            quantity: e.quantity,
            ...(e.setCode ? { setCode: e.setCode } : {}),
            ...(e.collectorNum ? { collectorNum: e.collectorNum } : {}),
            ...(e.isFoil !== undefined ? { isFoil: e.isFoil } : {}),
          })),
          preferExactPrinting,
        }),
      });

      if (!res.ok) {
        showToast(t("moxfield_network_error"), "error");
        return;
      }

      const data: MatchResponse = await res.json();
      setMatchResult(data);
      if (data.matchedCartItems.length > 0) {
        setActiveTab("cart");
      } else if (data.wishlistCandidates.length > 0) {
        setActiveTab("wishlist");
      } else {
        setActiveTab("not_found");
      }
    } catch {
      showToast(t("moxfield_network_error"), "error");
    } finally {
      setIsSearching(false);
    }
  };

  const handleApply = async () => {
    if (!matchResult) return;
    const { matchedCartItems, wishlistCandidates } = matchResult;
    if (matchedCartItems.length === 0 && wishlistCandidates.length === 0) {
      showToast(t("moxfield_nothing_to_apply"), "warning");
      return;
    }

    setIsApplying(true);
    try {
      // 1. Agregar todas las copias más baratas encontradas al Carrito (Redux + localStorage)
      for (const item of matchedCartItems) {
        dispatch(
          addItemToCart({
            id: item.inventoryItemId,
            inventoryItemId: item.inventoryItemId,
            productId: item.productId,
            slug: item.slug || undefined,
            title: item.title,
            price: item.price,
            discountedPrice: item.discountedPrice,
            quantity: item.quantity,
            stock: item.stock,
            storeId: item.storeId,
            storeName: item.storeName,
            language: item.language,
            condition: item.condition,
            finish: item.finish,
            categoryId: item.categoryId,
            gameId: item.gameId,
            imgs: item.imgs,
          })
        );
      }

      // 2. Enviar cartas faltantes/sin stock a Wishlist (1 sola llamada batch en BD si logueado + Redux)
      if (wishlistCandidates.length > 0) {
        for (const cand of wishlistCandidates) {
          const img = cand.imageUrl || "/images/products/product-1-bg-1.png";
          dispatch(
            addItemToWishlist({
              id: cand.productId,
              productId: cand.productId,
              slug: cand.slug || undefined,
              title: cand.title,
              price: 0,
              discountedPrice: 0,
              quantity: cand.missingQuantity,
              stock: 0,
              status: "Out of Stock",
              cardSet: cand.expansion,
              categoryName: cand.categoryName,
              imgs: { thumbnails: [img], previews: [img] },
            })
          );
        }

        if (isAuthenticated) {
          await fetch(`${API_URL}/wishlist/bulk`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              productIds: wishlistCandidates.map((c) => c.productId),
            }),
          }).catch(() => {});
        }
      }

      const addedCopies = matchedCartItems.reduce((sum, i) => sum + i.quantity, 0);
      showToast(
        t("moxfield_success_toast", {
          cartCount: addedCopies,
          wishCount: wishlistCandidates.length,
        }),
        "success"
      );
      setDeckText("");
      handleClose();
    } finally {
      setIsApplying(false);
    }
  };

  const applyButtonLabel = (() => {
    if (!matchResult) return "";
    const cartCount = matchResult.summary.totalFoundCopies;
    const wishCount = matchResult.wishlistCandidates.length;
    if (cartCount > 0 && wishCount > 0) {
      return t("moxfield_apply_btn", { cartCount, wishCount });
    }
    if (cartCount > 0) {
      return t("moxfield_apply_cart_only", { cartCount });
    }
    return t("moxfield_apply_wish_only", { wishCount });
  })();

  return (
    <div
      className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm modal-content"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] shadow-2xl overflow-hidden modal-content">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--tt-border-medium)] bg-[var(--tt-bg-subtle)] flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600/15 border border-red-500/30 flex items-center justify-center text-red-600 dark:text-red-400 shrink-0">
              <IconUpload className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-[var(--tt-text-main)] leading-tight">
                {t("moxfield_modal_title")}
              </h2>
              <p className="text-xs text-[var(--tt-text-muted)] mt-0.5 leading-relaxed">
                {t("moxfield_modal_subtitle")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label={t("close_cart_aria")}
            className="w-8 h-8 rounded-full bg-[var(--tt-bg-surface)] hover:bg-[var(--tt-bg-canvas)] border border-[var(--tt-border-medium)] flex items-center justify-center text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] transition-colors shrink-0 cursor-pointer"
          >
            <IconX className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Disclaimer transparente solicitado por el usuario */}
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs">
            <IconAlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-amber-700 dark:text-amber-300">
                {t("moxfield_disclaimer_title")}
              </p>
              <p className="text-[11px] text-[var(--tt-text-muted)] leading-relaxed">
                {t("moxfield_disclaimer_text")}
              </p>
            </div>
          </div>

          {!matchResult ? (
            /* PASO 1: Pegar lista de Moxfield */
            <>
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-subtle)] text-xs">
                <IconSparkles className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[var(--tt-text-main)] block">
                    {t("moxfield_how_to_title")}
                  </span>
                  <span className="text-[11px] text-[var(--tt-text-muted)]">
                    {t("moxfield_how_to_desc")}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--tt-text-muted)] mb-1.5">
                  {t("moxfield_textarea_label")}
                </label>
                <textarea
                  rows={8}
                  value={deckText}
                  onChange={(e) => setDeckText(e.target.value)}
                  placeholder={t("moxfield_textarea_placeholder")}
                  className="w-full rounded-xl bg-[var(--tt-bg-canvas)] border border-[var(--tt-border-medium)] focus:border-red-500 p-3.5 text-xs font-mono text-[var(--tt-text-main)] placeholder:text-[var(--tt-text-muted)]/60 outline-none resize-y"
                />
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 text-xs text-[var(--tt-text-main)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeSideboard}
                    onChange={(e) => setIncludeSideboard(e.target.checked)}
                    className="rounded border-[var(--tt-border-medium)] accent-red-600 cursor-pointer"
                  />
                  <span className="font-medium">{t("moxfield_include_sideboard")}</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs text-[var(--tt-text-main)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={preferExactPrinting}
                    onChange={(e) => setPreferExactPrinting(e.target.checked)}
                    className="rounded border-[var(--tt-border-medium)] accent-red-600 cursor-pointer"
                  />
                  <span className="font-medium">{t("moxfield_prefer_exact")}</span>
                </label>
              </div>
            </>
          ) : (
            /* PASO 2: Vista Previa de Resultados */
            <>
              {/* KPI Summary */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    <IconCart className="w-3.5 h-3.5" />
                    <span>{t("moxfield_kpi_cart")}</span>
                  </div>
                  <div className="text-xl font-black font-mono text-[var(--tt-text-main)] mt-1">
                    {matchResult.summary.totalFoundCopies}
                  </div>
                  <div className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    ${Math.round(matchResult.summary.estimatedCartTotalCLP).toLocaleString("es-CL")} CLP
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-700 dark:text-rose-400">
                    <IconHeart className="w-3.5 h-3.5" />
                    <span>{t("moxfield_kpi_wishlist")}</span>
                  </div>
                  <div className="text-xl font-black font-mono text-[var(--tt-text-main)] mt-1">
                    {matchResult.wishlistCandidates.length}
                  </div>
                  <div className="text-[10px] text-[var(--tt-text-muted)]">
                    {t("moxfield_tab_wishlist", { count: matchResult.wishlistCandidates.length })}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)]">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--tt-text-muted)]">
                    <IconAlertTriangle className="w-3.5 h-3.5" />
                    <span>{t("moxfield_kpi_not_found")}</span>
                  </div>
                  <div className="text-xl font-black font-mono text-[var(--tt-text-main)] mt-1">
                    {matchResult.notFoundInCatalog.length}
                  </div>
                  <div className="text-[10px] text-[var(--tt-text-muted)]">
                    {t("moxfield_tab_not_found", { count: matchResult.notFoundInCatalog.length })}
                  </div>
                </div>
              </div>

              {!isAuthenticated && matchResult.wishlistCandidates.length > 0 && (
                <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/25 text-[11px] text-sky-700 dark:text-sky-300">
                  {t("moxfield_guest_wishlist_hint")}
                </div>
              )}

              {/* Tabs */}
              <div className="flex items-center gap-1.5 border-b border-[var(--tt-border-medium)] pb-2 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab("cart")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    activeTab === "cart"
                      ? "bg-emerald-600 text-white"
                      : "bg-[var(--tt-bg-subtle)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                  }`}
                >
                  {t("moxfield_tab_cart", { count: matchResult.matchedCartItems.length })}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("wishlist")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    activeTab === "wishlist"
                      ? "bg-rose-600 text-white"
                      : "bg-[var(--tt-bg-subtle)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                  }`}
                >
                  {t("moxfield_tab_wishlist", { count: matchResult.wishlistCandidates.length })}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("not_found")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    activeTab === "not_found"
                      ? "bg-amber-600 text-white"
                      : "bg-[var(--tt-bg-subtle)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                  }`}
                >
                  {t("moxfield_tab_not_found", { count: matchResult.notFoundInCatalog.length })}
                </button>
              </div>

              {/* Tab Content */}
              <div className="max-h-[260px] overflow-y-auto divide-y divide-[var(--tt-border-subtle)] rounded-xl border border-[var(--tt-border-medium)] bg-[var(--tt-bg-canvas)]">
                {activeTab === "cart" &&
                  (matchResult.matchedCartItems.length === 0 ? (
                    <p className="p-6 text-center text-xs text-[var(--tt-text-muted)]">
                      {t("moxfield_empty_tab_cart")}
                    </p>
                  ) : (
                    matchResult.matchedCartItems.map((item) => (
                      <div key={item.inventoryItemId} className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--tt-text-main)] truncate">
                            <span className="font-mono text-emerald-600 dark:text-emerald-400 mr-1.5">
                              {item.quantity}x
                            </span>
                            {item.title}
                          </div>
                          <div className="text-[11px] text-[var(--tt-text-muted)] truncate">
                            {item.storeName} · {item.condition} · {item.language} · {item.finish}
                            {item.expansion ? ` · ${item.expansion}` : ""}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-mono font-extrabold text-[var(--tt-text-main)]">
                            ${Math.round(item.price * item.quantity).toLocaleString("es-CL")} CLP
                          </div>
                          {item.quantity > 1 && (
                            <div className="text-[10px] font-mono text-[var(--tt-text-muted)]">
                              ${Math.round(item.price).toLocaleString("es-CL")} c/u
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  ))}

                {activeTab === "wishlist" &&
                  (matchResult.wishlistCandidates.length === 0 ? (
                    <p className="p-6 text-center text-xs text-[var(--tt-text-muted)]">
                      {t("moxfield_empty_tab_wishlist")}
                    </p>
                  ) : (
                    matchResult.wishlistCandidates.map((cand) => (
                      <div key={cand.productId} className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--tt-text-main)] truncate">
                            {cand.title}
                          </div>
                          <div className="text-[11px] text-[var(--tt-text-muted)] truncate">
                            {cand.expansion || cand.categoryName || "TCG"}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/25 shrink-0">
                          {cand.foundQuantity > 0
                            ? t("moxfield_partial_badge", {
                                missing: cand.missingQuantity,
                                requested: cand.requestedQuantity,
                              })
                            : t("moxfield_oos_badge", { requested: cand.requestedQuantity })}
                        </span>
                      </div>
                    ))
                  ))}

                {activeTab === "not_found" &&
                  (matchResult.notFoundInCatalog.length === 0 ? (
                    <p className="p-6 text-center text-xs text-[var(--tt-text-muted)]">
                      {t("moxfield_empty_tab_not_found")}
                    </p>
                  ) : (
                    matchResult.notFoundInCatalog.map((nf, idx) => (
                      <div key={`${nf.name}-${idx}`} className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-[var(--tt-text-main)] truncate">
                          {nf.quantity}x {nf.name}
                        </span>
                        <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 shrink-0">
                          {t("moxfield_kpi_not_found")}
                        </span>
                      </div>
                    ))
                  ))}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[var(--tt-border-medium)] bg-[var(--tt-bg-subtle)] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          {!matchResult ? (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[var(--tt-bg-surface)] hover:bg-[var(--tt-bg-canvas)] border border-[var(--tt-border-medium)] text-xs font-bold text-[var(--tt-text-main)] transition-colors cursor-pointer"
              >
                {t("close_cart_aria")}
              </button>
              <button
                type="button"
                disabled={isSearching || !deckText.trim()}
                onClick={handleSearch}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-red-600/25 transition-all cursor-pointer"
              >
                <IconSearch className="w-4 h-4" />
                <span>{isSearching ? t("moxfield_searching_btn") : t("moxfield_search_btn")}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={isApplying}
                onClick={() => setMatchResult(null)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--tt-bg-surface)] hover:bg-[var(--tt-bg-canvas)] border border-[var(--tt-border-medium)] text-xs font-bold text-[var(--tt-text-main)] transition-colors cursor-pointer"
              >
                <IconArrowLeft className="w-3.5 h-3.5" />
                <span>{t("moxfield_back_btn")}</span>
              </button>
              <button
                type="button"
                disabled={
                  isApplying ||
                  (matchResult.matchedCartItems.length === 0 &&
                    matchResult.wishlistCandidates.length === 0)
                }
                onClick={handleApply}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-emerald-600/25 transition-all cursor-pointer"
              >
                <IconCheckCircle className="w-4 h-4" />
                <span>{isApplying ? t("moxfield_applying_btn") : applyButtonLabel}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
