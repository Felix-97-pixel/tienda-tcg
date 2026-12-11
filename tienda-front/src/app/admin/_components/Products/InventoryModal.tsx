"use client";
import Loader from "@/components/ui/Loader";
import React, { useState, useEffect, useCallback } from "react";
import { adminFetch } from "@/utils/api";
import { useTranslations } from "next-intl";
import { useToast } from "@/hooks/useToast";
import { Modal } from "@/components/ui/Modal";
import { InventoryItem } from "@/types/inventoryItem";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Switch } from "@/components/ui/Switch";
import { Product } from "@/types/product";
import { useActiveBranch } from "@/hooks/useActiveBranch";
import { IconStore, IconCheck, IconTrash, IconAlertTriangle, IconInfo, IconChevronUp, IconChevronDown, IconSliders, IconFolder, IconPlus, IconCreditCard } from "@/components/ui/Icons";
import {
  buildSiblingRecalculationPlan,
  calculateStorePricingBreakdown,
  getCommissionTransferMultiplier,
  inferBaseNmEnglishFromExistingItems,
  isEnglishLanguageName,
  isNearMintConditionName,
  resolveGameDevaluationMultiplier,
  resolveGameExchangeRate,
  type SiblingRecalculationCandidate,
} from "@/utils/tcgPrices";
import SiblingRecalculateModal from "./SiblingRecalculateModal";
import {
  MERCADOPAGO_RATE_PERCENT_TEXT,
  PLATFORM_SELLER_COMMISSION_NET,
  PLATFORM_SELLER_COMMISSION_PERCENT,
} from "@/utils/paymentFees";

export interface InventoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  onSuccess: () => void;
}

export default function InventoryModal({ isOpen, onClose, product: initialProduct, onSuccess }: InventoryModalProps) {
  const t = useTranslations("products");
  const ts = useTranslations("storage_page");
  const tc = useTranslations("common");
  const { showToast } = useToast();
  const { activeBranch, activeBranchId } = useActiveBranch();

  const [product, setProduct] = useState(initialProduct);
  const [exchangeRate, setExchangeRate] = useState<number>(1000);
  const [baseCurrency, setBaseCurrency] = useState<string>("USD");
  const [isLoadingRates, setIsLoadingRates] = useState<boolean>(true);
  const [devaluations, setDevaluations] = useState<any[]>([]);
  const [languageDevaluations, setLanguageDevaluations] = useState<any[]>([]);
  const [isAddFormOpen, setIsAddFormOpen] = useState<boolean>(true);

  const refreshProduct = useCallback(async () => {
    if (!product?.id) return;
    try {
      const res = await adminFetch(`/products/${product.id}?adminCatalog=true`, {}, activeBranchId);
      const data = await res.json();
      if (res.ok) setProduct(data);
    } catch (err) {
      console.error("Error refreshing product:", err);
    }
  }, [product?.id, activeBranchId]);

  useEffect(() => {
    if (isOpen) {
      adminFetch("/stores/me", {}, activeBranchId)
        .then(r => r.json())
        .then(data => {
          if (data && data.devaluations) {
            setDevaluations(data.devaluations);
          }
          if (data && data.languageDevaluations) {
            setLanguageDevaluations(data.languageDevaluations);
          }
        })
        .catch(err => console.error("Error fetching store data:", err));
        
      const targetProduct = initialProduct || product;
      const gameId = targetProduct?.cardDetail?.gameId || (targetProduct as any)?.gameId;
      if (gameId) {
        Promise.all([
          adminFetch("/stores/me/exchange-rates", {}, activeBranchId).then(r => r.json()),
          adminFetch("/currencies", {}, activeBranchId).then(r => r.json())
        ]).then(([storeRates, globalRates]) => {
          const global = Array.isArray(globalRates) ? globalRates.find((g: any) => g.gameId === gameId) : null;
          if (global && global.currencyCode && global.currencyCode !== "CLP") {
            setBaseCurrency(global.currencyCode);
          } else {
            setBaseCurrency("USD");
          }
          setExchangeRate(resolveGameExchangeRate(gameId, storeRates, globalRates));
        }).catch(err => console.error("Error fetching exchange rates:", err))
          .finally(() => setIsLoadingRates(false));
      } else {
        setIsLoadingRates(false);
      }
    } else {
      setIsLoadingRates(true);
    }
  }, [isOpen, initialProduct?.id, initialProduct?.cardDetail?.gameId, product?.cardDetail?.gameId, activeBranchId]);

  const [itemToDelete, setItemToDelete] = useState<string | null>(null);

  useEffect(() => {
    setProduct(initialProduct);
  }, [initialProduct, isOpen]);

  const [languages, setLanguages] = useState<{ id: string; name: string; code?: string | null }[]>([]);
  const [conditions, setConditions] = useState<{ id: string; name: string; displayName?: string | null }[]>([]);
  const [finishes, setFinishes] = useState<{ id: string; name: string }[]>([]);
  const [storageLocations, setStorageLocations] = useState<{ id: string; name: string; code?: string | null; type?: string }[]>([]);
  const [quickFolderName, setQuickFolderName] = useState("");
  const [showQuickFolder, setShowQuickFolder] = useState(false);
  const [newVariation, setNewVariation] = useState({
    languageId: "",
    conditionId: "",
    finishId: "",
    storageLocationId: "",
    price: 0,
    stock: 0
  });

  // SPEC-009: Control explícito de devaluación + referencia NM/English + prevención doble Gross-Up + modal hermanas
  const [useDevaluationRules, setUseDevaluationRules] = useState<boolean>(true);
  const [refNmEnglishPrice, setRefNmEnglishPrice] = useState<number>(0);
  const [priceSourceInfo, setPriceSourceInfo] = useState<{
    kind: "MARKET_PRICE" | "STORE_NM_EN" | "STORE_INFERRED" | "MANUAL";
    price: number;
    label?: string;
  }>({ kind: "MANUAL", price: 0 });
  const [siblingProposals, setSiblingProposals] = useState<SiblingRecalculationCandidate[]>([]);
  const [isRecalculatingSiblings, setIsRecalculatingSiblings] = useState<boolean>(false);

  // 2 switches independientes ON por defecto (traspasar al precio final para que la tienda reciba su precio base íntegro)
  const [passTapTradeFee, setPassTapTradeFee] = useState<boolean>(true);
  const [passMercadoPagoFee, setPassMercadoPagoFee] = useState<boolean>(true);

  const activeGameId: string | null =
    product?.cardDetail?.gameId ||
    (product as any)?.cardDetail?.gameRel?.id ||
    (product as any)?.gameId ||
    null;

  const selectedCondObj = conditions.find((c) => c.id === newVariation.conditionId);
  const selectedLangObj = languages.find((l) => l.id === newVariation.languageId);
  const isSelectedNM = isNearMintConditionName(selectedCondObj?.name);
  const isSelectedEnglish = isEnglishLanguageName(selectedLangObj?.name, selectedLangObj?.code);
  const isVariantNonDefault = Boolean(selectedCondObj && selectedLangObj && (!isSelectedNM || !isSelectedEnglish));

  const currentDeval = resolveGameDevaluationMultiplier({
    gameId: activeGameId,
    conditionId: newVariation.conditionId,
    languageId: newVariation.languageId,
    isNM: isSelectedNM,
    isEnglish: isSelectedEnglish,
    conditionDevaluations: devaluations,
    languageDevaluations: languageDevaluations,
  });

  const formatPriceVal = (val: number) => {
    if (!val) return "0";
    return val.toLocaleString("es-CL", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  // Desglose transparente de PVP Final al Usuario, IVA 19%, Comisión TapTrade (10% neto + IVA), Tarifa Est. MP y Líquido Real en cuenta MP
  const rawBaseCLP = (newVariation.price || 0) * exchangeRate;
  const storePricing = calculateStorePricingBreakdown(
    rawBaseCLP,
    { passTapTradeFee, passMercadoPagoFee },
    PLATFORM_SELLER_COMMISSION_NET
  );

  // SPEC-009: Auto-resolución en cascada al cambiar idioma, condición, acabado o toggle de devaluaciones
  // (MarketPrice -> Store English NM -> Inversa matemática de otra variante -> Manual libre; nunca bloquea input)
  useEffect(() => {
    if (!newVariation.conditionId || !newVariation.languageId || !product) return;

    const targetFinish = newVariation.finishId || null;
    const marketPriceObj =
      product.marketPrices?.find((mp: any) => (mp.finishId || mp.finish?.id || null) === targetFinish) ||
      product.marketPrices?.find((mp: any) => !mp.finishId) ||
      product.marketPrices?.[0];
    const marketVal = marketPriceObj ? Number(marketPriceObj.price) : 0;

    const existingRef = inferBaseNmEnglishFromExistingItems({
      items: product.items,
      finishId: targetFinish,
      gameId: activeGameId,
      conditionDevaluations: devaluations,
      languageDevaluations: languageDevaluations,
    });

    let resolvedBase = 0;
    let resolvedKind: "MARKET_PRICE" | "STORE_NM_EN" | "STORE_INFERRED" | "MANUAL" = "MANUAL";
    let resolvedLabel: string | undefined;

    if (marketVal > 0) {
      resolvedBase = Number(marketVal.toFixed(2));
      resolvedKind = "MARKET_PRICE";
    } else if (existingRef && existingRef.basePrice > 0) {
      resolvedBase = existingRef.basePrice;
      resolvedKind = existingRef.source;
      resolvedLabel = existingRef.fromLabel;
    }

    setPriceSourceInfo({ kind: resolvedKind, price: resolvedBase, label: resolvedLabel });
    setRefNmEnglishPrice(resolvedBase);

    // INV-4: Si viene de un ítem ya guardado en tienda, apagar switches para evitar doble Gross-Up;
    // si viene de MarketPrice o manual desde cero, mantener ON por defecto.
    if (resolvedKind === "STORE_NM_EN" || resolvedKind === "STORE_INFERRED") {
      setPassTapTradeFee(false);
      setPassMercadoPagoFee(false);
    } else {
      setPassTapTradeFee(true);
      setPassMercadoPagoFee(true);
    }

    if (resolvedBase > 0) {
      const effectiveMult = useDevaluationRules ? currentDeval.totalMult : 1.0;
      setNewVariation((prev) => ({
        ...prev,
        price: Number((resolvedBase * effectiveMult).toFixed(2)),
      }));
    }
  }, [
    newVariation.conditionId,
    newVariation.languageId,
    newVariation.finishId,
    useDevaluationRules,
    activeGameId,
    currentDeval.totalMult,
    product?.id,
    product?.items,
    product?.marketPrices,
    devaluations,
    languageDevaluations,
  ]);

  useEffect(() => {
    if (isOpen && product) {
      adminFetch("/products/meta/languages", {}, activeBranchId).then(r => r.json()).then(setLanguages);
      adminFetch("/products/meta/conditions", {}, activeBranchId).then(r => r.json()).then(setConditions);
      adminFetch("/storage-locations", {}, activeBranchId)
        .then(r => (r.ok ? r.json() : null))
        .then(data => {
          if (data?.locations) setStorageLocations(data.locations);
        })
        .catch(() => {});

      let foundGlobalFinishes = false;
      if (product.marketPrices && product.marketPrices.length > 0) {
        const uniqueFinishes = Array.from(new Map(
          product.marketPrices
            .filter((mp: any) => mp.finish)
            .map((mp: any) => [mp.finish!.id, mp.finish!])
        ).values());

        if (uniqueFinishes.length > 0) {
          setFinishes(uniqueFinishes as { id: string, name: string }[]);
          foundGlobalFinishes = true;
        }
      }

      if (!foundGlobalFinishes) {
        const gameString = (product?.cardDetail as any)?.gameRel?.name || (product?.cardDetail as any)?.game || product?.category?.name;
        if (gameString) {
          adminFetch(`/products/meta/finishes?game=${encodeURIComponent(gameString)}`, {}, activeBranchId)
            .then(r => r.json())
            .then(setFinishes);
        } else {
          adminFetch("/products/meta/finishes", {}, activeBranchId).then(r => r.json()).then(setFinishes);
        }
      }
    }
  }, [isOpen, product?.cardDetail?.game, product?.category?.name, product?.marketPrices, activeBranchId]);

  const handleAddVariation = async () => {
    if (!newVariation.languageId || !newVariation.conditionId) {
      showToast(t("inventory.requiredFields"), "error");
      return;
    }

    try {
      // Aplica Gross-Up exacto independiente según los 2 switches (TapTrade 10%+IVA y/o Mercado Pago 3.19%+IVA)
      const transferMult = getCommissionTransferMultiplier({
        passTapTradeFee,
        passMercadoPagoFee,
        commissionRate: PLATFORM_SELLER_COMMISSION_NET,
      });
      const finalSavedPrice =
        (passTapTradeFee || passMercadoPagoFee) && newVariation.price > 0
          ? Number((newVariation.price * transferMult).toFixed(2))
          : newVariation.price;

      const res = await adminFetch(`/products/${product!.id}/inventory`, {
        method: "POST",
        body: JSON.stringify({
          ...newVariation,
          storageLocationId: newVariation.storageLocationId || null,
          price: finalSavedPrice,
          productId: product!.id,
          isPublished: false,
        }),
      }, activeBranchId);

      if (res.ok) {
        const createdItem = await res.json().catch(() => null);
        const savedPriceNum = Number(createdItem?.price ?? finalSavedPrice) || 0;
        const finishName =
          finishes.find((f) => f.id === newVariation.finishId)?.name || "Normal";
        const condLabel = selectedCondObj?.displayName || selectedCondObj?.name || "NM";
        const langLabel = selectedLangObj?.name || "English";

        // SPEC-009: Evaluar si existen variantes hermanas previas del mismo acabado que difieran del valor proporcional
        const proposals = buildSiblingRecalculationPlan({
          items: product?.items || [],
          savedItemId: createdItem?.id || null,
          savedFinalPrice: savedPriceNum,
          savedConditionId: newVariation.conditionId,
          savedLanguageId: newVariation.languageId,
          savedFinishId: newVariation.finishId || null,
          savedVariantLabel: `${langLabel} · ${condLabel} ($${savedPriceNum.toFixed(2)})`,
          productName: product!.name,
          finishName,
          gameId: activeGameId,
          conditions,
          languages,
          conditionDevaluations: devaluations,
          languageDevaluations: languageDevaluations,
        });

        showToast(t("inventory.successAdd"), "success");
        setNewVariation({ languageId: "", conditionId: "", finishId: "", storageLocationId: "", price: 0, stock: 0 });
        setRefNmEnglishPrice(0);
        setPriceSourceInfo({ kind: "MANUAL", price: 0 });
        await refreshProduct();
        onSuccess();

        if (proposals.length > 0) {
          setSiblingProposals(proposals);
        }
      } else {
        try {
          const errorData = await res.json();
          showToast(errorData.message || t("inventory.errorAdd"), "error");
        } catch {
          showToast(t("inventory.errorAdd"), "error");
        }
      }
    } catch (err) {
      showToast(tc("networkError"), "error");
    }
  };

  const handleConfirmSiblingRecalc = async (selected: { id: string; price: number }[]) => {
    setIsRecalculatingSiblings(true);
    try {
      const res = await adminFetch(
        "/products/inventory/bulk-prices",
        {
          method: "PATCH",
          body: JSON.stringify({ items: selected }),
        },
        activeBranchId
      );
      if (res.ok) {
        const data = await res.json().catch(() => ({ updatedCount: selected.length }));
        showToast(t("sibling_recalc_success", { count: data.updatedCount ?? selected.length }), "success");
        setSiblingProposals([]);
        await refreshProduct();
        onSuccess();
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.message || t("sibling_recalc_error"), "error");
      }
    } catch {
      showToast(tc("networkError"), "error");
    } finally {
      setIsRecalculatingSiblings(false);
    }
  };

  const handleCreateQuickFolder = async () => {
    const clean = quickFolderName.trim();
    if (!clean) return;
    try {
      const res = await adminFetch("/storage-locations", {
        method: "POST",
        body: JSON.stringify({ name: clean, type: /caja|box|bulk/i.test(clean) ? "BOX" : "BINDER" }),
      }, activeBranchId);
      if (res.ok) {
        const created = await res.json();
        setStorageLocations((prev) => [...prev, created]);
        setNewVariation((prev) => ({ ...prev, storageLocationId: created.id }));
        setQuickFolderName("");
        setShowQuickFolder(false);
        showToast(ts("toast_created"), "success");
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.message || ts("toast_error"), "error");
      }
    } catch {
      showToast(ts("toast_error"), "error");
    }
  };

  const handleUpdateItem = async (
    itemId: string,
    price: number,
    stock: number,
    isPublished?: boolean,
    storageLocationId?: string | null
  ) => {
    try {
      const payload: any = { price, stock };
      if (isPublished !== undefined) {
        payload.isPublished = isPublished;
      }
      if (storageLocationId !== undefined) {
        payload.storageLocationId = storageLocationId;
      }
      const res = await adminFetch(`/products/inventory/${itemId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }, activeBranchId);

      if (res.ok) {
        showToast(tc("success"), "success");
        await refreshProduct();
        onSuccess();
      } else {
        showToast(tc("error"), "error");
      }
    } catch (err) {
      showToast(tc("networkError"), "error");
    }
  };

  const confirmDelete = (id: string) => {
    setItemToDelete(id);
  };

  const handleDeleteItem = async () => {
    if (!itemToDelete) return;
    try {
      const res = await adminFetch(`/products/inventory/${itemToDelete}`, {
        method: "DELETE"
      }, activeBranchId);

      if (res.ok) {
        showToast(tc("success"), "success");
        setItemToDelete(null);
        await refreshProduct();
        onSuccess();
      } else {
        showToast(tc("error"), "error");
      }
    } catch (err) {
      showToast(tc("networkError"), "error");
    }
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title={`${t("inventory.title")} - ${product?.name}`} maxWidth="6xl">
        {isLoadingRates ? (
          <div className="py-20 flex justify-center items-center">
            <Loader />
          </div>
        ) : !product ? (
          <div className="py-12 text-center text-gray-4 text-sm font-medium">
            {t("product_not_found")}
          </div>
        ) : (
          <>
            {activeBranch && (
              <div className="mb-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-xs text-blue-400">
                <IconStore className="w-3.5 h-3.5 shrink-0" />
                <span>{t("managing_branch_inventory")} <strong className="text-white font-semibold">{activeBranch.name}</strong></span>
              </div>
            )}

            {/* Añadir Nueva Variación (Colapsable) */}
            <div className="bg-[var(--tt-bg-surface)] p-5 rounded-2xl border border-[var(--tt-border-medium)] mb-8 transition-all">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-[var(--tt-text-main)]">{t("inventory.addVariation")}</h4>
                  <span className="text-[11px] text-[var(--tt-text-muted)]">
                    {isAddFormOpen ? t("collapse_hint_open") : t("collapse_hint_closed")}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddFormOpen(!isAddFormOpen)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--tt-bg-subtle)] hover:bg-[var(--tt-border-subtle)] border border-[var(--tt-border-medium)] text-[var(--tt-text-main)] transition-all cursor-pointer"
                >
                  {isAddFormOpen ? (
                    <>
                      <IconChevronUp className="w-3.5 h-3.5" />
                      <span>{t("collapse_form_btn")}</span>
                    </>
                  ) : (
                    <>
                      <IconChevronDown className="w-3.5 h-3.5" />
                      <span>{t("expand_form_btn")}</span>
                    </>
                  )}
                </button>
              </div>

              {isAddFormOpen && (
                <div className="mt-4 pt-4 border-t border-white/5">
              <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-4">
                <div>
                  <label className="block text-xs font-bold text-gray-4 uppercase tracking-wider mb-2">{t("inventory.language")}</label>
                  <SearchableSelect
                    placeholder={`${t("inventory.language")}...`}
                    options={languages.map(l => ({ value: l.id, label: l.name }))}
                    value={newVariation.languageId}
                    onChange={(val) => setNewVariation({ ...newVariation, languageId: val })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-4 uppercase tracking-wider mb-2">{t("inventory.condition")}</label>
                  <SearchableSelect
                    placeholder={`${t("inventory.condition")}...`}
                    options={conditions.map(c => ({ value: c.id, label: c.displayName || c.name }))}
                    value={newVariation.conditionId}
                    onChange={(val) => setNewVariation({ ...newVariation, conditionId: val })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-4 uppercase tracking-wider mb-2">{t("finish_label")}</label>
                  <SearchableSelect
                    placeholder={t("finish_placeholder")}
                    options={finishes.map(f => ({ value: f.id, label: f.name }))}
                    value={newVariation.finishId}
                    onChange={(val) => setNewVariation({ ...newVariation, finishId: val })}
                  />
                </div>
                <div>
                  <Input
                    label={t("base_price_label", { currency: baseCurrency })}
                    type="number"
                    step="0.01"
                    min="0"
                    value={newVariation.price}
                    onChange={(e) => {
                      const nextVal = Number(e.target.value);
                      setNewVariation({ ...newVariation, price: nextVal });
                      if (isVariantNonDefault && useDevaluationRules && currentDeval.totalMult > 0) {
                        setRefNmEnglishPrice(Number((nextVal / currentDeval.totalMult).toFixed(2)));
                      }
                    }}
                  />
                </div>
                <div>
                  <Input
                    label={t("inventory.stock")}
                    type="number"
                    value={newVariation.stock}
                    onChange={(e) => setNewVariation({ ...newVariation, stock: Number(e.target.value) })}
                  />
                </div>
              </div>

              {/* SPEC-009: Asistente de Devaluación por Juego + Referencia NM/English (siempre opcional, nunca bloquea) */}
              {isVariantNonDefault && (
                <div className="mb-4 p-3.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
                        <IconSliders className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[var(--tt-text-main)] block">
                          {t("use_game_devaluations_title")}
                        </span>
                        <span className="text-[11px] text-[var(--tt-text-muted)] block leading-snug">
                          {useDevaluationRules
                            ? t("use_game_devaluations_on", {
                                pct: Math.round(currentDeval.totalMult * 100),
                                condPct: Math.round(currentDeval.condMult * 100),
                                langPct: Math.round(currentDeval.langMult * 100),
                              })
                            : t("use_game_devaluations_off")}
                        </span>
                      </div>
                    </div>
                    <Switch
                      checked={useDevaluationRules}
                      onChange={(e) => setUseDevaluationRules(e.target.checked)}
                    />
                  </div>

                  {useDevaluationRules && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[var(--tt-border-subtle)] items-center">
                      <div>
                        <Input
                          label={t("ref_nm_en_label", { currency: baseCurrency })}
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder={t("ref_nm_en_placeholder")}
                          value={refNmEnglishPrice || ""}
                          onChange={(e) => {
                            const refVal = Number(e.target.value) || 0;
                            setRefNmEnglishPrice(refVal);
                            setNewVariation((prev) => ({
                              ...prev,
                              price: Number((refVal * currentDeval.totalMult).toFixed(2)),
                            }));
                            // Si el usuario escribe su propia base manual NM/EN, rehabilitar switches por defecto
                            if (priceSourceInfo.kind === "MANUAL") {
                              setPassTapTradeFee(true);
                              setPassMercadoPagoFee(true);
                            }
                          }}
                        />
                      </div>
                      <div className="text-[11px] text-[var(--tt-text-muted)] space-y-1">
                        <div className="flex items-start gap-1.5">
                          <IconInfo className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
                          <span>
                            {priceSourceInfo.kind === "MARKET_PRICE"
                              ? t("price_source_market", { price: priceSourceInfo.price.toFixed(2), currency: baseCurrency })
                              : priceSourceInfo.kind === "STORE_NM_EN"
                              ? t("price_source_store_nm", {
                                  label: priceSourceInfo.label || "English · NM",
                                  price: priceSourceInfo.price.toFixed(2),
                                  currency: baseCurrency,
                                })
                              : priceSourceInfo.kind === "STORE_INFERRED"
                              ? t("price_source_store_inferred", {
                                  label: priceSourceInfo.label || "N/A",
                                  price: priceSourceInfo.price.toFixed(2),
                                  currency: baseCurrency,
                                })
                              : t("price_source_manual")}
                          </span>
                        </div>
                        {(priceSourceInfo.kind === "STORE_NM_EN" || priceSourceInfo.kind === "STORE_INFERRED") && (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium pl-5">
                            {t("derived_grossup_notice")}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Aviso visible también si se añade English+NM inferida desde otra variante existente (INV-4) */}
              {!isVariantNonDefault && priceSourceInfo.kind === "STORE_INFERRED" && (
                <div className="mb-4 flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-700 dark:text-amber-300">
                  <IconInfo className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                  <div>
                    <span className="font-semibold block">
                      {t("price_source_store_inferred", {
                        label: priceSourceInfo.label || "N/A",
                        price: priceSourceInfo.price.toFixed(2),
                        currency: baseCurrency,
                      })}
                    </span>
                    <span>{t("derived_grossup_notice")}</span>
                  </div>
                </div>
              )}

              {/* Ubicación Física (Carpeta / Caja) opcional + Creación Rápida Inline */}
              <div className="mb-4 p-3 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--tt-text-muted)] uppercase tracking-wider mb-1.5">
                    <IconFolder className="w-3.5 h-3.5 text-red-500" />
                    <span>{ts("col_folder")}</span>
                  </label>
                  <select
                    value={newVariation.storageLocationId}
                    onChange={(e) => setNewVariation({ ...newVariation, storageLocationId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-xs text-[var(--tt-text-main)] outline-none focus:border-red-500"
                  >
                    <option value="">{ts("unassigned_title")}</option>
                    {storageLocations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.code ? `[${loc.code}] ` : ""}{loc.name}
                      </option>
                    ))}
                  </select>
                </div>

                {showQuickFolder ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={quickFolderName}
                      onChange={(e) => setQuickFolderName(e.target.value)}
                      placeholder={ts("field_name")}
                      className="px-3 py-2 rounded-lg bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-xs text-[var(--tt-text-main)] outline-none focus:border-red-500 w-48"
                    />
                    <Button size="sm" variant="primary" type="button" onClick={handleCreateQuickFolder}>
                      {tc("save")}
                    </Button>
                    <Button size="sm" variant="secondary" type="button" onClick={() => setShowQuickFolder(false)}>
                      {tc("cancel")}
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowQuickFolder(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-xs font-bold text-[var(--tt-text-main)] hover:border-red-500/50 transition-colors cursor-pointer shrink-0"
                  >
                    <IconPlus className="w-3.5 h-3.5 text-red-500" />
                    <span>{ts("quick_create_folder")}</span>
                  </button>
                )}
              </div>

              {/* Tasa de cambio y Ley del Redondeo */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs mb-3 px-2 gap-2">
                <div className="text-blue-400 font-bold">
                  {t("current_exchange_rate", { currency: baseCurrency, rate: exchangeRate.toLocaleString("es-CL") })}
                </div>
                <div className="text-gray-400 text-[11px]">
                  {t("chilean_vat_model_hint")}
                </div>
              </div>

              {/* Doble Switch Independiente: Comisión TapTrade (10% + IVA) y Comisión Mercado Pago (3.19% + IVA) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-4">
                {/* Switch 1: Comisión TapTrade + IVA */}
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-red/10 border border-red/20 flex items-center justify-center text-red shrink-0">
                      <IconSliders className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-[var(--tt-text-main)] block">
                        {t("switch_tt_title", { pct: PLATFORM_SELLER_COMMISSION_PERCENT })}
                      </span>
                      <span className="text-[11px] text-[var(--tt-text-muted)] block leading-snug">
                        {passTapTradeFee
                          ? t("switch_tt_on_hint", { pct: PLATFORM_SELLER_COMMISSION_PERCENT })
                          : t("switch_tt_off_hint", { pct: PLATFORM_SELLER_COMMISSION_PERCENT })}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className={`text-[11px] font-mono font-bold ${passTapTradeFee ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
                      {passTapTradeFee ? t("switch_state_pass") : t("switch_state_absorb")}
                    </span>
                    <Switch
                      checked={passTapTradeFee}
                      onChange={(e) => setPassTapTradeFee(e.target.checked)}
                    />
                  </div>
                </div>

                {/* Switch 2: Comisión Mercado Pago + IVA */}
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
                      <IconCreditCard className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-[var(--tt-text-main)] block">
                        {t("switch_mp_title", { pct: MERCADOPAGO_RATE_PERCENT_TEXT })}
                      </span>
                      <span className="text-[11px] text-[var(--tt-text-muted)] block leading-snug">
                        {passMercadoPagoFee
                          ? t("switch_mp_on_hint", { pct: MERCADOPAGO_RATE_PERCENT_TEXT })
                          : t("switch_mp_off_hint", { pct: MERCADOPAGO_RATE_PERCENT_TEXT })}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className={`text-[11px] font-mono font-bold ${passMercadoPagoFee ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
                      {passMercadoPagoFee ? t("switch_state_pass") : t("switch_state_absorb")}
                    </span>
                    <Switch
                      checked={passMercadoPagoFee}
                      onChange={(e) => setPassMercadoPagoFee(e.target.checked)}
                    />
                  </div>
                </div>
              </div>

              {/* Tarjetas Desglose Tributario, Comisión TapTrade y Tarifa Est. Mercado Pago */}
              <div className="bg-[var(--tt-bg-surface)] rounded-xl p-4 border border-emerald-500/30 flex flex-col xl:flex-row items-center justify-between gap-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 w-full text-sm">
                  <div>
                    <span className="block text-emerald-600 dark:text-emerald-400 text-xs mb-1 font-bold">{t("final_store_price")}</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold text-lg font-mono">
                      ${formatPriceVal(storePricing.pvp)}
                    </span>
                    <span className="block text-[10px] text-[var(--tt-text-muted)] font-medium">{t("public_pvp_vat")}</span>
                  </div>
                  <div>
                    <span className="block text-amber-600 dark:text-amber-400 text-xs mb-1 font-bold">{t("vat_19_label")}</span>
                    <span className="text-amber-600 dark:text-amber-400 font-bold text-lg font-mono">+${formatPriceVal(storePricing.vatSale)}</span>
                    <span className="block text-[10px] text-[var(--tt-text-muted)] font-medium">{t("fiscal_debit_f29")}</span>
                  </div>
                  <div>
                    <span className="block text-rose-600 dark:text-rose-400 text-xs mb-1 font-bold">
                      {t("taptrade_fee_short", { pct: PLATFORM_SELLER_COMMISSION_PERCENT })}
                    </span>
                    <span className="text-rose-600 dark:text-rose-400 font-bold text-lg font-mono">-${formatPriceVal(storePricing.commissionGross)}</span>
                    <span className="block text-[10px] text-[var(--tt-text-muted)] font-medium">{t("service_invoice_hint")}</span>
                  </div>
                  <div>
                    <span className="block text-sky-600 dark:text-sky-400 text-xs mb-1 font-bold">
                      {t("mp_fee_estimate_label")}
                    </span>
                    <span className="text-sky-600 dark:text-sky-400 font-bold text-lg font-mono">-${formatPriceVal(storePricing.mpFeeEstimateGross)}</span>
                    <span className="block text-[10px] text-[var(--tt-text-muted)] font-medium">{t("mp_fee_estimate_hint")}</span>
                  </div>
                  <div>
                    <span className="block text-[var(--tt-text-main)] text-xs mb-1 font-bold">{t("store_net_payout")}</span>
                    <span className="text-[var(--tt-text-main)] font-bold text-lg font-mono">${formatPriceVal(storePricing.storePayout)}</span>
                    <span className="block text-[10px] text-[var(--tt-text-muted)] font-medium">{t("store_net_mp_hint")}</span>
                  </div>
                </div>
                <div className="w-full xl:w-auto min-w-[120px] shrink-0">
                  <Button variant="success" onClick={handleAddVariation} fullWidth>
                    {t("inventory.add")}
                  </Button>
                </div>
              </div>
            </div>
            )}
            </div>

            {/* Tabla de Variaciones Actuales con Desglose Transparente */}
            <div className="overflow-x-auto rounded-xl border border-[var(--tt-border-medium)]">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-[var(--tt-bg-subtle)] border-b border-[var(--tt-border-medium)]">
                    <th className="p-3 font-bold text-[var(--tt-text-muted)]">{t("inventory.language")}</th>
                    <th className="p-3 font-bold text-[var(--tt-text-muted)]">{t("inventory.condition")}</th>
                    <th className="p-3 font-bold text-[var(--tt-text-muted)]">{t("finish_label")}</th>
                    <th className="p-3 font-bold text-[var(--tt-text-muted)]">{ts("col_folder")}</th>
                    <th className="p-3 font-bold text-[var(--tt-text-muted)]">{t("col_price_currency", { currency: baseCurrency })}</th>
                    <th className="p-3 font-bold text-emerald-600 dark:text-emerald-400">{t("final_store_price")}</th>
                    <th className="p-3 font-bold text-amber-600 dark:text-amber-400">{t("vat_19_label")}</th>
                    <th className="p-3 font-bold text-rose-600 dark:text-rose-400">{t("taptrade_fee_short", { pct: PLATFORM_SELLER_COMMISSION_PERCENT })}</th>
                    <th className="p-3 font-bold text-sky-600 dark:text-sky-400">{t("mp_fee_short")}</th>
                    <th className="p-3 font-bold text-[var(--tt-text-main)]">{t("store_net_payout")}</th>
                    <th className="p-3 font-bold text-[var(--tt-text-muted)]">{t("inventory.stock")}</th>
                    <th className="p-3 font-bold text-[var(--tt-text-muted)] text-center">{t("col_status")}</th>
                    <th className="p-3 font-bold text-[var(--tt-text-muted)] text-center">{tc("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {product.items?.map((item: InventoryItem) => {
                    const rawFinal = Number(item.price) * exchangeRate;
                    const itemPricing = calculateStorePricingBreakdown(
                      rawFinal,
                      true,
                      PLATFORM_SELLER_COMMISSION_NET
                    );
                    return (
                      <tr key={item.id} className="border-b border-[var(--tt-border-subtle)] hover:bg-[var(--tt-bg-subtle)]/50 transition-colors">
                        <td className="p-3 font-medium text-[var(--tt-text-main)]">{item.language?.name || "N/A"}</td>
                        <td className="p-3 text-[var(--tt-text-main)]">
                          {item.condition_rel?.displayName || item.condition_rel?.name || (typeof item.condition === 'object' ? (item.condition as any).displayName || (item.condition as any).name : item.condition) || "N/A"}
                        </td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${item.finish?.name && item.finish.name !== 'Normal' ? 'bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/30' : 'bg-[var(--tt-bg-subtle)] text-[var(--tt-text-muted)] border border-[var(--tt-border-medium)]'}`}>
                            {item.finish?.name || "Normal"}
                          </span>
                        </td>
                        <td className="p-3">
                          <select
                            value={item.storageLocationId || item.storageLocation?.id || ""}
                            onChange={(e) =>
                              handleUpdateItem(
                                item.id,
                                item.price,
                                item.stock,
                                item.isPublished,
                                e.target.value || null
                              )
                            }
                            className="px-2 py-1 rounded-lg bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-xs text-[var(--tt-text-main)] outline-none max-w-[150px]"
                          >
                            <option value="">{ts("unassigned_title")}</option>
                            {storageLocations.map((loc) => (
                              <option key={loc.id} value={loc.id}>
                                {loc.code ? `[${loc.code}] ` : ""}{loc.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-3">
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            className="w-20 rounded border border-[var(--tt-border-medium)] p-1.5 text-xs font-bold text-[var(--tt-text-main)] bg-[var(--tt-bg-surface)] focus:border-blue outline-none"
                            defaultValue={item.price}
                            onBlur={(e) => handleUpdateItem(item.id, Number(e.target.value), item.stock, item.isPublished)}
                          />
                        </td>
                        <td className="p-3 text-emerald-600 dark:text-emerald-400 font-bold font-mono">
                          ${formatPriceVal(itemPricing.pvp)}
                          <span className="block text-[10px] text-[var(--tt-text-muted)] font-normal">{t("pvp_with_vat_short")}</span>
                        </td>
                        <td className="p-3 text-amber-600 dark:text-amber-400 text-xs font-semibold font-mono">
                          +${formatPriceVal(itemPricing.vatSale)}
                          <span className="block text-[10px] text-[var(--tt-text-muted)] font-normal">{t("debit_f29_short")}</span>
                        </td>
                        <td className="p-3 text-rose-600 dark:text-rose-400 text-xs font-semibold font-mono">
                          -${formatPriceVal(itemPricing.commissionGross)}
                          <span className="block text-[10px] text-[var(--tt-text-muted)] font-normal">{PLATFORM_SELLER_COMMISSION_PERCENT}% + IVA</span>
                        </td>
                        <td className="p-3 text-sky-600 dark:text-sky-400 text-xs font-semibold font-mono">
                          -${formatPriceVal(itemPricing.mpFeeEstimateGross)}
                          <span className="block text-[10px] text-[var(--tt-text-muted)] font-normal">~3.19% + IVA</span>
                        </td>
                        <td className="p-3 text-[var(--tt-text-main)] font-bold font-mono">
                          ${formatPriceVal(itemPricing.storePayout)}
                          <span className="block text-[10px] text-[var(--tt-text-muted)] font-normal">{t("to_mp_account_short")}</span>
                        </td>
                        <td className="p-3">
                          <input
                            type="number"
                            className="w-16 rounded-lg border border-[var(--tt-border-medium)] p-1.5 text-xs text-[var(--tt-text-main)] bg-[var(--tt-bg-surface)] focus:border-red focus:outline-none"
                            defaultValue={item.stock}
                            onBlur={(e) => handleUpdateItem(item.id, item.price, Number(e.target.value), item.isPublished)}
                          />
                        </td>
                        <td className="p-3 text-center">
                          <button
                            data-tour="products-publish-switch"
                            onClick={() => handleUpdateItem(item.id, item.price, item.stock, !item.isPublished)}
                            className={`px-3 py-1.5 text-xs font-bold rounded-lg shadow-md transition-all text-white ${item.isPublished ? "bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/40 shadow-emerald-600/30 ring-1 ring-emerald-400/30" : "bg-amber-500 hover:bg-amber-400 border border-amber-300/40 shadow-amber-500/30 ring-1 ring-amber-300/30"}`}
                          >
                            {item.isPublished ? t("status_published") : t("status_paused")}
                          </button>
                        </td>
                        <td className="p-3 text-center">
                          <Button variant="danger" size="sm" onClick={() => confirmDelete(item.id)}>
                            <IconTrash className="w-4 h-4" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-8 flex justify-end">
              <Button
                variant="secondary"
                onClick={onClose}
              >
                {tc("close")}
              </Button>
            </div>
          </>
        )}
      </Modal>

      {/* Modal de confirmación de recálculo de variantes hermanas (SPEC-009) */}
      <SiblingRecalculateModal
        isOpen={siblingProposals.length > 0}
        items={siblingProposals}
        currencyLabel={baseCurrency}
        isSubmitting={isRecalculatingSiblings}
        onConfirm={handleConfirmSiblingRecalc}
        onKeepCurrent={() => setSiblingProposals([])}
      />

      {/* Modal de confirmación de eliminación */}
      <Modal isOpen={!!itemToDelete} onClose={() => setItemToDelete(null)} title={t("confirm_delete_title")}>
        <div className="p-6">
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="w-16 h-16 bg-red/10 border border-red/20 rounded-full flex items-center justify-center text-red">
              <IconAlertTriangle className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-white">{t("delete_variant_q")}</h3>
            <p className="text-gray-4 text-sm">
              {t("delete_variant_confirm_desc")}
            </p>
          </div>
          <div className="flex gap-3 mt-8">
            <Button variant="secondary" className="flex-1" onClick={() => setItemToDelete(null)}>
              {t("cancel_btn")}
            </Button>
            <Button variant="danger" className="flex-1" onClick={handleDeleteItem}>
              {t("yes_delete_btn")}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
