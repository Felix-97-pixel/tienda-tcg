"use client";
import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { IconRefresh, IconInfo, IconCheck } from "@/components/ui/Icons";
import type { SiblingRecalculationCandidate } from "@/utils/tcgPrices";

export interface SiblingRecalculateModalProps {
  isOpen: boolean;
  items: SiblingRecalculationCandidate[];
  currencyLabel?: string;
  isSubmitting?: boolean;
  onConfirm: (selected: { id: string; price: number }[]) => Promise<void> | void;
  onKeepCurrent: () => void;
}

export default function SiblingRecalculateModal({
  isOpen,
  items,
  currencyLabel = "USD",
  isSubmitting = false,
  onConfirm,
  onKeepCurrent,
}: SiblingRecalculateModalProps) {
  const t = useTranslations("products");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (isOpen) {
      setSelectedIds(new Set(items.map((i) => i.inventoryItemId)));
    }
  }, [isOpen, items]);

  const allSelected = items.length > 0 && selectedIds.size === items.length;

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((i) => i.inventoryItemId)));
    }
  };

  const handleConfirm = async () => {
    const payload = items
      .filter((i) => selectedIds.has(i.inventoryItemId))
      .map((i) => ({ id: i.inventoryItemId, price: i.suggestedPrice }));
    if (payload.length === 0) {
      onKeepCurrent();
      return;
    }
    await onConfirm(payload);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onKeepCurrent}
      title={t("sibling_recalc_title")}
      maxWidth="4xl"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-4 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)]">
          <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
            <IconRefresh className="w-4 h-4" />
          </div>
          <div className="text-xs leading-relaxed">
            <p className="font-bold text-[var(--tt-text-main)] mb-1">
              {t("sibling_recalc_subtitle", { count: items.length })}
            </p>
            <p className="text-[var(--tt-text-muted)]">
              {t("sibling_recalc_desc")}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={toggleAll}
            className="text-xs font-bold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
          >
            {allSelected ? t("sibling_recalc_unselect_all") : t("sibling_recalc_select_all")}
          </button>
          <span className="text-xs font-mono text-[var(--tt-text-muted)]">
            {t("sibling_recalc_selected_count", { selected: selectedIds.size, total: items.length })}
          </span>
        </div>

        <div className="max-h-[340px] overflow-y-auto rounded-xl border border-[var(--tt-border-medium)]">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[var(--tt-bg-subtle)] border-b border-[var(--tt-border-medium)] z-10">
              <tr>
                <th className="p-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    aria-label={t("sibling_recalc_select_all")}
                    className="rounded border-[var(--tt-border-medium)] accent-red-600 cursor-pointer"
                  />
                </th>
                <th className="p-3 font-bold text-[var(--tt-text-muted)]">{t("sibling_recalc_col_card")}</th>
                <th className="p-3 font-bold text-[var(--tt-text-muted)]">{t("sibling_recalc_col_variant")}</th>
                <th className="p-3 font-bold text-[var(--tt-text-muted)]">{t("sibling_recalc_col_source")}</th>
                <th className="p-3 font-bold text-[var(--tt-text-muted)] text-right">{t("sibling_recalc_col_current", { currency: currencyLabel })}</th>
                <th className="p-3 font-bold text-emerald-600 dark:text-emerald-400 text-right">{t("sibling_recalc_col_suggested", { currency: currencyLabel })}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tt-border-subtle)] bg-[var(--tt-bg-surface)]">
              {items.map((item) => {
                const checked = selectedIds.has(item.inventoryItemId);
                return (
                  <tr
                    key={item.inventoryItemId}
                    onClick={() => toggleItem(item.inventoryItemId)}
                    className={`cursor-pointer transition-colors ${
                      checked
                        ? "bg-emerald-500/[0.05] dark:bg-emerald-500/[0.08]"
                        : "hover:bg-[var(--tt-bg-subtle)]"
                    }`}
                  >
                    <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(item.inventoryItemId)}
                        className="rounded border-[var(--tt-border-medium)] accent-red-600 cursor-pointer"
                      />
                    </td>
                    <td className="p-3 font-bold text-[var(--tt-text-main)]">
                      <div>{item.productName}</div>
                      <span className="text-[10px] font-medium text-[var(--tt-text-muted)]">
                        {item.finishName}
                      </span>
                    </td>
                    <td className="p-3 text-[var(--tt-text-main)]">
                      <span className="font-semibold">{item.languageName}</span> · {item.conditionName}
                      <span className="block text-[10px] font-mono text-[var(--tt-text-muted)]">
                        {Math.round(item.multiplierApplied * 100)}%
                      </span>
                    </td>
                    <td className="p-3 text-[var(--tt-text-muted)] font-mono text-[11px]">
                      {item.sourceVariantLabel}
                    </td>
                    <td className="p-3 text-right font-mono text-[var(--tt-text-muted)] line-through">
                      ${item.currentPrice.toFixed(2)}
                    </td>
                    <td className="p-3 text-right font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                      ${item.suggestedPrice.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[var(--tt-text-muted)] px-1">
          <IconInfo className="w-3.5 h-3.5 shrink-0 text-sky-500" />
          <span>{t("sibling_recalc_no_double_grossup_note")}</span>
        </div>

        <div className="flex flex-col sm:flex-row justify-end gap-3 pt-2 border-t border-[var(--tt-border-subtle)]">
          <Button
            type="button"
            variant="secondary"
            onClick={onKeepCurrent}
            disabled={isSubmitting}
          >
            {t("sibling_recalc_keep_btn")}
          </Button>
          <Button
            type="button"
            variant="success"
            onClick={handleConfirm}
            isLoading={isSubmitting}
            disabled={selectedIds.size === 0}
          >
            <IconCheck className="w-4 h-4 mr-1.5" />
            {t("sibling_recalc_apply_btn", { count: selectedIds.size })}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
