"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { API_URL } from "@/utils/api";
import {
  IconStore,
  IconCheck,
  IconAlertTriangle,
  IconShieldCheck,
  IconCreditCard,
  IconLoader,
  IconSparkles,
  IconArrowRight,
} from "@/components/ui/Icons";

interface PlanQuote {
  grossUf: number;
  netUf: number;
  netClp: number;
  vatClp: number;
  totalClp: number;
  discountPercentage: number;
  ufValue: number;
}

interface PlanItem {
  id: string;
  name: string;
  description: string | null;
  priceUf: number;
  skuLimit: number;
  quotes?: {
    monthly: PlanQuote;
    semiannual: PlanQuote;
    annual: PlanQuote;
  };
}

function RegisterStoreForm() {
  const searchParams = useSearchParams();
  const initialPlanSlug = searchParams.get("plan");

  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [periodMonths, setPeriodMonths] = useState<number>(1);
  const [ufValue, setUfValue] = useState<number>(41350);
  const [loadingPlans, setLoadingPlans] = useState<boolean>(true);

  // Formulario
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [rut, setRut] = useState("");
  const [subdomain, setSubdomain] = useState("");
  const [address, setAddress] = useState("");

  // Subdominio status
  const [subdomainChecking, setSubdomainChecking] = useState(false);
  const [subdomainAvailable, setSubdomainAvailable] = useState<boolean | null>(null);

  // Estado de envío
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Cargar planes y UF en vivo
  useEffect(() => {
    async function loadPlans() {
      try {
        setLoadingPlans(true);
        const res = await fetch(`${API_URL}/store-registration/plans`);
        if (res.ok) {
          const data = await res.json();
          setPlans(data.plans || []);
          if (data.uf?.value) setUfValue(data.uf.value);

          // Preseleccionar plan según URL (slug o ID)
          if (data.plans && data.plans.length > 0) {
            let matched = data.plans[1]; // Plan Store por defecto
            if (initialPlanSlug) {
              const cleanSlug = initialPlanSlug.toLowerCase();
              const found = data.plans.find(
                (p: any) =>
                  p.id === initialPlanSlug ||
                  p.name.toLowerCase().replace(/\s+/g, "-").includes(cleanSlug) ||
                  (cleanSlug.includes("starter") && p.name.toLowerCase().includes("starter")) ||
                  (cleanSlug.includes("mega") && p.name.toLowerCase().includes("mega")) ||
                  (cleanSlug.includes("enterprise") && p.name.toLowerCase().includes("enterprise")) ||
                  (cleanSlug === "plan-store" && p.name.toLowerCase() === "plan store"),
              );
              if (found) matched = found;
            }
            setSelectedPlanId(matched?.id || data.plans[0].id);
          }
        }
      } catch (err) {
        console.error("Error cargando planes:", err);
      } finally {
        setLoadingPlans(false);
      }
    }
    loadPlans();
  }, [initialPlanSlug]);

  // Verificar subdominio con debounce
  useEffect(() => {
    const clean = subdomain
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, "");

    if (!clean || clean.length < 3) {
      setSubdomainAvailable(null);
      return;
    }

    setSubdomainChecking(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`${API_URL}/store-registration/check-subdomain/${clean}`);
        if (res.ok) {
          const data = await res.json();
          setSubdomainAvailable(Boolean(data.available));
        } else {
          setSubdomainAvailable(false);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setSubdomainChecking(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [subdomain]);

  const selectedPlan = plans.find((p) => p.id === selectedPlanId);

  // Cálculo financiero dinámico
  const calculateTotals = useCallback(() => {
    if (!selectedPlan) {
      return {
        grossUf: 0,
        netUf: 0,
        discountPct: 0,
        netClp: 0,
        vatClp: 0,
        totalClp: 0,
      };
    }

    let discountPct = 0;
    if (periodMonths >= 12) discountPct = 20;
    else if (periodMonths >= 6) discountPct = 10;

    const monthlyUf = selectedPlan.priceUf;
    const grossUf = monthlyUf * periodMonths;
    const netUf = grossUf * (1 - discountPct / 100);

    const netClp = Math.round(netUf * ufValue);
    const vatClp = Math.round(netClp * 0.19);
    const totalClp = netClp + vatClp;

    return {
      grossUf: Number(grossUf.toFixed(4)),
      netUf: Number(netUf.toFixed(4)),
      discountPct,
      netClp,
      vatClp,
      totalClp,
    };
  }, [selectedPlan, periodMonths, ufValue]);

  const totals = calculateTotals();

  // Enviar a Webpay Plus
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!selectedPlanId) {
      setErrorMessage("Por favor selecciona un plan.");
      return;
    }
    if (subdomainAvailable === false) {
      setErrorMessage("El subdominio elegido no está disponible. Por favor elige otro.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        planId: selectedPlanId,
        periodMonths,
        ownerEmail,
        ownerName,
        password,
        companyName,
        rut,
        subdomain: subdomain.toLowerCase().trim().replace(/[^a-z0-9-]/g, ""),
        address: address.trim() || undefined,
      };

      const res = await fetch(`${API_URL}/store-registration/init`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Error al iniciar el registro y la pasarela de pago.");
      }

      // Redirigir a Webpay Plus enviando formulario POST automático
      const form = document.createElement("form");
      form.method = "POST";
      form.action = data.url;

      const tokenInput = document.createElement("input");
      tokenInput.type = "hidden";
      tokenInput.name = "token_ws";
      tokenInput.value = data.token;
      form.appendChild(tokenInput);

      document.body.appendChild(form);
      form.submit();
    } catch (err: any) {
      setErrorMessage(err.message || "Ocurrió un error inesperado al conectar con Webpay.");
      setSubmitting(false);
    }
  };

  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
      {/* Header de la página */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-xs font-bold text-[var(--tt-text-muted)] mb-4 shadow-sm">
          <IconSparkles className="w-3.5 h-3.5 text-red-500" />
          <span>ALTA DE TIENDA LGS & HOLDING TCG</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-[var(--tt-text-main)] mb-3">
          Crea tu Tienda en TapTrade
        </h1>
        <p className="text-sm sm:text-base text-[var(--tt-text-muted)] max-w-2xl mx-auto">
          Activa tu catálogo digital sincronizado con Scryfall, punto de venta (POS) y presencia
          en el marketplace pagando tu primera mensualidad de forma segura con Webpay Plus.
        </p>
      </div>

      {errorMessage && (
        <div className="mb-8 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-500 flex items-center gap-3 text-sm font-semibold max-w-3xl mx-auto animate-in fade-in">
          <IconAlertTriangle className="w-5 h-5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-10">
        {/* SECCIÓN 1: SELECCIÓN DE PLAN Y PERIODOS */}
        <div className="p-6 sm:p-8 rounded-3xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-[var(--tt-border-subtle)]">
            <div>
              <h2 className="text-lg sm:text-xl font-black text-[var(--tt-text-main)] flex items-center gap-2">
                <IconStore className="w-5 h-5 text-red-500" />
                1. Selecciona tu Plan SaaS y Ciclo de Facturación
              </h2>
              <p className="text-xs text-[var(--tt-text-muted)] mt-0.5">
                Valor oficial UF del día: ${ufValue.toLocaleString("es-CL")} CLP (Fuente: mindicador.cl / Banco Central de Chile)
              </p>
            </div>

            {/* Selector de Periodo con Descuento */}
            <div className="inline-flex p-1 rounded-2xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setPeriodMonths(1)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  periodMonths === 1
                    ? "bg-red text-white shadow-sm"
                    : "text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                }`}
              >
                1 Mes
              </button>
              <button
                type="button"
                onClick={() => setPeriodMonths(6)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  periodMonths === 6
                    ? "bg-red text-white shadow-sm"
                    : "text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                }`}
              >
                <span>6 Meses</span>
                <span className="px-1.5 py-0.2 rounded-md bg-emerald-500/20 text-emerald-400 text-[10px] font-black">
                  -10%
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPeriodMonths(12)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  periodMonths === 12
                    ? "bg-red text-white shadow-sm"
                    : "text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)]"
                }`}
              >
                <span>1 Año</span>
                <span className="px-1.5 py-0.2 rounded-md bg-amber-500/20 text-amber-400 text-[10px] font-black">
                  -20%
                </span>
              </button>
            </div>
          </div>

          {/* Grid de Planes */}
          {loadingPlans ? (
            <div className="flex justify-center items-center py-12">
              <IconLoader className="w-8 h-8 text-red animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {plans.map((p) => {
                const isSelected = selectedPlanId === p.id;
                const monthlyClpApprox = Math.round(p.priceUf * ufValue);

                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedPlanId(p.id)}
                    className={`relative p-5 rounded-2xl cursor-pointer transition-all duration-200 border flex flex-col justify-between ${
                      isSelected
                        ? "bg-[var(--tt-bg-subtle)] border-red shadow-lg shadow-red/10 ring-1 ring-red"
                        : "bg-[var(--tt-bg-subtle)]/50 border-[var(--tt-border-medium)] hover:border-white/20"
                    }`}
                  >
                    {p.name.includes("Store") && !p.name.includes("Mega") && (
                      <div className="absolute -top-2.5 right-4 px-2 py-0.5 rounded-full bg-red text-white text-[10px] font-black uppercase tracking-wider shadow-sm">
                        Más Popular
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="font-bold text-base text-[var(--tt-text-main)] truncate">
                          {p.name}
                        </h3>
                        <div
                          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? "border-red bg-red text-white"
                              : "border-[var(--tt-border-medium)]"
                          }`}
                        >
                          {isSelected && <IconCheck className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </div>

                      <div className="mb-3">
                        <span className="text-2xl font-black text-[var(--tt-text-main)] font-mono">
                          {p.priceUf}
                        </span>
                        <span className="text-xs text-emerald-400 font-bold ml-1">UF</span>
                        <span className="text-xs text-[var(--tt-text-muted)] font-medium">/mes</span>
                        <span className="block text-[11px] text-[var(--tt-text-muted)] font-mono mt-0.5">
                          ~${monthlyClpApprox.toLocaleString("es-CL")} CLP + IVA
                        </span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] mb-3 text-center">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-sky-400 font-bold block">
                          Capacidad de Catálogo
                        </span>
                        <span className="text-sm font-black text-[var(--tt-text-main)]">
                          {p.skuLimit === -1 ? "SKUs Ilimitados" : `Hasta ${p.skuLimit.toLocaleString("es-CL")} SKUs`}
                        </span>
                      </div>

                      <p className="text-xs text-[var(--tt-text-muted)] leading-relaxed line-clamp-2">
                        {p.description || "Suite completa de inventario, POS, buylist y sincronización."}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* SECCIÓN 2: DATOS DEL DUEÑO Y DE LA TIENDA */}
        <div className="p-6 sm:p-8 rounded-3xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] shadow-xl space-y-6">
          <div className="pb-4 border-b border-[var(--tt-border-subtle)]">
            <h2 className="text-lg sm:text-xl font-black text-[var(--tt-text-main)] flex items-center gap-2">
              <IconShieldCheck className="w-5 h-5 text-amber-500" />
              2. Datos de la Tienda y Representante
            </h2>
            <p className="text-xs text-[var(--tt-text-muted)] mt-0.5">
              Ingresa la información oficial para crear tu cuenta de Administrador y la vitrina web.
            </p>
          </div>

          {/* Fila 1: Dueño */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
                Nombre Completo del Representante *
              </label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Ej: Matías Cabello"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
                Correo Electrónico (Acceso Admin) *
              </label>
              <input
                type="email"
                required
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="admin@mitienda.cl"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
                Contraseña Segura *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red"
              />
            </div>
          </div>

          {/* Fila 2: Empresa y Subdominio */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
                Nombre de Fantasía de la Tienda *
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => {
                  setCompanyName(e.target.value);
                  if (!subdomain) {
                    setSubdomain(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9-]/g, "")
                        .substring(0, 20),
                    );
                  }
                }}
                placeholder="Ej: Blood Moon Games"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
                RUT Empresa / Persona Natural *
              </label>
              <input
                type="text"
                required
                value={rut}
                onChange={(e) => setRut(e.target.value)}
                placeholder="Ej: 77.123.456-7"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
                Subdominio TapTrade *
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  required
                  value={subdomain}
                  onChange={(e) =>
                    setSubdomain(
                      e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                    )
                  }
                  placeholder="bloodmoon"
                  className={`w-full pl-3.5 pr-28 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border text-sm text-[var(--tt-text-main)] outline-none font-mono ${
                    subdomainAvailable === true
                      ? "border-emerald-500/60 focus:border-emerald-500"
                      : subdomainAvailable === false
                      ? "border-red focus:border-red"
                      : "border-[var(--tt-border-medium)] focus:border-red"
                  }`}
                />
                <span className="absolute right-3 text-xs font-mono text-[var(--tt-text-muted)] pointer-events-none">
                  .taptrade.cl
                </span>
              </div>
              {subdomainChecking ? (
                <span className="text-[11px] text-[var(--tt-text-muted)] mt-1 block flex items-center gap-1">
                  <IconLoader className="w-3 h-3 animate-spin" /> Verificando disponibilidad...
                </span>
              ) : subdomainAvailable === true ? (
                <span className="text-[11px] text-emerald-400 mt-1 block flex items-center gap-1 font-semibold">
                  <IconCheck className="w-3 h-3" /> ¡Subdominio disponible!
                </span>
              ) : subdomainAvailable === false ? (
                <span className="text-[11px] text-red-500 mt-1 block flex items-center gap-1 font-semibold">
                  <IconAlertTriangle className="w-3 h-3" /> Este subdominio ya está ocupado o reservado.
                </span>
              ) : null}
            </div>
          </div>

          {/* Dirección Opcional */}
          <div>
            <label className="text-xs font-semibold text-[var(--tt-text-muted)] block mb-1.5">
              Dirección de la Sucursal Matriz (Opcional)
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Ej: Av. Providencia 2237, Local 45, Providencia"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] text-sm text-[var(--tt-text-main)] outline-none focus:border-red"
            />
          </div>
        </div>

        {/* SECCIÓN 3: RESUMEN Y CHECKOUT CON WEBPAY */}
        <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-b from-[var(--tt-bg-surface)] to-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] shadow-2xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400">
                Desglose de Pago Seguro
              </span>
              {totals.discountPct > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  Ahorro del {totals.discountPct}% Aplicado
                </span>
              )}
            </div>
            <h3 className="text-2xl sm:text-3xl font-black text-[var(--tt-text-main)] font-mono">
              ${totals.totalClp.toLocaleString("es-CL")} CLP{" "}
              <span className="text-xs font-sans font-semibold text-[var(--tt-text-muted)]">
                (IVA Incluido)
              </span>
            </h3>
            <p className="text-xs text-[var(--tt-text-muted)]">
              Cubre {periodMonths} {periodMonths === 1 ? "mes" : "meses"} de suscripción en{" "}
              <span className="text-[var(--tt-text-main)] font-bold">{selectedPlan?.name}</span> ({totals.netUf} UF netas).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
            <Link
              href="/landing#pricing"
              className="w-full sm:w-auto text-center px-4 py-3.5 rounded-xl text-xs font-bold text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] transition-colors"
            >
              Volver a Planes
            </Link>

            <button
              type="submit"
              disabled={submitting || subdomainAvailable === false}
              className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 hover:opacity-95 text-white font-extrabold text-sm shadow-xl shadow-red/25 active:scale-95 transition-all flex items-center justify-center gap-3 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <IconLoader className="w-5 h-5 animate-spin" />
                  <span>Conectando con Webpay Plus...</span>
                </>
              ) : (
                <>
                  <IconCreditCard className="w-5 h-5" />
                  <span>Pagar y Activar Mi Tienda con Webpay</span>
                  <IconArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export default function RegisterStorePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <IconLoader className="w-10 h-10 text-red animate-spin" />
        </div>
      }
    >
      <RegisterStoreForm />
    </Suspense>
  );
}
