"use client";

import React, { useState, useEffect, useCallback } from "react";
import { adminFetch, API_URL } from "@/utils/api";
import { Modal } from "@/components/ui/Modal";
import {
  IconCreditCard,
  IconCheckCircle,
  IconAlertTriangle,
  IconClock,
  IconCalendar,
  IconReceipt,
  IconSparkles,
  IconLoader,
  IconArrowRight,
  IconStore,
} from "@/components/ui/Icons";

export default function SubscriptionPage() {
  const [loading, setLoading] = useState(true);
  const [subData, setSubData] = useState<any | null>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [allPlans, setAllPlans] = useState<any[]>([]);
  const [ufValue, setUfValue] = useState<number>(41350);

  // Modal para extender o cambiar plan
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [periodMonths, setPeriodMonths] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const fetchSubscriptionData = useCallback(async () => {
    try {
      setLoading(true);
      const [resSub, resInv, resPlans] = await Promise.all([
        adminFetch("/subscriptions/me"),
        adminFetch("/subscriptions/invoices"),
        fetch(`${API_URL}/store-registration/plans`),
      ]);

      if (resSub.ok) {
        const json = await resSub.json();
        setSubData(json);
        setSelectedPlanId(json.plan?.id || "");
      }

      if (resInv.ok) {
        const json = await resInv.json();
        setInvoices(Array.isArray(json) ? json : []);
      }

      if (resPlans.ok) {
        const json = await resPlans.json();
        setAllPlans(json.plans || []);
        if (json.uf?.value) setUfValue(json.uf.value);
      }
    } catch (err) {
      console.error("Error cargando suscripción:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSubscriptionData();
  }, [fetchSubscriptionData]);

  // Cálculo financiero para la extensión
  const currentTargetPlan =
    allPlans.find((p) => p.id === selectedPlanId) || subData?.plan;

  const calculateRenewTotals = () => {
    if (!currentTargetPlan) return { totalClp: 0, netUf: 0, discountPct: 0 };
    const priceUf = Number(currentTargetPlan.priceUf || currentTargetPlan.price || 0);

    let discountPct = 0;
    if (periodMonths >= 12) discountPct = 20;
    else if (periodMonths >= 6) discountPct = 10;

    const grossUf = priceUf * periodMonths;
    const netUf = grossUf * (1 - discountPct / 100);
    const netClp = Math.round(netUf * ufValue);
    const totalClp = Math.round(netClp * 1.19);

    return { totalClp, netUf: Number(netUf.toFixed(4)), discountPct };
  };

  const renewTotals = calculateRenewTotals();

  const handleRenewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);

    try {
      const res = await adminFetch("/subscriptions/renew", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          periodMonths,
          planId: selectedPlanId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Error al iniciar renovación con Webpay.");
      }

      // Redirigir a Webpay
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
      setModalError(err.message || "Error al conectar con Webpay.");
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-24">
        <IconLoader className="w-10 h-10 text-red animate-spin" />
      </div>
    );
  }

  const sub = subData?.subscription;
  const plan = subData?.plan;
  const stats = subData?.stats;

  const expiryDateFormatted = sub?.currentPeriodEnd
    ? new Date(sub.currentPeriodEnd).toLocaleDateString("es-CL", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "-";

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-8 animate-in fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/5">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="p-2 rounded-xl bg-red-500/10 text-red">
              <IconCreditCard className="w-5 h-5" />
            </span>
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-gray-4">
              GESTIÓN CORPORATIVA SAAS
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white">
            Mi Suscripción y Facturación
          </h1>
          <p className="text-xs sm:text-sm text-gray-4 mt-0.5">
            Monitorea los días restantes de tu tienda, capacidad de SKUs y renueva tu plan en 1 clic.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSelectedPlanId(plan?.id || "");
            setIsModalOpen(true);
          }}
          className="px-6 py-3 rounded-2xl bg-gradient-to-r from-red to-rose-600 hover:opacity-90 text-white font-bold text-sm shadow-lg shadow-red/20 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer self-start sm:self-auto"
        >
          <IconCreditCard className="w-4 h-4" />
          <span>Extender / Renovar Suscripción</span>
        </button>
      </div>

      {/* Tarjeta Principal de Estado de Suscripción */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Bloque 1: Plan y Tiempo Restante */}
        <div className="lg:col-span-2 p-6 sm:p-8 rounded-3xl bg-[#0E121B] border border-white/10 shadow-xl flex flex-col justify-between space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400 block mb-1">
                PLAN CONTRATADO
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                {plan?.name || "Plan Store"}
              </h2>
              <span className="text-xs text-gray-4">
                {plan?.priceUf} UF / mes (+ IVA) • Casa Matriz Base
              </span>
            </div>

            {/* Badge de Estado */}
            <div className="self-start sm:self-auto">
              {stats?.isExpired ? (
                <div className="px-3.5 py-1.5 rounded-full bg-red/10 border border-red/30 text-red text-xs font-bold flex items-center gap-2">
                  <IconAlertTriangle className="w-4 h-4" />
                  <span>SUSCRIPCIÓN VENCIDA</span>
                </div>
              ) : stats?.isExpiringSoon ? (
                <div className="px-3.5 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-bold flex items-center gap-2 animate-pulse">
                  <IconClock className="w-4 h-4" />
                  <span>POR VENCER ({stats?.daysRemaining} DÍAS)</span>
                </div>
              ) : (
                <div className="px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold flex items-center gap-2">
                  <IconCheckCircle className="w-4 h-4" />
                  <span>SUSCRIPCIÓN ACTIVA</span>
                </div>
              )}
            </div>
          </div>

          {/* Días Restantes en Grande */}
          <div className="p-6 rounded-2xl bg-[#080B12] border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1 text-center sm:text-left">
              <span className="text-xs font-mono text-gray-4 font-bold uppercase block">
                Tiempo de Cobertura Vigente
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl sm:text-5xl font-black text-white font-mono">
                  {stats?.daysRemaining || 0}
                </span>
                <span className="text-sm font-bold text-gray-4">DÍAS RESTANTES</span>
              </div>
              <p className="text-xs text-gray-4">
                Fecha exacta de expiración:{" "}
                <span className="text-white font-semibold">{expiryDateFormatted}</span>
              </p>
            </div>

            <div className="text-center sm:text-right">
              <span className="text-xs font-mono text-gray-4 font-bold uppercase block mb-1">
                UF Oficial del Día
              </span>
              <span className="text-xl font-bold font-mono text-emerald-400">
                ${ufValue.toLocaleString("es-CL")} CLP
              </span>
              <span className="text-[10px] text-gray-5 block mt-0.5">
                mindicador.cl / Banco Central
              </span>
            </div>
          </div>

          {/* Barra de progreso de días */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-gray-4">
              <span>Inicio de Periodo</span>
              <span>Progreso: {stats?.progressPercentage || 0}%</span>
              <span>Vencimiento</span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  stats?.isExpired
                    ? "bg-red"
                    : stats?.isExpiringSoon
                    ? "bg-amber-500"
                    : "bg-emerald-500"
                }`}
                style={{ width: `${Math.min(100, stats?.progressPercentage || 0)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Bloque 2: Capacidad de Catálogo (SKUs) */}
        <div className="p-6 sm:p-8 rounded-3xl bg-[#0E121B] border border-white/10 shadow-xl flex flex-col justify-between space-y-6">
          <div>
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-sky-400 block mb-1">
              INVENTARIO & CATÁLOGO
            </span>
            <h3 className="text-xl font-black text-white mb-2">Capacidad de SKUs</h3>
            <p className="text-xs text-gray-4 leading-relaxed">
              Cartas únicas registradas en tu vitrina y sincronizadas con Scryfall / Pokémon.
            </p>
          </div>

          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-[#080B12] border border-white/10 text-center">
              <span className="text-3xl font-black text-white font-mono block">
                {(stats?.currentSkusCount || 0).toLocaleString("es-CL")}
              </span>
              <span className="text-xs text-gray-4 font-semibold">
                {plan?.skuLimit === -1
                  ? "SKUs Ilimitados Permitidos"
                  : `de ${plan?.skuLimit?.toLocaleString("es-CL")} SKUs permitidos`}
              </span>
            </div>

            {plan?.skuLimit !== -1 && (
              <div className="space-y-1.5">
                <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      stats?.isOverLimit ? "bg-red" : "bg-sky-500"
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          ((stats?.currentSkusCount || 0) / (plan?.skuLimit || 1)) * 100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-gray-4">
                  <span>
                    {Math.round(
                      ((stats?.currentSkusCount || 0) / (plan?.skuLimit || 1)) * 100,
                    )}
                    % utilizado
                  </span>
                  {stats?.isOverLimit && (
                    <span className="text-red font-bold">¡Límite superado!</span>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedPlanId(plan?.id || "");
              setIsModalOpen(true);
            }}
            className="w-full py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2"
          >
            <span>Cambiar a Plan Superior (Upgrade)</span>
            <IconArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Historial de Facturación y Comprobantes */}
      <div className="p-6 sm:p-8 rounded-3xl bg-[#0E121B] border border-white/10 shadow-xl space-y-4">
        <div className="flex items-center gap-2 pb-4 border-b border-white/5">
          <IconReceipt className="w-5 h-5 text-gray-4" />
          <h3 className="text-lg font-bold text-white">Historial de Facturación y Pagos SaaS</h3>
        </div>

        {invoices.length === 0 ? (
          <div className="py-12 text-center text-gray-5 text-sm space-y-2">
            <IconReceipt className="w-12 h-12 stroke-current mx-auto opacity-20" />
            <p>Aún no registras comprobantes de pago adicionales en este periodo.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#080B12] text-gray-4 uppercase font-mono tracking-wider border-b border-white/5">
                <tr>
                  <th className="py-3 px-4">Fecha Pago</th>
                  <th className="py-3 px-4">Periodo Cubierto</th>
                  <th className="py-3 px-4">Meses</th>
                  <th className="py-3 px-4">Monto UF</th>
                  <th className="py-3 px-4">Monto CLP (+ IVA)</th>
                  <th className="py-3 px-4">Folio Webpay</th>
                  <th className="py-3 px-4 text-right">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-gray-3">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-white/5 transition-colors">
                    <td className="py-3 px-4 font-mono">
                      {inv.paidAt ? new Date(inv.paidAt).toLocaleDateString("es-CL") : "-"}
                    </td>
                    <td className="py-3 px-4">
                      {new Date(inv.periodStart).toLocaleDateString("es-CL")} al{" "}
                      {new Date(inv.periodEnd).toLocaleDateString("es-CL")}
                    </td>
                    <td className="py-3 px-4 font-bold">{inv.periodMonths} {inv.periodMonths === 1 ? "mes" : "meses"}</td>
                    <td className="py-3 px-4 font-mono">{Number(inv.amountUf).toFixed(2)} UF</td>
                    <td className="py-3 px-4 font-mono font-bold text-white">
                      ${Number(inv.amountClp).toLocaleString("es-CL")}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-gray-4">
                      {inv.gatewayAuthCode || inv.gatewayBuyOrder || "-"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          inv.status === "PAID"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-amber-500/15 text-amber-400"
                        }`}
                      >
                        {inv.status === "PAID" ? "PAGADO" : inv.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal para Extender o Cambiar Plan */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Extender o Renovar Suscripción"
        maxWidth="lg"
      >
        <form onSubmit={handleRenewSubmit} className="space-y-6">
          {modalError && (
            <div className="p-3.5 rounded-xl bg-red/10 border border-red/30 text-red text-xs font-semibold flex items-center gap-2">
              <IconAlertTriangle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          {/* Selección de Plan */}
          <div>
            <label className="text-xs font-semibold text-white/70 block mb-2">
              Plan Contratado
            </label>
            <div className="grid grid-cols-2 gap-2">
              {allPlans.map((p) => {
                const isSelected = selectedPlanId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPlanId(p.id)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      isSelected
                        ? "bg-[#080B12] border-red ring-1 ring-red"
                        : "bg-[#080B12]/50 border-white/10 hover:border-white/20"
                    }`}
                  >
                    <span className="font-bold text-sm text-white block truncate">{p.name}</span>
                    <span className="text-xs font-mono text-emerald-400">{p.priceUf} UF/mes</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selector de Periodo */}
          <div>
            <label className="text-xs font-semibold text-white/70 block mb-2">
              Meses a Renovar
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPeriodMonths(1)}
                className={`py-2.5 px-3 rounded-xl border text-center text-xs font-bold transition-all ${
                  periodMonths === 1
                    ? "bg-red text-white border-red"
                    : "bg-[#080B12] border-white/10 text-gray-4 hover:text-white"
                }`}
              >
                1 Mes
              </button>
              <button
                type="button"
                onClick={() => setPeriodMonths(6)}
                className={`py-2.5 px-3 rounded-xl border text-center text-xs font-bold transition-all ${
                  periodMonths === 6
                    ? "bg-red text-white border-red"
                    : "bg-[#080B12] border-white/10 text-gray-4 hover:text-white"
                }`}
              >
                <span>6 Meses </span>
                <span className="text-[10px] text-emerald-400 font-mono block">(-10%)</span>
              </button>
              <button
                type="button"
                onClick={() => setPeriodMonths(12)}
                className={`py-2.5 px-3 rounded-xl border text-center text-xs font-bold transition-all ${
                  periodMonths === 12
                    ? "bg-red text-white border-red"
                    : "bg-[#080B12] border-white/10 text-gray-4 hover:text-white"
                }`}
              >
                <span>1 Año </span>
                <span className="text-[10px] text-amber-400 font-mono block">(-20%)</span>
              </button>
            </div>
          </div>

          {/* Desglose de Pago */}
          <div className="p-4 rounded-2xl bg-[#080B12] border border-white/10 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-gray-4">Plan y Cobertura:</span>
              <span className="font-bold text-white">
                {currentTargetPlan?.name} ({periodMonths} {periodMonths === 1 ? "mes" : "meses"})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-4">UF del Día:</span>
              <span className="font-mono text-gray-3">${ufValue.toLocaleString("es-CL")} CLP</span>
            </div>
            {renewTotals.discountPct > 0 && (
              <div className="flex justify-between text-amber-400">
                <span>Descuento por plazo:</span>
                <span className="font-bold">-{renewTotals.discountPct}%</span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-white/10 text-sm font-bold">
              <span className="text-white">Total a Pagar (IVA inc.):</span>
              <span className="text-emerald-400 font-mono">
                ${renewTotals.totalClp.toLocaleString("es-CL")} CLP
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-gray-4 hover:text-white transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-xl bg-red hover:bg-red/90 text-white font-bold text-xs shadow-lg shadow-red/20 flex items-center gap-2 transition-all disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <IconLoader className="w-4 h-4 animate-spin" />
                  <span>Conectando con Webpay...</span>
                </>
              ) : (
                <>
                  <IconCreditCard className="w-4 h-4" />
                  <span>Pagar con Webpay Plus</span>
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
