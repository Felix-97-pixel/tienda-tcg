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
  IconStore,
} from "@/components/ui/Icons";

function RegisterStoreConfirmContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const tokenWs = searchParams.get("token_ws");
  const tbkToken = searchParams.get("TBK_TOKEN");

  const [loading, setLoading] = useState(true);
  const [successData, setSuccessData] = useState<any | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    // Si el usuario canceló la transacción en el portal bancario
    if (tbkToken && !tokenWs) {
      setLoading(false);
      setErrorMessage("La transacción fue cancelada en el portal de Webpay. No se realizó ningún cargo.");
      return;
    }

    if (!tokenWs) {
      setLoading(false);
      setErrorMessage("No se recibió el token de confirmación de Transbank.");
      return;
    }

    async function confirmPayment() {
      try {
        setLoading(true);
        setErrorMessage(null);

        const res = await fetch(`${API_URL}/store-registration/confirm`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token_ws: tokenWs }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || "Error al verificar el pago con Transbank.");
        }

        // Guardar credenciales administrativas en el navegador
        if (data.access_token) {
          localStorage.setItem("admin_token", data.access_token);
          document.cookie = `admin_access_token=${data.access_token}; path=/; max-age=86400; SameSite=Lax`;
        }

        if (data.store?.id) {
          localStorage.setItem("admin_active_store_id", data.store.id);
          localStorage.setItem("taptrade_active_branch_id", data.store.id);
        }

        setSuccessData(data);
      } catch (err: any) {
        setErrorMessage(err.message || "No se pudo confirmar la transacción bancaria.");
      } finally {
        setLoading(false);
      }
    }

    confirmPayment();
  }, [tokenWs, tbkToken]);

  return (
    <div className="py-20 px-4 flex items-center justify-center">
      <div className="max-w-md w-full p-6 sm:p-8 rounded-3xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] shadow-2xl text-center">
        {loading ? (
          <div className="py-12 space-y-4">
            <div className="flex justify-center">
              <IconLoader className="w-12 h-12 text-red animate-spin" />
            </div>
            <h2 className="text-lg font-bold text-[var(--tt-text-main)]">
              Verificando Pago con Webpay Plus...
            </h2>
            <p className="text-xs text-[var(--tt-text-muted)] max-w-xs mx-auto">
              Estamos validando la transacción bancaria y aprovisionando tu tienda matriz en TapTrade.
            </p>
          </div>
        ) : errorMessage ? (
          <div className="py-8 space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-500 flex items-center justify-center mx-auto">
              <IconAlertTriangle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-black text-[var(--tt-text-main)]">
              Pago No Completado
            </h2>
            <p className="text-xs text-[var(--tt-text-muted)] leading-relaxed">
              {errorMessage}
            </p>
            <div className="pt-2">
              <Link
                href="/register-store"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-red hover:bg-red/90 text-white font-bold text-xs shadow-md shadow-red/20 transition-all"
              >
                <span>Reintentar Registro de Tienda</span>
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
                TRANSACCIÓN APROBADA
              </span>
              <h2 className="text-2xl font-black text-[var(--tt-text-main)]">
                ¡Tu Tienda está Activa!
              </h2>
              <p className="text-xs text-[var(--tt-text-muted)] mt-1">
                Bienvenido a TapTrade,{" "}
                <span className="font-bold text-[var(--tt-text-main)]">
                  {successData?.store?.name}
                </span>
                .
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-left space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--tt-text-muted)]">Subdominio:</span>
                <span className="font-mono font-bold text-[var(--tt-text-main)]">
                  {successData?.store?.subdomain}.taptrade.cl
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--tt-text-muted)]">Monto Pagado:</span>
                <span className="font-mono font-bold text-emerald-400">
                  ${Number(successData?.paymentDetails?.amountClp || 0).toLocaleString("es-CL")} CLP
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--tt-text-muted)]">Cód. Autorización:</span>
                <span className="font-mono font-bold text-[var(--tt-text-main)]">
                  {successData?.paymentDetails?.authorizationCode || "TBK-OK"}
                </span>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => router.push("/admin")}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-red-600 to-rose-600 hover:opacity-95 text-white font-extrabold text-sm shadow-xl shadow-red/25 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <IconStore className="w-4 h-4" />
                <span>Ingresar al Panel de Administrador</span>
                <IconArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function RegisterStoreConfirmPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <IconLoader className="w-10 h-10 text-red animate-spin" />
        </div>
      }
    >
      <RegisterStoreConfirmContent />
    </Suspense>
  );
}
