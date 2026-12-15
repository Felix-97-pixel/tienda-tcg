"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import { logout } from "@/redux/features/auth-slice";
import { API_URL } from "@/utils/api";
import LanguageSelector from "@/components/ui/LanguageSelector";
import ThemeToggle from "@/components/ui/ThemeToggle";
import {
  IconOrders,
  IconMapPin,
  IconWallet,
  IconUser,
  IconHeart,
  IconLogout,
  IconChevronDown,
  IconChevronRight,
  IconBookOpen,
} from "@/components/ui/Icons";

interface UserDropdownProps {
  user: {
    id?: string;
    name?: string;
    email?: string;
    role?: string;
  } | null;
}

export default function UserDropdown({ user }: UserDropdownProps) {
  const tNav = useTranslations("nav.account_menu");
  const tAccount = useTranslations("account");
  const [isOpen, setIsOpen] = useState(false);
  const [unreadKeys, setUnreadKeys] = useState<string[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const dispatch = useDispatch();
  const router = useRouter();

  const unreadCount = unreadKeys.length;

  // Cargar contador de notificaciones de pedidos sin leer (solo cliente)
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const storageKey = `taptrade_read_order_notifs_${user.id}`;

    const fetchUnread = async () => {
      try {
        const res = await fetch(`${API_URL}/users/me/order-notifications`, {
          credentials: "include",
        });
        if (!res.ok) return;
        const data = await res.json();
        const items: Array<{ eventKey?: string }> = Array.isArray(data)
          ? data
          : Array.isArray(data?.notifications)
          ? data.notifications
          : [];
        if (cancelled) return;

        let readSet = new Set<string>();
        try {
          const raw = window.localStorage.getItem(storageKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) readSet = new Set(parsed.map(String));
          }
        } catch {
          // ignore
        }

        const keys = items
          .map((it) => String(it.eventKey || ""))
          .filter((k) => k && !readSet.has(k));
        setUnreadKeys(keys);
      } catch {
        // ignore network errors
      }
    };

    fetchUnread();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const markOrdersRead = () => {
    if (!user?.id || unreadKeys.length === 0) return;
    const storageKey = `taptrade_read_order_notifs_${user.id}`;
    try {
      const raw = window.localStorage.getItem(storageKey);
      const existing: string[] = raw ? JSON.parse(raw) : [];
      const merged = Array.from(new Set([...(Array.isArray(existing) ? existing : []), ...unreadKeys])).slice(-100);
      window.localStorage.setItem(storageKey, JSON.stringify(merged));
    } catch {
      // ignore
    }
    setUnreadKeys([]);
  };

  // Cerrar al hacer click fuera o al presionar ESC
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleLogout = async () => {
    setIsOpen(false);
    try {
      await fetch(`${API_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Ignore network errors on logout
    }
    dispatch(logout());
    router.push("/");
  };

  const displayName = user?.name || user?.email?.split("@")[0] || tAccount("title");
  const initial = (user?.name || user?.email || "U").slice(0, 1).toUpperCase();

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      {/* Botón Trigger del Avatar en Header */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="true"
        className={`h-10 flex items-center gap-2 px-2.5 rounded-xl border border-[var(--tt-border-medium)] transition-all duration-200 shadow-sm ${
          isOpen
            ? "bg-red-500/10 border-red-500/40 text-red-500 shadow-lg shadow-red-500/10"
            : "bg-[var(--tt-bg-surface)] hover:border-red-500/40 text-[var(--tt-text-main)]"
        }`}
        title={tAccount("title")}
      >
        <div className="relative w-6 h-6 rounded-lg bg-gradient-to-br from-red-600/40 to-red-500/20 text-red-400 font-bold text-xs flex items-center justify-center border border-red-500/30 shrink-0">
          {initial}
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-600 ring-2 ring-[var(--tt-bg-surface)] animate-pulse"
            />
          )}
        </div>
        <IconChevronDown
          className={`w-3.5 h-3.5 text-[var(--tt-text-muted)] transition-transform duration-200 hidden sm:inline-block ${
            isOpen ? "rotate-180 text-red-500" : ""
          }`}
        />
      </button>

      {/* Menú Desplegable Flotante */}
      <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 4 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="absolute right-0 top-full mt-2 w-72 origin-top-right rounded-2xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] p-2 shadow-2xl z-50"
          role="menu"
        >
          {/* Cabecera del Usuario en el Menú */}
          <div className="p-3 bg-[var(--tt-bg-subtle)] rounded-xl border border-[var(--tt-border-subtle)] mb-1.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-600 to-red-700 text-white font-extrabold text-sm flex items-center justify-center shadow-md shadow-red-600/20 shrink-0">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[var(--tt-text-main)] truncate leading-tight">
                {user?.name || tNav("default_user")}
              </p>
              <p className="text-[11px] text-[var(--tt-text-muted)] truncate mt-0.5" title={user?.email}>
                {user?.email}
              </p>
              <span className="inline-block mt-1 px-2 py-0.5 text-[9px] font-bold text-red-500 bg-red-500/10 border border-red-500/20 rounded-full uppercase tracking-wider">
                {tNav("buyer_badge")}
              </span>
            </div>
          </div>

          {/* Opciones Principales de Navegación */}
          <div className="space-y-1">
            <Link
              href="/my-account?tab=sell-binder"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] hover:bg-black/5 dark:hover:bg-white/5 transition-all group bg-red-500/5 border border-red-500/20"
              role="menuitem"
            >
              <div className="w-7 h-7 rounded-lg bg-red-500/10 text-red-500 flex items-center justify-center transition-colors">
                <IconBookOpen className="w-4 h-4" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="font-bold text-[var(--tt-text-main)] group-hover:text-red-500 transition-colors">
                    {tNav("binder_title")}
                  </p>
                  <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-red-500 text-white uppercase">
                    50 Slots
                  </span>
                </div>
                <p className="text-[10px] text-[var(--tt-text-muted)] opacity-75 group-hover:opacity-100 transition-opacity">
                  {tNav("binder_desc")}
                </p>
              </div>
              <IconChevronRight className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all text-red-500" />
            </Link>

            <Link
              href="/my-account?tab=orders"
              onClick={() => {
                markOrdersRead();
                setIsOpen(false);
              }}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] hover:bg-black/5 dark:hover:bg-white/5 transition-all group"
              role="menuitem"
            >
              <div className="w-7 h-7 rounded-lg bg-black/5 dark:bg-white/5 group-hover:bg-red-500/10 text-[var(--tt-text-muted)] group-hover:text-red-500 flex items-center justify-center transition-colors">
                <IconOrders className="w-4 h-4" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-[var(--tt-text-main)] group-hover:text-red-500 transition-colors">{tNav("orders_title")}</p>
                  {unreadCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-mono font-black flex items-center justify-center">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-[var(--tt-text-muted)] opacity-75 group-hover:opacity-100 transition-opacity">
                  {tNav("orders_desc")}
                </p>
              </div>
              <IconChevronRight className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
            </Link>

            <Link
              href="/my-account?tab=address"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] hover:bg-black/5 dark:hover:bg-white/5 transition-all group"
              role="menuitem"
            >
              <div className="w-7 h-7 rounded-lg bg-black/5 dark:bg-white/5 group-hover:bg-red-500/10 text-[var(--tt-text-muted)] group-hover:text-red-500 flex items-center justify-center transition-colors">
                <IconMapPin className="w-4 h-4" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-[var(--tt-text-main)] group-hover:text-red-500 transition-colors">{tNav("addresses_title")}</p>
                <p className="text-[10px] text-[var(--tt-text-muted)] opacity-75 group-hover:opacity-100 transition-opacity">
                  {tNav("addresses_desc")}
                </p>
              </div>
              <IconChevronRight className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
            </Link>

            <Link
              href="/my-account?tab=credits"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] hover:bg-black/5 dark:hover:bg-white/5 transition-all group"
              role="menuitem"
            >
              <div className="w-7 h-7 rounded-lg bg-black/5 dark:bg-white/5 group-hover:bg-amber-500/10 text-[var(--tt-text-muted)] group-hover:text-amber-500 flex items-center justify-center transition-colors">
                <IconWallet className="w-4 h-4" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-[var(--tt-text-main)] group-hover:text-amber-500 transition-colors">{tNav("credits_title")}</p>
                <p className="text-[10px] text-[var(--tt-text-muted)] opacity-75 group-hover:opacity-100 transition-opacity">
                  {tNav("credits_desc")}
                </p>
              </div>
              <IconChevronRight className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
            </Link>

            <Link
              href="/my-account?tab=account-details"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] hover:bg-black/5 dark:hover:bg-white/5 transition-all group"
              role="menuitem"
            >
              <div className="w-7 h-7 rounded-lg bg-black/5 dark:bg-white/5 group-hover:bg-red-500/10 text-[var(--tt-text-muted)] group-hover:text-red-500 flex items-center justify-center transition-colors">
                <IconUser className="w-4 h-4" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-[var(--tt-text-main)] group-hover:text-red-500 transition-colors">{tNav("details_title")}</p>
                <p className="text-[10px] text-[var(--tt-text-muted)] opacity-75 group-hover:opacity-100 transition-opacity">
                  {tNav("details_desc")}
                </p>
              </div>
              <IconChevronRight className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
            </Link>

            <Link
              href="/wishlist"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] hover:bg-black/5 dark:hover:bg-white/5 transition-all group"
              role="menuitem"
            >
              <div className="w-7 h-7 rounded-lg bg-black/5 dark:bg-white/5 group-hover:bg-red-500/10 text-[var(--tt-text-muted)] group-hover:text-red-500 flex items-center justify-center transition-colors">
                <IconHeart className="w-4 h-4" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-[var(--tt-text-main)] group-hover:text-red-500 transition-colors">{tNav("wishlist_title")}</p>
                <p className="text-[10px] text-[var(--tt-text-muted)] opacity-75 group-hover:opacity-100 transition-opacity">
                  {tNav("wishlist_desc")}
                </p>
              </div>
              <IconChevronRight className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
            </Link>
          </div>

          {/* Separador */}
          <div className="my-1.5 border-t border-[var(--tt-border-subtle)]" />

          {/* Preferencias rápidas (Tema Claro/Oscuro e Idioma) */}
          <div className="px-2 py-1.5 flex items-center justify-between gap-2">
            <ThemeToggle />
            <LanguageSelector />
          </div>

          {/* Separador */}
          <div className="my-1.5 border-t border-[var(--tt-border-subtle)]" />

          {/* Botón Cerrar Sesión */}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-red-500 hover:bg-red-500/10 transition-all group text-left"
            role="menuitem"
          >
            <div className="w-7 h-7 rounded-lg bg-red-500/10 group-hover:bg-red-500/20 text-red-500 flex items-center justify-center transition-colors">
              <IconLogout className="w-4 h-4" />
            </div>
            <span>{tNav("logout")}</span>
          </button>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
