import { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getLocale, getTranslations } from "next-intl/server";
import { ReduxProvider } from "@/redux/provider";
import ToastContainer from "@/components/layout/ToastContainer";
import { ThemeProvider } from "../context/ThemeContext";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import {
  IconStore,
  IconShieldCheck,
  IconArrowLeft,
} from "@/components/ui/Icons";
import "../css/euclid-circular-a-font.css";
import "../css/store-style.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("register_store");
  return {
    title: t("layout_meta_title"),
    description: t("layout_meta_desc"),
    icons: {
      icon: [
        { url: "/icon.svg", type: "image/svg+xml" },
        { url: "/icon.png", sizes: "32x32", type: "image/png" },
        { url: "/favicon.ico" },
      ],
      shortcut: "/favicon.ico",
      apple: "/apple-icon.png",
    },
  };
}

export default async function RegisterStoreLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const messages = await getMessages();
  const t = await getTranslations("register_store");
  const cookieStore = await cookies();
  const savedTheme = cookieStore.get("theme")?.value;
  const themeClass = savedTheme === "light" ? "light" : "dark";

  return (
    <html lang={locale} className={themeClass} suppressHydrationWarning={true}>
      <body className="bg-[var(--tt-bg-canvas)] text-[var(--tt-text-main)] antialiased min-h-screen selection:bg-red-500 selection:text-white transition-colors duration-200">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ReduxProvider>
            <ThemeProvider>
              <div className="flex flex-col min-h-screen">
                {/* Dedicated Partner Onboarding Header */}
                <header className="sticky top-0 z-50 w-full bg-[var(--tt-bg-canvas)]/90 backdrop-blur-xl border-b border-[var(--tt-border-medium)] py-3.5 shadow-md">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
                    {/* Brand Logo */}
                    <div className="flex items-center gap-4">
                      <Link href="/landing" className="flex items-center gap-3 group shrink-0">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#E10E0E] via-[#F23030] to-amber-500 flex items-center justify-center shadow-lg shadow-[#E10E0E]/25 group-hover:scale-105 transition-transform shrink-0">
                          <span className="text-white font-black text-lg font-mono">T</span>
                        </div>
                        <div className="flex flex-col shrink-0">
                          <span className="text-xl font-black tracking-tight text-[var(--tt-text-main)] flex items-center gap-1.5 whitespace-nowrap">
                            Tap<span className="text-red">Trade</span>
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-[#E10E0E]/20 text-red border border-red/30 uppercase tracking-widest">
                              TCG
                            </span>
                          </span>
                          <span className="text-[10px] text-[var(--tt-text-muted)] font-medium tracking-wider -mt-1 hidden sm:block whitespace-nowrap">
                            {t("layout_portal_subtitle")}
                          </span>
                        </div>
                      </Link>
                    </div>

                    {/* Right Action Links */}
                    <div className="flex items-center gap-3">
                      <Link
                        href="/landing"
                        className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] transition-colors px-3 py-2 rounded-xl"
                      >
                        <IconArrowLeft className="w-3.5 h-3.5" />
                        <span>{t("layout_back_landing")}</span>
                      </Link>

                      <Link
                        href="/admin/login"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-[var(--tt-text-main)] bg-[var(--tt-bg-surface)] hover:bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] transition-all shadow-sm"
                      >
                        <IconStore className="w-3.5 h-3.5 text-amber-500" />
                        <span>{t("layout_store_login")}</span>
                      </Link>

                      <ThemeToggle />
                    </div>
                  </div>
                </header>

                {/* Main Content */}
                <main className="flex-grow">{children}</main>

                {/* Minimalist Footer */}
                <footer className="w-full py-8 border-t border-[var(--tt-border-subtle)] bg-[var(--tt-bg-surface)]/50 text-xs text-[var(--tt-text-muted)]">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <IconShieldCheck className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
                      <span>{t("layout_footer_security")}</span>
                    </div>
                    <span>{t("layout_footer_copyright", { year: new Date().getFullYear().toString() })}</span>
                  </div>
                </footer>
              </div>
              <ToastContainer />
            </ThemeProvider>
          </ReduxProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
