"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useDispatch } from "react-redux";
import { removeAllItemsFromCart } from "@/redux/features/cart-slice";
import { API_URL } from "@/utils/api";
import { Button } from "@/components/ui/Button";
import {
  IconClock,
  IconShieldCheck,
  IconStore,
  IconCheckCircle,
  IconAlertTriangle,
  IconCreditCard,
  IconArrowRight,
  IconLoader,
  IconX,
} from "@/components/ui/Icons";

interface VendorPaymentItem {
  id: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}

interface VendorPaymentSlot {
  vendorOrderId: string;
  storeId: string;
  storeName: string;
  subtotal: number;
  shippingCost: number;
  totalGross: number;
  shippingCourier: string | null;
  status: "PENDING" | "PAID" | "CANCELLED" | "FAILED";
  initPoint: string | null;
  itemsCount: number;
  items: VendorPaymentItem[];
}

interface SplitCheckoutSessionData {
  orderId: string;
  buyOrder: string;
  status: string;
  totalAmount: number;
  productsTotal: number;
  shippingTotal: number;
  expiresAt: string | null;
  sessionToken?: string;
  vendorPayments: VendorPaymentSlot[];
}

export default function SplitCheckoutSessionPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const t = useTranslations("checkout.split_session");
  const dispatch = useDispatch();

  const [session, setSession] = useState<SplitCheckoutSessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const verifiedRef = useRef(false);

  const loadSession = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/payments/mp/checkout-session/${orderId}`, {
        credentials: "include",
      });
      if (!res.ok) {
        throw new Error(t("error_not_found"));
      }
      const data: SplitCheckoutSessionData = await res.json();
      if (data.sessionToken && typeof window !== "undefined") {
        try {
          sessionStorage.setItem(`tt_split_token_${orderId}`, data.sessionToken);
        } catch {
          // ignore storage errors
        }
      }
      setSession(data);

      if (data.expiresAt) {
        const diff = Math.max(
          0,
          Math.floor((new Date(data.expiresAt).getTime() - Date.now()) / 1000)
        );
        setSecondsLeft(diff);
      } else {
        setSecondsLeft(0);
      }

      if (data.status === "PAID") {
        dispatch(removeAllItemsFromCart());
      }
    } catch (err: any) {
      setError(err.message || t("error_not_found"));
    } finally {
      setLoading(false);
    }
  }, [orderId, dispatch, t]);

  // Verificación server-side inmediata al retornar desde Mercado Pago (INV-3)
  useEffect(() => {
    const paymentId = searchParams.get("payment_id") || searchParams.get("collection_id");
    const vendorOrderId =
      searchParams.get("vendorOrderId") || searchParams.get("external_reference");

    if (paymentId && vendorOrderId && !verifiedRef.current) {
      verifiedRef.current = true;
      setVerifying(true);
      fetch(`${API_URL}/payments/mp/verify-return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ paymentId, vendorOrderId }),
      })
        .catch(() => {})
        .finally(() => {
          setVerifying(false);
          loadSession();
        });
    } else {
      loadSession();
    }
  }, [searchParams, loadSession]);

  // Countdown en vivo de la reserva atómica de 15 minutos
  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [secondsLeft]);

  const handleCancelPending = async () => {
    setCancelling(true);
    try {
      let storedToken: string | undefined = session?.sessionToken;
      if (!storedToken && typeof window !== "undefined") {
        try {
          storedToken = sessionStorage.getItem(`tt_split_token_${orderId}`) || undefined;
        } catch {
          // ignore
        }
      }
      await fetch(`${API_URL}/payments/mp/cancel-pending/${orderId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ sessionToken: storedToken }),
      });
      await loadSession();
    } finally {
      setCancelling(false);
    }
  };

  if (loading || verifying) {
    return (
      <section className="min-h-screen bg-[var(--tt-bg-canvas)] text-[var(--tt-text-main)] flex items-center justify-center pt-28 px-4">
        <div className="flex flex-col items-center gap-4 text-center">
          <IconLoader className="w-10 h-10 text-red-500 animate-spin" />
          <p className="text-sm font-medium text-[var(--tt-text-muted)]">
            {verifying ? t("verifying_store_payment") : t("loading_session")}
          </p>
        </div>
      </section>
    );
  }

  if (error || !session) {
    return (
      <section className="min-h-screen bg-[var(--tt-bg-canvas)] text-[var(--tt-text-main)] flex items-center justify-center pt-28 px-4">
        <div className="max-w-md w-full p-8 rounded-3xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-center space-y-4">
          <IconAlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
          <h1 className="text-xl font-bold">{t("error_title")}</h1>
          <p className="text-sm text-[var(--tt-text-muted)]">{error || t("error_not_found")}</p>
          <Button variant="primary" onClick={() => router.push("/shop")} fullWidth>
            {t("back_to_shop")}
          </Button>
        </div>
      </section>
    );
  }

  const paidCount = session.vendorPayments.filter((v) => v.status === "PAID").length;
  const totalStores = session.vendorPayments.length;
  const hasPending = session.vendorPayments.some((v) => v.status === "PENDING");
  const allPaid = paidCount === totalStores && totalStores > 0;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <section className="min-h-screen bg-[var(--tt-bg-canvas)] text-[var(--tt-text-main)] pt-28 md:pt-36 pb-24 px-4 transition-colors duration-200">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Cabecera y Estado de Progreso */}
        <div className="rounded-3xl border border-[var(--tt-border-medium)] bg-[var(--tt-bg-surface)] p-6 sm:p-8 shadow-lg space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                  allPaid
                    ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-500"
                    : "bg-sky-500/15 border-sky-500/30 text-sky-500"
                }`}
              >
                {allPaid ? (
                  <IconCheckCircle className="w-6 h-6" />
                ) : (
                  <IconShieldCheck className="w-6 h-6" />
                )}
              </div>
              <div>
                <span className="text-xs font-mono font-bold text-[var(--tt-text-muted)]">
                  {t("order_code", { code: session.buyOrder })}
                </span>
                <h1 className="text-xl sm:text-2xl font-black text-[var(--tt-text-main)] mt-0.5">
                  {allPaid ? t("all_paid_title") : t("cards_reserved_title")}
                </h1>
                <p className="text-sm text-[var(--tt-text-muted)] mt-1">
                  {allPaid
                    ? t("all_paid_subtitle")
                    : t("cards_reserved_subtitle", { paid: paidCount, total: totalStores })}
                </p>
              </div>
            </div>

            {hasPending && (
              <div
                className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl border font-mono font-black text-lg shrink-0 ${
                  secondsLeft <= 120
                    ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400"
                    : "bg-[var(--tt-bg-subtle)] border-[var(--tt-border-medium)] text-[var(--tt-text-main)]"
                }`}
              >
                <IconClock className="w-5 h-5 text-amber-500" />
                <span>
                  {mins}:{secs}
                </span>
              </div>
            )}
          </div>

          {/* Barra de progreso multi-tienda */}
          <div className="space-y-1.5 pt-2">
            <div className="flex justify-between text-xs font-semibold text-[var(--tt-text-muted)]">
              <span>{t("progress_label", { paid: paidCount, total: totalStores })}</span>
              <span className="font-mono text-[var(--tt-text-main)]">
                ${session.totalAmount.toLocaleString("es-CL")} CLP
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[var(--tt-bg-subtle)] overflow-hidden border border-[var(--tt-border-subtle)]">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                style={{ width: `${totalStores > 0 ? Math.round((paidCount / totalStores) * 100) : 0}%` }}
              />
            </div>
          </div>
        </div>

        {/* Lista de Tiendas a Pagar (1 botón Mercado Pago directo por tienda) */}
        <div className="space-y-4">
          {session.vendorPayments.map((vp, idx) => {
            const isExpired = vp.status === "CANCELLED" || (vp.status === "PENDING" && secondsLeft === 0);
            const isPaid = vp.status === "PAID";

            return (
              <div
                key={vp.vendorOrderId}
                className={`rounded-2xl border bg-[var(--tt-bg-surface)] p-6 transition-all ${
                  isPaid
                    ? "border-emerald-500/40"
                    : isExpired
                    ? "border-rose-500/30 opacity-80"
                    : "border-[var(--tt-border-medium)] shadow-md"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <IconStore className="w-5 h-5 text-red-500 shrink-0" />
                      <h2 className="font-bold text-base text-[var(--tt-text-main)]">
                        {t("store_step_label", { step: idx + 1, name: vp.storeName })}
                      </h2>
                    </div>
                    <p className="text-xs text-[var(--tt-text-muted)]">
                      {t("items_and_total", {
                        count: vp.itemsCount,
                        total: vp.totalGross.toLocaleString("es-CL"),
                      })}
                      {vp.shippingCost > 0
                        ? ` · ${t("shipping_included", { amount: vp.shippingCost.toLocaleString("es-CL") })}`
                        : ` · ${t("pickup_free")}`}
                    </p>
                  </div>

                  <div className="shrink-0">
                    {isPaid ? (
                      <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                        <IconCheckCircle className="w-4 h-4" />
                        {t("status_paid")}
                      </span>
                    ) : isExpired ? (
                      <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-bold text-sm">
                        <IconAlertTriangle className="w-4 h-4" />
                        {t("status_expired")}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (vp.initPoint) window.location.href = vp.initPoint;
                        }}
                        disabled={!vp.initPoint}
                        className="w-full sm:w-auto px-5 py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-[#009EE3] to-[#00B4D8] hover:opacity-95 text-white shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 disabled:opacity-50"
                      >
                        <IconCreditCard className="w-4 h-4" />
                        <span>{t("pay_store_cta", { amount: vp.totalGross.toLocaleString("es-CL") })}</span>
                        <IconArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Detalle compacto de cartas reservadas en esta tienda */}
                {vp.items.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-[var(--tt-border-subtle)] space-y-1.5">
                    {vp.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between text-xs text-[var(--tt-text-muted)]"
                      >
                        <span className="truncate pr-3">
                          <strong className="text-[var(--tt-text-main)]">{item.quantity}x</strong>{" "}
                          {item.productName}
                        </span>
                        <span className="font-mono font-semibold text-[var(--tt-text-main)] shrink-0">
                          ${(item.unitPrice * item.quantity).toLocaleString("es-CL")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Acciones finales */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          {hasPending ? (
            <button
              type="button"
              onClick={handleCancelPending}
              disabled={cancelling}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--tt-text-muted)] hover:text-rose-500 transition-colors cursor-pointer"
            >
              <IconX className="w-4 h-4" />
              <span>{cancelling ? t("cancelling") : t("cancel_pending_cta")}</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-3 w-full sm:w-auto">
            {allPaid && (
              <Link
                href={`/checkout/result?status=success&orderId=${session.orderId}`}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 text-white font-bold text-sm text-center shadow-lg hover:opacity-95 transition-all"
              >
                {t("view_receipt_cta")}
              </Link>
            )}
            <Link
              href="/shop"
              className="w-full sm:w-auto px-5 py-3 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-[var(--tt-text-main)] font-bold text-sm text-center hover:border-red-500/40 transition-all"
            >
              {t("back_to_shop")}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
