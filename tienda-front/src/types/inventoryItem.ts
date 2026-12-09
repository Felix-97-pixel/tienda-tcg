export interface StorageLocationSummary {
  id: string | null;
  name: string;
  code?: string | null;
  type?: 'BINDER' | 'BOX' | 'DISPLAY' | 'OTHER' | string;
  color?: string | null;
}

export interface InventoryItem {
  id: string;
  price: number;
  stock: number;
  condition: string | { name: string; displayName?: string | null };
  finishId?: string;
  languageId?: string;
  conditionId?: string;
  storageLocationId?: string | null;
  storageLocation?: StorageLocationSummary | null;
  language?: { name: string };
  condition_rel?: { name: string; displayName?: string | null };
  finish?: { name: string };
  isPublished?: boolean;
  createdAt?: string;
  updatedAt?: string;
  store?: {
    id: string;
    name: string;
    subdomain?: string;
    pickupEnabled?: boolean | null;
    pickupAddress?: string | null;
    pickupSchedule?: string | null;
    shipping?: Array<{
      id?: string;
      name: string;
      price?: number;
      isActive?: boolean;
    }>;
  };
}
