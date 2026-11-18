"use client";
import React from "react";
import { TourDefinition } from "./academyToursRegistry";
import { IconGraduationCap, IconArrowRight, IconX } from "@/components/ui/Icons";

interface AcademyFloatingDockProps {
  tour: TourDefinition;
  stepIndex: number;
  totalSteps: number;
  onRestore: () => void;
  onClose: () => void;
}

export const AcademyFloatingDock: React.FC<AcademyFloatingDockProps> = ({
  tour,
  stepIndex,
  totalSteps,
  onRestore,
  onClose,
}) => {
  return (
    <aside
      aria-label="Tutorial guiado en curso"
      className="fixed bottom-6 right-6 z-[99999] flex items-center gap-3 p-2.5 pr-3 rounded-2xl border border-[var(--tt-border-medium)] bg-[var(--tt-bg-surface)] shadow-2xl shadow-black/80 backdrop-blur-xl animate-in fade-in slide-in-from-bottom-4 duration-300 max-w-sm"
    >
      <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-rose-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-amber-500/20">
        <IconGraduationCap className="w-5 h-5" />
      </div>

      <div className="flex flex-col min-w-0 pr-1">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400">
            Tutorial en Curso
          </span>
          <span className="text-[10px] font-mono text-[var(--tt-text-muted)]">
            ({stepIndex + 1}/{totalSteps})
          </span>
        </div>
        <span className="text-xs font-black text-[var(--tt-text-main)] truncate max-w-[180px]">
          {tour.title}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 pl-1 border-l border-[var(--tt-border-medium)]">
        <button
          onClick={onRestore}
          title="Reanudar tutorial"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 text-white font-bold text-xs shadow-sm hover:scale-105 active:scale-95 transition-all"
        >
          <span>Guía</span>
          <IconArrowRight className="w-3 h-3" />
        </button>
        <button
          onClick={onClose}
          title="Cerrar tutorial"
          className="p-1.5 rounded-lg text-[var(--tt-text-muted)] hover:text-red hover:bg-red/10 transition-colors"
        >
          <IconX className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
};
