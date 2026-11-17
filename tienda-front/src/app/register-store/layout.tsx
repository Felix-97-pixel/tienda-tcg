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
  IconSparkles,
} from "@/components/ui/Icons";
import "../css/euclid-circular-a-font.css";
import "../css/store-style.css";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Crea tu Tienda LGS | TapTrade SaaS",
    description:
      "Plataforma integral para tiendas de Trading Cards en Chile. Sincronización Scryfall, punto de venta y catálogo digital.",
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
                {/* Dedicated B2B SaaS Header (Without Retail Marketplace Noise) */}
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
                              SAAS
                            </span>
                          </span>
                          <span className="text-[10px] text-[var(--tt-text-muted)] font-medium tracking-wider -mt-1 hidden sm:block whitespace-nowrap">
                            Portal Oficial para Tiendas LGS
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
                        <span>Conoce la Plataforma</span>
                      </Link>

                      <Link
                        href="/admin/login"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-[var(--tt-text-main)] bg-[var(--tt-bg-surface)] hover:bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] transition-all shadow-sm"
                      >
                        <IconStore className="w-3.5 h-3.5 text-amber-500" />
                        <span>Acceso Tiendas</span>
                      </Link>

                      <ThemeToggle />
                    </div>
                  </div>
                </header>

                {/* Main Content */}
                <main className="flex-grow">
                  {children}
                </main>

                {/* Minimalist SaaS Footer */}
                <footer className="w-full py-8 border-t border-[var(--tt-border-subtle)] bg-[var(--tt-bg-surface)]/50 text-xs text-[var(--tt-text-muted)]">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <IconShieldCheck className="w-4 h-4 text-emerald-400" />
                      <span>Transacciones aseguradas mediante Transbank Webpay Plus (Cifrado bancario SSL 256-bit).</span>
                    </div>
                    <span>© {new Date().getFullYear()} TapTrade SpA. Todos los derechos reservados.</span>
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
