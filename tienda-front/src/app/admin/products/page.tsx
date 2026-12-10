"use client";
import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { useAdminProducts } from "@/app/admin/_components/hooks/useAdminProducts";
import { useProductMetadata } from "@/app/admin/_components/hooks/useProductMetadata";
import { Product } from "@/types/product";

// Componentes Extraídos
import ProductFilters from "@/app/admin/_components/Products/ProductFilters";
import ProductTable from "@/app/admin/_components/Products/ProductTable";
import dynamic from "next/dynamic";

const InventoryModal = dynamic(() => import("@/app/admin/_components/Products/InventoryModal"), { ssr: false });
const BulkUploadModal = dynamic(() => import("@/app/admin/_components/Products/BulkUploadModal"), { ssr: false });
const BulkPublishConfirmModal = dynamic(() => import("@/app/admin/_components/Products/BulkPublishConfirmModal"), { ssr: false });
const GlobalCatalogSearchModal = dynamic(() => import("@/app/admin/_components/Products/GlobalCatalogSearchModal"), { ssr: false });
import { Button } from "@/components/ui/Button";
import { IconAlertTriangle, IconRefresh } from "@/components/ui/Icons";

export default function StoreAdminProducts() {
  const t = useTranslations("products");

  // Hook de Datos (Maneja productos, búsqueda, paginación)
  const {
    products, loading, error, refresh,
    searchTerm, setSearchTerm,
    selectedCategory, setSelectedCategory,
    selectedExpansion, setSelectedExpansion,
    publishState, setPublishState,
    page, setPage, totalPages
  } = useAdminProducts(true, true);

  // Hook de Metadatos (Maneja categorías y expansiones dinámicamente)
  const { categories, modalCategories, expansions } = useProductMetadata(true, selectedCategory);

  // Estados de Modales
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [isInventoryOpen, setIsInventoryOpen] = useState(false);
  const [isConfirmPublishOpen, setIsConfirmPublishOpen] = useState(false);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);

  // Ítem Seleccionado para Modal
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  return (
    <div className="space-y-5 pb-24 w-full min-w-0">
      {/* Header Responsive */}
      <div className="flex flex-col gap-4 2xl:flex-row 2xl:items-center 2xl:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Mi Inventario
          </h1>
          <p className="text-gray-4 text-xs sm:text-sm mt-1">
            Revisa y gestiona las cartas que actualmente tienes en tu inventario.
          </p>
        </div>

        {/* Action Buttons: 
            - Móvil y tablet pequeña (< md): Lista apilada completa (100% de ancho cada botón, simétrico y táctil)
            - Tablet y desktop mediano (md a < 2xl): Cuadrícula simétrica 2x2 (cada botón toma exactamente el 50%)
            - Desktop XL (2xl+): Una sola fila horizontal alineada al contenido
        */}
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:flex 2xl:items-center gap-2.5 sm:gap-3 w-full 2xl:w-auto">
          <div data-tour="btn-add-product">
            <Button
              variant="success"
              className="w-full 2xl:w-auto text-xs font-bold text-center justify-center !py-2.5 whitespace-nowrap"
              onClick={() => setIsGlobalSearchOpen(true)}
            >
              Añadir Producto
            </Button>
          </div>
          <div data-tour="products-publish-switch">
            <Button
              variant="secondary"
              className="w-full 2xl:w-auto text-xs font-bold text-center justify-center !py-2.5 whitespace-nowrap"
              onClick={() => setIsConfirmPublishOpen(true)}
            >
              Publicar Todo lo Pausado
            </Button>
          </div>
          <Button
            variant="secondary"
            className="w-full 2xl:w-auto text-xs font-bold text-center justify-center !py-2.5 whitespace-nowrap"
            onClick={() => setIsBulkOpen(true)}
          >
            {t("bulkUpload")}
          </Button>
        </div>
      </div>

      {/* Filtros */}
      <div data-tour="products-search-filters">
        <ProductFilters
          searchTerm={searchTerm} onSearchChange={setSearchTerm}
          selectedCategory={selectedCategory} onCategoryChange={setSelectedCategory}
          selectedExpansion={selectedExpansion} onExpansionChange={setSelectedExpansion}
          categories={categories}
          expansions={expansions}
          publishState={publishState}
          onPublishStateChange={setPublishState}
        />
      </div>

      {/* Alerta de error de carga (nunca ocultar fallos HTTP como tabla vacía) */}
      {error && (
        <div className="p-4 rounded-2xl bg-[var(--tt-bg-surface)] border border-red/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-red/10 border border-red/25 flex items-center justify-center text-red shrink-0">
              <IconAlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[var(--tt-text-main)]">
                {t("inventory_load_error_title")}
              </p>
              <p className="text-xs text-[var(--tt-text-muted)] mt-0.5">
                {t("inventory_load_error_desc")}
              </p>
              <p className="text-[11px] font-mono text-red mt-1">{error}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            onClick={refresh}
            className="inline-flex items-center gap-2 text-xs shrink-0"
          >
            <IconRefresh className="w-4 h-4" />
            <span>{t("retry_load_btn")}</span>
          </Button>
        </div>
      )}

      {/* Tabla Principal */}
      <ProductTable
        products={products}
        loading={loading}
        onInventory={(p) => { setSelectedProduct(p); setIsInventoryOpen(true); }}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
      />

      {/* Modales */}
      <InventoryModal
        isOpen={isInventoryOpen}
        onClose={() => setIsInventoryOpen(false)}
        product={selectedProduct}
        onSuccess={refresh}
      />

      <BulkUploadModal
        isOpen={isBulkOpen}
        onClose={() => setIsBulkOpen(false)}
        categories={modalCategories}
        onSuccess={refresh}
      />

      <BulkPublishConfirmModal
        isOpen={isConfirmPublishOpen}
        onClose={() => setIsConfirmPublishOpen(false)}
        onSuccess={refresh}
      />

      <GlobalCatalogSearchModal
        isOpen={isGlobalSearchOpen}
        onClose={() => setIsGlobalSearchOpen(false)}
        mode="singles"
        onSelectProduct={(product) => {
          setIsGlobalSearchOpen(false);
          setSelectedProduct(product);
          setIsInventoryOpen(true);
        }}
      />
    </div>
  );
}
