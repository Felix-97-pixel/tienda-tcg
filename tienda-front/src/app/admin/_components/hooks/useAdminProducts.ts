"use client";
import { useState, useEffect, useCallback } from "react";
import { API_URL, adminFetch } from "@/utils/api";
import { Product } from "@/types/product";
import { useActiveBranch } from "@/hooks/useActiveBranch";

export function useAdminProducts(initialInventoryOnly: boolean = false, isTcg?: boolean, initialBuylistOnly: boolean = false) {
  const { activeBranchId } = useActiveBranch();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedExpansion, setSelectedExpansion] = useState("");
  const [publishState, setPublishState] = useState("all");
  const [buylistState, setBuylistState] = useState("all");
  const [isInventoryOnly, setIsInventoryOnly] = useState(initialInventoryOnly);
  const [isBuylistOnly, setIsBuylistOnly] = useState(initialBuylistOnly);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const url = new URL(`${API_URL}/products`);
      url.searchParams.append("page", page.toString());
      url.searchParams.append("limit", "20");
      if (activeBranchId) url.searchParams.append("storeId", activeBranchId);
      if (searchTerm) url.searchParams.append("search", searchTerm);
      if (selectedCategory) url.searchParams.append("category", selectedCategory);
      if (selectedExpansion) url.searchParams.append("expansion", selectedExpansion);
      if (publishState !== "all" && !isBuylistOnly) url.searchParams.append("publishState", publishState);
      if (isInventoryOnly) url.searchParams.append("inventoryOnly", "true");
      if (isBuylistOnly) url.searchParams.append("buylistOnly", "true");
      if (!isInventoryOnly && !isBuylistOnly) url.searchParams.append("adminCatalog", "true");
      if (buylistState !== "all" && isBuylistOnly) url.searchParams.append("buylistState", buylistState);
      if (isTcg !== undefined) url.searchParams.append("isTcg", isTcg.toString());

      const res = await adminFetch(url.toString(), {}, activeBranchId);
      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const errBody = await res.json();
          if (errBody?.message) {
            detail = `HTTP ${res.status}: ${Array.isArray(errBody.message) ? errBody.message.join(", ") : errBody.message}`;
          }
        } catch {
          // ignore non-JSON error body
        }
        throw new Error(detail);
      }
      const data = await res.json();
      setProducts(data.data || []);
      setTotalPages(data.meta?.totalPages || 1);
    } catch (err: any) {
      const msg = err?.message || "Error de conexión";
      console.error("[AdminProducts] Error fetching products:", msg, err);
      setProducts([]);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [page, searchTerm, selectedCategory, selectedExpansion, publishState, isInventoryOnly, isBuylistOnly, buylistState, isTcg, activeBranchId]);

  useEffect(() => {
    const timeoutId = setTimeout(fetchProducts, 400);
    return () => clearTimeout(timeoutId);
  }, [fetchProducts]);

  // Reset to page 1 when filters or active branch change
  useEffect(() => {
    setPage(1);
  }, [searchTerm, selectedCategory, selectedExpansion, publishState, buylistState, isInventoryOnly, isBuylistOnly, activeBranchId]);

  return {
    products,
    setProducts,
    loading,
    error,
    searchTerm,
    setSearchTerm,
    selectedCategory,
    setSelectedCategory,
    selectedExpansion,
    setSelectedExpansion,
    publishState,
    setPublishState,
    buylistState,
    setBuylistState,
    isInventoryOnly,
    setIsInventoryOnly,
    isBuylistOnly,
    setIsBuylistOnly,
    page,
    setPage,
    totalPages,
    refresh: fetchProducts,
    activeBranchId,
  };
}
