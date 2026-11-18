"use client";
import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAppDispatch } from "@/redux/store";
import { startTour } from "@/redux/features/academy-tour-slice";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import {
  IconCheck,
  IconCheckCircle,
  IconClock,
  IconAlertCircle,
  IconArrowRight,
  IconRefresh,
  IconSparkles,
} from "@/components/ui/Icons";

export interface AcademyMissionItem {
  id: string;
  level: number;
  xp: number;
  isAutoCheck: boolean;
  completed: boolean;
}

interface MissionDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  mission: AcademyMissionItem | null;
  onVerify: () => Promise<void>;
  onComplete: (missionId: string) => Promise<void>;
  isVerifying: boolean;
  isCompleting: boolean;
}

export const MissionDetailModal: React.FC<MissionDetailModalProps> = ({
  isOpen,
  onClose,
  mission,
  onVerify,
  onComplete,
  isVerifying,
  isCompleting,
}) => {
  const t = useTranslations("admin.academy");
  const router = useRouter();
  const dispatch = useAppDispatch();

  if (!mission) return null;

  const missionKey = `missions.${mission.id}` as const;
  const title = t(`${missionKey}.title` as any);
  const time = t(`${missionKey}.time` as any);
  const friction = t(`${missionKey}.friction` as any);
  const route = t(`${missionKey}.route` as any);

  // We fetch steps (array of 4-5 steps)
  // next-intl returns raw array or objects with t.raw()
  let steps: string[] = [];
  try {
    steps = (t.raw(`${missionKey}.steps` as any) as string[]) || [];
  } catch {
    steps = [];
  }

  const handleStartGuidedWalkthrough = () => {
    dispatch(startTour({ missionId: mission.id, targetRoute: route }));
    onClose();
    router.push(route);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidth="2xl">
      <div className="space-y-6">
        {/* Header Block */}
        <div className="border-b border-[var(--tt-border-medium)] pb-5">
          <div className="flex flex-wrap items-center gap-2 mb-2.5">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-red/10 text-red border border-red/20">
              Nivel {mission.level}
            </span>
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-[var(--tt-bg-subtle)] text-[var(--tt-text-muted)] border border-[var(--tt-border-medium)]">
              <IconClock className="w-3.5 h-3.5 text-amber-500" />
              <span>{time}</span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
              <IconSparkles className="w-3.5 h-3.5" />
              <span>+{mission.xp} XP</span>
            </div>
            {mission.completed && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                <IconCheck className="w-3 h-3" />
                {t("status.completed")}
              </span>
            )}
          </div>

          <h2 className="text-xl sm:text-2xl font-black text-[var(--tt-text-main)] tracking-tight leading-tight">
            {title}
          </h2>
        </div>

        {/* Steps List */}
        <div className="space-y-3">
          <h3 className="text-xs font-black uppercase tracking-wider text-[var(--tt-text-muted)] flex items-center gap-2">
            <span>{t("modal.steps_title")}</span>
          </h3>

          <div className="space-y-2.5">
            {steps.map((step, index) => (
              <div
                key={index}
                className="flex items-start gap-3 p-3 rounded-xl bg-[var(--tt-bg-surface)] border border-[var(--tt-border-medium)] text-xs text-[var(--tt-text-main)] leading-relaxed shadow-sm"
              >
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-lg bg-red/15 text-red font-mono font-black text-[11px] border border-red/30">
                  {index + 1}
                </div>
                <p className="flex-1 pt-0.5">{step}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Common Friction / Troubleshooting Callout */}
        {friction && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 space-y-2">
            <div className="flex items-center gap-2 text-amber-400 font-bold text-xs uppercase tracking-wider">
              <IconAlertCircle className="w-4 h-4 shrink-0" />
              <span>{t("modal.friction_title")}</span>
            </div>
            <p className="text-xs text-amber-200/90 leading-relaxed pl-6">
              {friction}
            </p>
          </div>
        )}

        {/* Action Buttons */}
        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-[var(--tt-border-medium)]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleStartGuidedWalkthrough}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 shadow-md shadow-red/25 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
            >
              <IconSparkles className="w-3.5 h-3.5 text-amber-200" />
              <span>{t("modal.start_guided_tour")}</span>
            </button>

            <Link
              href={route}
              onClick={onClose}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl font-medium text-xs text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] hover:bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)] transition-colors"
            >
              <span>{t("modal.go_to_section")}</span>
              <IconArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex items-center gap-2.5">
            {!mission.completed ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onVerify}
                  disabled={isVerifying}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5"
                >
                  <IconRefresh className={`w-3.5 h-3.5 ${isVerifying ? "animate-spin" : ""}`} />
                  <span>{t("modal.verify_now")}</span>
                </Button>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onComplete(mission.id)}
                  disabled={isCompleting}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  <IconCheck className="w-3.5 h-3.5" />
                  <span>{t("modal.mark_as_read")}</span>
                </Button>
              </>
            ) : (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 text-xs font-bold">
                <IconCheckCircle className="w-4 h-4" />
                <span>{t("modal.already_completed")}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};
