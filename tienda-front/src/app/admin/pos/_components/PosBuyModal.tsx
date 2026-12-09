import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { adminFetch } from '@/utils/api';
import { PosBuyCartItem } from './PosBuyCart';
import { IconCash, IconWallet, IconX, IconFolder } from '@/components/ui/Icons';

interface PosBuyModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: PosBuyCartItem[];
  onConfirmPayout: (payload: {
    payoutMethod: 'STORE_CREDIT' | 'CASH';
    totalAmount: number;
    userId?: string;
    customerName?: string;
    customerEmail?: string;
    customerRut?: string;
    notes?: string;
    storageLocationId?: string | null;
  }) => Promise<void>;
  isProcessing: boolean;
}

export default function PosBuyModal({
  isOpen,
  onClose,
  items,
  onConfirmPayout,
  isProcessing,
}: PosBuyModalProps) {
  const t = useTranslations("admin.pos_page");
  const ts = useTranslations("storage_page");
  const [payoutMethod, setPayoutMethod] = useState<'STORE_CREDIT' | 'CASH'>('STORE_CREDIT');
  const [storageLocations, setStorageLocations] = useState<Array<{ id: string; name: string; code?: string | null }>>([]);
  const [selectedStorageLocationId, setSelectedStorageLocationId] = useState<string>('');
  const [customerSearchTerm, setCustomerSearchTerm] = useState('');
  const [customerResults, setCustomerResults] = useState<any[]>([]);
  const [searchingCustomer, setSearchingCustomer] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerRut, setCustomerRut] = useState('');
  const [notes, setNotes] = useState('');

  const totalCash = items.reduce((acc, i) => acc + i.cashPrice * i.quantity, 0);
  const totalCredit = items.reduce((acc, i) => acc + i.creditPrice * i.quantity, 0);
  const selectedAmount = payoutMethod === 'STORE_CREDIT' ? totalCredit : totalCash;

  useEffect(() => {
    if (!isOpen) return;
    setSelectedStorageLocationId('');
    adminFetch('/storage-locations')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.locations) setStorageLocations(data.locations);
      })
      .catch(() => {});
  }, [isOpen]);

  // Búsqueda de cliente registrado para abonar Store Credit
  useEffect(() => {
    if (!isOpen || customerSearchTerm.trim().length < 2) {
      setCustomerResults([]);
      return;
    }

    const timer = setTimeout(() => {
      setSearchingCustomer(true);
      adminFetch(`/users/search?query=${encodeURIComponent(customerSearchTerm.trim())}`)
        .then((res) => (res.ok ? res.json() : []))
        .then((data) => setCustomerResults(Array.isArray(data) ? data : []))
        .catch(() => setCustomerResults([]))
        .finally(() => setSearchingCustomer(false));
    }, 300);

    return () => clearTimeout(timer);
  }, [customerSearchTerm, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirmPayout({
      payoutMethod,
      totalAmount: selectedAmount,
      userId: selectedUser?.id,
      customerName: selectedUser?.name || customerName,
      customerEmail: selectedUser?.email || customerEmail,
      customerRut: selectedUser?.phone || customerRut,
      notes,
      storageLocationId: selectedStorageLocationId || null,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-[#0E121B] rounded-2xl border border-white/10 shadow-2xl p-6 space-y-5 text-white">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 className="text-lg font-black text-white">
              {t("confirm_tradein_title")}
            </h2>
            <p className="text-xs text-white/50">
              {t("cards_to_receive", { count: items.length })}
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={isProcessing}
            type="button"
            className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10"
          >
            <IconX className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Selector de Método de Pago al Cliente */}
          <div>
            <label className="text-xs font-bold text-white/60 uppercase block mb-2">
              {t("how_to_pay_customer")}
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPayoutMethod('STORE_CREDIT')}
                className={`p-3 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                  payoutMethod === 'STORE_CREDIT'
                    ? 'bg-cyan-950/40 border-cyan-500 text-cyan-300 ring-1 ring-cyan-500 shadow-md'
                    : 'bg-white/[0.02] border-white/10 text-white/60 hover:border-white/20'
                }`}
              >
                <IconWallet className="w-5 h-5 text-cyan-400" />
                <span className="text-xs font-black uppercase">{t("store_credit")}</span>
                <span className="font-mono text-sm font-bold text-cyan-300">
                  ${totalCredit.toLocaleString('es-CL')} CLP
                </span>
                {totalCredit > totalCash && (
                  <span className="text-[10px] text-amber-300 font-bold">
                    {t("extra_amount", { amount: (totalCredit - totalCash).toLocaleString('es-CL') })}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setPayoutMethod('CASH')}
                className={`p-3 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                  payoutMethod === 'CASH'
                    ? 'bg-emerald-950/40 border-emerald-500 text-emerald-300 ring-1 ring-emerald-500 shadow-md'
                    : 'bg-white/[0.02] border-white/10 text-white/60 hover:border-white/20'
                }`}
              >
                <IconCash className="w-5 h-5 text-emerald-400" />
                <span className="text-xs font-black uppercase">{t("cash_method_label")}</span>
                <span className="font-mono text-sm font-bold text-emerald-400">
                  ${totalCash.toLocaleString('es-CL')} CLP
                </span>
                <span className="text-[10px] text-white/40">{t("direct_cash_outflow")}</span>
              </button>
            </div>
          </div>

          {/* Si elige Crédito de Tienda, requiere cliente registrado */}
          <div className="space-y-3 pt-2 border-t border-white/10">
            <label className="text-xs font-bold text-white/70 uppercase block">
              {payoutMethod === 'STORE_CREDIT'
                ? t('customer_for_credit_req')
                : t('customer_data_opt')}
            </label>

            {selectedUser ? (
              <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-cyan-500/30">
                <div>
                  <p className="text-sm font-bold text-white">
                    {selectedUser.name || t('default_user')}
                  </p>
                  <p className="text-xs text-cyan-400 font-mono">
                    {selectedUser.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="text-xs text-white/40 hover:text-white underline"
                >
                  {t("change_btn")}
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  value={customerSearchTerm}
                  onChange={(e) => setCustomerSearchTerm(e.target.value)}
                  placeholder={t("search_user_placeholder")}
                  className="w-full px-3 py-2.5 bg-[#07090E] border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                />

                {searchingCustomer && (
                  <p className="text-[11px] text-white/40">{t("searching_users")}</p>
                )}

                {customerResults.length > 0 && (
                  <div className="max-h-36 overflow-y-auto bg-[#07090E] border border-white/10 rounded-xl divide-y divide-white/5">
                    {customerResults.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          setSelectedUser(u);
                          setCustomerSearchTerm('');
                          setCustomerResults([]);
                        }}
                        className="w-full text-left p-2.5 hover:bg-white/5 flex items-center justify-between"
                      >
                        <div>
                          <p className="text-xs font-bold text-white">{u.name || t('default_user')}</p>
                          <p className="text-[10px] text-white/40">{u.email}</p>
                        </div>
                        <span className="text-[10px] text-cyan-400 font-bold">{t("select_btn")}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Campos manuales de nombre si no está registrado */}
                {payoutMethod === 'CASH' && !selectedUser && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <input
                      type="text"
                      placeholder={t("customer_name_placeholder")}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="px-3 py-2 bg-[#07090E] border border-white/10 rounded-xl text-xs text-white"
                    />
                    <input
                      type="text"
                      placeholder={t("rut_or_phone_placeholder")}
                      value={customerRut}
                      onChange={(e) => setCustomerRut(e.target.value)}
                      className="px-3 py-2 bg-[#07090E] border border-white/10 rounded-xl text-xs text-white"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Ubicación física opcional (Por defecto: Asignar después para no frenar el mostrador) */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-white/60 uppercase flex items-center gap-1.5">
              <IconFolder className="w-3.5 h-3.5 text-cyan-400" />
              <span>{ts("pos_buy_location_label")}</span>
            </label>
            <select
              value={selectedStorageLocationId}
              onChange={(e) => setSelectedStorageLocationId(e.target.value)}
              className="w-full px-3 py-2 bg-[#07090E] border border-white/10 rounded-xl text-xs text-white outline-none focus:border-cyan-500"
            >
              <option value="">{ts("pos_buy_assign_later")}</option>
              {storageLocations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.code ? `[${loc.code}] ` : ""}{loc.name}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-white/40 leading-relaxed">
              {ts("pos_buy_location_hint")}
            </p>
          </div>

          {/* Notas u observaciones */}
          <div>
            <label className="text-xs font-bold text-white/50 uppercase block mb-1">
              {t("notes_opt_label")}
            </label>
            <input
              type="text"
              placeholder={t("notes_opt_placeholder")}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 bg-[#07090E] border border-white/10 rounded-xl text-xs text-white"
            />
          </div>

          {/* Resumen Final */}
          <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/10 flex items-center justify-between">
            <span className="text-xs text-white/60">{t("total_to_disburse")}</span>
            <span className="font-mono text-lg font-black text-emerald-400">
              ${selectedAmount.toLocaleString('es-CL')} CLP
            </span>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isProcessing}
              className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-white"
            >
              {t("cancel_btn")}
            </button>
            <button
              type="submit"
              disabled={isProcessing || (payoutMethod === 'STORE_CREDIT' && !selectedUser)}
              className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-black uppercase text-white shadow-lg shadow-emerald-600/30"
            >
              {isProcessing ? t('processing_btn') : t('confirm_purchase_btn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

