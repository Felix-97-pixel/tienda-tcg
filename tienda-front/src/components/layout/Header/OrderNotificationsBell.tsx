"use client";
import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { API_URL } from "@/utils/api";
import {
  IconBell,
  IconTruck,
  IconCheckCircle,
  IconAlertTriangle,
  IconExternalLink,
  IconStore,
} from "@/components/ui/Icons";

interface OrderNotificationItem {
  eventKey: string;
  vendorOrderId: string;
  orderId: string;
  buyOrder: string;
  storeName: string;
  storeAddress?: string | null;
  status: "PAID" | "REFUNDED";
  settlementStatus: string;
  deliveryStatus: string | null;
  shippingCourier: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  isLocalPickup: boolean;
  itemsCount: number;
  updatedAt: string;
}

interface OrderNotificationsBellProps {
  userId: string;
}

const getStorageKey = (userId: string) => `taptrade_read_order_notifs_${userId}`;

const loadReadKeys = (userId: string): Set<string> => {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
};

const saveReadKeys = (userId: string, keys: Set<string>) => {
  if (typeof window === "undefined") return;
  try {
    const bounded = Array.from(keys).slice(-100);
    window.localStorage.setItem(getStorageKey(userId), JSON.stringify(bounded));
  } catch {
    // Ignorar error de cuota en localStorage
  }
};

const OrderNotificationsBell: React.FC<OrderNotificationsBellProps> = ({ userId }) => {
  const t = useTranslations("header");
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<OrderNotificationItem[]>([]);
  const [readKeys, setReadKeys] = useState<Set<string>>(() => loadReadKeys(userId));
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await fetch(`${API_URL}/users/me/order-notifications`, {
        credentials: "include",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.notifications)) {
        setNotifications(data.notifications);
      }
    } catch {
      // Silencioso para no interferir con la navegación
    }
  }, [userId]);

  useEffect(() => {
    setReadKeys(loadReadKeys(userId));
    fetchNotifications();
  }, [userId, fetchNotifications]);

  useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const unreadCount = notifications.filter((n) => !readKeys.has(n.eventKey)).length;

  const markAsRead = (eventKey: string) => {
    setReadKeys((prev) => {
      const next = new Set(prev);
      next.add(eventKey);
      saveReadKeys(userId, next);
      return next;
    });
  };

  const markAllAsRead = () => {
    setReadKeys((prev) => {
      const next = new Set(prev);
      notifications.forEach((n) => next.add(n.eventKey));
      saveReadKeys(userId, next);
      return next;
    });
  };

  const getVisualState = (item: OrderNotificationItem) => {
    if (item.status === "REFUNDED") {
      const isDisputed = item.settlementStatus === "DISPUTED";
      return {
        badgeLabel: isDisputed
          ? t("notifications_status_disputed")
          : t("notifications_status_refunded"),
        badgeClass:
          "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30",
        description: isDisputed
          ? t("notifications_desc_disputed")
          : t("notifications_desc_refunded"),
        icon: <IconAlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />,
      };
    }

    if (item.deliveryStatus === "DISPATCHED") {
      if (item.isLocalPickup) {
        return {
          badgeLabel: t("notifications_status_pickup_ready"),
          badgeClass:
            "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30",
          description: t("notifications_desc_pickup_ready"),
          icon: <IconStore className="w-4 h-4 text-emerald-500 shrink-0" />,
        };
      }
      return {
        badgeLabel: t("notifications_status_dispatched"),
        badgeClass:
          "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30",
        description: t("notifications_desc_dispatched", {
          courier: item.shippingCourier || "Courier",
          tracking: item.trackingNumber || "-",
        }),
        icon: <IconTruck className="w-4 h-4 text-emerald-500 shrink-0" />,
      };
    }

    if (item.isLocalPickup) {
      return {
        badgeLabel: t("notifications_status_pickup_pending"),
        badgeClass:
          "bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30",
        description: t("notifications_desc_pickup_pending"),
        icon: <IconStore className="w-4 h-4 text-blue-500 shrink-0" />,
      };
    }

    return {
      badgeLabel: t("notifications_status_preparing"),
      badgeClass:
        "bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30",
      description: t("notifications_desc_preparing"),
      icon: <IconCheckCircle className="w-4 h-4 text-blue-500 shrink-0" />,
    };
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen) {
            fetchNotifications();
          }
        }}
        aria-label={t("notifications_aria")}
        title={t("notifications_title")}
        className="relative h-10 w-10 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] hover:border-red-500/40 text-[var(--tt-text-muted)] hover:text-red-500 transition-all shadow-sm group shrink-0 flex items-center justify-center"
      >
        <div className="relative">
          <IconBell className="w-5 h-5 group-hover:text-red-400 transition-colors" />
          {unreadCount > 0 && (
            <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-bold font-mono flex items-center justify-center animate-pulse">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </div>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[320px] sm:w-[370px] rounded-2xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] shadow-2xl overflow-hidden z-[10000]">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--tt-border-subtle)] bg-[var(--tt-bg-subtle)]">
            <div className="flex items-center gap-2">
              <IconBell className="w-4 h-4 text-red-500" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--tt-text-main)]">
                {t("notifications_title")}
              </h3>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-[11px] font-bold text-red-600 dark:text-red-400 hover:underline"
              >
                {t("notifications_mark_all")}
              </button>
            )}
          </div>

          {/* List */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-[var(--tt-border-subtle)]">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <IconTruck className="w-8 h-8 text-[var(--tt-text-muted)] opacity-40 mx-auto mb-2" />
                <p className="text-xs text-[var(--tt-text-muted)]">
                  {t("notifications_empty")}
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const isUnread = !readKeys.has(item.eventKey);
                const state = getVisualState(item);
                return (
                  <div
                    key={item.eventKey}
                    className={`px-4 py-3 transition-colors ${
                      isUnread
                        ? "bg-red-500/[0.04] dark:bg-red-500/[0.07]"
                        : "hover:bg-[var(--tt-bg-subtle)]"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5">{state.icon}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <Link
                            href="/my-account?tab=orders"
                            onClick={() => {
                              markAsRead(item.eventKey);
                              setOpen(false);
                            }}
                            className="text-xs font-extrabold text-[var(--tt-text-main)] hover:text-red-500 truncate"
                          >
                            {item.storeName} · #{item.buyOrder}
                          </Link>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${state.badgeClass}`}
                          >
                            {state.badgeLabel}
                          </span>
                        </div>

                        <p className="text-[11px] text-[var(--tt-text-muted)] leading-snug">
                          {state.description}
                        </p>

                        <div className="flex items-center justify-between gap-2 mt-2">
                          <span className="text-[10px] font-mono text-[var(--tt-text-muted)]">
                            {t("notifications_items_count", { count: item.itemsCount })}
                          </span>

                          <div className="flex items-center gap-2">
                            {item.deliveryStatus === "DISPATCHED" &&
                              item.trackingUrl &&
                              !item.isLocalPickup && (
                                <a
                                  href={item.trackingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => markAsRead(item.eventKey)}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                                >
                                  <span>{t("notifications_track_package")}</span>
                                  <IconExternalLink className="w-3 h-3" />
                                </a>
                              )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 border-t border-[var(--tt-border-subtle)] bg-[var(--tt-bg-subtle)] text-center">
            <Link
              href="/my-account?tab=orders"
              onClick={() => setOpen(false)}
              className="text-xs font-bold text-red-600 dark:text-red-400 hover:underline"
            >
              {t("notifications_view_all")}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrderNotificationsBell;
