"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useTranslations } from "next-intl";
import { adminFetch } from "@/utils/api";
import { useActiveBranch } from "@/hooks/useActiveBranch";
import { useToast } from "@/hooks/useToast";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import Loader from "@/components/ui/Loader";
import {
  IconFolder,
  IconArchive,
  IconBox,
  IconPlus,
  IconPencil,
  IconTrash,
  IconSearch,
  IconCheck,
  IconX,
  IconAlertTriangle,
  IconStore,
} from "@/components/ui/Icons";

interface StorageLocationItem {
  id: string;
  name: string;
  code: string | null;
  type: "BINDER" | "BOX" | "DISPLAY" | "OTHER";
  color: string;
  description: string | null;
  skuCount: number;
  totalCopies: number;
}

interface StoredCardRow {
  id: string;
  productId: string;
  productName: string;
  imageUrl: string | null;
  expansion: string | null;
  collectorNum: string | null;
  gameName: string | null;
  condition: string;
  language: string;
  finish: string;
  price: number;
  stock: number;
  isPublished: boolean;
  storageLocationId: string | null;
  storageLocation: {
    id: string;
    name: string;
    code: string | null;
    type: string;
    color: string | null;
  } | null;
}

const COLOR_OPTIONS = [
  { key: "red", dot: "bg-red-500" },
  { key: "blue", dot: "bg-blue-500" },
  { key: "emerald", dot: "bg-emerald-500" },
  { key: "amber", dot: "bg-amber-500" },
  { key: "purple", dot: "bg-purple-500" },
  { key: "slate", dot: "bg-slate-500" },
];

function getColorDot(color?: string | null) {
  return COLOR_OPTIONS.find((c) => c.key === color)?.dot || "bg-slate-500";
}

export default function StorageLocationsPage() {
  const t = useTranslations("storage_page");
  const tc = useTranslations("common");
  const { activeBranch, activeBranchId } = useActiveBranch();
  const { showToast } = useToast();

  const [locations, setLocations] = useState<StorageLocationItem[]>([]);
  const [unassigned, setUnassigned] = useState({ skuCount: 0, totalCopies: 0 });
  const [selectedKey, setSelectedKey] = useState<string>("unassigned");
  const [loadingLocations, setLoadingLocations] = useState(true);

  // Cartas dentro de la carpeta seleccionada
  const [items, setItems] = useState<StoredCardRow[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [bulkTargetId, setBulkTargetId] = useState<string>("");
  const [movingBulk, setMovingBulk] = useState(false);

  // Panel inline para buscar y agregar cartas del inventario a la carpeta actual
  const [showAddPanel, setShowAddPanel] = useState(false);
  const [addSearchTerm, setAddSearchTerm] = useState("");
  const [addSearchResults, setAddSearchResults] = useState<StoredCardRow[]>([]);
  const [searchingAdd, setSearchingAdd] = useState(false);

  // Modal Crear / Editar Ubicación
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLoc, setEditingLoc] = useState<StorageLocationItem | null>(null);
  const [savingLoc, setSavingLoc] = useState(false);
  const [formState, setFormState] = useState({
    name: "",
    code: "",
    type: "BINDER" as "BINDER" | "BOX" | "DISPLAY" | "OTHER",
    color: "red",
    description: "",
  });

  const fetchLocations = useCallback(async () => {
    setLoadingLocations(true);
    try {
      const res = await adminFetch("/storage-locations", {}, activeBranchId);
      if (res.ok) {
        const data = await res.json();
        setLocations(data.locations || []);
        setUnassigned(data.unassigned || { skuCount: 0, totalCopies: 0 });
      }
    } catch {
      showToast(t("toast_error"), "error");
    } finally {
      setLoadingLocations(false);
    }
  }, [activeBranchId, showToast, t]);

  const fetchLocationItems = useCallback(
    async (key: string, search: string) => {
      setLoadingItems(true);
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set("search", search.trim());
        params.set("limit", "60");
        const res = await adminFetch(
          `/storage-locations/${encodeURIComponent(key)}/items?${params.toString()}`,
          {},
          activeBranchId
        );
        if (res.ok) {
          const data = await res.json();
          setItems(data.items || []);
        }
      } finally {
        setLoadingItems(false);
      }
    },
    [activeBranchId]
  );

  useEffect(() => {
    fetchLocations();
  }, [fetchLocations]);

  useEffect(() => {
    setSelectedItemIds([]);
    const timer = setTimeout(() => {
      fetchLocationItems(selectedKey, searchTerm);
    }, 220);
    return () => clearTimeout(timer);
  }, [selectedKey, searchTerm, fetchLocationItems]);

  // Búsqueda de cartas del inventario para agregar a la carpeta activa
  useEffect(() => {
    if (!showAddPanel || addSearchTerm.trim().length < 2) {
      setAddSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingAdd(true);
      try {
        const res = await adminFetch(
          `/storage-locations/all/items?search=${encodeURIComponent(addSearchTerm.trim())}&limit=20`,
          {},
          activeBranchId
        );
        if (res.ok) {
          const data = await res.json();
          setAddSearchResults(data.items || []);
        }
      } finally {
        setSearchingAdd(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [showAddPanel, addSearchTerm, activeBranchId]);

  const openCreateModal = () => {
    setEditingLoc(null);
    setFormState({ name: "", code: "", type: "BINDER", color: "red", description: "" });
    setIsModalOpen(true);
  };

  const openEditModal = (loc: StorageLocationItem) => {
    setEditingLoc(loc);
    setFormState({
      name: loc.name,
      code: loc.code || "",
      type: loc.type,
      color: loc.color || "slate",
      description: loc.description || "",
    });
    setIsModalOpen(true);
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim()) return;
    setSavingLoc(true);
    try {
      const endpoint = editingLoc ? `/storage-locations/${editingLoc.id}` : "/storage-locations";
      const method = editingLoc ? "PATCH" : "POST";
      const res = await adminFetch(
        endpoint,
        {
          method,
          body: JSON.stringify({
            name: formState.name.trim(),
            code: formState.code.trim() || undefined,
            type: formState.type,
            color: formState.color,
            description: formState.description.trim() || undefined,
          }),
        },
        activeBranchId
      );

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || t("toast_error"));
      }

      const saved = await res.json();
      showToast(editingLoc ? t("toast_updated") : t("toast_created"), "success");
      setIsModalOpen(false);
      await fetchLocations();
      if (!editingLoc && saved?.id) {
        setSelectedKey(saved.id);
      }
    } catch (err: any) {
      showToast(err.message || t("toast_error"), "error");
    } finally {
      setSavingLoc(false);
    }
  };

  const handleDeleteLocation = async (loc: StorageLocationItem) => {
    if (!window.confirm(t("delete_confirm"))) return;
    try {
      const res = await adminFetch(`/storage-locations/${loc.id}`, { method: "DELETE" }, activeBranchId);
      if (!res.ok) throw new Error(t("toast_error"));
      showToast(t("toast_deleted"), "success");
      if (selectedKey === loc.id) setSelectedKey("unassigned");
      await fetchLocations();
      await fetchLocationItems(selectedKey === loc.id ? "unassigned" : selectedKey, searchTerm);
    } catch (err: any) {
      showToast(err.message || t("toast_error"), "error");
    }
  };

  const executeMove = async (ids: string[], targetId: string | null) => {
    if (ids.length === 0) return;
    setMovingBulk(true);
    try {
      const res = await adminFetch(
        "/storage-locations/assign-bulk",
        {
          method: "POST",
          body: JSON.stringify({
            inventoryItemIds: ids,
            storageLocationId: targetId,
          }),
        },
        activeBranchId
      );
      if (!res.ok) throw new Error(t("toast_error"));
      const data = await res.json();
      showToast(t("toast_moved", { count: data.updatedCount ?? ids.length }), "success");
      setSelectedItemIds([]);
      setBulkTargetId("");
      await Promise.all([fetchLocations(), fetchLocationItems(selectedKey, searchTerm)]);
      if (showAddPanel && addSearchTerm.trim().length >= 2) {
        const refreshRes = await adminFetch(
          `/storage-locations/all/items?search=${encodeURIComponent(addSearchTerm.trim())}&limit=20`,
          {},
          activeBranchId
        );
        if (refreshRes.ok) {
          const d = await refreshRes.json();
          setAddSearchResults(d.items || []);
        }
      }
    } catch (err: any) {
      showToast(err.message || t("toast_error"), "error");
    } finally {
      setMovingBulk(false);
    }
  };

  const toggleSelectAll = () => {
    if (selectedItemIds.length === items.length) {
      setSelectedItemIds([]);
    } else {
      setSelectedItemIds(items.map((i) => i.id));
    }
  };

  const toggleItem = (id: string) => {
    setSelectedItemIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const activeLocationObj = locations.find((l) => l.id === selectedKey) || null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-500 mb-1">
            <IconStore className="w-3.5 h-3.5" />
            <span>{activeBranch?.name || "Sucursal"}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--tt-text-main)]">
            {t("title")}
          </h1>
          <p className="text-sm text-[var(--tt-text-muted)] mt-1 max-w-2xl">
            {t("subtitle")}
          </p>
        </div>
        <Button variant="primary" onClick={openCreateModal}>
          <IconPlus className="w-4 h-4 mr-2" />
          {t("new_location_btn")}
        </Button>
      </div>

      {/* Layout de 2 columnas: Lista de Carpetas/Cajas + Contenido de la Carpeta */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLUMNA IZQUIERDA: Bandeja Sin Asignar + Carpetas */}
        <div className="lg:col-span-4 space-y-3">
          {/* Bandeja fija: Sin asignar (Compras POS / Pendientes) */}
          <button
            type="button"
            onClick={() => {
              setSelectedKey("unassigned");
              setShowAddPanel(false);
            }}
            className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer ${
              selectedKey === "unassigned"
                ? "bg-amber-500/10 border-amber-500/60 shadow-md ring-1 ring-amber-500/30"
                : "bg-[var(--tt-bg-surface)] border-[var(--tt-border-medium)] hover:border-amber-500/40"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center shrink-0">
                  <IconAlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-sm text-[var(--tt-text-main)]">
                    {t("unassigned_title")}
                  </p>
                  <p className="text-[11px] text-[var(--tt-text-muted)]">{t("unassigned_hint")}</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                {unassigned.skuCount}
              </span>
            </div>
            <p className="text-[11px] text-[var(--tt-text-muted)] mt-2 font-mono">
              {t("copies_count", { skus: unassigned.skuCount, copies: unassigned.totalCopies })}
            </p>
          </button>

          <div className="pt-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--tt-text-muted)] px-1 mb-2">
              {t("locations_heading")} ({locations.length})
            </h2>

            {loadingLocations ? (
              <div className="p-8 flex justify-center">
                <Loader />
              </div>
            ) : locations.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[var(--tt-bg-surface)] border border-dashed border-[var(--tt-border-medium)] text-center text-xs text-[var(--tt-text-muted)]">
                {t("empty_locations")}
              </div>
            ) : (
              <div className="space-y-2">
                {locations.map((loc) => {
                  const isActive = selectedKey === loc.id;
                  return (
                    <div
                      key={loc.id}
                      onClick={() => setSelectedKey(loc.id)}
                      className={`group p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        isActive
                          ? "bg-[var(--tt-bg-surface)] border-red-500/70 shadow-md ring-1 ring-red-500/20"
                          : "bg-[var(--tt-bg-surface)] border-[var(--tt-border-medium)] hover:border-red-500/40"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] flex items-center justify-center shrink-0 relative">
                            {loc.type === "BOX" ? (
                              <IconArchive className="w-4 h-4 text-[var(--tt-text-main)]" />
                            ) : loc.type === "DISPLAY" ? (
                              <IconBox className="w-4 h-4 text-[var(--tt-text-main)]" />
                            ) : (
                              <IconFolder className="w-4 h-4 text-[var(--tt-text-main)]" />
                            )}
                            <span
                              className={`w-2.5 h-2.5 rounded-full absolute -top-1 -right-1 ring-2 ring-[var(--tt-bg-surface)] ${getColorDot(loc.color)}`}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-sm text-[var(--tt-text-main)] truncate">
                                {loc.name}
                              </span>
                              {loc.code && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-[var(--tt-text-muted)]">
                                  {loc.code}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--tt-text-muted)] mt-0.5 font-mono">
                              {t("copies_count", { skus: loc.skuCount, copies: loc.totalCopies })}
                            </p>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openEditModal(loc)}
                            className="p-1.5 rounded-lg text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] hover:bg-[var(--tt-bg-subtle)] transition-colors cursor-pointer"
                            title={tc("edit")}
                          >
                            <IconPencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLocation(loc)}
                            className="p-1.5 rounded-lg text-[var(--tt-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                            title={tc("delete")}
                          >
                            <IconTrash className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* COLUMNA DERECHA: Cartas dentro de la carpeta seleccionada + Movimiento en bloque */}
        <div className="lg:col-span-8 rounded-3xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] p-5 sm:p-6 space-y-5 shadow-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--tt-border-subtle)]">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-[var(--tt-text-main)]">
                  {activeLocationObj ? activeLocationObj.name : t("unassigned_title")}
                </h2>
                {activeLocationObj?.code && (
                  <span className="px-2 py-0.5 rounded-lg text-xs font-mono font-bold bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-[var(--tt-text-muted)]">
                    {activeLocationObj.code}
                  </span>
                )}
              </div>
              {activeLocationObj?.description && (
                <p className="text-xs text-[var(--tt-text-muted)] mt-0.5">
                  {activeLocationObj.description}
                </p>
              )}
            </div>

            {activeLocationObj && (
              <Button
                variant={showAddPanel ? "secondary" : "primary"}
                onClick={() => {
                  setShowAddPanel((v) => !v);
                  setAddSearchTerm("");
                  setAddSearchResults([]);
                }}
              >
                {showAddPanel ? (
                  <IconX className="w-4 h-4 mr-1.5" />
                ) : (
                  <IconPlus className="w-4 h-4 mr-1.5" />
                )}
                {t("add_cards_btn")}
              </Button>
            )}
          </div>

          {/* Panel inline para agregar cartas del inventario directo a esta carpeta */}
          {showAddPanel && activeLocationObj && (
            <div className="p-4 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] space-y-3">
              <div className="relative">
                <IconSearch className="w-4 h-4 text-[var(--tt-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={addSearchTerm}
                  onChange={(e) => setAddSearchTerm(e.target.value)}
                  placeholder={t("add_cards_placeholder")}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red-500"
                />
              </div>

              {searchingAdd ? (
                <p className="text-xs text-[var(--tt-text-muted)] px-1">{tc("loading")}</p>
              ) : addSearchResults.length > 0 ? (
                <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                  {addSearchResults.map((card) => {
                    const alreadyHere = card.storageLocationId === activeLocationObj.id;
                    return (
                      <div
                        key={card.id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-subtle)]"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--tt-text-main)] truncate">
                            {card.productName}
                          </p>
                          <p className="text-[11px] text-[var(--tt-text-muted)]">
                            {card.expansion ? `${card.expansion} · ` : ""}
                            {card.condition} · {card.language} · {card.finish} · Stock: {card.stock}
                            {card.storageLocation && !alreadyHere
                              ? ` · ${t("currently_in", { name: card.storageLocation.name })}`
                              : ""}
                          </p>
                        </div>
                        {alreadyHere ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold shrink-0">
                            <IconCheck className="w-3.5 h-3.5" />
                            OK
                          </span>
                        ) : (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={movingBulk}
                            onClick={() => executeMove([card.id], activeLocationObj.id)}
                          >
                            {t("move_here_btn")}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          )}

          {/* Buscador + Barra de Movimiento en Bloque */}
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1">
              <IconSearch className="w-4 h-4 text-[var(--tt-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t("search_placeholder")}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red-500"
              />
            </div>

            {selectedItemIds.length > 0 && (
              <div className="flex items-center gap-2 p-2 rounded-xl bg-red-500/10 border border-red-500/30">
                <span className="text-xs font-bold text-red-600 dark:text-red-400 px-1 whitespace-nowrap">
                  {t("selected_count", { count: selectedItemIds.length })}
                </span>
                <select
                  value={bulkTargetId}
                  onChange={(e) => setBulkTargetId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-xs text-[var(--tt-text-main)] outline-none"
                >
                  <option value="">{t("move_to_placeholder")}</option>
                  <option value="__UNASSIGN__">{t("unassign_option")}</option>
                  {locations
                    .filter((l) => l.id !== selectedKey)
                    .map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code ? `[${l.code}] ` : ""}{l.name}
                      </option>
                    ))}
                </select>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!bulkTargetId || movingBulk}
                  onClick={() =>
                    executeMove(
                      selectedItemIds,
                      bulkTargetId === "__UNASSIGN__" ? null : bulkTargetId
                    )
                  }
                >
                  {t("apply_move_btn")}
                </Button>
              </div>
            )}
          </div>

          {/* Tabla de cartas dentro de la ubicación */}
          {loadingItems ? (
            <div className="py-12 flex justify-center">
              <Loader />
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--tt-text-muted)]">
              {t("empty_folder")}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[var(--tt-border-medium)]">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-[var(--tt-bg-subtle)] border-b border-[var(--tt-border-medium)] text-xs uppercase text-[var(--tt-text-muted)]">
                    <th className="p-3 w-10">
                      <input
                        type="checkbox"
                        checked={items.length > 0 && selectedItemIds.length === items.length}
                        onChange={toggleSelectAll}
                        className="rounded cursor-pointer"
                      />
                    </th>
                    <th className="p-3">{t("col_card")}</th>
                    <th className="p-3 text-center">{t("col_stock")}</th>
                    <th className="p-3 text-right">{tc("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr
                      key={item.id}
                      className="border-b border-[var(--tt-border-subtle)] hover:bg-[var(--tt-bg-subtle)]/50 transition-colors"
                    >
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedItemIds.includes(item.id)}
                          onChange={() => toggleItem(item.id)}
                          className="rounded cursor-pointer"
                        />
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.productName}
                              className="w-9 h-12 object-cover rounded-md border border-[var(--tt-border-medium)] shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-12 rounded-md bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-[var(--tt-text-main)] truncate">
                              {item.productName}
                            </p>
                            <p className="text-xs text-[var(--tt-text-muted)]">
                              {item.expansion ? `${item.expansion}` : ""}
                              {item.collectorNum ? ` #${item.collectorNum}` : ""} · {item.condition} ·{" "}
                              {item.language} · {item.finish}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-center font-mono font-bold text-[var(--tt-text-main)]">
                        {item.stock}
                      </td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <select
                            value={item.storageLocationId || ""}
                            onChange={(e) => executeMove([item.id], e.target.value || null)}
                            disabled={movingBulk}
                            className="px-2 py-1 rounded-lg bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-xs text-[var(--tt-text-main)] outline-none max-w-[170px]"
                          >
                            <option value="">{t("unassigned_title")}</option>
                            {locations.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.code ? `[${l.code}] ` : ""}{l.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal Crear / Editar Carpeta o Caja */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingLoc ? t("modal_edit_title") : t("modal_create_title")}
      >
        <form onSubmit={handleSaveLocation} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-[var(--tt-text-muted)] block mb-1.5">
              {t("field_name")} *
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={formState.name}
              onChange={(e) => setFormState((p) => ({ ...p, name: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-[var(--tt-text-muted)] block mb-1.5">
                {t("field_code")}
              </label>
              <input
                type="text"
                maxLength={24}
                value={formState.code}
                onChange={(e) => setFormState((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm font-mono text-[var(--tt-text-main)] outline-none focus:border-red-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-[var(--tt-text-muted)] block mb-1.5">
                {t("field_type")}
              </label>
              <select
                value={formState.type}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, type: e.target.value as any }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red-500"
              >
                <option value="BINDER">{t("type_BINDER")}</option>
                <option value="BOX">{t("type_BOX")}</option>
                <option value="DISPLAY">{t("type_DISPLAY")}</option>
                <option value="OTHER">{t("type_OTHER")}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-[var(--tt-text-muted)] block mb-1.5">
              {t("field_color")}
            </label>
            <div className="flex items-center gap-2.5">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setFormState((p) => ({ ...p, color: c.key }))}
                  className={`w-7 h-7 rounded-full ${c.dot} transition-transform cursor-pointer ${
                    formState.color === c.key
                      ? "scale-110 ring-2 ring-offset-2 ring-[var(--tt-text-main)] ring-offset-[var(--tt-bg-surface)]"
                      : "opacity-65 hover:opacity-100"
                  }`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-[var(--tt-text-muted)] block mb-1.5">
              {t("field_desc")}
            </label>
            <textarea
              rows={2}
              maxLength={240}
              value={formState.description}
              onChange={(e) => setFormState((p) => ({ ...p, description: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red-500 resize-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
              {tc("cancel")}
            </Button>
            <Button type="submit" variant="primary" isLoading={savingLoc}>
              {t("save_btn")}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
