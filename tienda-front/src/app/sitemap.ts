import type { MetadataRoute } from "next";
import { API_URL } from "@/utils/api";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://taptrade.cl").replace(/\/$/, "");

async function fetchJsonSafe<T>(url: string, timeoutMs = 5000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${SITE_URL}/shop`, lastModified: now, changeFrequency: "hourly", priority: 0.95 },
    { url: `${SITE_URL}/stores`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/landing`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/register-store`, lastModified: now, changeFrequency: "monthly", priority: 0.75 },
    { url: `${SITE_URL}/sell-cards`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/terms-and-conditions`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/privacy-policy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];

  // INV-6: Consultas resilientes; nunca rompen el build si la API no está disponible.
  const [storesRaw, productsRaw] = await Promise.all([
    fetchJsonSafe<Array<{ subdomain?: string; updatedAt?: string }>>(`${API_URL}/stores/public`),
    fetchJsonSafe<{ data?: Array<{ slug?: string; updatedAt?: string }> } | Array<{ slug?: string; updatedAt?: string }>>(
      `${API_URL}/products?limit=200&inStockOnly=true`
    ),
  ]);

  const storeEntries: MetadataRoute.Sitemap = Array.isArray(storesRaw)
    ? storesRaw
        .filter((s) => Boolean(s?.subdomain))
        .map((s) => ({
          url: `${SITE_URL}/shop/store/${encodeURIComponent(String(s.subdomain))}`,
          lastModified: s.updatedAt ? new Date(s.updatedAt) : now,
          changeFrequency: "daily" as const,
          priority: 0.85,
        }))
    : [];

  const productList = Array.isArray(productsRaw)
    ? productsRaw
    : Array.isArray(productsRaw?.data)
    ? productsRaw.data
    : [];

  const productEntries: MetadataRoute.Sitemap = productList
    .filter((p) => Boolean(p?.slug))
    .map((p) => ({
      url: `${SITE_URL}/shop-details/${encodeURIComponent(String(p.slug))}`,
      lastModified: p.updatedAt ? new Date(p.updatedAt) : now,
      changeFrequency: "daily" as const,
      priority: 0.75,
    }));

  return [...staticRoutes, ...storeEntries, ...productEntries];
}
