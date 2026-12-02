import { useState, useEffect, useCallback, useRef } from "react";
import {
  hydrationService,
  HydrationState,
  HYDRATION_PRESETS,
  BEVERAGE_TYPES,
  HOURLY_HYDRATION_SCHEDULE,
} from "@/services/hydrationService";

export function useHydration(steps = 0, workoutMinutes = 0) {
  const [hydration, setHydration] = useState<HydrationState>(hydrationService.getState());
  const latestStepsRef = useRef(steps);
  latestStepsRef.current = steps;

  // Hydration bonus only scales per 1,000 steps above 5,000; avoid churning on every step tick.
  const stepBonusTier = steps >= 5000 ? Math.floor((steps - 5000) / 1000) : -1;

  useEffect(() => {
    const unsub = hydrationService.subscribe((newState) => {
      setHydration(newState);
    });
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    hydrationService.refreshState(latestStepsRef.current, workoutMinutes);
  }, [stepBonusTier, workoutMinutes]);

  const logDrink = useCallback(async (amountMl: number, beverageType = "water") => {
    return await hydrationService.logDrink(amountMl, beverageType);
  }, []);

  const incrementCup = useCallback(async () => {
    return await hydrationService.incrementCup();
  }, []);

  const decrementCup = useCallback(async () => {
    return await hydrationService.decrementCup();
  }, []);

  const removeEntry = useCallback(async (id: string) => {
    return await hydrationService.removeEntry(id);
  }, []);

  const refreshHydration = useCallback(async () => {
    return await hydrationService.refreshState(steps, workoutMinutes);
  }, [steps, workoutMinutes]);

  const toggleReminders = useCallback(async (enabled: boolean) => {
    return await hydrationService.toggleReminders(enabled);
  }, []);

  const setIntervalHours = useCallback(async (hours: number) => {
    return await hydrationService.setIntervalHours(hours);
  }, []);

  const sendTestPrompt = useCallback(async () => {
    return await hydrationService.sendTestPrompt();
  }, []);

  return {
    hydration,
    logDrink,
    incrementCup,
    decrementCup,
    removeEntry,
    refreshHydration,
    toggleReminders,
    setIntervalHours,
    sendTestPrompt,
    presets: HYDRATION_PRESETS,
    beverageTypes: BEVERAGE_TYPES,
    schedule: HOURLY_HYDRATION_SCHEDULE,
  };
}
