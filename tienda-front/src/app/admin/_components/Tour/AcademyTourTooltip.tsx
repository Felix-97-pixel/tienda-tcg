"use client";
import React, { useEffect, useState } from "react";
import { TourDefinition, TourStep } from "./academyToursRegistry";
import {
  IconX,
  IconMinus,
  IconArrowRight,
  IconArrowLeft,
  IconSparkles,
  IconAlertCircle,
  IconCheck,
} from "@/components/ui/Icons";

interface AcademyTourTooltipProps {
  tour: TourDefinition;
  step: TourStep;
  stepIndex: number;
  totalSteps: number;
  targetRect: DOMRect | null;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onComplete: () => Promise<void>;
  isCompleting: boolean;
}

export const AcademyTourTooltip: React.FC<AcademyTourTooltipProps> = ({
  tour,
  step,
  stepIndex,
  totalSteps,
  targetRect,
  onNext,
  onPrev,
  onClose,
  onMinimize,
  onComplete,
  isCompleting,
}) => {
  const isLastStep = stepIndex === totalSteps - 1;

  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    arrowSide: "top" | "bottom" | "left" | "right" | "none";
  }>({
    top: 0,
    left: 0,
    arrowSide: "none",
  });

  useEffect(() => {
    if (!targetRect) {
      // Centered fallback if element not yet on screen
      setCoords({
        top: Math.max(window.innerHeight / 2 - 160, 40),
        left: Math.max(window.innerWidth / 2 - 200, 20),
        arrowSide: "none",
      });
      return;
    }

    const tooltipWidth = Math.min(400, window.innerWidth - 32);
    const tooltipHeight = 280; // approximate height
    const margin = 16;

    let preferredPos = step.fallbackPosition || "bottom";
    let top = 0;
    let left = 0;
    let arrowSide: "top" | "bottom" | "left" | "right" = "none" as any;

    // Check space on bottom
    const spaceBottom = window.innerHeight - targetRect.bottom;
    const spaceTop = targetRect.top;
    const spaceRight = window.innerWidth - targetRect.right;
    const spaceLeft = targetRect.left;

    if (preferredPos === "bottom" && spaceBottom < tooltipHeight + margin && spaceTop > tooltipHeight + margin) {
      preferredPos = "top";
    } else if (preferredPos === "top" && spaceTop < tooltipHeight + margin && spaceBottom > tooltipHeight + margin) {
      preferredPos = "bottom";
    }

    if (preferredPos === "bottom") {
      top = targetRect.bottom + margin;
      left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2;
      arrowSide = "top";
    } else if (preferredPos === "top") {
      top = targetRect.top - tooltipHeight - margin;
      left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2;
      arrowSide = "bottom";
    } else if (preferredPos === "right" && spaceRight >= tooltipWidth + margin) {
      top = targetRect.top + targetRect.height / 2 - tooltipHeight / 2;
      left = targetRect.right + margin;
      arrowSide = "left";
    } else {
      // default bottom or top
      if (spaceBottom >= spaceTop) {
        top = targetRect.bottom + margin;
        arrowSide = "top";
      } else {
        top = Math.max(16, targetRect.top - tooltipHeight - margin);
        arrowSide = "bottom";
      }
      left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2;
    }

    // Horizontal bounds clamping
    if (left < 16) left = 16;
    if (left + tooltipWidth > window.innerWidth - 16) {
      left = window.innerWidth - tooltipWidth - 16;
    }

    // Vertical bounds clamping
    if (top < 16) top = 16;
    if (top + tooltipHeight > window.innerHeight - 16) {
      top = window.innerHeight - tooltipHeight - 16;
    }

    setCoords({ top, left, arrowSide });
  }, [targetRect, step.fallbackPosition]);

  return (
    <div
      style={{
        position: "fixed",
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        zIndex: 99999,
        maxWidth: "420px",
        width: "calc(100vw - 32px)",
      }}
      className="rounded-3xl border border-[var(--tt-border-medium)] bg-[var(--tt-bg-surface)] p-5 md:p-6 shadow-2xl shadow-black/80 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-200"
    >
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--tt-border-medium)]">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-red/15 text-red border border-red/30">
            Paso {stepIndex + 1} de {totalSteps}
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
            +{tour.xp} XP
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={onMinimize}
            title="Minimizar tutorial"
            className="p-1.5 rounded-lg text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] hover:bg-[var(--tt-bg-subtle)] transition-colors"
          >
            <IconMinus className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            title="Cerrar tutorial"
            className="p-1.5 rounded-lg text-[var(--tt-text-muted)] hover:text-red hover:bg-red/10 transition-colors"
          >
            <IconX className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Title & Instruction */}
      <div className="py-3.5 space-y-2">
        <h3 className="text-sm md:text-base font-black text-[var(--tt-text-main)] tracking-tight leading-snug">
          {step.title}
        </h3>
        <p className="text-xs text-[var(--tt-text-muted)] leading-relaxed">
          {step.instruction}
        </p>

        {/* Tip Box */}
        {step.tip && (
          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-[11px] leading-relaxed">
            <IconAlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-400 mt-0.5" />
            <span>{step.tip}</span>
          </div>
        )}
      </div>

      {/* Progress Dots */}
      <div className="flex items-center gap-1.5 py-2">
        {Array.from({ length: totalSteps }).map((_, i) => (
          <div
            key={i}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              i === stepIndex
                ? "w-6 bg-gradient-to-r from-red-600 via-rose-500 to-amber-500"
                : i < stepIndex
                ? "w-2 bg-emerald-500"
                : "w-2 bg-[var(--tt-bg-subtle)] border border-[var(--tt-border-medium)]"
            }`}
          />
        ))}
      </div>

      {/* Footer Navigation Controls */}
      <div className="pt-3 border-t border-[var(--tt-border-medium)] flex items-center justify-between gap-2">
        <button
          onClick={onPrev}
          disabled={stepIndex === 0}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-[var(--tt-text-muted)] hover:text-[var(--tt-text-main)] hover:bg-[var(--tt-bg-subtle)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
        >
          <IconArrowLeft className="w-3.5 h-3.5" />
          <span>Anterior</span>
        </button>

        {isLastStep ? (
          <button
            onClick={onComplete}
            disabled={isCompleting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-md shadow-emerald-500/20 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50"
          >
            <IconSparkles className="w-3.5 h-3.5" />
            <span>{isCompleting ? "Verificando..." : "¡Completar Misión!"}</span>
          </button>
        ) : (
          <button
            onClick={onNext}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black text-white bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 hover:scale-[1.02] active:scale-[0.98] shadow-md shadow-red/20 transition-all"
          >
            <span>Siguiente Paso</span>
            <IconArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
