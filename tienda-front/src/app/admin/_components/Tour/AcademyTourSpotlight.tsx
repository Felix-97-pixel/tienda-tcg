"use client";
import React, { useEffect, useState, useCallback, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAppSelector } from "@/redux/store";
import { useDispatch } from "react-redux";
import {
  nextStep,
  prevStep,
  endTour,
  minimizeTour,
  restoreTour,
} from "@/redux/features/academy-tour-slice";
import { ACADEMY_TOURS } from "./academyToursRegistry";
import { AcademyTourTooltip } from "./AcademyTourTooltip";
import { AcademyFloatingDock } from "./AcademyFloatingDock";
import { adminFetch } from "@/utils/api";

export const AcademyTourSpotlight: React.FC = () => {
  const dispatch = useDispatch();
  const router = useRouter();
  const pathname = usePathname();

  const { activeMissionId, currentStepIndex, isActive, isMinimized } = useAppSelector(
    (state) => state.academyTourReducer
  );
  const activeBranchId = useAppSelector(
    (state) => state.adminAuthReducer.user?.activeStore?.id
  );

  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [isCompleting, setIsCompleting] = useState(false);
  const retryTimerRef = useRef<NodeJS.Timeout | null>(null);

  const tour = activeMissionId ? ACADEMY_TOURS[activeMissionId] : null;
  const currentStep = tour?.steps[currentStepIndex] || null;

  // Auto-route check: if tour route does not match current pathname, offer redirect
  const isOnTargetRoute = tour ? pathname.startsWith(tour.route) : false;

  const updateTargetPosition = useCallback(() => {
    if (!currentStep) {
      setTargetRect(null);
      return;
    }

    const el = document.querySelector(currentStep.targetSelector);
    if (el) {
      const rect = el.getBoundingClientRect();
      setTargetRect(rect);
    } else {
      setTargetRect(null);
    }
  }, [currentStep]);

  // Periodic retry to find element if dynamic content / modal is loading
  useEffect(() => {
    if (!isActive || !currentStep || !isOnTargetRoute) {
      setTargetRect(null);
      return;
    }

    updateTargetPosition();

    // Scroll element into view smoothly if found
    const el = document.querySelector(currentStep.targetSelector);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    let attempts = 0;
    const interval = setInterval(() => {
      attempts++;
      const foundEl = document.querySelector(currentStep.targetSelector);
      if (foundEl) {
        const rect = foundEl.getBoundingClientRect();
        setTargetRect(rect);
        foundEl.scrollIntoView({ behavior: "smooth", block: "center" });
        clearInterval(interval);
      }
      if (attempts >= 15) {
        clearInterval(interval);
      }
    }, 250);

    return () => clearInterval(interval);
  }, [isActive, currentStep, isOnTargetRoute, updateTargetPosition]);

  // Window resize & scroll listeners to update spotlight position in real time
  useEffect(() => {
    if (!isActive || isMinimized) return;

    const handleScrollOrResize = () => {
      updateTargetPosition();
    };

    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);

    return () => {
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [isActive, isMinimized, updateTargetPosition]);

  if (!isActive || !tour || !currentStep) {
    return null;
  }

  // If minimized, display only floating dock
  if (isMinimized) {
    return (
      <AcademyFloatingDock
        tour={tour}
        stepIndex={currentStepIndex}
        totalSteps={tour.steps.length}
        onRestore={() => dispatch(restoreTour())}
        onClose={() => dispatch(endTour())}
      />
    );
  }

  // If user navigated away from the target route
  if (!isOnTargetRoute) {
    return (
      <div className="fixed top-4 right-4 z-[99999] flex items-center gap-3 p-4 rounded-2xl bg-[var(--tt-bg-surface)] border border-amber-500/40 shadow-2xl backdrop-blur-xl">
        <div className="space-y-1">
          <p className="text-xs font-bold text-[var(--tt-text-main)]">
            Tutorial en Curso: {tour.title}
          </p>
          <p className="text-[11px] text-[var(--tt-text-muted)]">
            Esta misión se realiza en: <span className="font-mono text-amber-400">{tour.route}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.push(tour.route)}
            className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 text-white font-bold text-xs shadow-sm hover:scale-105 transition-all"
          >
            Ir a la Sección
          </button>
          <button
            onClick={() => dispatch(endTour())}
            className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-[var(--tt-text-muted)] hover:text-white"
          >
            Salir
          </button>
        </div>
      </div>
    );
  }

  const handleNext = () => {
    if (currentStepIndex < tour.steps.length - 1) {
      dispatch(nextStep());
    }
  };

  const handlePrev = () => {
    dispatch(prevStep());
  };

  const handleComplete = async () => {
    setIsCompleting(true);
    try {
      await adminFetch(
        "/stores/me/academy/complete",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ missionId: tour.missionId }),
        },
        activeBranchId
      );
      dispatch(endTour());
      // Return to academy to celebrate
      router.push("/admin/academy");
    } catch (err) {
      console.error("Error completing tour mission:", err);
      dispatch(endTour());
    } finally {
      setIsCompleting(false);
    }
  };

  return (
    <>
      {/* Full-screen Spotlight Cutout Backdrop */}
      {targetRect && (
        <div
          style={{
            position: "fixed",
            top: `${targetRect.top - 6}px`,
            left: `${targetRect.left - 6}px`,
            width: `${targetRect.width + 12}px`,
            height: `${targetRect.height + 12}px`,
            boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.72)",
            borderRadius: "16px",
            zIndex: 99990,
            pointerEvents: "none",
            transition: "all 0.25s cubic-bezier(0.16, 1, 0.3, 1)",
          }}
          className="border-2 border-amber-500/90 ring-4 ring-amber-500/30 animate-pulse shadow-[0_0_25px_rgba(245,158,11,0.5)]"
        />
      )}

      {/* Floating Tooltip Guide Card */}
      <AcademyTourTooltip
        tour={tour}
        step={currentStep}
        stepIndex={currentStepIndex}
        totalSteps={tour.steps.length}
        targetRect={targetRect}
        onNext={handleNext}
        onPrev={handlePrev}
        onClose={() => dispatch(endTour())}
        onMinimize={() => dispatch(minimizeTour())}
        onComplete={handleComplete}
        isCompleting={isCompleting}
      />
    </>
  );
};
