"use client";
import React, { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useDispatch } from "react-redux";
import { useTranslations } from "next-intl";
import { removeAllItemsFromCart } from "@/redux/features/cart-slice";
import { API_URL } from "@/utils/api";
import { IconBox, IconStore, IconCheck, IconX, IconClock } from "@/components/ui/Icons";

type OrderDetail = {
  id: string;
  buyOrder: string;
  email: string;
  name: string;
  totalAmount: string;
  productsTotal?: string | number;
  shippingTotal?: string | number;
  serviceFeeGross?: string | number;
  status: string;
  createdAt: string;
  vendorOrders: {
    id: string;
    store: { id: string; name: string };
    sellerRut?: string;
    sellerLegalName?: string;
    subtotal: string | number;
    shippingCost: string | number;
    items: {
      id: string;
      productName: string;
      quantity: number;
      unitPrice: string;
    }[];
  }[];
  payment?: {
    authCode?: string;
    cardLast4?: string;
    paymentType?: string;
    installments?: number;
  } | null;
};

type Status = "success" | "pending" | "failed" | "cancelled" | "timeout" | "error" | "loading";

function normalizeMpStatus(rawStatus: string | null, collectionStatus: string | null): Status | null {
  const value = (rawStatus || collectionStatus || "").toLowerCase().trim();
  if (!value) return null;
  if (value === "approved" || value === "success") return "success";
  if (value === "pending" || value === "in_process" || value === "authorized") return "pending";
  if (value === "cancelled") return "cancelled";
  if (value === "timeout") return "timeout";
  if (value === "rejected" || value === "failed" || value === "null") return "failed";
  return null;
}

const PaymentResultPage = () => {
  const t = useTranslations("checkout.result");
  const searchParams = useSearchParams();
  const router = useRouter();
  const dispatch = useDispatch();

  const tokenWs = searchParams.get("token_ws");
  const tbkToken = searchParams.get("TBK_TOKEN");
  const tbkOrdenCompra = searchParams.get("TBK_ORDEN_COMPRA");
  const tbkIdSesion = searchParams.get("TBK_ID_SESION");
  const statusParam = searchParams.get("status") as Status | null;
  const orderId = searchParams.get("orderId");

  // Parámetros oficiales devueltos por Mercado Pago Checkout Pro en las back_urls
  const mpPaymentId = searchParams.get("payment_id") || searchParams.get("collection_id");
  const mpCollectionStatus = searchParams.get("collection_status");
  const mpStatus = searchParams.get("status");
  const mpExternalReference = searchParams.get("external_reference");
  const mpMerchantOrderId = searchParams.get("merchant_order_id");
  const mpPaymentType = searchParams.get("payment_type");

  const [status, setStatus] = useState<Status>("loading");
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [fetchError, setFetchError] = useState(false);
  const committedRef = React.useRef(false);

  const vendorOrderIdParam = searchParams.get("vendorOrderId");

  useEffect(() => {
    /* WEBPAY_DISABLED_MVP: Retorno de Transbank Webpay Plus comentado temporalmente
     * (lanzamiento exclusivo con Mercado Pago Split). Reactivar en Fase 2 Webpay Mall.
     *
    if (tokenWs && tbkToken) {
      setStatus("failed");
      return;
    }
    if (!tokenWs && !tbkToken && (tbkOrdenCompra || tbkIdSesion)) {
      setStatus("timeout");
      return;
    }
    if (tbkToken && !tokenWs) {
      setStatus("cancelled");
      return;
    }
    if (tokenWs) {
      if (committedRef.current) return;
      committedRef.current = true;
      setStatus("loading");
      fetch(`${API_URL}/payments/commit-transaction`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token_ws: tokenWs }),
      }) ...
      return;
    }
    */

    // Caso Mercado Pago Split (Verificación server-side obligatoria contra API MP — INV-3)
    const effectiveStatus = normalizeMpStatus(mpStatus, mpCollectionStatus);
    const effectiveOrderId = orderId || mpExternalReference;
    const targetVendorOrderId = vendorOrderIdParam || mpExternalReference;

    const finalizeAndFetchOrder = (resolvedStatus: Status) => {
      setStatus(resolvedStatus);
      if (resolvedStatus === "success") {
        dispatch(removeAllItemsFromCart());
      }
      if (effectiveOrderId) {
        fetch(`${API_URL}/payments/order/${effectiveOrderId}`, { credentials: "include" })
          .then((r) => (r.ok ? r.json() : Promise.reject()))
          .then(setOrder)
          .catch(() => setFetchError(true));
      }
    };

    if (mpPaymentId && targetVendorOrderId && !committedRef.current) {
      committedRef.current = true;
      setStatus("loading");
      fetch(`${API_URL}/payments/mp/verify-return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          paymentId: mpPaymentId,
          vendorOrderId: targetVendorOrderId,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((verifyData) => {
          if (verifyData?.status === "PAID") {
            finalizeAndFetchOrder("success");
          } else if (verifyData?.status === "pending" || verifyData?.status === "in_process") {
            finalizeAndFetchOrder("pending");
          } else {
            finalizeAndFetchOrder(effectiveStatus || "failed");
          }
        })
        .catch(() => {
          finalizeAndFetchOrder(effectiveStatus || "failed");
        });
      return;
    }

    if (effectiveStatus) {
      finalizeAndFetchOrder(effectiveStatus);
      return;
    }

    if (effectiveOrderId) {
      // Si llegó orderId desde back_urls sin status explícito, consultar el estado real de la orden en backend
      fetch(`${API_URL}/payments/order/${effectiveOrderId}`, { credentials: "include" })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((ord: OrderDetail) => {
          setOrder(ord);
          const resolved: Status =
            ord.status === "PAID" || ord.status === "PARTIALLY_PAID"
              ? "success"
              : ord.status === "PENDING"
              ? "pending"
              : "failed";
          setStatus(resolved);
          if (resolved === "success") {
            dispatch(removeAllItemsFromCart());
          }
        })
        .catch(() => {
          setFetchError(true);
          setStatus("failed");
        });
      return;
    }

    router.replace("/");
  }, [
    tokenWs,
    tbkToken,
    tbkOrdenCompra,
    tbkIdSesion,
    statusParam,
    orderId,
    vendorOrderIdParam,
    mpStatus,
    mpCollectionStatus,
    mpPaymentId,
    mpExternalReference,
    dispatch,
    router,
    searchParams,
  ]);

  if (status === "loading") {
    return (
      <div className="bg-[var(--tt-bg-canvas)] min-h-screen text-[var(--tt-text-main)] flex items-center justify-center pt-28">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="w-12 h-12 rounded-full border-2 border-red-500/20 border-t-red-500 animate-spin"></div>
          <p className="text-[var(--tt-text-muted)] text-sm">{t("verifying_payment")}</p>
        </div>
      </div>
    );
  }

  const isSuccess = status === "success";
  const isPending = status === "pending";

  return (
    <div className="bg-[var(--tt-bg-canvas)] min-h-screen text-[var(--tt-text-main)] pt-28 md:pt-36 pb-24 relative overflow-hidden transition-colors duration-200">
      {/* Ambient background light */}
      <div
        className={`absolute top-20 left-1/3 w-[600px] h-[350px] blur-[150px] pointer-events-none rounded-full ${
          isSuccess ? "bg-emerald-600/10" : isPending ? "bg-amber-500/10" : "bg-red-600/10"
        }`}
      ></div>

      <div className="max-w-[720px] w-full mx-auto px-4 sm:px-6 relative z-10">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-[var(--tt-text-muted)] mb-6 font-medium">
          <Link href="/shop" className="hover:text-[var(--tt-text-main)] transition-colors">
            {t("back_store_breadcrumb")}
          </Link>
          <span>/</span>
          <span className="text-[var(--tt-text-main)] font-semibold">{t("receipt_breadcrumb")}</span>
        </div>

        {/* ─── Card resultado ─── */}
        <div className="bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-3xl overflow-hidden shadow-2xl">
          {/* Header Banner */}
          <div
            className={`p-8 text-center relative border-b border-[var(--tt-border-medium)] ${
              isSuccess
                ? "bg-gradient-to-b from-emerald-500/10 to-transparent dark:from-emerald-950/60 dark:to-[#0E121B]"
                : isPending
                ? "bg-gradient-to-b from-amber-500/10 to-transparent dark:from-amber-950/50 dark:to-[#0E121B]"
                : "bg-gradient-to-b from-red-500/10 to-transparent dark:from-red-950/60 dark:to-[#0E121B]"
            }`}
          >
            <div className="flex justify-center mb-4">
              <div
                className={`w-20 h-20 rounded-2xl flex items-center justify-center text-4xl shadow-xl border ${
                  isSuccess
                    ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-500 dark:text-emerald-400"
                    : isPending
                    ? "bg-amber-500/15 border-amber-500/30 text-amber-500 dark:text-amber-400"
                    : "bg-red-500/15 border-red-500/30 text-red"
                }`}
              >
                {isSuccess ? (
                  <IconCheck className="w-8 h-8 text-emerald-500 dark:text-emerald-400" />
                ) : isPending ? (
                  <IconClock className="w-8 h-8 text-amber-500 dark:text-amber-400" />
                ) : (
                  <IconX className="w-8 h-8 text-red" />
                )}
              </div>
            </div>

            <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-2 border ${
              isSuccess
                ? "bg-emerald-500/10 text-emerald-500 dark:text-emerald-300 border-emerald-500/30"
                : isPending
                ? "bg-amber-500/10 text-amber-600 dark:text-amber-300 border-amber-500/30"
                : "bg-red-500/10 text-red border-red-500/30"
            }`}>
              <span>●</span>
              <span>
                {isSuccess
                  ? t("payment_approved")
                  : isPending
                  ? t("payment_pending_badge")
                  : t("transaction_failed")}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-[var(--tt-text-main)] tracking-tight mb-2">
              {isSuccess
                ? t("thank_you_title")
                : isPending
                ? t("pending_title")
                : status === "cancelled"
                ? t("cancelled_title")
                : status === "timeout"
                ? t("timeout_title")
                : t("failed_title")}
            </h1>
            <p className="text-[var(--tt-text-muted)] text-sm max-w-md mx-auto">
              {isSuccess
                ? t("thank_you_desc")
                : isPending
                ? t("pending_desc")
                : status === "cancelled"
                ? t("cancelled_desc")
                : status === "timeout"
                ? t("timeout_desc")
                : t("failed_desc")}
            </p>
          </div>

          {/* Detalles de la orden */}
          {order && (
            <div className="p-6 sm:p-8 space-y-6">
              <h2 className="font-bold text-[var(--tt-text-main)] text-base flex items-center gap-2">
                <IconBox className="w-4 h-4 text-red" />
                <span>{t("order_detail_title")}</span>
              </h2>

              <div className="bg-[var(--tt-bg-subtle)] rounded-2xl p-5 space-y-3 text-xs border border-[var(--tt-border-subtle)]">
                <div className="flex justify-between items-center">
                  <span className="text-[var(--tt-text-muted)]">{t("order_number")}</span>
                  <span className="font-mono font-bold text-[var(--tt-text-main)]">{order.buyOrder}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[var(--tt-text-muted)]">{t("buyer_name")}</span>
                  <span className="font-medium text-[var(--tt-text-main)]">{order.name}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[var(--tt-text-muted)]">{t("confirm_email")}</span>
                  <span className="font-medium text-[var(--tt-text-main)]">{order.email}</span>
                </div>
                {order.serviceFeeGross !== undefined && Number(order.serviceFeeGross) > 0 && (
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-[var(--tt-text-muted)]">{t("service_fee")}</span>
                    <span className="font-mono font-bold text-[var(--tt-text-main)]">
                      ${Math.round(Number(order.serviceFeeGross)).toLocaleString("es-CL")} CLP
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-2 border-t border-[var(--tt-border-subtle)]">
                  <div>
                    <span className="text-[var(--tt-text-main)] font-semibold block">{t("total_paid")}</span>
                    <span className="text-[10px] text-[var(--tt-text-muted)] font-mono">
                      {t("vat_note", { amount: Math.round((parseFloat(order.totalAmount) * 0.19) / 1.19).toLocaleString("es-CL") })}
                    </span>
                  </div>
                  <span className="font-mono font-black text-[var(--tt-text-main)] text-base">
                    ${parseFloat(order.totalAmount).toLocaleString("es-CL")} CLP
                  </span>
                </div>
                {order.payment?.authCode && (
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--tt-text-muted)]">{t("auth_code")}</span>
                    <span className="font-mono text-[var(--tt-text-muted)]">{order.payment.authCode}</span>
                  </div>
                )}
                {order.payment?.cardLast4 && (
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--tt-text-muted)]">{t("card_used")}</span>
                    <span className="font-mono text-[var(--tt-text-muted)]">•••• {order.payment.cardLast4}</span>
                  </div>
                )}
              </div>

              {/* Items por Tienda */}
              <div className="space-y-3">
                <h3 className="font-bold text-xs uppercase tracking-wider text-[var(--tt-text-muted)]">
                  {t("associated_shipments")}
                </h3>
                {order.vendorOrders?.map((vo) => (
                  <div key={vo.id} className="bg-[var(--tt-bg-subtle)] rounded-xl p-4 border border-[var(--tt-border-subtle)] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[var(--tt-text-main)] flex items-center gap-1.5">
                        <IconStore className="w-3.5 h-3.5 text-[var(--tt-text-muted)] shrink-0" />
                        {vo.store.name}
                      </span>
                      <span className="text-emerald-500 dark:text-emerald-400 text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                        {t("in_preparation")}
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--tt-border-subtle)] pt-1">
                      {vo.items.map((item) => (
                        <div key={item.id} className="flex justify-between items-center py-2 text-xs">
                          <div>
                            <p className="text-[var(--tt-text-main)] font-medium">{item.productName}</p>
                            <p className="text-[var(--tt-text-muted)] font-mono text-[10px]">{t("quantity_label", { count: item.quantity })}</p>
                          </div>
                          <span className="font-mono text-[var(--tt-text-main)]">
                            ${(parseFloat(item.unitPrice) * item.quantity).toLocaleString("es-CL")} CLP
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {fetchError && orderId && (
            <div className="p-6 text-xs text-[var(--tt-text-muted)] text-center">
              {t("processed_notice")}
            </div>
          )}

          {/* Action Buttons */}
          <div className="p-6 sm:p-8 pt-0 flex flex-col sm:flex-row gap-3">
            <Link
              href="/shop"
              className="flex-1 h-12 rounded-xl bg-[var(--tt-bg-subtle)] hover:bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-[var(--tt-text-main)] font-bold text-xs tracking-wide flex items-center justify-center gap-2 transition-all shadow-sm"
            >
              {t("back_catalog_btn")}
            </Link>

            {isSuccess ? (
              <Link
                href="/my-account"
                className="flex-1 h-12 rounded-xl bg-[#E10E0E] hover:bg-[#F23030] text-white font-bold text-xs tracking-wide shadow-lg shadow-[#E10E0E]/30 flex items-center justify-center gap-2 transition-all active:scale-98"
              >
                <span>{t("view_orders_btn")}</span>
                <span>→</span>
              </Link>
            ) : (
              <Link
                href="/checkout"
                className="flex-1 h-12 rounded-xl bg-[#E10E0E] hover:bg-[#F23030] text-white font-bold text-xs tracking-wide shadow-lg shadow-[#E10E0E]/30 flex items-center justify-center gap-2 transition-all active:scale-98"
              >
                <span>{t("retry_payment_btn")}</span>
                <span>→</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PaymentResultPage;
