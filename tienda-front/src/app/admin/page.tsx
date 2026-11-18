import React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  IconPos,
  IconBox,
  IconBarChart,
  IconSettings,
  IconArrowLeft,
  IconGraduationCap,
  IconArrowRight,
} from "@/components/ui/Icons";

import { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.hub");
  return {
    title: t("meta_title"),
    description: t("meta_description"),
  };
}

export default async function AdminHub() {
  const t = await getTranslations("admin.hub");
  const tAcademy = await getTranslations("admin.academy");

  const modules = [
    {
      href: "/admin/products",
      title: t("catalog_title"),
      description: t("catalog_desc"),
      icon: <IconBox className="w-8 h-8" size={32} />,
      color: "from-red-600 to-rose-700",
      shadow: "shadow-red/30",
      accentText: "text-red-light",
      tag: t("catalog_tag"),
    },
    {
      href: "/admin/transactions",
      title: t("sales_title"),
      description: t("sales_desc"),
      icon: <IconBarChart className="w-8 h-8" size={32} />,
      color: "from-emerald-600 to-teal-700",
      shadow: "shadow-emerald-900/30",
      accentText: "text-emerald-400",
      tag: t("sales_tag"),
    },
    {
      href: "/admin/profile",
      title: t("settings_title"),
      description: t("settings_desc"),
      icon: <IconSettings className="w-8 h-8" size={32} />,
      color: "from-amber-500 to-orange-600",
      shadow: "shadow-amber-900/30",
      accentText: "text-amber-400",
      tag: t("settings_tag"),
    },
    {
      href: "/admin/pos",
      title: t("pos_title"),
      description: t("pos_desc"),
      icon: <IconPos className="w-8 h-8" size={32} />,
      color: "from-blue-600 to-indigo-700",
      shadow: "shadow-blue-900/30",
      accentText: "text-blue-400",
      tag: t("pos_tag"),
    },
  ];

  return (
    <div className="min-h-[calc(100vh-100px)] flex flex-col items-center justify-center p-6 relative">
      <div className="absolute top-6 left-6 z-10">
        <Link
          href="/"
          className="group flex items-center gap-2 rounded-xl py-2 px-4 font-bold text-xs text-white/70 bg-white/[0.04] border border-white/10 hover:border-red/40 hover:bg-red/10 hover:text-white transition-all duration-200 shadow-sm"
        >
          <IconArrowLeft className="w-4 h-4 text-white/50 group-hover:text-red transition-colors" />
          {t("back_to_shop")}
        </Link>
      </div>

      <div className="text-center mb-8 max-w-2xl mt-12">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red/10 border border-red/20 text-red text-xs font-black tracking-widest uppercase mb-4 shadow-sm">
          <span>{t("badge")}</span>
        </div>
        <h1 className="text-4xl md:text-5xl font-black text-white tracking-tight mb-4">
          {t("title")}
        </h1>
        <p className="text-base md:text-lg text-white/60 leading-relaxed">
          {t("subtitle")}
        </p>
      </div>

      {/* Academy Banner */}
      <div className="w-full max-w-7xl mb-8">
        <Link
          href="/admin/academy"
          className="group relative flex flex-col sm:flex-row items-center justify-between gap-6 p-6 rounded-3xl bg-gradient-to-r from-red-950/40 via-purple-950/30 to-amber-950/40 border border-amber-500/30 hover:border-amber-400/60 shadow-xl transition-all duration-300 hover:-translate-y-1 overflow-hidden"
        >
          <div className="flex items-center gap-5">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500 to-rose-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/25 shrink-0 group-hover:scale-105 transition-transform">
              <IconGraduationCap className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  {tAcademy("badge")}
                </span>
                <span className="text-xs font-mono font-bold text-amber-400">
                  +2.250 XP
                </span>
              </div>
              <h2 className="text-xl font-black text-white group-hover:text-amber-200 transition-colors">
                {tAcademy("title")}
              </h2>
              <p className="text-xs text-white/70 max-w-xl">
                {tAcademy("subtitle")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 text-white font-bold text-xs shadow-md shrink-0 group-hover:scale-105 transition-transform">
            <span>{tAcademy("status.action_cta")}</span>
            <IconArrowRight className="w-4 h-4" />
          </div>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 w-full max-w-7xl">
        {modules.map((mod) => (
          <Link
            key={mod.href}
            href={mod.href}
            className="group relative bg-[#0E121B] rounded-3xl p-8 shadow-2xl transition-all duration-300 hover:-translate-y-1.5 border border-white/10 hover:border-white/20 overflow-hidden flex flex-col justify-between"
          >
            <div
              className={`absolute -inset-0 bg-gradient-to-br ${mod.color} opacity-0 group-hover:opacity-10 transition-opacity duration-300 pointer-events-none rounded-3xl`}
            />

            <div>
              <div className="flex items-center justify-between mb-6">
                <div
                  className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${mod.color} text-white flex items-center justify-center shadow-lg ${mod.shadow} group-hover:scale-105 transition-transform duration-300 border border-white/15`}
                >
                  {mod.icon}
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-white/50">
                  {mod.tag}
                </span>
              </div>

              <h2 className="text-2xl font-bold text-white mb-2 group-hover:text-white transition-colors">
                {mod.title}
              </h2>
              <p className="text-sm text-white/60 leading-relaxed group-hover:text-white/80 transition-colors">
                {mod.description}
              </p>
            </div>

            <div className="mt-8 pt-4 border-t border-white/5 flex items-center justify-between text-xs font-black text-white uppercase tracking-wider">
              <span className={`group-hover:${mod.accentText} transition-colors`}>
                {t("enter_module")}
              </span>
              <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center group-hover:bg-red group-hover:border-red text-white transition-all duration-300 group-hover:translate-x-1">
                <IconArrowLeft className="w-4 h-4 rotate-180" />
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
