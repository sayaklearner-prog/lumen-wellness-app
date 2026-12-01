import { useState, useEffect, useCallback } from "react";
import * as Haptics from "expo-haptics";
import { Platform, AppState, AppStateStatus } from "react-native";
import {
  digitalWellbeingService,
  ScreenTimeTelemetry,
  InstalledAppItem,
} from "@/services/digitalWellbeingService";
import { ScreenTimeDaySummary } from "@/services/db";

export function useScreenTime() {
  const [telemetry, setTelemetry] = useState<ScreenTimeTelemetry>(
    digitalWellbeingService.getTelemetry()
  );
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [dndGranted, setDndGranted] = useState<boolean | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [installedApps, setInstalledApps] = useState<InstalledAppItem[]>([]);
  const [history7Days, setHistory7Days] = useState<ScreenTimeDaySummary[]>([]);

  const triggerHaptic = (style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) => {
    if (Platform.OS !== "web") {
      try {
        Haptics.impactAsync(style);
      } catch {}
    }
  };

  const loadHistory = useCallback(async () => {
    try {
      const h = await digitalWellbeingService.getSevenDayHistory();
      setHistory7Days(h);
      return h;
    } catch {
      return [];
    }
  }, []);

  const refreshScreenTime = useCallback(async () => {
    triggerHaptic();
    setIsRefreshing(true);
    try {
      const data = await digitalWellbeingService.fetchTodayScreenTime();
      setTelemetry(data);
      setPermissionGranted(data.permissionGranted);
      await loadHistory();
      return data;
    } finally {
      setIsRefreshing(false);
    }
  }, [loadHistory]);

  const checkPermissions = useCallback(async () => {
    const usage = await digitalWellbeingService.checkUsagePermission();
    setPermissionGranted(usage.granted);
    const dnd = await digitalWellbeingService.checkDndPermission();
    setDndGranted(dnd.granted);
    return { usage: usage.granted, dnd: dnd.granted };
  }, []);

  const requestUsagePermission = useCallback(async () => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    await digitalWellbeingService.requestUsagePermission();
    const recheck = () => {
      checkPermissions().then((res) => {
        if (res.usage) {
          refreshScreenTime();
        }
      });
    };
    setTimeout(recheck, 700);
    setTimeout(recheck, 1800);
  }, [checkPermissions, refreshScreenTime]);

  const requestDndPermission = useCallback(async () => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    await digitalWellbeingService.requestDndPermission();
    setTimeout(() => checkPermissions(), 700);
    setTimeout(() => checkPermissions(), 1800);
  }, [checkPermissions]);

  const loadInstalledApps = useCallback(async () => {
    const apps = await digitalWellbeingService.getInstalledApps();
    setInstalledApps(apps);
    return apps;
  }, []);

  useEffect(() => {
    const unsub = digitalWellbeingService.subscribeTelemetry((newTel) => {
      setTelemetry(newTel);
      setPermissionGranted(newTel.permissionGranted);
    });

    const syncOnResume = () => {
      checkPermissions().then(async ({ usage }) => {
        if (usage) {
          await digitalWellbeingService.fetchTodayScreenTime();
        }
        await loadHistory();
      });
    };

    syncOnResume();

    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === "active") {
        syncOnResume();
      }
    };
    const subAppState = AppState.addEventListener("change", handleAppStateChange);

    // Capacitor Android WebView focus & visibility hooks ensure returning from Settings always refreshes
    const handleVisibility = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        syncOnResume();
      }
    };
    const handleFocus = () => {
      syncOnResume();
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibility);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleFocus);
    }

    let capAppHandle: { remove?: () => void } | null = null;
    try {
      const capApp = typeof window !== "undefined" ? (window as any).Capacitor?.Plugins?.App : null;
      if (capApp && typeof capApp.addListener === "function") {
        capAppHandle = capApp.addListener("appStateChange", (state: { isActive?: boolean }) => {
          if (state?.isActive) syncOnResume();
        });
      }
    } catch {}

    return () => {
      unsub();
      subAppState.remove();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibility);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleFocus);
      }
      try {
        capAppHandle?.remove?.();
      } catch {}
    };
  }, [checkPermissions, loadHistory]);

  return {
    telemetry,
    permissionGranted,
    dndGranted,
    isRefreshing,
    installedApps,
    history7Days,
    refreshScreenTime,
    loadHistory,
    requestUsagePermission,
    requestDndPermission,
    checkPermissions,
    loadInstalledApps,
  };
}
