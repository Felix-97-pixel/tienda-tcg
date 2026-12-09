export interface OrderItem {
  id: string;
  productName: string;
  quantity: number;
  unitPrice: string;
  productId?: string;
  inventoryItemId?: string | null;
  imageUrl?: string | null;
  expansion?: string | null;
  rarity?: string | null;
  collectorNum?: string | null;
  game?: string | null;
  condition?: string | null;
  language?: string | null;
  finish?: string | null;
  storageLocation?: {
    id: string | null;
    name: string;
    code?: string | null;
    type?: string;
    color?: string | null;
  } | null;
}

export interface DispatchEvidenceData {
  id: string;
  vendorOrderId: string;
  contentPhotoUrl: string;
  packagingPhotoUrl: string;
  packagePhotoUrl: string;
  capturedAt: string;
}

export interface VendorOrderData {
  id: string;
  storeId?: string;
  shippingCost?: string | number;
  subtotal?: string | number;
  status: string;
  deliveryStatus?: string | null; // "PENDING_DISPATCH" | "DISPATCHED" | "DELIVERED"
  shippingCourier?: string | null; // "STARKEN" | "CHILEXPRESS" | "CORREOS_CHILE" | "BLUE_EXPRESS" | "RETIRO_TIENDA"
  shippingProvider?: {
    id: string;
    name: string;
    price?: number | string;
  } | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  dispatchedAt?: string | null;
  store: { id: string; name: string };
  items: OrderItem[];
  evidence?: DispatchEvidenceData | null;
}

export interface Order {
  id: string;
  buyOrder: string;
  name: string;
  email: string;
  phone?: string;
  city?: string;
  totalAmount: string;
  status: string;
  createdAt: string;
  notes?: string;
  vendorOrders: VendorOrderData[];
  payment?: {
    status: string;
    authCode?: string;
    cardLast4?: string;
  } | null;
}
