import React from "react";
import Link from "next/link";
import Image from "next/image";
import { cookies } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import "./css/euclid-circular-a-font.css";
import "./css/store-style.css";
import { IconArrowLeft } from "@/components/ui/Icons";

export default async function RootNotFound() {
  const locale = await getLocale();
  const t = await getTranslations("errors");
  const cookieStore = await cookies();
  const savedTheme = cookieStore.get("theme")?.value;
  const themeClass = savedTheme === "light" ? "light" : "dark";

  return (
    <html lang={locale} className={themeClass}>
      <body className="min-h-screen bg-[var(--tt-bg-canvas)] text-[var(--tt-text-main)] flex items-center justify-center p-4 transition-colors duration-200">
        <div className="max-w-lg w-full bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] rounded-2xl shadow-2xl p-8 sm:p-10 text-center">
          <Image
            src="/images/404.svg"
            alt="404"
            className="mx-auto mb-6 w-48 sm:w-56 h-auto"
            width={288}
            height={190}
          />
          <h1 className="text-xl sm:text-2xl font-black text-[var(--tt-text-main)] mb-3">
            {t("not_found_title")}
          </h1>
          <p className="text-sm text-[var(--tt-text-muted)] leading-relaxed mb-7">
            {t("not_found_desc")}
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 font-bold text-white bg-red hover:bg-red-dark py-3 px-6 rounded-xl transition-all shadow-lg shadow-red/25"
          >
            <IconArrowLeft className="w-4 h-4" />
            <span>{t("back_to_home")}</span>
          </Link>
        </div>
      </body>
    </html>
  );
}
