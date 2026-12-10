"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * SUBSCRIPTION_DISABLED_MVP (SPEC-004):
 * El callback de confirmación Webpay de suscripciones fue reemplazado por el flujo
 * de Solicitud / Postulación de Tienda en /register-store.
 */
export default function RegisterStoreConfirmRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/register-store");
  }, [router]);

  return null;
}
