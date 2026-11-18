"use client";
import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useAppSelector } from "@/redux/store";
import { adminFetch } from "@/utils/api";
import {
  IconGraduationCap,
  IconTrophy,
  IconAward,
  IconTarget,
  IconSparkles,
  IconCheck,
  IconClock,
  IconArrowRight,
  IconRefresh,
  IconStore,
  IconBox,
  IconPos,
  IconShieldCheck,
  IconRepeat,
  IconCoins,
  IconAlertCircle,
} from "@/components/ui/Icons";
import { MissionDetailModal, AcademyMissionItem } from "./_components/MissionDetailModal";

interface AcademyBadge {
  id: string;
  unlocked: boolean;
}

interface AcademyStatusResponse {
  storeId: string;
  totalXP: number;
  maxXP: number;
  progressPercentage: number;
  rank: string;
  completedCount: number;
  totalMissions: number;
  missions: AcademyMissionItem[];
  badges: AcademyBadge[];
}

const DEFAULT_MISSIONS: AcademyMissionItem[] = [
  // Nivel 1: Setup Esencial (100 XP c/u = 500 XP)
  { id: "M1_PROFILE", level: 1, xp: 100, isAutoCheck: true, completed: false },
  { id: "M2_GAMES", level: 1, xp: 100, isAutoCheck: true, completed: false },
  { id: "M3_RATES", level: 1, xp: 100, isAutoCheck: true, completed: false },
  { id: "M4_SHIPPING", level: 1, xp: 100, isAutoCheck: true, completed: false },
  { id: "M5_BANK", level: 1, xp: 100, isAutoCheck: true, completed: false },

  // Nivel 2: Operación Diaria (150 XP c/u = 750 XP)
  { id: "M6_FIRST_SKU", level: 2, xp: 150, isAutoCheck: true, completed: false },
  { id: "M7_PRICE_SYNC", level: 2, xp: 150, isAutoCheck: false, completed: false },
  { id: "M8_POS_SHIFT", level: 2, xp: 150, isAutoCheck: true, completed: false },
  { id: "M9_POS_SALE", level: 2, xp: 150, isAutoCheck: true, completed: false },
  { id: "M10_DISPATCH", level: 2, xp: 150, isAutoCheck: true, completed: false },

  // Nivel 3: Maestría & Escalado (200 XP c/u = 1.000 XP)
  { id: "M11_BUYLIST", level: 3, xp: 200, isAutoCheck: true, completed: false },
  { id: "M12_RADARS", level: 3, xp: 200, isAutoCheck: false, completed: false },
  { id: "M13_COUPONS", level: 3, xp: 200, isAutoCheck: true, completed: false },
  { id: "M14_TEAM", level: 3, xp: 200, isAutoCheck: true, completed: false },
  { id: "M15_FINANCE_F29", level: 3, xp: 200, isAutoCheck: true, completed: false },
];

const DEFAULT_BADGES: AcademyBadge[] = [
  { id: "badge_ready_to_sell", unlocked: false },
  { id: "badge_catalog_architect", unlocked: false },
  { id: "badge_pos_commander", unlocked: false },
  { id: "badge_shield_guardian", unlocked: false },
  { id: "badge_trade_hunter", unlocked: false },
  { id: "badge_tax_master", unlocked: false },
];

const LEVEL_CONFIGS = [
  {
    level: 1,
    titleKey: "levels.level1_title",
    descKey: "levels.level1_desc",
    totalXP: 500,
    accentColor: "from-blue-500 to-indigo-600",
    badgeColor: "bg-blue-500/10 text-blue-400 border-blue-500/30",
  },
  {
    level: 2,
    titleKey: "levels.level2_title",
    descKey: "levels.level2_desc",
    totalXP: 750,
    accentColor: "from-amber-500 to-orange-600",
    badgeColor: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  },
  {
    level: 3,
    titleKey: "levels.level3_title",
    descKey: "levels.level3_desc",
    totalXP: 1000,
    accentColor: "from-red-600 to-rose-600",
    badgeColor: "bg-red/10 text-red border-red/30",
  },
];

export default function AcademyPage() {
  const t = useTranslations("admin.academy");
  const activeBranchId = useAppSelector((state) => state.adminAuthReducer.user?.activeStore?.id);

  const [data, setData] = useState<AcademyStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "1" | "2" | "3">("all");
  const [selectedMission, setSelectedMission] = useState<AcademyMissionItem | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);

  const fetchStatus = useCallback(async () => {
    setErrorMessage(null);
    try {
      const res = await adminFetch("/stores/me/academy", {}, activeBranchId);
      if (res.ok) {
        const json = await res.json();
        setData(json);
        if (selectedMission) {
          const updated = json.missions.find((m: AcademyMissionItem) => m.id === selectedMission.id);
          if (updated) setSelectedMission(updated);
        }
      } else {
        const errorText = await res.text();
        console.warn("Academy status response not OK:", res.status, errorText);
        setErrorMessage(`Error ${res.status}: No se pudo sincronizar el estado en vivo.`);
      }
    } catch (err: any) {
      console.error("Error fetching academy status:", err);
      setErrorMessage("No se pudo conectar con el servidor para verificar estado en vivo.");
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, selectedMission]);

  useEffect(() => {
    fetchStatus();
  }, [activeBranchId]);

  const handleVerify = async () => {
    setIsVerifying(true);
    await fetchStatus();
    setIsVerifying(false);
  };

  const handleCompleteMission = async (missionId: string) => {
    setIsCompleting(true);
    try {
      const res = await adminFetch(
        "/stores/me/academy/complete",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ missionId }),
        },
        activeBranchId
      );
      if (res.ok) {
        const json = await res.json();
        setData(json);
        if (selectedMission) {
          const updated = json.missions.find((m: AcademyMissionItem) => m.id === missionId);
          if (updated) setSelectedMission(updated);
        }
      }
    } catch (err) {
      console.error("Error completing academy mission:", err);
    } finally {
      setIsCompleting(false);
    }
  };

  // Merge backend data with default missions to always guarantee resilient rendering
  const allMissions = DEFAULT_MISSIONS.map((dm) => {
    const backendMission = data?.missions?.find((m) => m.id === dm.id);
    return backendMission ? { ...dm, ...backendMission } : dm;
  });

  const allBadges = DEFAULT_BADGES.map((db) => {
    const backendBadge = data?.badges?.find((b) => b.id === db.id);
    return backendBadge ? { ...db, ...backendBadge } : db;
  });

  const getBadgeIcon = (id: string) => {
    switch (id) {
      case "badge_ready_to_sell":
        return <IconStore className="w-5 h-5" />;
      case "badge_catalog_architect":
        return <IconBox className="w-5 h-5" />;
      case "badge_pos_commander":
        return <IconPos className="w-5 h-5" />;
      case "badge_shield_guardian":
        return <IconShieldCheck className="w-5 h-5" />;
      case "badge_trade_hunter":
        return <IconRepeat className="w-5 h-5" />;
      case "badge_tax_master":
        return <IconCoins className="w-5 h-5" />;
      default:
        return <IconAward className="w-5 h-5" />;
    }
  };

  const totalXP = data?.totalXP ?? allMissions.filter((m) => m.completed).reduce((a, b) => a + b.xp, 0);
  const maxXP = data?.maxXP ?? 2250;
  const completedCount = data?.completedCount ?? allMissions.filter((m) => m.completed).length;
  const totalMissions = allMissions.length;
  const progressPercentage = data?.progressPercentage ?? Math.round((completedCount / totalMissions) * 100);
  const rankKey = (data?.rank || (totalXP >= 2000 ? "VAULT_MASTER" : totalXP >= 1250 ? "PRO" : totalXP >= 500 ? "VERIFIED" : "RECRUIT")) as "RECRUIT" | "VERIFIED" | "PRO" | "VAULT_MASTER";

  const visibleLevels = LEVEL_CONFIGS.filter((cfg) => {
    if (activeTab === "all") return true;
    return cfg.level.toString() === activeTab;
  });

  return (
    <div className="space-y-8 pb-16">
      {/* 1. Header & Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-[var(--tt-border-medium)] bg-[var(--tt-bg-surface)] p-6 sm:p-8 shadow-xl">
        <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-gradient-to-br from-red-600/15 via-rose-500/10 to-amber-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-mono font-bold uppercase tracking-wider">
              <IconSparkles className="w-3.5 h-3.5" />
              <span>{t("badge")}</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-[var(--tt-text-main)]">
              {t("title")}{" "}
              <span className="bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 bg-clip-text text-transparent">
                LGS
              </span>
            </h1>
            <p className="text-sm text-[var(--tt-text-muted)] max-w-2xl leading-relaxed">
              {t("subtitle")}
            </p>
          </div>

          {/* Quick Stats Pill */}
          <div className="flex items-center gap-4 bg-[var(--tt-bg-subtle)] p-3 rounded-2xl border border-[var(--tt-border-medium)] shrink-0">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-red-600 via-rose-500 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-red-500/20 shrink-0">
              <IconTrophy className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-[var(--tt-text-muted)]">
                {t("ranks." + rankKey)}
              </span>
              <div className="text-xl font-mono font-black text-[var(--tt-text-main)]">
                {totalXP}{" "}
                <span className="text-xs font-normal text-[var(--tt-text-muted)]">
                  / {maxXP} XP
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Global Progress Bar */}
        <div className="mt-8 pt-6 border-t border-[var(--tt-border-medium)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <div className="flex items-center gap-2 text-[var(--tt-text-main)]">
              <IconTarget className="w-4 h-4 text-amber-500" />
              <span>{t("overall_progress")}</span>
              <span className="font-mono text-amber-500 font-black">
                ({progressPercentage}%)
              </span>
            </div>
            <div className="text-[var(--tt-text-muted)] font-mono">
              {t("completed_missions", { count: completedCount, total: totalMissions })}
            </div>
          </div>

          <div className="w-full h-3 rounded-full bg-[var(--tt-bg-subtle)] overflow-hidden border border-[var(--tt-border-medium)] p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 transition-all duration-700 ease-out shadow-sm"
              style={{ width: `${Math.max(progressPercentage, 4)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Connection Warning Banner if offline */}
      {errorMessage && (
        <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-medium">
          <div className="flex items-center gap-2">
            <IconAlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={fetchStatus}
            className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 font-bold text-amber-200 transition-colors shrink-0"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* 2. Badges Showcase (6 Badges) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-[var(--tt-text-main)] tracking-tight flex items-center gap-2">
              <IconAward className="w-5 h-5 text-amber-500" />
              <span>{t("badges.title")}</span>
            </h2>
            <p className="text-xs text-[var(--tt-text-muted)]">
              {t("badges.subtitle")}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {allBadges.map((badge) => {
            const badgeKey = `badges.${badge.id}` as const;
            const badgeTitle = t(`${badgeKey}.title` as any);
            const badgeDesc = t(`${badgeKey}.desc` as any);

            return (
              <div
                key={badge.id}
                title={badgeDesc}
                className={`relative flex flex-col items-center text-center p-4 rounded-2xl border transition-all duration-300 ${
                  badge.unlocked
                    ? "bg-[var(--tt-bg-surface)] border-amber-500/40 shadow-lg shadow-amber-500/10 hover:border-amber-400"
                    : "bg-[var(--tt-bg-surface)]/40 border-[var(--tt-border-medium)] opacity-55 grayscale hover:grayscale-0 hover:opacity-85"
                }`}
              >
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-3 transition-transform ${
                    badge.unlocked
                      ? "bg-gradient-to-tr from-amber-500 to-rose-500 text-white shadow-md shadow-amber-500/30 scale-105"
                      : "bg-[var(--tt-bg-subtle)] text-[var(--tt-text-muted)] border border-[var(--tt-border-medium)]"
                  }`}
                >
                  {getBadgeIcon(badge.id)}
                </div>

                <span className="text-xs font-black text-[var(--tt-text-main)] line-clamp-1 mb-1">
                  {badgeTitle}
                </span>

                <span
                  className={`text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    badge.unlocked
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                      : "bg-[var(--tt-bg-subtle)] text-[var(--tt-text-muted)] border-[var(--tt-border-medium)]"
                  }`}
                >
                  {badge.unlocked ? t("status.completed") : t("status.pending")}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Level Tabs */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--tt-border-medium)] pb-3">
          <button
            onClick={() => setActiveTab("all")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === "all"
                ? "bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 text-white shadow-md shadow-red/20"
                : "bg-[var(--tt-bg-surface)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] border border-[var(--tt-border-medium)]"
            }`}
          >
            {t("filter_all", { count: totalMissions })}
          </button>
          <button
            onClick={() => setActiveTab("1")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === "1"
                ? "bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 text-white shadow-md shadow-red/20"
                : "bg-[var(--tt-bg-surface)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] border border-[var(--tt-border-medium)]"
            }`}
          >
            {t("filter_level1")}
          </button>
          <button
            onClick={() => setActiveTab("2")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === "2"
                ? "bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 text-white shadow-md shadow-red/20"
                : "bg-[var(--tt-bg-surface)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] border border-[var(--tt-border-medium)]"
            }`}
          >
            {t("filter_level2")}
          </button>
          <button
            onClick={() => setActiveTab("3")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === "3"
                ? "bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 text-white shadow-md shadow-red/20"
                : "bg-[var(--tt-bg-surface)] text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] border border-[var(--tt-border-medium)]"
            }`}
          >
            {t("filter_level3")}
          </button>
        </div>

        {/* 4. Missions Grouped Explicitly by Levels */}
        <div className="space-y-10">
          {visibleLevels.map((lvl) => {
            const levelMissions = allMissions.filter((m) => m.level === lvl.level);
            const levelCompleted = levelMissions.filter((m) => m.completed).length;

            return (
              <div key={lvl.level} className="space-y-4">
                {/* Level Section Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 rounded-2xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] shadow-sm">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border ${lvl.badgeColor}`}>
                        Nivel {lvl.level}
                      </span>
                      <h3 className="text-base sm:text-lg font-black text-[var(--tt-text-main)]">
                        {t(lvl.titleKey as any)}
                      </h3>
                    </div>
                    <p className="text-xs text-[var(--tt-text-muted)]">
                      {t(lvl.descKey as any)}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 pt-1 sm:pt-0">
                    <span className="text-xs font-mono font-bold text-[var(--tt-text-muted)]">
                      {levelCompleted} / {levelMissions.length} completadas
                    </span>
                    <span className="px-2.5 py-1 rounded-xl text-xs font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
                      +{lvl.totalXP} XP
                    </span>
                  </div>
                </div>

                {/* Missions Cards Grid for this Level */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {levelMissions.map((m) => {
                    const missionKey = `missions.${m.id}` as const;
                    const title = t(`${missionKey}.title` as any);
                    const shortDesc = t(`${missionKey}.short_desc` as any);
                    const time = t(`${missionKey}.time` as any);

                    return (
                      <div
                        key={m.id}
                        onClick={() => setSelectedMission(m)}
                        className={`group relative flex flex-col justify-between p-5 rounded-2xl border transition-all duration-200 cursor-pointer ${
                          m.completed
                            ? "bg-[var(--tt-bg-surface)] border-emerald-500/30 hover:border-emerald-400/60 shadow-sm"
                            : "bg-[var(--tt-bg-surface)] border-[var(--tt-border-medium)] hover:border-red/40 hover:shadow-lg hover:shadow-red/10"
                        }`}
                      >
                        <div>
                          {/* Top Badges */}
                          <div className="flex items-center justify-between gap-2 mb-3">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-red/10 text-red border border-red/20">
                              Nivel {m.level}
                            </span>

                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--tt-text-muted)]">
                                <IconClock className="w-3 h-3 text-amber-500" />
                                {time}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
                                +{m.xp} XP
                              </span>
                            </div>
                          </div>

                          {/* Title & Desc */}
                          <h4 className="text-sm font-black text-[var(--tt-text-main)] group-hover:text-red transition-colors line-clamp-2 leading-snug mb-2">
                            {title}
                          </h4>
                          <p className="text-xs text-[var(--tt-text-muted)] line-clamp-2 leading-relaxed">
                            {shortDesc}
                          </p>
                        </div>

                        {/* Bottom Footer */}
                        <div className="mt-5 pt-4 border-t border-[var(--tt-border-medium)] flex items-center justify-between gap-2">
                          {m.completed ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                              <IconCheck className="w-4 h-4" />
                              {m.isAutoCheck ? t("status.auto_verified") : t("status.completed")}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-red group-hover:translate-x-0.5 transition-transform">
                              <span>{t("status.action_cta")}</span>
                              <IconArrowRight className="w-3.5 h-3.5" />
                            </span>
                          )}

                          <span className="text-[10px] font-mono text-[var(--tt-text-muted)] uppercase">
                            {m.id}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Detail Modal */}
      <MissionDetailModal
        isOpen={Boolean(selectedMission)}
        onClose={() => setSelectedMission(null)}
        mission={selectedMission}
        onVerify={handleVerify}
        onComplete={handleCompleteMission}
        isVerifying={isVerifying}
        isCompleting={isCompleting}
      />
    </div>
  );
}
