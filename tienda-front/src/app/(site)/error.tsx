"use client";
import React, { useEffect } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  IconAlertTriangle,
  IconRefresh,
  IconArrowLeft,
} from "@/components/ui/Icons";

interface SiteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function SiteError({ error, reset }: SiteErrorProps) {
  const t = useTranslations("errors");

  useEffect(() => {
    console.error("TapTrade runtime boundary error:", error);
  }, [error]);

  return (
    <main className="min-h-[70vh] flex items-center justify-center px-4 py-24 bg-[var(--tt-bg-canvas)] transition-colors duration-200">
      <div className="max-w-lg w-full bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-2xl shadow-xl p-8 sm:p-10 text-center">
        <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/25 flex items-center justify-center mx-auto mb-5">
          <IconAlertTriangle className="w-7 h-7 text-red-500" />
        </div>

        <h1 className="text-xl sm:text-2xl font-black text-[var(--tt-text-main)] mb-3">
          {t("runtime_title")}
        </h1>

        <p className="text-sm text-[var(--tt-text-muted)] leading-relaxed mb-7">
          {t("runtime_desc")}
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 font-bold text-white bg-red hover:bg-red-dark py-3 px-6 rounded-xl transition-all shadow-lg shadow-red/25"
          >
            <IconRefresh className="w-4 h-4" />
            <span>{t("retry_button")}</span>
          </button>

          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 font-bold text-[var(--tt-text-main)] bg-[var(--tt-bg-subtle)] hover:bg-[var(--tt-border-subtle)] border border-[var(--tt-border-medium)] py-3 px-6 rounded-xl transition-all"
          >
            <IconArrowLeft className="w-4 h-4" />
            <span>{t("go_home_button")}</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
