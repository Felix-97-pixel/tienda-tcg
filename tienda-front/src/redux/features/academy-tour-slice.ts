import { createSlice, PayloadAction } from "@reduxjs/toolkit";

const STORAGE_KEY = "taptrade_academy_active_tour_v1";

export interface AcademyTourState {
  activeMissionId: string | null;
  currentStepIndex: number;
  targetRoute: string | null;
  isActive: boolean;
  isMinimized: boolean;
}

const getInitialState = (): AcademyTourState => {
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.activeMissionId && parsed.isActive) {
          return {
            activeMissionId: parsed.activeMissionId,
            currentStepIndex: parsed.currentStepIndex || 0,
            targetRoute: parsed.targetRoute || null,
            isActive: true,
            isMinimized: Boolean(parsed.isMinimized),
          };
        }
      }
    } catch {
      // ignore JSON parse errors
    }
  }

  return {
    activeMissionId: null,
    currentStepIndex: 0,
    targetRoute: null,
    isActive: false,
    isMinimized: false,
  };
};

const saveToStorage = (state: AcademyTourState) => {
  if (typeof window !== "undefined") {
    try {
      if (state.isActive && state.activeMissionId) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }
};

export const academyTourSlice = createSlice({
  name: "academyTour",
  initialState: getInitialState(),
  reducers: {
    startTour: (
      state,
      action: PayloadAction<{ missionId: string; targetRoute?: string }>
    ) => {
      state.activeMissionId = action.payload.missionId;
      state.currentStepIndex = 0;
      state.targetRoute = action.payload.targetRoute || null;
      state.isActive = true;
      state.isMinimized = false;
      saveToStorage(state);
    },
    nextStep: (state) => {
      state.currentStepIndex += 1;
      saveToStorage(state);
    },
    prevStep: (state) => {
      state.currentStepIndex = Math.max(0, state.currentStepIndex - 1);
      saveToStorage(state);
    },
    goToStep: (state, action: PayloadAction<number>) => {
      state.currentStepIndex = action.payload;
      saveToStorage(state);
    },
    minimizeTour: (state) => {
      state.isMinimized = true;
      saveToStorage(state);
    },
    restoreTour: (state) => {
      state.isMinimized = false;
      saveToStorage(state);
    },
    endTour: (state) => {
      state.activeMissionId = null;
      state.currentStepIndex = 0;
      state.targetRoute = null;
      state.isActive = false;
      state.isMinimized = false;
      saveToStorage(state);
    },
    hydrateTourFromStorage: (state) => {
      const restored = getInitialState();
      state.activeMissionId = restored.activeMissionId;
      state.currentStepIndex = restored.currentStepIndex;
      state.targetRoute = restored.targetRoute;
      state.isActive = restored.isActive;
      state.isMinimized = restored.isMinimized;
    },
  },
});

export const {
  startTour,
  nextStep,
  prevStep,
  goToStep,
  minimizeTour,
  restoreTour,
  endTour,
  hydrateTourFromStorage,
} = academyTourSlice.actions;

export default academyTourSlice.reducer;
