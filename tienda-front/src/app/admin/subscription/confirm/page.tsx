"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * SUBSCRIPTION_DISABLED_MVP (SPEC-004):
 * El callback de renovación Webpay de suscripciones está desactivado en el modelo
 * $0/mes + comisión por venta Mercado Pago Split.
 */
export default function SubscriptionConfirmRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/admin/wallet");
  }, [router]);

  return null;
}
