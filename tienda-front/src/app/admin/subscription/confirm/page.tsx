"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { API_URL } from "@/utils/api";
import {
  IconCheckCircle,
  IconAlertTriangle,
  IconLoader,
  IconArrowRight,
  IconCreditCard,
} from "@/components/ui/Icons";

function SubscriptionRenewConfirmContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const tokenWs = searchParams.get("token_ws");
  const tbkToken = searchParams.get("TBK_TOKEN");

  const [loading, setLoading] = useState(true);
  const [successData, setSuccessData] = useState<any | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (tbkToken && !tokenWs) {
      setLoading(false);
      setErrorMessage("La renovación fue cancelada en Webpay. No se realizó ningún cargo.");
      return;
    }

    if (!tokenWs) {
      setLoading(false);
      setErrorMessage("No se recibió el token de confirmación de Transbank.");
      return;
    }

    async function confirmRenewal() {
      try {
        setLoading(true);
        setErrorMessage(null);

        const res = await fetch(`${API_URL}/subscriptions/renew/confirm`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token_ws: tokenWs }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || "Error al verificar el pago de renovación.");
        }

        setSuccessData(data);
      } catch (err: any) {
        setErrorMessage(err.message || "No se pudo confirmar la renovación con el banco.");
      } finally {
        setLoading(false);
      }
    }

    confirmRenewal();
  }, [tokenWs, tbkToken]);

  return (
    <div className="min-h-screen bg-[#07090E] text-white flex items-center justify-center p-4">
      <div className="max-w-md w-full p-6 sm:p-8 rounded-3xl bg-[#0E121B] border border-white/10 shadow-2xl text-center">
        {loading ? (
          <div className="py-12 space-y-4">
            <div className="flex justify-center">
              <IconLoader className="w-12 h-12 text-red animate-spin" />
            </div>
            <h2 className="text-lg font-bold text-white">
              Confirmando Renovación con Webpay...
            </h2>
            <p className="text-xs text-gray-4 max-w-xs mx-auto">
              Estamos actualizando el periodo de cobertura de tu tienda en TapTrade.
            </p>
          </div>
        ) : errorMessage ? (
          <div className="py-8 space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-red/10 border border-red/30 text-red flex items-center justify-center mx-auto">
              <IconAlertTriangle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-black text-white">
              Renovación No Completada
            </h2>
            <p className="text-xs text-gray-4 leading-relaxed">
              {errorMessage}
            </p>
            <div className="pt-2">
              <Link
                href="/admin/subscription"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-red hover:bg-red/90 text-white font-bold text-xs shadow-md shadow-red/20 transition-all"
              >
                <span>Volver a Mi Suscripción</span>
                <IconArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="py-6 space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/10">
              <IconCheckCircle className="w-8 h-8" />
            </div>

            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400 block mb-1">
                PAGO DE RENOVACIÓN EXITOSO
              </span>
              <h2 className="text-2xl font-black text-white">
                ¡Suscripción Extendida!
              </h2>
              <p className="text-xs text-gray-4 mt-1">
                Tu tienda ahora tiene cobertura activa hasta el{" "}
                <span className="font-bold text-white">
                  {successData?.newPeriodEnd
                    ? new Date(successData.newPeriodEnd).toLocaleDateString("es-CL", {
                        day: "2-digit",
                        month: "long",
                        year: "numeric",
                      })
                    : "siguiente periodo"}
                </span>
                .
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#080B12] border border-white/10 text-left space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-4">Monto Renovado:</span>
                <span className="font-mono font-bold text-emerald-400">
                  ${Number(successData?.paymentDetails?.amountClp || 0).toLocaleString("es-CL")} CLP
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-4">Cód. Autorización:</span>
                <span className="font-mono font-bold text-white">
                  {successData?.paymentDetails?.authorizationCode || "TBK-OK"}
                </span>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => router.push("/admin/subscription")}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-red to-rose-600 hover:opacity-95 text-white font-extrabold text-sm shadow-xl shadow-red/25 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <IconCreditCard className="w-4 h-4" />
                <span>Volver a Mi Suscripción</span>
                <IconArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SubscriptionRenewConfirmPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <IconLoader className="w-10 h-10 text-red animate-spin" />
        </div>
      }
    >
      <SubscriptionRenewConfirmContent />
    </Suspense>
  );
}
