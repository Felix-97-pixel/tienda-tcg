"use client";
import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { useDispatch } from "react-redux";
import { useTranslations } from "next-intl";
import { API_URL } from "@/utils/api";
import { useAppSelector } from "@/redux/store";
import { addItemsToCartBulk } from "@/redux/features/cart-slice";
import { addItemsToWishlistBulk } from "@/redux/features/wishlist-slice";
import { useToast } from "@/hooks/useToast";
import {
  parseMoxfieldDeckText,
  type DeckGameProfile,
} from "@/utils/moxfieldParser";
import { IconRefresh, IconCheckCircle, IconX } from "@/components/ui/Icons";

const MoxfieldImportModal = dynamic(
  () => import("@/app/(site)/(pages)/cart/_components/MoxfieldImportModal"),
  { ssr: false }
);

export interface MatchedCartItem {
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

export interface WishlistCandidate {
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

export interface DeckMatchResponse {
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

export type DeckImportStatus = "idle" | "searching" | "ready" | "error";

interface DeckImportContextValue {
  isModalOpen: boolean;
  status: DeckImportStatus;
  progressPercent: number;
  searchingCardCount: number;
  isApplying: boolean;
  matchResult: DeckMatchResponse | null;
  deckText: string;
  setDeckText: (text: string) => void;
  selectedGameId: string;
  setSelectedGameId: (id: string) => void;
  includeSideboard: boolean;
  setIncludeSideboard: (val: boolean) => void;
  preferExactPrinting: boolean;
  setPreferExactPrinting: (val: boolean) => void;
  openDeckImportModal: () => void;
  closeDeckImportModal: () => void;
  startDeckSearch: (profile: DeckGameProfile) => Promise<void>;
  applyDeckMatchResult: () => Promise<void>;
  editDeckListAgain: () => void;
  dismissFloatingPill: () => void;
}

const DeckImportContext = createContext<DeckImportContextValue | undefined>(undefined);

export const useDeckImportContext = () => {
  const ctx = useContext(DeckImportContext);
  if (!ctx) {
    throw new Error("useDeckImportContext must be used inside DeckImportProvider");
  }
  return ctx;
};

export const DeckImportProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const t = useTranslations("cart");
  const dispatch = useDispatch();
  const { showToast } = useToast();
  const isAuthenticated = useAppSelector((state) => state.authReducer?.isAuthenticated);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [status, setStatus] = useState<DeckImportStatus>("idle");
  const [progressPercent, setProgressPercent] = useState(0);
  const [searchingCardCount, setSearchingCardCount] = useState(0);
  const [isApplying, setIsApplying] = useState(false);
  const [matchResult, setMatchResult] = useState<DeckMatchResponse | null>(null);

  const [deckText, setDeckText] = useState("");
  const [selectedGameId, setSelectedGameId] = useState("");
  const [includeSideboard, setIncludeSideboard] = useState(true);
  const [preferExactPrinting, setPreferExactPrinting] = useState(false);

  const isModalOpenRef = useRef(isModalOpen);
  useEffect(() => {
    isModalOpenRef.current = isModalOpen;
  }, [isModalOpen]);

  // Barra de progreso fluida mientras corre la consulta en segundo plano
  useEffect(() => {
    if (status !== "searching") return;
    setProgressPercent(15);
    const interval = setInterval(() => {
      setProgressPercent((prev) => {
        if (prev >= 90) return 90;
        const step = prev < 50 ? 12 : prev < 75 ? 6 : 2;
        return Math.min(90, prev + step);
      });
    }, 220);
    return () => clearInterval(interval);
  }, [status]);

  const openDeckImportModal = useCallback(() => {
    setIsModalOpen(true);
  }, []);

  const closeDeckImportModal = useCallback(() => {
    // INV-4: Cerrar el modal mientras busca o tiene resultado listo NUNCA cancela la búsqueda;
    // simplemente minimiza hacia la píldora flotante global.
    setIsModalOpen(false);
  }, []);

  const editDeckListAgain = useCallback(() => {
    setMatchResult(null);
    setStatus("idle");
    setProgressPercent(0);
  }, []);

  const dismissFloatingPill = useCallback(() => {
    setMatchResult(null);
    setStatus("idle");
    setProgressPercent(0);
  }, []);

  const startDeckSearch = useCallback(
    async (profile: DeckGameProfile) => {
      const parsed = parseMoxfieldDeckText(deckText, {
        includeSideboard,
        gameProfile: profile,
      });

      if (parsed.entries.length === 0) {
        showToast(t("moxfield_empty_text_error"), "error");
        return;
      }

      const totalCopies = parsed.entries.reduce((sum, e) => sum + e.quantity, 0);
      setSearchingCardCount(totalCopies);
      setMatchResult(null);
      setStatus("searching");

      try {
        const res = await fetch(`${API_URL}/products/deck-import/match`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entries: parsed.entries.map((e) => ({
              ...(e.name ? { name: e.name } : {}),
              ...(e.cardCode ? { cardCode: e.cardCode } : {}),
              quantity: e.quantity,
              ...(e.setCode ? { setCode: e.setCode } : {}),
              ...(e.collectorNum ? { collectorNum: e.collectorNum } : {}),
              ...(e.isFoil !== undefined ? { isFoil: e.isFoil } : {}),
            })),
            preferExactPrinting,
            ...(selectedGameId ? { gameId: selectedGameId } : {}),
          }),
        });

        if (!res.ok) {
          setStatus("error");
          showToast(t("moxfield_network_error"), "error");
          return;
        }

        const data: DeckMatchResponse = await res.json();
        setProgressPercent(100);
        setMatchResult(data);
        setStatus("ready");

        // Si el usuario minimizó la ventana y estaba navegando, avisarle inmediatamente con Toast
        if (!isModalOpenRef.current) {
          showToast(
            t("moxfield_bg_ready_toast", {
              cartCount: data.summary.totalFoundCopies,
              wishCount: data.wishlistCandidates.length,
            }),
            "success"
          );
        }
      } catch {
        setStatus("error");
        showToast(t("moxfield_network_error"), "error");
      }
    },
    [deckText, includeSideboard, preferExactPrinting, selectedGameId, showToast, t]
  );

  const applyDeckMatchResult = useCallback(async () => {
    if (!matchResult) return;
    const { matchedCartItems, wishlistCandidates } = matchResult;
    if (matchedCartItems.length === 0 && wishlistCandidates.length === 0) {
      showToast(t("moxfield_nothing_to_apply"), "warning");
      return;
    }

    setIsApplying(true);
    try {
      // INV-5: 1 solo dispatch en lote -> 1 solo re-render y 1 sola escritura a localStorage (<5ms)
      if (matchedCartItems.length > 0) {
        dispatch(
          addItemsToCartBulk(
            matchedCartItems.map((item) => ({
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
            }))
          )
        );
      }

      if (wishlistCandidates.length > 0) {
        dispatch(
          addItemsToWishlistBulk(
            wishlistCandidates.map((cand) => {
              const img = cand.imageUrl || "/images/products/product-1-bg-1.png";
              return {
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
              };
            })
          )
        );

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
      setMatchResult(null);
      setStatus("idle");
      setProgressPercent(0);
      setIsModalOpen(false);
    } finally {
      setIsApplying(false);
    }
  }, [matchResult, dispatch, isAuthenticated, showToast, t]);

  const showFloatingPill = !isModalOpen && (status === "searching" || status === "ready");

  return (
    <DeckImportContext.Provider
      value={{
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
        openDeckImportModal,
        closeDeckImportModal,
        startDeckSearch,
        applyDeckMatchResult,
        editDeckListAgain,
        dismissFloatingPill,
      }}
    >
      {children}

      {/* Modal único lazy-loaded (Regla #6) */}
      {isModalOpen && <MoxfieldImportModal />}

      {/* Píldora Flotante Global en Segundo Plano (SPEC-011) */}
      {showFloatingPill && (
        <div className="fixed bottom-20 right-4 sm:right-6 z-[99990] max-w-sm">
          {status === "searching" ? (
            <button
              type="button"
              onClick={openDeckImportModal}
              className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] shadow-2xl hover:border-red-500/40 transition-all cursor-pointer text-left"
            >
              <div className="w-8 h-8 rounded-xl bg-red-600/15 border border-red-500/30 flex items-center justify-center text-red-500 shrink-0">
                <IconRefresh className="w-4 h-4 animate-spin" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[var(--tt-text-main)] truncate">
                  {t("moxfield_pill_searching", { count: searchingCardCount })}
                </p>
                <div className="w-36 h-1.5 rounded-full bg-[var(--tt-bg-subtle)] overflow-hidden mt-1.5">
                  <div
                    className="h-full bg-red-600 rounded-full transition-all duration-200"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            </button>
          ) : (
            <div className="flex items-center gap-2.5 pl-3.5 pr-2.5 py-2.5 rounded-2xl bg-[var(--tt-bg-surface)] border border-emerald-500/40 shadow-2xl">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 animate-pulse">
                <IconCheckCircle className="w-4 h-4" />
              </div>
              <div className="min-w-0 mr-1">
                <p className="text-xs font-extrabold text-[var(--tt-text-main)] leading-snug">
                  {t("moxfield_pill_ready", {
                    cartCount: matchResult?.summary.totalFoundCopies || 0,
                    wishCount: matchResult?.wishlistCandidates.length || 0,
                  })}
                </p>
                <button
                  type="button"
                  onClick={openDeckImportModal}
                  className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {t("moxfield_pill_review_btn")}
                </button>
              </div>
              <button
                type="button"
                onClick={dismissFloatingPill}
                aria-label={t("close_cart_aria")}
                className="w-7 h-7 rounded-full hover:bg-[var(--tt-bg-subtle)] flex items-center justify-center text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] transition-colors cursor-pointer shrink-0"
              >
                <IconX className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </DeckImportContext.Provider>
  );
};
