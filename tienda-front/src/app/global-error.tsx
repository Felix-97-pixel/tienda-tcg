"use client";
import React, { useEffect } from "react";
import "./css/euclid-circular-a-font.css";
import "./css/store-style.css";
import esErrors from "../../messages/es/errors.json";
import enErrors from "../../messages/en/errors.json";
import ptErrors from "../../messages/pt/errors.json";
import { IconAlertTriangle, IconRefresh, IconArrowLeft } from "@/components/ui/Icons";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

const getMessagesByLocale = () => {
  if (typeof document === "undefined") return esErrors;
  const lang = (document.documentElement.lang || "es").toLowerCase();
  if (lang.startsWith("en")) return enErrors;
  if (lang.startsWith("pt")) return ptErrors;
  return esErrors;
};

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  const dict = getMessagesByLocale();

  useEffect(() => {
    console.error("TapTrade global error boundary:", error);
  }, [error]);

  return (
    <html lang="es" className="dark">
      <body className="min-h-screen bg-[var(--tt-bg-canvas)] text-[var(--tt-text-main)] flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-2xl shadow-2xl p-8 sm:p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/25 flex items-center justify-center mx-auto mb-5">
            <IconAlertTriangle className="w-7 h-7 text-red-500" />
          </div>

          <h1 className="text-xl sm:text-2xl font-black text-[var(--tt-text-main)] mb-3">
            {dict.runtime_title}
          </h1>

          <p className="text-sm text-[var(--tt-text-muted)] leading-relaxed mb-7">
            {dict.runtime_desc}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 font-bold text-white bg-red hover:bg-red-dark py-3 px-6 rounded-xl transition-all shadow-lg shadow-red/25"
            >
              <IconRefresh className="w-4 h-4" />
              <span>{dict.retry_button}</span>
            </button>

            <a
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 font-bold text-[var(--tt-text-main)] bg-[var(--tt-bg-subtle)] hover:bg-[var(--tt-border-subtle)] border border-[var(--tt-border-medium)] py-3 px-6 rounded-xl transition-all"
            >
              <IconArrowLeft className="w-4 h-4" />
              <span>{dict.go_home_button}</span>
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
