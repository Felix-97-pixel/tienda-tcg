"use client";
import React, { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useAppSelector } from "@/redux/store";
import { useDeckImportContext } from "@/app/context/DeckImportContext";
import { fetchCachedGames } from "@/utils/metadataCache";
import SearchableSelect from "@/components/ui/SearchableSelect";
import {
  getDeckParserStrategy,
  detectGameProfile,
  type DeckGameProfile,
} from "@/utils/moxfieldParser";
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
  IconGamepad,
  IconChevronDown,
  IconChevronUp,
  IconRefresh,
} from "@/components/ui/Icons";

interface CachedGame {
  id: string;
  name: string;
  slug?: string;
}

export default function MoxfieldImportModal() {
  const t = useTranslations("cart");
  const isAuthenticated = useAppSelector((state) => state.authReducer?.isAuthenticated);
  const {
    isModalOpen,
    status,
    progressPercent,
    searchingCardCount,
    isApplying,
    matchResult,
    deckText,
    setDeckText,
    selectedGameId,
    setSelectedGameId,
    includeSideboard,
    setIncludeSideboard,
    preferExactPrinting,
    setPreferExactPrinting,
    closeDeckImportModal,
    startDeckSearch,
    applyDeckMatchResult,
    editDeckListAgain,
  } = useDeckImportContext();

  const [games, setGames] = useState<CachedGame[]>([]);
  const [showExamples, setShowExamples] = useState(false);
  const [activeTab, setActiveTab] = useState<"cart" | "wishlist" | "not_found">("cart");

  // Regla #6: Cargar juegos desde caché de metadatos (sin fetch directo)
  useEffect(() => {
    if (!isModalOpen) return;
    let active = true;
    fetchCachedGames().then((data) => {
      if (active && Array.isArray(data)) {
        setGames(data.filter((g: any) => g && g.id && g.name));
      }
    });
    return () => {
      active = false;
    };
  }, [isModalOpen]);

  // Seleccionar automáticamente la primera pestaña con contenido al recibir resultados
  useEffect(() => {
    if (!matchResult) return;
    if (matchResult.matchedCartItems.length > 0) {
      setActiveTab("cart");
    } else if (matchResult.wishlistCandidates.length > 0) {
      setActiveTab("wishlist");
    } else {
      setActiveTab("not_found");
    }
  }, [matchResult]);

  const selectedGameObj = useMemo(
    () => games.find((g) => g.id === selectedGameId) || null,
    [games, selectedGameId]
  );

  const activeProfile: DeckGameProfile = useMemo(
    () => detectGameProfile(`${selectedGameObj?.slug || ""} ${selectedGameObj?.name || ""}`),
    [selectedGameObj]
  );

  const activeStrategy = useMemo(
    () => getDeckParserStrategy(activeProfile),
    [activeProfile]
  );

  const gameOptions = useMemo(
    () => [
      { value: "", label: t("moxfield_game_auto") },
      ...games.map((game) => ({ value: game.id, label: game.name })),
    ],
    [games, t]
  );

  const activeGameLabel = selectedGameObj?.name || t("moxfield_game_auto");

  if (!isModalOpen) return null;

  const isSearching = status === "searching";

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
        if (e.target === e.currentTarget) closeDeckImportModal();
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
            onClick={closeDeckImportModal}
            aria-label={t("close_cart_aria")}
            className="w-8 h-8 rounded-full bg-[var(--tt-bg-surface)] hover:bg-[var(--tt-bg-canvas)] border border-[var(--tt-border-medium)] flex items-center justify-center text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] transition-colors shrink-0 cursor-pointer"
          >
            <IconX className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Aviso transparente sobre margen de error */}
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

          {isSearching ? (
            /* ESTADO BUSCANDO EN SEGUNDO PLANO CON BARRA DE PROGRESO */
            <div className="py-10 px-4 text-center space-y-5 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)]">
              <div className="w-14 h-14 rounded-2xl bg-red-600/15 border border-red-500/30 flex items-center justify-center text-red-500 mx-auto">
                <IconRefresh className="w-7 h-7 animate-spin" />
              </div>

              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="text-base font-black text-[var(--tt-text-main)]">
                  {t("moxfield_searching_progress_title", { count: searchingCardCount })}
                </h3>
                <p className="text-xs text-[var(--tt-text-muted)] leading-relaxed">
                  {t("moxfield_searching_progress_desc")}
                </p>
              </div>

              <div className="max-w-md mx-auto space-y-1.5">
                <div className="w-full h-2.5 rounded-full bg-[var(--tt-bg-canvas)] border border-[var(--tt-border-subtle)] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 rounded-full transition-all duration-200"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <span className="block text-[11px] font-mono font-bold text-[var(--tt-text-muted)]">
                  {progressPercent}%
                </span>
              </div>

              <button
                type="button"
                onClick={closeDeckImportModal}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--tt-bg-surface)] hover:bg-[var(--tt-bg-canvas)] border border-[var(--tt-border-medium)] text-xs font-bold text-[var(--tt-text-main)] transition-colors cursor-pointer"
              >
                <span>{t("moxfield_minimize_btn")}</span>
              </button>
            </div>
          ) : !matchResult ? (
            /* PASO 1: Dropdown de Juego + Acordeón de Ejemplos + Pegar Lista */
            <>
              {/* Selector de Juego (SearchableSelect oficial de UI — SPEC-012) */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--tt-text-muted)]">
                  <IconGamepad className="w-3.5 h-3.5 text-red-500" />
                  <span>{t("moxfield_game_label")}</span>
                </label>
                <SearchableSelect
                  options={gameOptions}
                  value={selectedGameId}
                  onChange={setSelectedGameId}
                  placeholder={t("moxfield_game_auto")}
                  direction="down"
                  inputClassName="!py-2.5 !text-xs font-semibold"
                />
              </div>

              {/* Acordeón Desplegable de Ejemplos por Juego */}
              <div className="rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowExamples((prev) => !prev)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--tt-bg-canvas)]/50 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-[var(--tt-text-main)]">
                    <IconSparkles className="w-3.5 h-3.5 text-red-500 shrink-0" />
                    <span>{t("moxfield_examples_toggle", { game: activeGameLabel })}</span>
                  </span>
                  {showExamples ? (
                    <IconChevronUp className="w-4 h-4 text-[var(--tt-text-muted)] shrink-0" />
                  ) : (
                    <IconChevronDown className="w-4 h-4 text-[var(--tt-text-muted)] shrink-0" />
                  )}
                </button>

                {showExamples && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-[var(--tt-border-subtle)] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-[var(--tt-text-muted)]">
                        <strong className="text-[var(--tt-text-main)]">
                          {t("moxfield_examples_sources")}
                        </strong>{" "}
                        {activeStrategy.sources}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeckText(activeStrategy.sample)}
                        className="px-2.5 py-1 rounded-lg bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 text-red-600 dark:text-red-400 font-bold transition-colors cursor-pointer"
                      >
                        {t("moxfield_load_example_btn")}
                      </button>
                    </div>
                    <pre className="p-3 rounded-lg bg-[var(--tt-bg-canvas)] border border-[var(--tt-border-subtle)] text-[11px] font-mono text-[var(--tt-text-main)] overflow-x-auto whitespace-pre-wrap leading-relaxed">
                      {activeStrategy.sample}
                    </pre>
                  </div>
                )}
              </div>

              {/* Textarea */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--tt-text-muted)] mb-1.5">
                  {t("moxfield_textarea_label")}
                </label>
                <textarea
                  rows={7}
                  value={deckText}
                  onChange={(e) => setDeckText(e.target.value)}
                  placeholder={activeStrategy.sample}
                  className="w-full rounded-xl bg-[var(--tt-bg-canvas)] border border-[var(--tt-border-medium)] focus:border-red-500 p-3.5 text-xs font-mono text-[var(--tt-text-main)] placeholder:text-[var(--tt-text-muted)]/60 outline-none resize-y"
                />
              </div>

              {/* Opciones */}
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
        {!isSearching && (
          <div className="px-6 py-4 border-t border-[var(--tt-border-medium)] bg-[var(--tt-bg-subtle)] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
            {!matchResult ? (
              <>
                <button
                  type="button"
                  onClick={closeDeckImportModal}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[var(--tt-bg-surface)] hover:bg-[var(--tt-bg-canvas)] border border-[var(--tt-border-medium)] text-xs font-bold text-[var(--tt-text-main)] transition-colors cursor-pointer"
                >
                  {t("close_cart_aria")}
                </button>
                <button
                  type="button"
                  disabled={!deckText.trim()}
                  onClick={() => startDeckSearch(activeProfile)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-red-600/25 transition-all cursor-pointer"
                >
                  <IconSearch className="w-4 h-4" />
                  <span>{t("moxfield_search_btn")}</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={editDeckListAgain}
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
                  onClick={applyDeckMatchResult}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-emerald-600/25 transition-all cursor-pointer"
                >
                  <IconCheckCircle className="w-4 h-4" />
                  <span>{isApplying ? t("moxfield_applying_btn") : applyButtonLabel}</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
