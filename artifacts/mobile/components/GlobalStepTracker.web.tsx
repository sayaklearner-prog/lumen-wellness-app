import { useEffect } from "react";
import { nativeStepCounter } from "@/services/nativeStepCounter";

/**
 * Web / Capacitor Android step tracker: initializes the native step counter bridge
 * without importing react-native-reanimated into the web bundle.
 */
export function GlobalStepTracker() {
  useEffect(() => {
    nativeStepCounter.init();
  }, []);

  return null;
}
