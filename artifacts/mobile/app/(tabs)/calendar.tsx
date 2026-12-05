import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { showAlert, showToast } from "@/services/appFeedback";
import { useIsFocused } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import {
  Activity,
  Bell,
  Briefcase,
  Calendar as CalendarIcon,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Dumbbell,
  Edit3,
  Flag,
  HeartPulse,
  Lock,
  LogIn,
  MapPin,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Unlink,
  User,
  Utensils,
  Wind,
  X,
} from "lucide-react-native";
import THEME from "@/constants/theme";
import { AmbientAtmosphere } from "@/components/AmbientAtmosphere";
import { GoogleIcon } from "@/components/GoogleIcon";
import { FadeGlideView } from "@/components/motion/FadeGlideView";
import { PressableScale } from "@/components/motion/PressableScale";
import { useSlideMenu } from "@/context/SlideMenuContext";
import { registerBackHandler } from "@/services/backNavigation";
import {
  CachedGcalEventRecord,
  DailyHealthRecord,
  PlannerTaskCategory,
  PlannerTaskPriority,
  PlannerTaskRecord,
  ProfileRecord,
  deleteAlarm,
  deletePlannerTask,
  formatDateKey,
  getCachedGcalEventsForRange,
  getDailyHealthRecordsForRange,
  getPlannerTasksForRange,
  getProfileState,
  saveAlarm,
  savePlannerTask,
} from "@/services/db";
import { computeAndSaveDailySnapshot } from "@/services/dailyHealthMetrics";
import {
  GoogleCalendarConnection,
  buildGoogleCalendarOAuthUrl,
  consumePendingCalendarAuthError,
  disconnectGoogleCalendar,
  getCalendarConnection,
  getStoredGoogleUser,
  hasPersistentCalendarSession,
  isEligibleForGoogleCalendar,
  saveCalendarConnection,
} from "@/services/googleAuth";
import {
  addDaysToDateKey,
  deleteTaskFromGoogleCalendar,
  pushTaskToGoogleCalendar,
  runFullCalendarSync,
  syncDailyHealthDigestToGcal,
} from "@/services/googleCalendarService";
import {
  AiDayPlanResult,
  organizeDailyScheduleWithGemini,
} from "@/services/geminiAi";
import {
  cancelNativeAlarm,
  scheduleLocalNotification,
  stringToAlarmId,
} from "@/services/notifications";
import { subscribeNutritionChanges } from "@/services/nutritionSync";
import { fitnessWatchSensor } from "@/services/fitnessWatchSensor";
import { storage } from "@/services/storage";

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DURATION_OPTIONS = [15, 30, 45, 60, 90];
const QUICK_TIME_PRESETS = ["07:30", "09:00", "12:30", "17:30", "20:00"];

const CATEGORY_META: Record<
  PlannerTaskCategory,
  { label: string; color: string; bg: string }
> = {
  work: { label: "Work", color: "#3b82f6", bg: "rgba(59, 130, 246, 0.14)" },
  fitness: { label: "Fitness", color: "#10b981", bg: "rgba(16, 185, 129, 0.14)" },
  nutrition: { label: "Nutrition", color: "#f97316", bg: "rgba(249, 115, 22, 0.14)" },
  mindfulness: { label: "Mindfulness", color: "#a855f7", bg: "rgba(168, 85, 247, 0.14)" },
  health: { label: "Health", color: "#06b6d4", bg: "rgba(6, 182, 212, 0.14)" },
  personal: { label: "Personal", color: "#eab308", bg: "rgba(234, 179, 8, 0.14)" },
};

const PRIORITY_COLORS: Record<PlannerTaskPriority, string> = {
  high: "#ef4444",
  medium: "#f59e0b",
  low: "#10b981",
};

function renderCategoryIcon(cat: PlannerTaskCategory, size = 13) {
  const color = CATEGORY_META[cat]?.color || "#10b981";
  switch (cat) {
    case "work":
      return <Briefcase size={size} color={color} />;
    case "fitness":
      return <Dumbbell size={size} color={color} />;
    case "nutrition":
      return <Utensils size={size} color={color} />;
    case "mindfulness":
      return <Wind size={size} color={color} />;
    case "health":
      return <HeartPulse size={size} color={color} />;
    default:
      return <User size={size} color={color} />;
  }
}

function parseDateKeyLocal(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function getMondayOfWeek(dateKey: string): string {
  const dt = parseDateKeyLocal(dateKey);
  const day = dt.getDay(); // 0=Sun, 1=Mon
  const diffToMon = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMon);
  return formatDateKey(dt);
}

function getMonthGridBounds(year: number, month1Based: number): {
  cells: Array<{ dateKey: string; dayNum: number; inMonth: boolean }>;
  rangeStart: string;
  rangeEnd: string;
} {
  const firstDay = new Date(year, month1Based - 1, 1);
  const firstWeekday = firstDay.getDay(); // 0=Sun
  const leadDays = firstWeekday === 0 ? 6 : firstWeekday - 1;
  const gridStart = new Date(year, month1Based - 1, 1 - leadDays);

  const daysInMonth = new Date(year, month1Based, 0).getDate();
  const totalCells = leadDays + daysInMonth > 35 ? 42 : 35;

  const cells: Array<{ dateKey: string; dayNum: number; inMonth: boolean }> = [];
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    cells.push({
      dateKey: formatDateKey(dt),
      dayNum: dt.getDate(),
      inMonth: dt.getMonth() === month1Based - 1,
    });
  }

  return {
    cells,
    rangeStart: cells[0].dateKey,
    rangeEnd: cells[cells.length - 1].dateKey,
  };
}

function formatReadableDate(dateKey: string): string {
  const dt = parseDateKeyLocal(dateKey);
  return dt.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatMonthYear(year: number, month1Based: number): string {
  const dt = new Date(year, month1Based - 1, 1);
  return dt.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function hhmmToMin(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function minToHhmm(min: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, min));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatTime12h(hhmm?: string): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return "Anytime";
  const [h, m] = hhmm.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

function formatIsoTimeRange(startIso: string, endIso: string, isAllDay: boolean): string {
  if (isAllDay) return "All Day";
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (isNaN(s.getTime())) return "Scheduled";
  const sStr = formatTime12h(`${String(s.getHours()).padStart(2, "0")}:${String(s.getMinutes()).padStart(2, "0")}`);
  if (isNaN(e.getTime())) return sStr;
  const eStr = formatTime12h(`${String(e.getHours()).padStart(2, "0")}:${String(e.getMinutes()).padStart(2, "0")}`);
  return `${sStr} – ${eStr}`;
}

function isRunningInCapacitor(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as any).Capacitor;
  if (!cap) return false;
  if (typeof cap.isNativePlatform === "function") return Boolean(cap.isNativePlatform());
  return Boolean(cap.Plugins || cap.getPlatform?.() !== "web");
}

function fireHaptic(kind: "light" | "selection" | "success" = "light") {
  if (Platform.OS === "web") return;
  try {
    if (kind === "selection") {
      Haptics.selectionAsync();
    } else if (kind === "success") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {}
}

type TimelineItem =
  | {
      kind: "gcal";
      sortMin: number;
      endMin: number;
      event: CachedGcalEventRecord;
    }
  | {
      kind: "task";
      sortMin: number;
      endMin: number;
      task: PlannerTaskRecord;
    }
  | {
      kind: "gap";
      sortMin: number;
      endMin: number;
      gapMinutes: number;
      startTime: string;
      endTime: string;
    };

export default function HealthCalendarScreen() {
  const router = useRouter();
  const { openLeftMenu } = useSlideMenu();

  const todayKey = formatDateKey(new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const initialDate = parseDateKeyLocal(todayKey);
  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth() + 1);
  const [calendarExpanded, setCalendarExpanded] = useState<boolean>(false);

  // Active sub-tab
  const [activeSegment, setActiveSegment] = useState<"timeline" | "tasks">("timeline");
  const [taskFilter, setTaskFilter] = useState<"all" | "pending" | "completed">("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | PlannerTaskCategory>("all");

  // Data state
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [gcalConn, setGcalConn] = useState<GoogleCalendarConnection | null>(null);
  const [calendarEligible, setCalendarEligible] = useState<boolean>(false);
  const [authProviderMode, setAuthProviderMode] = useState<"google" | "email_otp" | "guest">("guest");
  const [monthTasks, setMonthTasks] = useState<PlannerTaskRecord[]>([]);
  const [monthEvents, setMonthEvents] = useState<CachedGcalEventRecord[]>([]);
  const [monthHealthMap, setMonthHealthMap] = useState<Record<string, DailyHealthRecord>>({});
  const [selectedSnapshot, setSelectedSnapshot] = useState<DailyHealthRecord | null>(null);

  // Sync / loading state
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isPushingDigest, setIsPushingDigest] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);

  // Task Composer Modal state
  const [showTaskModal, setShowTaskModal] = useState<boolean>(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskTitle, setTaskTitle] = useState<string>("");
  const [taskNotes, setTaskNotes] = useState<string>("");
  const [taskDateKey, setTaskDateKey] = useState<string>("");
  const [taskTime, setTaskTime] = useState<string>("09:00");
  const [taskAnytime, setTaskAnytime] = useState<boolean>(false);
  const [taskDuration, setTaskDuration] = useState<number>(30);
  const [taskCategory, setTaskCategory] = useState<PlannerTaskCategory>("health");
  const [taskPriority, setTaskPriority] = useState<PlannerTaskPriority>("medium");
  const [taskSyncToGcal, setTaskSyncToGcal] = useState<boolean>(true);
  const [taskAlarmEnabled, setTaskAlarmEnabled] = useState<boolean>(false);

  // AI Organizer Modal state
  const [showAiModal, setShowAiModal] = useState<boolean>(false);
  const [isOrganizingAi, setIsOrganizingAi] = useState<boolean>(false);
  const [aiPlan, setAiPlan] = useState<AiDayPlanResult | null>(null);

  const gridData = useMemo(() => getMonthGridBounds(viewYear, viewMonth), [viewYear, viewMonth]);

  const weekCells = useMemo(() => {
    const mondayKey = getMondayOfWeek(selectedDateKey);
    return Array.from({ length: 7 }, (_, i) => {
      const k = addDaysToDateKey(mondayKey, i);
      const dt = parseDateKeyLocal(k);
      return {
        dateKey: k,
        dayNum: dt.getDate(),
        inMonth: dt.getMonth() === viewMonth - 1,
      };
    });
  }, [selectedDateKey, viewMonth]);

  const lastDigestAutoPushSigRef = useRef<string>("");
  const digestAutoPushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchSnapshotThrottleRef = useRef<number>(0);

  const tokenValid = useMemo(
    () => calendarEligible && hasPersistentCalendarSession(gcalConn),
    [calendarEligible, gcalConn]
  );

  const isFocused = useIsFocused();
  const isFocusedRef = useRef(isFocused);
  isFocusedRef.current = isFocused;

  const selectedDateRef = useRef(selectedDateKey);
  selectedDateRef.current = selectedDateKey;

  const loadLocalCalendarState = useCallback(async () => {
    const startKey = gridData.rangeStart;
    const endKey = gridData.rangeEnd;
    const activeDate = selectedDateRef.current;

    try {
      const [elig, prof, conn, tasks, events, records, activeSnap] = await Promise.all([
        isEligibleForGoogleCalendar(),
        getProfileState().catch(() => null),
        getCalendarConnection().catch(() => null),
        getPlannerTasksForRange(startKey, endKey, false).catch(() => [] as PlannerTaskRecord[]),
        getCachedGcalEventsForRange(startKey, endKey).catch(() => [] as CachedGcalEventRecord[]),
        getDailyHealthRecordsForRange(startKey, endKey).catch(() => [] as DailyHealthRecord[]),
        computeAndSaveDailySnapshot(activeDate).catch(() => null),
      ]);

      setCalendarEligible(elig.eligible);
      setAuthProviderMode(elig.provider);
      setProfile(prof);
      setGcalConn(elig.eligible ? conn : null);
      setMonthTasks(tasks);
      setMonthEvents(events);

      const hMap: Record<string, DailyHealthRecord> = {};
      for (const r of records) hMap[r.date] = r;
      if (activeSnap) {
        hMap[activeSnap.date] = activeSnap;
        setSelectedSnapshot(activeSnap);
      } else {
        setSelectedSnapshot(hMap[activeDate] || null);
      }
      setMonthHealthMap(hMap);
    } catch (err) {
      console.warn("loadLocalCalendarState error:", err);
    }
  }, [gridData.rangeStart, gridData.rangeEnd]);

  // Update selected day snapshot lazily on day tap without re-fetching month or syncing GCal
  useEffect(() => {
    const existing = monthHealthMap[selectedDateKey];
    if (existing && selectedDateKey !== todayKey) {
      setSelectedSnapshot(existing);
      return;
    }
    let active = true;
    computeAndSaveDailySnapshot(selectedDateKey)
      .then((snap) => {
        if (!active) return;
        if (snap) {
          setSelectedSnapshot(snap);
          setMonthHealthMap((prev) => ({ ...prev, [snap.date]: snap }));
        } else {
          setSelectedSnapshot(existing || null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedDateKey, todayKey]);

  const triggerSync = useCallback(
    async (silentIfDisconnected: boolean = false) => {
      const elig = await isEligibleForGoogleCalendar();
      if (!elig.eligible) {
        if (!silentIfDisconnected) {
          setStatusBanner({
            text: "Sign in with Email OTP or Google to connect Google Calendar.",
            tone: "warn",
          });
        }
        return;
      }
      const conn = await getCalendarConnection();
      if (!conn || !hasPersistentCalendarSession(conn)) {
        if (!silentIfDisconnected) {
          setStatusBanner({
            text: conn
              ? "Google Calendar authorization expired. Tap Reconnect to sync."
              : "Connect Google Calendar above to enable two-way sync.",
            tone: "warn",
          });
        }
        return;
      }

      setIsSyncing(true);
      try {
        const res = await runFullCalendarSync(
          gridData.rangeStart,
          gridData.rangeEnd,
          selectedDateRef.current
        );
        await loadLocalCalendarState();
        if (res.tokenExpired) {
          setStatusBanner({
            text: "Google Calendar token expired. Tap Reconnect to continue syncing.",
            tone: "warn",
          });
        } else if (res.error) {
          setStatusBanner({ text: res.error, tone: "warn" });
        } else {
          setStatusBanner({
            text: `Synced ${res.pulledEvents} calendar event${res.pulledEvents === 1 ? "" : "s"} & daily digest to 'Lumen Health'.`,
            tone: "ok",
          });
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [gridData.rangeStart, gridData.rangeEnd, loadLocalCalendarState]
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        await loadLocalCalendarState();
        if (!active) return;
        const conn = await getCalendarConnection();
        if (
          conn &&
          conn.autoSyncDigest &&
          hasPersistentCalendarSession(conn) &&
          (!conn.lastSyncAt || Date.now() - new Date(conn.lastSyncAt).getTime() > 180000)
        ) {
          triggerSync(true);
        }
      })();

      return () => {
        active = false;
      };
    }, [loadLocalCalendarState, triggerSync])
  );

  useFocusEffect(
    useCallback(() => {
      return registerBackHandler("screen-calendar", 40, () => {
        if (showAiModal) {
          setShowAiModal(false);
          return true;
        }
        if (showTaskModal) {
          setShowTaskModal(false);
          return true;
        }
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace("/(tabs)");
        }
        return true;
      });
    }, [router, showAiModal, showTaskModal])
  );

  // Listen for Google Calendar OAuth completion, errors & silent token refresh events
  useEffect(() => {
    if (typeof window === "undefined") return;
    const pendingErr = consumePendingCalendarAuthError();
    if (pendingErr) {
      setStatusBanner({ text: pendingErr, tone: "warn" });
      showToast("Google Calendar Connection", pendingErr, "error");
    }
    const onConnected = (e: any) => {
      if (e?.detail) {
        setGcalConn(e.detail);
      }
      setStatusBanner({ text: "Google Calendar connected! Running initial two-way sync...", tone: "ok" });
      triggerSync(true);
    };
    const onSessionUpdated = (e: any) => {
      setGcalConn(e?.detail ?? null);
    };
    const onAuthError = (e: any) => {
      const msg = typeof e?.detail === "string" && e.detail ? e.detail : "Could not connect Google Calendar.";
      setStatusBanner({ text: msg, tone: "warn" });
      showToast("Google Calendar Connection", msg, "error");
    };
    window.addEventListener("lumenCalendarConnected", onConnected);
    window.addEventListener("lumenCalendarSessionUpdated", onSessionUpdated);
    window.addEventListener("lumenCalendarAuthError", onAuthError);
    return () => {
      window.removeEventListener("lumenCalendarConnected", onConnected);
      window.removeEventListener("lumenCalendarSessionUpdated", onSessionUpdated);
      window.removeEventListener("lumenCalendarAuthError", onAuthError);
    };
  }, [triggerSync]);

  // Simultaneous live Daily Health Digest sync across Home Dashboard, Watch Sensor, Nutrition & 'Lumen Health'
  const refreshLiveDigestSnapshot = useCallback(
    async (forceAutoSync: boolean = false) => {
      try {
        const snap = await computeAndSaveDailySnapshot(selectedDateKey);
        if (!snap) return;
        setSelectedSnapshot(snap);
        setMonthHealthMap((prev) => ({ ...prev, [snap.date]: snap }));

        if (
          snap.date === todayKey &&
          calendarEligible &&
          tokenValid &&
          gcalConn?.autoSyncDigest
        ) {
          const sig = `${snap.date}:${snap.overallScore.toFixed(1)}:${Math.floor(
            snap.steps / 50
          )}:${snap.nutritionScore.toFixed(1)}:${snap.sleepHours.toFixed(1)}:${snap.hydrationMl}`;
          if (forceAutoSync || sig !== lastDigestAutoPushSigRef.current) {
            lastDigestAutoPushSigRef.current = sig;
            if (digestAutoPushTimerRef.current) {
              clearTimeout(digestAutoPushTimerRef.current);
            }
            digestAutoPushTimerRef.current = setTimeout(() => {
              syncDailyHealthDigestToGcal(snap.date).catch(() => {});
            }, forceAutoSync ? 800 : 4000);
          }
        }
      } catch {}
    },
    [selectedDateKey, todayKey, calendarEligible, tokenValid, gcalConn?.autoSyncDigest]
  );

  useEffect(() => {
    const unsubNutrition = subscribeNutritionChanges(() => {
      if (!isFocusedRef.current) return;
      refreshLiveDigestSnapshot(true);
    });
    const unsubWatch = fitnessWatchSensor.subscribe(() => {
      if (!isFocusedRef.current || selectedDateKey !== todayKey) return;
      const now = Date.now();
      if (now - watchSnapshotThrottleRef.current < 3000) return;
      watchSnapshotThrottleRef.current = now;
      refreshLiveDigestSnapshot(false);
    });
    return () => {
      unsubNutrition();
      unsubWatch();
      if (digestAutoPushTimerRef.current) {
        clearTimeout(digestAutoPushTimerRef.current);
        digestAutoPushTimerRef.current = null;
      }
    };
  }, [selectedDateKey, todayKey, isFocused, refreshLiveDigestSnapshot]);

  // Auto-dismiss transient status banner after 4.5s
  useEffect(() => {
    if (!statusBanner) return;
    const timer = setTimeout(() => setStatusBanner(null), 4500);
    return () => clearTimeout(timer);
  }, [statusBanner]);

  const handleSelectDate = (dateKey: string) => {
    fireHaptic("selection");
    setSelectedDateKey(dateKey);
    const dt = parseDateKeyLocal(dateKey);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth() + 1);
  };

  const handleShiftPeriod = (delta: number) => {
    fireHaptic("selection");
    if (calendarExpanded) {
      const nextDt = new Date(viewYear, viewMonth - 1 + delta, 1);
      setViewYear(nextDt.getFullYear());
      setViewMonth(nextDt.getMonth() + 1);
    } else {
      const nextDate = addDaysToDateKey(selectedDateKey, delta * 7);
      handleSelectDate(nextDate);
    }
  };

  const handleUpgradeToSignIn = async () => {
    fireHaptic("light");
    await storage.removeItem("lumen_auth_token");
    await storage.removeItem("lumen_auth_provider");
    await storage.removeItem("lumen_verified_email");
    if (typeof window !== "undefined" && window.localStorage) {
      try {
        window.localStorage.removeItem("lumen_auth_token");
        window.localStorage.removeItem("lumen_auth_provider");
        window.localStorage.removeItem("lumen_verified_email");
      } catch {}
    }
    router.replace("/(auth)/welcome");
  };

  const handleConnectGoogleCalendar = async () => {
    fireHaptic("light");
    try {
      const elig = await isEligibleForGoogleCalendar();
      if (!elig.eligible) {
        showAlert(
          "Sign In Required for Google Calendar",
          "Guest mode supports full local tasks, native alarms, and Daily Health Digest offline. Sign in with Email OTP or Google to enable two-way Google Calendar sync & Holidays.",
          [
            { text: "Keep Using Offline", style: "cancel" },
            { text: "Sign In / Upgrade", onPress: handleUpgradeToSignIn },
          ]
        );
        return;
      }
      const storedGoogle = await getStoredGoogleUser();
      const loginHint = gcalConn?.connectedEmail || storedGoogle?.email;
      const authUrl = await buildGoogleCalendarOAuthUrl(loginHint);

      if (Platform.OS === "web" && typeof window !== "undefined") {
        if (isRunningInCapacitor()) {
          await Linking.openURL(authUrl);
        } else {
          window.location.href = authUrl;
        }
      } else {
        await Linking.openURL(authUrl);
      }
    } catch (err: any) {
      showToast(
        "Google Calendar Connection",
        err?.message || "Could not launch Google Calendar authorization.",
        "error"
      );
    }
  };

  const handleToggleAutoSync = async (nextVal: boolean) => {
    if (!gcalConn) return;
    const updated = { ...gcalConn, autoSyncDigest: nextVal };
    setGcalConn(updated);
    await saveCalendarConnection(updated);
  };

  const handleDisconnectCalendar = async () => {
    await disconnectGoogleCalendar();
    setGcalConn(null);
    setStatusBanner({
      text: "Disconnected Google Calendar. Your local Lumen tasks remain saved.",
      tone: "ok",
    });
  };

  const handlePushDigestOnly = async () => {
    if (!calendarEligible) {
      handleConnectGoogleCalendar();
      return;
    }
    if (!tokenValid) {
      handleConnectGoogleCalendar();
      return;
    }
    fireHaptic("light");
    setIsPushingDigest(true);
    try {
      await syncDailyHealthDigestToGcal(selectedDateKey);
      await triggerSync(true);
      fireHaptic("success");
      setStatusBanner({
        text: `Published ${selectedDateKey} metrics to 'Lumen Health' calendar.`,
        tone: "ok",
      });
    } catch (err: any) {
      setStatusBanner({
        text: err?.message || "Failed publishing daily health digest.",
        tone: "warn",
      });
    } finally {
      setIsPushingDigest(false);
    }
  };

  // Filtered day data
  const dayTasks = useMemo(
    () => monthTasks.filter((t) => t.scheduledDate === selectedDateKey),
    [monthTasks, selectedDateKey]
  );

  const dayEvents = useMemo(
    () => monthEvents.filter((e) => e.dateKey === selectedDateKey),
    [monthEvents, selectedDateKey]
  );

  // Indicators per date across the visible month/week
  const dayTaskIndicators = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const t of monthTasks) map[t.scheduledDate] = true;
    for (const e of monthEvents) {
      if (!e.isLumenDigest && !e.isHoliday) map[e.dateKey] = true;
    }
    return map;
  }, [monthTasks, monthEvents]);

  const dayHolidayIndicators = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const e of monthEvents) {
      if (e.isHoliday) map[e.dateKey] = true;
    }
    return map;
  }, [monthEvents]);

  // All-day banner events + chronological timed timeline + open gaps
  const { allDayEvents, timelineItems, anytimeTasks } = useMemo(() => {
    const linkedGcalEventIds = new Set(
      dayTasks.map((t) => t.gcalEventId).filter(Boolean) as string[]
    );

    const allDay: CachedGcalEventRecord[] = [];
    const timedEntries: Array<
      | { kind: "gcal"; sortMin: number; endMin: number; event: CachedGcalEventRecord }
      | { kind: "task"; sortMin: number; endMin: number; task: PlannerTaskRecord }
    > = [];
    const anytime: PlannerTaskRecord[] = [];

    for (const ev of dayEvents) {
      // Avoid duplicating a Google Calendar event already represented as a Lumen task card
      const rawEventId = ev.id.includes("::") ? ev.id.split("::")[1] : ev.id;
      if (linkedGcalEventIds.has(rawEventId)) continue;

      if (ev.isAllDay) {
        allDay.push(ev);
      } else {
        const s = new Date(ev.startIso);
        const en = new Date(ev.endIso);
        const startMin = isNaN(s.getTime()) ? 9 * 60 : s.getHours() * 60 + s.getMinutes();
        const endMin = isNaN(en.getTime())
          ? startMin + 30
          : Math.max(startMin + 15, en.getHours() * 60 + en.getMinutes());
        timedEntries.push({ kind: "gcal", sortMin: startMin, endMin, event: ev });
      }
    }

    for (const task of dayTasks) {
      if (!task.startTime) {
        anytime.push(task);
      } else {
        const startMin = hhmmToMin(task.startTime);
        const endMin = startMin + (task.durationMinutes || 30);
        timedEntries.push({ kind: "task", sortMin: startMin, endMin, task });
      }
    }

    timedEntries.sort((a, b) => a.sortMin - b.sortMin);

    const withGaps: TimelineItem[] = [];
    for (let i = 0; i < timedEntries.length; i++) {
      const curr = timedEntries[i];
      withGaps.push(curr);
      if (i < timedEntries.length - 1) {
        const next = timedEntries[i + 1];
        const gapMin = next.sortMin - curr.endMin;
        if (gapMin >= 30) {
          withGaps.push({
            kind: "gap",
            sortMin: curr.endMin,
            endMin: next.sortMin,
            gapMinutes: gapMin,
            startTime: minToHhmm(curr.endMin),
            endTime: minToHhmm(next.sortMin),
          });
        }
      }
    }

    return {
      allDayEvents: allDay,
      timelineItems: withGaps,
      anytimeTasks: anytime,
    };
  }, [dayEvents, dayTasks]);

  const filteredTasksTabList = useMemo(() => {
    return dayTasks.filter((t) => {
      if (taskFilter === "pending" && t.completed) return false;
      if (taskFilter === "completed" && !t.completed) return false;
      if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
      return true;
    });
  }, [dayTasks, taskFilter, categoryFilter]);

  const openCreateTaskModal = (prefillTime?: string, prefillDuration?: number) => {
    fireHaptic("light");
    setEditingTaskId(null);
    setTaskTitle("");
    setTaskNotes("");
    setTaskDateKey(selectedDateKey);
    setTaskAnytime(!prefillTime);
    setTaskTime(prefillTime || "09:00");
    setTaskDuration(prefillDuration && prefillDuration <= 90 ? Math.max(15, prefillDuration) : 30);
    setTaskCategory("health");
    setTaskPriority("medium");
    setTaskSyncToGcal(calendarEligible && tokenValid);
    setTaskAlarmEnabled(false);
    setShowTaskModal(true);
  };

  const openEditTaskModal = (task: PlannerTaskRecord) => {
    fireHaptic("selection");
    setEditingTaskId(task.id);
    setTaskTitle(task.title);
    setTaskNotes(task.notes || "");
    setTaskDateKey(task.scheduledDate);
    setTaskAnytime(!task.startTime);
    setTaskTime(task.startTime || "09:00");
    setTaskDuration(task.durationMinutes || 30);
    setTaskCategory(task.category);
    setTaskPriority(task.priority);
    setTaskSyncToGcal(calendarEligible ? task.syncToGcal : false);
    setTaskAlarmEnabled(task.alarmEnabled);
    setShowTaskModal(true);
  };

  const handleSaveTask = async () => {
    const cleanTitle = taskTitle.trim();
    if (!cleanTitle) {
      showToast("Missing Title", "Please enter a title for your task or schedule block.", "warn");
      return;
    }

    const nowIso = new Date().toISOString();
    const existing = editingTaskId
      ? monthTasks.find((t) => t.id === editingTaskId)
      : undefined;
    const taskId = existing?.id || `task-${Date.now()}`;
    const rawTime = taskTime.trim();
    const hmMatch = rawTime.match(/^(\d{1,2}):(\d{2})$/);
    const normalizedTime = hmMatch
      ? `${String(Math.min(23, Math.max(0, Number(hmMatch[1])))).padStart(2, "0")}:${String(
          Math.min(59, Math.max(0, Number(hmMatch[2])))
        ).padStart(2, "0")}`
      : "09:00";
    const resolvedStartTime = taskAnytime ? undefined : normalizedTime;
    const enableAlarm = Boolean(taskAlarmEnabled && resolvedStartTime);
    const rawDateCandidate = taskDateKey || existing?.scheduledDate || selectedDateKey;
    const effectiveDateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDateCandidate)
      ? rawDateCandidate
      : selectedDateKey;
    const effectiveSyncToGcal = calendarEligible ? taskSyncToGcal : false;

    let alarmId = existing?.alarmId;
    if (enableAlarm && resolvedStartTime) {
      alarmId = alarmId || `rem-${taskId}`;
      const alarmRec = {
        id: alarmId,
        time: resolvedStartTime,
        title: cleanTitle,
        repeat: "ONCE",
        enabled: true,
        isAi: false,
        soundEnabled: true,
        createdAt: nowIso,
      };
      await saveAlarm(alarmRec);
      const [ay, am, ad] = effectiveDateKey.split("-").map(Number);
      const [ah, amin] = resolvedStartTime.split(":").map(Number);
      const triggerAt = new Date(ay, (am || 1) - 1, ad || 1, ah || 9, amin || 0, 0).getTime();
      if (triggerAt > Date.now()) {
        await scheduleLocalNotification({
          id: stringToAlarmId(alarmId),
          title: cleanTitle,
          body: `Scheduled task at ${formatTime12h(resolvedStartTime)}`,
          channelId: "lumen_alarms",
          triggerAtMillis: triggerAt,
          intervalMillis: 0,
          isAlarm: true,
        });
      }
    } else if (alarmId) {
      await cancelNativeAlarm(alarmId);
      await deleteAlarm(alarmId);
      alarmId = undefined;
    }

    const draft: PlannerTaskRecord = {
      id: taskId,
      title: cleanTitle,
      notes: taskNotes.trim() || undefined,
      scheduledDate: effectiveDateKey,
      startTime: resolvedStartTime,
      durationMinutes: taskDuration,
      category: taskCategory,
      priority: taskPriority,
      completed: existing?.completed ?? false,
      alarmEnabled: enableAlarm,
      alarmId,
      syncToGcal: effectiveSyncToGcal,
      gcalEventId: existing?.gcalEventId,
      gcalCalendarId: existing?.gcalCalendarId,
      syncStatus: effectiveSyncToGcal ? "pending_push" : "local",
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    await savePlannerTask(draft);
    setShowTaskModal(false);
    if (effectiveDateKey !== selectedDateKey) {
      handleSelectDate(effectiveDateKey);
    }
    fireHaptic("success");
    await loadLocalCalendarState();

    // Push to Google Calendar immediately if connected & enabled
    if (effectiveSyncToGcal && tokenValid) {
      try {
        await pushTaskToGoogleCalendar(draft);
        await loadLocalCalendarState();
      } catch (err) {
        console.warn("Background GCal task push queued:", err);
      }
    } else if (!effectiveSyncToGcal && existing?.gcalEventId && tokenValid) {
      try {
        await deleteTaskFromGoogleCalendar(existing);
        await savePlannerTask({
          ...draft,
          gcalEventId: undefined,
          gcalCalendarId: undefined,
          syncStatus: "local",
        });
        await loadLocalCalendarState();
      } catch {}
    }
  };

  const handleToggleTaskComplete = async (task: PlannerTaskRecord) => {
    fireHaptic("selection");
    const updated: PlannerTaskRecord = {
      ...task,
      completed: !task.completed,
      syncStatus: task.syncToGcal ? "pending_push" : "local",
      updatedAt: new Date().toISOString(),
    };
    await savePlannerTask(updated);
    await loadLocalCalendarState();

    if (updated.syncToGcal && tokenValid) {
      try {
        await pushTaskToGoogleCalendar(updated);
        await loadLocalCalendarState();
      } catch {}
    }
  };

  const handleDeleteTask = async (task: PlannerTaskRecord) => {
    fireHaptic("light");
    if (task.alarmId) {
      await cancelNativeAlarm(task.alarmId);
      await deleteAlarm(task.alarmId);
    }

    if (task.gcalEventId) {
      if (tokenValid) {
        try {
          await deleteTaskFromGoogleCalendar(task);
          await deletePlannerTask(task.id);
        } catch {
          await savePlannerTask({
            ...task,
            syncStatus: "pending_delete",
            updatedAt: new Date().toISOString(),
          });
        }
      } else {
        await savePlannerTask({
          ...task,
          syncStatus: "pending_delete",
          updatedAt: new Date().toISOString(),
        });
      }
    } else {
      await deletePlannerTask(task.id);
    }

    await loadLocalCalendarState();
  };

  const handleOpenAiOrganizer = async () => {
    const pending = dayTasks.filter((t) => !t.completed);
    if (pending.length === 0) {
      showToast(
        "No Pending Tasks",
        "Add pending tasks for this day first, then tap AI Organize.",
        "info"
      );
      return;
    }

    fireHaptic("light");
    setShowAiModal(true);
    setIsOrganizingAi(true);
    setAiPlan(null);

    try {
      const plan = await organizeDailyScheduleWithGemini({
        dateKey: selectedDateKey,
        tasks: dayTasks,
        busyEvents: dayEvents,
        healthRecord: selectedSnapshot,
        profile,
      });
      setAiPlan(plan);
    } catch {
      showToast("AI Scheduler", "Could not generate schedule right now.", "error");
      setShowAiModal(false);
    } finally {
      setIsOrganizingAi(false);
    }
  };

  const handleApplyAiPlan = async () => {
    if (!aiPlan || aiPlan.suggestions.length === 0) return;
    fireHaptic("success");
    const nowIso = new Date().toISOString();

    for (const s of aiPlan.suggestions) {
      const task = dayTasks.find((t) => t.id === s.taskId);
      if (!task) continue;
      const updated: PlannerTaskRecord = {
        ...task,
        startTime: s.suggestedTime,
        durationMinutes: s.durationMinutes || task.durationMinutes,
        syncStatus: task.syncToGcal ? "pending_push" : "local",
        updatedAt: nowIso,
      };
      await savePlannerTask(updated);
      if (updated.syncToGcal && tokenValid) {
        try {
          await pushTaskToGoogleCalendar(updated);
        } catch {}
      }
    }

    setShowAiModal(false);
    setActiveSegment("timeline");
    setStatusBanner({
      text: `Applied ${aiPlan.suggestions.length} smart schedule blocks cleanly.`,
      tone: "ok",
    });
    await loadLocalCalendarState();
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadLocalCalendarState();
    if (tokenValid) {
      await triggerSync(true);
    }
    setRefreshing(false);
  };

  const scoreVal = selectedSnapshot?.overallScore || 0;
  const stepsVal = selectedSnapshot?.steps || 0;
  const stepsTarget = profile?.dailyStepsTarget || 9000;
  const stepPct = Math.min(100, Math.round((stepsVal / Math.max(1, stepsTarget)) * 100));
  const nutritionScoreVal = selectedSnapshot?.nutritionScore || 0;
  const sleepHoursVal = selectedSnapshot?.sleepHours || 0;

  return (
    <View style={styles.container}>
      <AmbientAtmosphere variant="dashboard" />

      {/* Top Navigation Header */}
      <View style={styles.topBar}>
        <View style={styles.headerLeft}>
          <Pressable
            onPress={openLeftMenu}
            accessibilityLabel="Open Navigation Slide Menu"
            style={styles.menuBtn}
          >
            <Menu size={19} color="#10b981" />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Health Calendar
            </Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {formatReadableDate(selectedDateKey)}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          {selectedDateKey !== todayKey && (
            <PressableScale
              haptic="selection"
              onPress={() => handleSelectDate(todayKey)}
              style={styles.todayChip}
            >
              <Text style={styles.todayChipText}>Today</Text>
            </PressableScale>
          )}
          <PressableScale
            haptic="light"
            onPress={() => openCreateTaskModal()}
            style={styles.addTaskHeaderBtn}
          >
            <Plus size={16} color="#06140e" strokeWidth={2.8} />
            <Text style={styles.addTaskHeaderText}>Task</Text>
          </PressableScale>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#10b981"
          />
        }
      >
        {/* Status Toast Banner */}
        {statusBanner && (
          <View
            style={[
              styles.statusToast,
              statusBanner.tone === "warn" && styles.statusToastWarn,
            ]}
          >
            <Text
              style={[
                styles.statusToastText,
                statusBanner.tone === "warn" && { color: "#fde68a" },
              ]}
            >
              {statusBanner.text}
            </Text>
          </View>
        )}

        {/* Google Calendar Connection & Two-Way Sync Card */}
        {!calendarEligible ? (
          <View style={styles.gcalLockedCard}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={styles.gcalLockedBadge}>
                <Lock size={18} color="#f59e0b" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gcalLockedTitle}>
                  Guest Mode • Local Planner Active
                </Text>
                <Text style={styles.gcalLockedSub}>
                  Local tasks, alarms, AI scheduling & your Daily Health Digest work offline. Sign in via Email OTP or Google to unlock two-way Google Calendar & Holiday sync.
                </Text>
              </View>
            </View>
            <PressableScale
              haptic="light"
              onPress={handleUpgradeToSignIn}
              style={styles.gcalUpgradeBtn}
            >
              <LogIn size={14} color="#06140e" strokeWidth={2.5} />
              <Text style={styles.gcalUpgradeBtnText}>
                Sign In with Email OTP or Google
              </Text>
            </PressableScale>
          </View>
        ) : !gcalConn ? (
          <View style={styles.gcalConnectCard}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={styles.gcalLogoBadge}>
                <GoogleIcon size={20} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gcalConnectTitle}>Connect Google Calendar</Text>
                <Text style={styles.gcalConnectSub}>
                  Two-way sync your schedule, Holidays & daily biometric digest without affecting your Lumen account ({authProviderMode === "google" ? "Google" : "Email OTP"}).
                </Text>
              </View>
            </View>
            <PressableScale
              haptic="light"
              onPress={handleConnectGoogleCalendar}
              style={styles.gcalConnectBtn}
            >
              <GoogleIcon size={15} />
              <Text style={styles.gcalConnectBtnText}>Connect Google Calendar</Text>
            </PressableScale>
          </View>
        ) : !tokenValid ? (
          <View style={styles.gcalExpiredCard}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={styles.gcalLogoBadge}>
                <GoogleIcon size={18} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gcalExpiredTitle}>
                  Session Expired ({gcalConn.connectedEmail})
                </Text>
                <Text style={styles.gcalExpiredSub}>
                  {gcalConn.needsReconnect
                    ? "Google Calendar permission expired or was revoked. Tap Reconnect to resume sync."
                    : "Upgrade to persistent Google Calendar sync by tapping Reconnect once."}
                </Text>
              </View>
              <PressableScale
                haptic="light"
                onPress={handleConnectGoogleCalendar}
                style={styles.reconnectBtn}
              >
                <Text style={styles.reconnectBtnText}>Reconnect</Text>
              </PressableScale>
            </View>
          </View>
        ) : (
          <View style={styles.gcalConnectedBar}>
            <View style={styles.gcalConnectedLeft}>
              <View style={styles.liveGreenDot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.gcalConnectedEmail} numberOfLines={1}>
                  {gcalConn.connectedEmail}
                </Text>
                <Text style={styles.gcalConnectedMeta} numberOfLines={1}>
                  Linked to "{gcalConn.healthCalendarId ? "Lumen Health" : "Google Calendar"}"
                  {gcalConn.lastSyncAt
                    ? ` • Synced ${new Date(gcalConn.lastSyncAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}`
                    : ""}
                </Text>
              </View>
            </View>

            <View style={styles.gcalConnectedActions}>
              <PressableScale
                haptic="light"
                onPress={() => triggerSync(false)}
                disabled={isSyncing}
                style={styles.syncNowBtn}
              >
                {isSyncing ? (
                  <ActivityIndicator size="small" color="#10b981" />
                ) : (
                  <RefreshCw size={14} color="#10b981" />
                )}
                <Text style={styles.syncNowText}>
                  {isSyncing ? "Syncing" : "Sync"}
                </Text>
              </PressableScale>

              <Pressable
                onPress={handleDisconnectCalendar}
                accessibilityLabel="Disconnect Google Calendar"
                style={styles.disconnectIconBtn}
              >
                <Unlink size={14} color="#94a3b8" />
              </Pressable>
            </View>
          </View>
        )}

        {/* Collapsible Week Strip <-> Full Month Biometric Calendar */}
        <View style={styles.calendarCard}>
          <View style={styles.calHeaderRow}>
            <View style={styles.calMonthNav}>
              <PressableScale
                haptic="selection"
                onPress={() => handleShiftPeriod(-1)}
                style={styles.calArrowBtn}
              >
                <ChevronLeft size={16} color="#e2ece7" />
              </PressableScale>
              <Text style={styles.calMonthLabel}>
                {formatMonthYear(viewYear, viewMonth)}
              </Text>
              <PressableScale
                haptic="selection"
                onPress={() => handleShiftPeriod(1)}
                style={styles.calArrowBtn}
              >
                <ChevronRight size={16} color="#e2ece7" />
              </PressableScale>
            </View>

            <PressableScale
              haptic="selection"
              onPress={() => setCalendarExpanded((v) => !v)}
              style={styles.expandTogglePill}
            >
              <CalendarIcon size={12} color="#10b981" />
              <Text style={styles.expandToggleText}>
                {calendarExpanded ? "Week" : "Month"}
              </Text>
              {calendarExpanded ? (
                <ChevronUp size={13} color="#10b981" />
              ) : (
                <ChevronDown size={13} color="#10b981" />
              )}
            </PressableScale>
          </View>

          <View style={styles.weekdayRow}>
            {WEEKDAY_LABELS.map((wd) => (
              <Text key={wd} style={styles.weekdayLabel}>
                {wd}
              </Text>
            ))}
          </View>

          <View style={styles.calendarGrid}>
            {(calendarExpanded ? gridData.cells : weekCells).map((cell) => {
              const isSelected = cell.dateKey === selectedDateKey;
              const isToday = cell.dateKey === todayKey;
              const rec = monthHealthMap[cell.dateKey];
              const hasSchedule = Boolean(dayTaskIndicators[cell.dateKey]);
              const hasHoliday = Boolean(dayHolidayIndicators[cell.dateKey]);
              const scoreDotColor =
                rec && rec.overallScore > 0
                  ? rec.overallScore >= 7.5
                    ? "#10b981"
                    : rec.overallScore >= 5
                    ? "#f59e0b"
                    : "#94a3b8"
                  : null;

              return (
                <Pressable
                  key={cell.dateKey}
                  onPress={() => handleSelectDate(cell.dateKey)}
                  style={[
                    styles.dayCell,
                    isSelected && styles.dayCellSelected,
                    !isSelected && isToday && styles.dayCellToday,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayCellNumber,
                      !cell.inMonth && calendarExpanded && styles.dayCellMuted,
                      isSelected && styles.dayCellNumberSelected,
                    ]}
                  >
                    {cell.dayNum}
                  </Text>
                  <View style={styles.dayDotsRow}>
                    {scoreDotColor && (
                      <View
                        style={[
                          styles.microDot,
                          { backgroundColor: isSelected ? "#06140e" : scoreDotColor },
                        ]}
                      />
                    )}
                    {hasSchedule && (
                      <View
                        style={[
                          styles.microDot,
                          { backgroundColor: isSelected ? "#064e3b" : "#3b82f6" },
                        ]}
                      />
                    )}
                    {hasHoliday && (
                      <View
                        style={[
                          styles.microDot,
                          { backgroundColor: isSelected ? "#78350f" : "#f59e0b" },
                        ]}
                      />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Daily Biometric Health Digest Card (Frosted Editorial Sage Card) */}
        <View style={styles.digestCard}>
          <View style={styles.digestHeaderRow}>
            <View>
              <Text style={styles.digestOverline}>
                {selectedDateKey === todayKey
                  ? "DAILY HEALTH DIGEST • LIVE SYNC"
                  : "DAILY HEALTH DIGEST"}
              </Text>
              <Text style={styles.digestTitle}>Biometric Summary</Text>
            </View>
            <View style={styles.digestOverallPill}>
              <Text style={styles.digestOverallText}>
                {scoreVal > 0 ? `${scoreVal.toFixed(1)} / 10` : "-- / 10"}
              </Text>
            </View>
          </View>

          <View style={styles.digestGrid}>
            <View style={styles.digestMetricTile}>
              <View style={styles.digestMetricHead}>
                <Activity size={13} color="#10b981" />
                <Text style={styles.digestMetricLabel}>Steps</Text>
              </View>
              <Text style={styles.digestMetricValue}>{stepsVal.toLocaleString()}</Text>
              <View style={styles.miniProgressTrack}>
                <View style={[styles.miniProgressFill, { width: `${stepPct}%` }]} />
              </View>
              <Text style={styles.digestMetricFoot}>
                {Math.round(selectedSnapshot?.activeCalories || 0)} kcal • {stepPct}% goal
              </Text>
            </View>

            <View style={styles.digestMetricTile}>
              <View style={styles.digestMetricHead}>
                <Sparkles size={13} color="#34d399" />
                <Text style={styles.digestMetricLabel}>Wellness</Text>
              </View>
              <Text style={styles.digestMetricValue}>
                {scoreVal > 0 ? scoreVal.toFixed(1) : "--"}
              </Text>
              <Text style={styles.digestMetricFoot}>
                {selectedSnapshot?.hydrationMl
                  ? `${selectedSnapshot.hydrationMl}ml water`
                  : "Composite index"}
              </Text>
            </View>

            <View style={styles.digestMetricTile}>
              <View style={styles.digestMetricHead}>
                <Utensils size={13} color="#fbbf24" />
                <Text style={styles.digestMetricLabel}>Nutrition</Text>
              </View>
              <Text style={styles.digestMetricValue}>
                {nutritionScoreVal > 0 ? nutritionScoreVal.toFixed(1) : "--"}
              </Text>
              <Text style={styles.digestMetricFoot}>
                {Math.round(selectedSnapshot?.caloriesConsumed || 0)} kcal •{" "}
                {Math.round(selectedSnapshot?.proteinGrams || 0)}g P
              </Text>
            </View>

            <View style={styles.digestMetricTile}>
              <View style={styles.digestMetricHead}>
                <Moon size={13} color="#60a5fa" />
                <Text style={styles.digestMetricLabel}>Sleep</Text>
              </View>
              <Text style={styles.digestMetricValue}>
                {sleepHoursVal > 0 ? `${sleepHoursVal.toFixed(1)}h` : "--"}
              </Text>
              <Text style={styles.digestMetricFoot}>
                {selectedSnapshot?.sleepQuality || "Awaiting log"}
              </Text>
            </View>
          </View>

          <View style={styles.digestFooter}>
            {calendarEligible && gcalConn && (
              <View style={styles.autoSyncRow}>
                <Text style={styles.autoSyncLabel}>Auto-sync</Text>
                <Switch
                  value={gcalConn.autoSyncDigest}
                  onValueChange={handleToggleAutoSync}
                  trackColor={{ false: "rgba(255,255,255,0.14)", true: "#10b981" }}
                  thumbColor="#f8fafc"
                />
              </View>
            )}

            <PressableScale
              haptic="light"
              onPress={handlePushDigestOnly}
              disabled={isPushingDigest}
              style={[
                styles.pushDigestBtn,
                (!calendarEligible || !gcalConn) && { flex: 1 },
                !calendarEligible && styles.pushDigestBtnLocked,
              ]}
            >
              {isPushingDigest ? (
                <ActivityIndicator size="small" color="#34d399" />
              ) : !calendarEligible ? (
                <Lock size={13} color="#fde68a" />
              ) : (
                <CalendarIcon size={13} color="#34d399" />
              )}
              <Text
                style={[
                  styles.pushDigestBtnText,
                  !calendarEligible && { color: "#fde68a" },
                ]}
                numberOfLines={1}
              >
                {!calendarEligible
                  ? "Local Digest • Sign In to Sync"
                  : tokenValid
                  ? isPushingDigest
                    ? "Publishing..."
                    : "Sync Digest to 'Lumen Health'"
                  : "Connect to Sync Digest"}
              </Text>
            </PressableScale>
          </View>
        </View>

        {/* Segment Bar + AI Organize CTA */}
        <View style={styles.segmentControlsRow}>
          <View style={styles.segmentPillGroup}>
            <Pressable
              onPress={() => {
                fireHaptic("selection");
                setActiveSegment("timeline");
              }}
              style={[
                styles.segmentItem,
                activeSegment === "timeline" && styles.segmentItemActive,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  activeSegment === "timeline" && styles.segmentTextActive,
                ]}
              >
                Timeline
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                fireHaptic("selection");
                setActiveSegment("tasks");
              }}
              style={[
                styles.segmentItem,
                activeSegment === "tasks" && styles.segmentItemActive,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  activeSegment === "tasks" && styles.segmentTextActive,
                ]}
              >
                Tasks ({dayTasks.length})
              </Text>
            </Pressable>
          </View>

          <PressableScale
            haptic="light"
            onPress={handleOpenAiOrganizer}
            style={styles.aiOrganizeBtn}
          >
            <Sparkles size={14} color="#06140e" />
            <Text style={styles.aiOrganizeText}>AI Organize</Text>
          </PressableScale>
        </View>

        {/* Segmented Content Area with Smooth GPU FadeGlideView */}
        <FadeGlideView triggerKey={`${activeSegment}-${selectedDateKey}`}>
          {activeSegment === "timeline" ? (
            <View style={{ gap: 10 }}>
              {/* All-day events (Google Calendar, Holidays + Lumen Health Digest) */}
              {allDayEvents.map((ev) => (
                <View
                  key={ev.id}
                  style={[
                    styles.allDayCard,
                    ev.isLumenDigest && styles.allDayDigestCard,
                    ev.isHoliday && styles.allDayHolidayCard,
                  ]}
                >
                  <View style={styles.allDayHeader}>
                    <View
                      style={[
                        styles.sourceBadge,
                        ev.isHoliday
                          ? styles.sourceBadgeHoliday
                          : ev.isLumenHealth
                          ? styles.sourceBadgeHealth
                          : styles.sourceBadgePrimary,
                        ev.isHoliday && { flexDirection: "row", alignItems: "center", gap: 4 },
                      ]}
                    >
                      {ev.isHoliday && <Flag size={10} color="#fde68a" />}
                      <Text
                        style={[
                          styles.sourceBadgeText,
                          ev.isHoliday && { color: "#fde68a" },
                        ]}
                      >
                        {ev.isHoliday
                          ? "HOLIDAY • ALL DAY"
                          : ev.isLumenHealth
                          ? "LUMEN HEALTH • ALL DAY"
                          : "GOOGLE CALENDAR • ALL DAY"}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.allDayTitle}>{ev.summary}</Text>
                  {(ev.isLumenDigest || ev.isHoliday) && ev.description ? (
                    <Text style={styles.allDayDesc} numberOfLines={3}>
                      {ev.description}
                    </Text>
                  ) : null}
                </View>
              ))}

              {/* Chronological Timed Schedule + Smart Open Gap Prompts */}
              {timelineItems.map((item, idx) => {
                if (item.kind === "gap") {
                  return (
                    <PressableScale
                      key={`gap-${idx}-${item.startTime}`}
                      haptic="selection"
                      onPress={() => openCreateTaskModal(item.startTime, Math.min(60, item.gapMinutes))}
                      style={styles.gapCard}
                    >
                      <Clock size={13} color="#10b981" />
                      <Text style={styles.gapText}>
                        {item.gapMinutes}m free ({formatTime12h(item.startTime)} – {formatTime12h(item.endTime)}) • Tap to schedule
                      </Text>
                      <Plus size={14} color="#10b981" />
                    </PressableScale>
                  );
                }

                if (item.kind === "gcal") {
                  const ev = item.event;
                  return (
                    <View
                      key={ev.id}
                      style={[
                        styles.gcalEventCard,
                        ev.isHoliday && styles.gcalHolidayCard,
                      ]}
                    >
                      <View
                        style={[
                          styles.timelineAccentBar,
                          {
                            backgroundColor: ev.isHoliday
                              ? "#f59e0b"
                              : ev.isLumenHealth
                              ? "#10b981"
                              : "#3b82f6",
                          },
                        ]}
                      />
                      <View style={{ flex: 1 }}>
                        <View style={styles.timelineMetaRow}>
                          <Text style={styles.timelineTimeText}>
                            {formatIsoTimeRange(ev.startIso, ev.endIso, ev.isAllDay)}
                          </Text>
                          <View
                            style={[
                              styles.sourceBadge,
                              ev.isHoliday
                                ? styles.sourceBadgeHoliday
                                : ev.isLumenHealth
                                ? styles.sourceBadgeHealth
                                : styles.sourceBadgePrimary,
                            ]}
                          >
                            <Text
                              style={[
                                styles.sourceBadgeText,
                                ev.isHoliday && { color: "#fde68a" },
                              ]}
                            >
                              {ev.isHoliday
                                ? "Holiday"
                                : ev.isLumenHealth
                                ? "Lumen Health"
                                : "Google Calendar"}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.timelineTitle}>{ev.summary}</Text>
                        {ev.location ? (
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}>
                            <MapPin size={11} color="#94a3b8" />
                            <Text style={styles.timelineSubText} numberOfLines={1}>
                              {ev.location}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  );
                }

                // Lumen Scheduled Task Card
                const task = item.task;
                const catMeta = CATEGORY_META[task.category];
                return (
                  <View
                    key={task.id}
                    style={[styles.taskCard, task.completed && styles.taskCardDone]}
                  >
                    <Pressable
                      onPress={() => handleToggleTaskComplete(task)}
                      style={[styles.checkboxBtn, task.completed && styles.checkboxBtnDone]}
                    >
                      {task.completed && <Check size={13} color="#06140e" strokeWidth={3} />}
                    </Pressable>

                    <Pressable style={{ flex: 1 }} onPress={() => openEditTaskModal(task)}>
                      <View style={styles.timelineMetaRow}>
                        <Text style={styles.timelineTimeText}>
                          {formatTime12h(task.startTime)} • {task.durationMinutes}m
                        </Text>
                        <View style={[styles.catChip, { backgroundColor: catMeta.bg }]}>
                          {renderCategoryIcon(task.category, 11)}
                          <Text style={[styles.catChipText, { color: catMeta.color }]}>
                            {catMeta.label}
                          </Text>
                        </View>
                        {task.alarmEnabled && <Bell size={12} color="#f59e0b" />}
                        {task.syncToGcal && (
                          <View style={styles.gcalMiniPill}>
                            <Text style={styles.gcalMiniPillText}>
                              {task.syncStatus === "synced" ? "GCal Synced" : "GCal"}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text
                        style={[
                          styles.timelineTitle,
                          task.completed && styles.taskTitleDone,
                        ]}
                      >
                        {task.title}
                      </Text>
                      {task.notes ? (
                        <Text style={styles.timelineSubText} numberOfLines={1}>
                          {task.notes}
                        </Text>
                      ) : null}
                    </Pressable>

                    <Pressable
                      onPress={() => handleDeleteTask(task)}
                      style={styles.deleteTaskBtn}
                      accessibilityLabel="Delete task"
                    >
                      <Trash2 size={14} color="#64748b" />
                    </Pressable>
                  </View>
                );
              })}

              {/* Unscheduled / Anytime Tasks */}
              {anytimeTasks.length > 0 && (
                <View style={{ marginTop: 6, gap: 8 }}>
                  <Text style={styles.sectionMiniHeading}>ANYTIME TASKS</Text>
                  {anytimeTasks.map((task) => {
                    const catMeta = CATEGORY_META[task.category];
                    return (
                      <View
                        key={task.id}
                        style={[styles.taskCard, task.completed && styles.taskCardDone]}
                      >
                        <Pressable
                          onPress={() => handleToggleTaskComplete(task)}
                          style={[styles.checkboxBtn, task.completed && styles.checkboxBtnDone]}
                        >
                          {task.completed && <Check size={13} color="#06140e" strokeWidth={3} />}
                        </Pressable>

                        <Pressable style={{ flex: 1 }} onPress={() => openEditTaskModal(task)}>
                          <View style={styles.timelineMetaRow}>
                            <View style={[styles.catChip, { backgroundColor: catMeta.bg }]}>
                              {renderCategoryIcon(task.category, 11)}
                              <Text style={[styles.catChipText, { color: catMeta.color }]}>
                                {catMeta.label}
                              </Text>
                            </View>
                            <View
                              style={[
                                styles.priorityDot,
                                { backgroundColor: PRIORITY_COLORS[task.priority] },
                              ]}
                            />
                            {task.syncToGcal && (
                              <View style={styles.gcalMiniPill}>
                                <Text style={styles.gcalMiniPillText}>
                                  {task.syncStatus === "synced" ? "GCal Synced" : "GCal"}
                                </Text>
                              </View>
                            )}
                          </View>
                          <Text
                            style={[
                              styles.timelineTitle,
                              task.completed && styles.taskTitleDone,
                            ]}
                          >
                            {task.title}
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={() => handleDeleteTask(task)}
                          style={styles.deleteTaskBtn}
                        >
                          <Trash2 size={14} color="#64748b" />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Empty state */}
              {allDayEvents.length === 0 &&
                timelineItems.length === 0 &&
                anytimeTasks.length === 0 && (
                  <View style={styles.emptyAgendaCard}>
                    <CalendarIcon size={26} color="#10b981" />
                    <Text style={styles.emptyAgendaTitle}>Clear Schedule</Text>
                    <Text style={styles.emptyAgendaSub}>
                      No tasks or Google Calendar events for {selectedDateKey}. Add a daily block or connect Google Calendar to sync your agenda.
                    </Text>
                    <PressableScale
                      haptic="light"
                      onPress={() => openCreateTaskModal("09:00")}
                      style={styles.emptyAgendaBtn}
                    >
                      <Plus size={15} color="#06140e" />
                      <Text style={styles.emptyAgendaBtnText}>Schedule First Task</Text>
                    </PressableScale>
                  </View>
                )}
            </View>
          ) : (
            /* Tasks View */
            <View style={{ gap: 12 }}>
              <View style={styles.filterPillsRow}>
                {(["all", "pending", "completed"] as const).map((status) => (
                  <Pressable
                    key={status}
                    onPress={() => setTaskFilter(status)}
                    style={[
                      styles.filterPill,
                      taskFilter === status && styles.filterPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        taskFilter === status && styles.filterPillTextActive,
                      ]}
                    >
                      {status === "all"
                        ? "All"
                        : status === "pending"
                        ? "Pending"
                        : "Done"}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                <Pressable
                  onPress={() => setCategoryFilter("all")}
                  style={[
                    styles.filterPill,
                    categoryFilter === "all" && styles.filterPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      categoryFilter === "all" && styles.filterPillTextActive,
                    ]}
                  >
                    All Categories
                  </Text>
                </Pressable>
                {(Object.keys(CATEGORY_META) as PlannerTaskCategory[]).map((cat) => (
                  <Pressable
                    key={cat}
                    onPress={() => setCategoryFilter(cat)}
                    style={[
                      styles.filterPill,
                      categoryFilter === cat && styles.filterPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        categoryFilter === cat && styles.filterPillTextActive,
                      ]}
                    >
                      {CATEGORY_META[cat].label}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              {filteredTasksTabList.length === 0 ? (
                <View style={styles.emptyAgendaCard}>
                  <Text style={styles.emptyAgendaTitle}>No Matching Tasks</Text>
                  <Text style={styles.emptyAgendaSub}>
                    Create a task or workout block to organize your daily routine.
                  </Text>
                  <PressableScale
                    haptic="light"
                    onPress={() => openCreateTaskModal("09:00")}
                    style={styles.emptyAgendaBtn}
                  >
                    <Plus size={15} color="#06140e" />
                    <Text style={styles.emptyAgendaBtnText}>Add Task</Text>
                  </PressableScale>
                </View>
              ) : (
                filteredTasksTabList.map((task) => {
                  const catMeta = CATEGORY_META[task.category];
                  return (
                    <View
                      key={task.id}
                      style={[styles.taskCard, task.completed && styles.taskCardDone]}
                    >
                      <Pressable
                        onPress={() => handleToggleTaskComplete(task)}
                        style={[styles.checkboxBtn, task.completed && styles.checkboxBtnDone]}
                      >
                        {task.completed && <Check size={13} color="#06140e" strokeWidth={3} />}
                      </Pressable>

                      <Pressable style={{ flex: 1 }} onPress={() => openEditTaskModal(task)}>
                        <View style={styles.timelineMetaRow}>
                          <Text style={styles.timelineTimeText}>
                            {task.startTime
                              ? `${formatTime12h(task.startTime)} (${task.durationMinutes}m)`
                              : "Anytime"}
                          </Text>
                          <View style={[styles.catChip, { backgroundColor: catMeta.bg }]}>
                            {renderCategoryIcon(task.category, 11)}
                            <Text style={[styles.catChipText, { color: catMeta.color }]}>
                              {catMeta.label}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.priorityDot,
                              { backgroundColor: PRIORITY_COLORS[task.priority] },
                            ]}
                          />
                          {task.alarmEnabled && <Bell size={12} color="#f59e0b" />}
                          {task.syncToGcal && (
                            <View style={styles.gcalMiniPill}>
                              <Text style={styles.gcalMiniPillText}>
                                {task.syncStatus === "synced" ? "GCal Synced" : "GCal"}
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text
                          style={[
                            styles.timelineTitle,
                            task.completed && styles.taskTitleDone,
                          ]}
                        >
                          {task.title}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => openEditTaskModal(task)}
                        style={styles.deleteTaskBtn}
                      >
                        <Edit3 size={14} color="#94a3b8" />
                      </Pressable>
                      <Pressable
                        onPress={() => handleDeleteTask(task)}
                        style={styles.deleteTaskBtn}
                      >
                        <Trash2 size={14} color="#ef4444" />
                      </Pressable>
                    </View>
                  );
                })
              )}
            </View>
          )}
        </FadeGlideView>

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Redesigned Bottom-Sheet Task & Schedule Composer Modal */}
      <Modal
        visible={showTaskModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowTaskModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.composerBackdrop}
        >
          <Pressable
            style={{ flex: 1 }}
            onPress={() => setShowTaskModal(false)}
            accessibilityLabel="Close task composer"
          />
          <View style={styles.composerSheet}>
            <View style={styles.sheetHandleBar} />

            <View style={styles.composerHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.composerOverline}>
                  {editingTaskId ? "UPDATE SCHEDULE BLOCK" : "PLANNER COMPOSER"}
                </Text>
                <Text style={styles.modalTitle}>
                  {editingTaskId ? "Edit Scheduled Task" : "New Scheduled Task"}
                </Text>
              </View>
              <Pressable onPress={() => setShowTaskModal(false)} style={styles.modalCloseBtn}>
                <X size={18} color="#94a3b8" />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 540 }}
              contentContainerStyle={{ paddingBottom: 10 }}
              keyboardShouldPersistTaps="handled"
            >
              {/* Grouped Title & Notes Card */}
              <View style={styles.composerInputCard}>
                <TextInput
                  value={taskTitle}
                  onChangeText={setTaskTitle}
                  placeholder="What do you want to schedule?"
                  placeholderTextColor="#64748b"
                  style={styles.composerTitleInput}
                />
                <View style={styles.composerDivider} />
                <TextInput
                  value={taskNotes}
                  onChangeText={setTaskNotes}
                  placeholder="Add notes, workout targets, or checklist context..."
                  placeholderTextColor="#64748b"
                  style={styles.composerNotesInput}
                  multiline
                />
              </View>

              {/* Date Switcher Bar */}
              <Text style={styles.fieldLabel}>SCHEDULE DATE</Text>
              <View style={styles.composerDateRow}>
                <PressableScale
                  haptic="selection"
                  onPress={() =>
                    setTaskDateKey(addDaysToDateKey(taskDateKey || selectedDateKey, -1))
                  }
                  style={styles.dateStepBtn}
                >
                  <ChevronLeft size={16} color="#e2ece7" />
                </PressableScale>

                <View style={styles.composerDateCenter}>
                  <CalendarCheck size={14} color="#10b981" />
                  <Text style={styles.composerDateText} numberOfLines={1}>
                    {formatReadableDate(taskDateKey || selectedDateKey)}
                  </Text>
                  {(taskDateKey || selectedDateKey) === todayKey ? (
                    <View style={styles.composerTodayBadge}>
                      <Text style={styles.composerTodayBadgeText}>TODAY</Text>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => {
                        fireHaptic("selection");
                        setTaskDateKey(todayKey);
                      }}
                      style={styles.composerTodayJump}
                    >
                      <Text style={styles.composerTodayJumpText}>Jump Today</Text>
                    </Pressable>
                  )}
                </View>

                <PressableScale
                  haptic="selection"
                  onPress={() =>
                    setTaskDateKey(addDaysToDateKey(taskDateKey || selectedDateKey, 1))
                  }
                  style={styles.dateStepBtn}
                >
                  <ChevronRight size={16} color="#e2ece7" />
                </PressableScale>
              </View>

              {/* Timing Mode Segmented Selector */}
              <Text style={styles.fieldLabel}>TIME & DURATION</Text>
              <View style={styles.timingCard}>
                <View style={styles.timingModePillRow}>
                  <Pressable
                    onPress={() => {
                      fireHaptic("selection");
                      setTaskAnytime(false);
                    }}
                    style={[
                      styles.timingModeBtn,
                      !taskAnytime && styles.timingModeBtnActive,
                    ]}
                  >
                    <Clock size={13} color={!taskAnytime ? "#06140e" : "#94a3b8"} />
                    <Text
                      style={[
                        styles.timingModeText,
                        !taskAnytime && styles.timingModeTextActive,
                      ]}
                    >
                      Timed Block
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      fireHaptic("selection");
                      setTaskAnytime(true);
                    }}
                    style={[
                      styles.timingModeBtn,
                      taskAnytime && styles.timingModeBtnActive,
                    ]}
                  >
                    <Sparkles size={13} color={taskAnytime ? "#06140e" : "#94a3b8"} />
                    <Text
                      style={[
                        styles.timingModeText,
                        taskAnytime && styles.timingModeTextActive,
                      ]}
                    >
                      Flexible Anytime
                    </Text>
                  </Pressable>
                </View>

                {!taskAnytime && (
                  <View style={{ gap: 10, marginTop: 10 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <View style={styles.timeInputWrap}>
                        <TextInput
                          value={taskTime}
                          onChangeText={setTaskTime}
                          placeholder="09:00"
                          placeholderTextColor="#64748b"
                          style={styles.timeInputField}
                          maxLength={5}
                        />
                        <Text style={styles.timePreviewSub}>
                          {formatTime12h(
                            /^\d{1,2}:\d{2}$/.test(taskTime.trim())
                              ? taskTime.trim().padStart(5, "0")
                              : undefined
                          )}
                        </Text>
                      </View>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 6 }}
                      >
                        {QUICK_TIME_PRESETS.map((preset) => (
                          <Pressable
                            key={preset}
                            onPress={() => {
                              fireHaptic("selection");
                              setTaskTime(preset);
                            }}
                            style={[
                              styles.miniChoiceChip,
                              taskTime === preset && styles.miniChoiceChipActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniChoiceText,
                                taskTime === preset && styles.miniChoiceTextActive,
                              ]}
                            >
                              {formatTime12h(preset)}
                            </Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                    </View>

                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {DURATION_OPTIONS.map((dur) => (
                        <Pressable
                          key={dur}
                          onPress={() => {
                            fireHaptic("selection");
                            setTaskDuration(dur);
                          }}
                          style={[
                            styles.miniChoiceChip,
                            { flex: 1, alignItems: "center" },
                            taskDuration === dur && styles.miniChoiceChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.miniChoiceText,
                              taskDuration === dur && styles.miniChoiceTextActive,
                            ]}
                          >
                            {dur}m
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}
              </View>

              {/* Category Icon Tile Grid (3x2) */}
              <Text style={styles.fieldLabel}>CATEGORY</Text>
              <View style={styles.composerCategoryGrid}>
                {(Object.keys(CATEGORY_META) as PlannerTaskCategory[]).map((cat) => {
                  const meta = CATEGORY_META[cat];
                  const active = taskCategory === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => {
                        fireHaptic("selection");
                        setTaskCategory(cat);
                      }}
                      style={[
                        styles.composerCategoryTile,
                        active && {
                          backgroundColor: meta.bg,
                          borderColor: meta.color,
                        },
                      ]}
                    >
                      {renderCategoryIcon(cat, 15)}
                      <Text
                        style={[
                          styles.composerCategoryLabel,
                          active && { color: "#ffffff", fontWeight: "800" },
                        ]}
                      >
                        {meta.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Colored Priority Selector */}
              <Text style={styles.fieldLabel}>PRIORITY</Text>
              <View style={styles.composerPriorityRow}>
                {(["high", "medium", "low"] as PlannerTaskPriority[]).map((p) => {
                  const active = taskPriority === p;
                  const pColor = PRIORITY_COLORS[p];
                  return (
                    <Pressable
                      key={p}
                      onPress={() => {
                        fireHaptic("selection");
                        setTaskPriority(p);
                      }}
                      style={[
                        styles.composerPriorityCard,
                        active && {
                          borderColor: pColor,
                          backgroundColor: "rgba(255, 255, 255, 0.11)",
                        },
                      ]}
                    >
                      <View style={[styles.priorityDot, { backgroundColor: pColor }]} />
                      <Text
                        style={[
                          styles.composerPriorityText,
                          active && { color: "#ffffff", fontWeight: "900" },
                        ]}
                      >
                        {p === "high" ? "High" : p === "medium" ? "Medium" : "Low"}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Alarms & Google Calendar Integration Card */}
              <Text style={styles.fieldLabel}>ALERTS & CALENDAR SYNC</Text>
              <View style={styles.composerIntegrationCard}>
                {!taskAnytime && (
                  <View style={[styles.switchRow, { borderTopWidth: 0, paddingVertical: 8 }]}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Bell size={13} color="#f59e0b" />
                        <Text style={styles.switchTitle}>Ring Lumen Alarm</Text>
                      </View>
                      <Text style={styles.switchSub}>
                        Native chime alarm at {formatTime12h(taskTime)}
                      </Text>
                    </View>
                    <Switch
                      value={taskAlarmEnabled}
                      onValueChange={setTaskAlarmEnabled}
                      trackColor={{ false: "#334155", true: "#f59e0b" }}
                      thumbColor="#ffffff"
                    />
                  </View>
                )}

                <View
                  style={[
                    styles.switchRow,
                    taskAnytime && { borderTopWidth: 0 },
                    { paddingVertical: 8 },
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      {calendarEligible ? (
                        <GoogleIcon size={13} />
                      ) : (
                        <Lock size={13} color="#f59e0b" />
                      )}
                      <Text style={styles.switchTitle}>Sync to Google Calendar</Text>
                    </View>
                    <Text style={styles.switchSub}>
                      {!calendarEligible
                        ? "Sign in with Email OTP or Google to enable two-way Google Calendar sync"
                        : tokenValid
                        ? "Creates & updates event in two-way sync"
                        : "Queued for Google Calendar sync when connected"}
                    </Text>
                  </View>
                  {calendarEligible ? (
                    <Switch
                      value={taskSyncToGcal}
                      onValueChange={setTaskSyncToGcal}
                      trackColor={{ false: "#334155", true: "#10b981" }}
                      thumbColor="#ffffff"
                    />
                  ) : (
                    <Pressable
                      onPress={() => {
                        setShowTaskModal(false);
                        handleUpgradeToSignIn();
                      }}
                      style={styles.composerLockSignInPill}
                    >
                      <Text style={styles.composerLockSignInText}>Sign In</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </ScrollView>

            <View style={styles.composerFooterRow}>
              <Pressable
                onPress={() => setShowTaskModal(false)}
                style={styles.composerCancelBtn}
              >
                <Text style={styles.composerCancelBtnText}>Cancel</Text>
              </Pressable>
              <PressableScale
                haptic="light"
                onPress={handleSaveTask}
                style={styles.composerPrimaryBtn}
              >
                <Check size={16} color="#06140e" strokeWidth={2.8} />
                <Text style={styles.saveModalBtnText}>
                  {editingTaskId ? "Update Schedule" : "Save to Schedule"}
                </Text>
              </PressableScale>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* AI Organize Day Modal */}
      <Modal
        visible={showAiModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAiModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Sparkles size={18} color="#10b981" />
                <Text style={styles.modalTitle}>Lumen AI Day Organizer</Text>
              </View>
              <Pressable onPress={() => setShowAiModal(false)} style={styles.modalCloseBtn}>
                <X size={18} color="#94a3b8" />
              </Pressable>
            </View>

            {isOrganizingAi ? (
              <View style={{ alignItems: "center", paddingVertical: 32, gap: 12 }}>
                <ActivityIndicator size="large" color="#10b981" />
                <Text style={{ color: "#e2ece7", fontSize: 13, fontWeight: "700" }}>
                  Analyzing Google Calendar gaps & recovery state...
                </Text>
              </View>
            ) : aiPlan ? (
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
                <View style={styles.aiSummaryCard}>
                  <Text style={styles.aiFocusTitle}>{aiPlan.focusNote}</Text>
                  <Text style={styles.aiFocusSub}>{aiPlan.readinessSummary}</Text>
                </View>

                <View style={{ gap: 8, marginTop: 12 }}>
                  {aiPlan.suggestions.map((s) => (
                    <View key={s.taskId} style={styles.aiSuggestionItem}>
                      <View style={styles.aiTimeBadge}>
                        <Text style={styles.aiTimeText}>{formatTime12h(s.suggestedTime)}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.aiItemTitle}>
                          {s.title} ({s.durationMinutes}m)
                        </Text>
                        <Text style={styles.aiItemReason}>{s.reason}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </ScrollView>
            ) : null}

            {!isOrganizingAi && aiPlan && aiPlan.suggestions.length > 0 && (
              <PressableScale haptic="light" onPress={handleApplyAiPlan} style={styles.saveModalBtn}>
                <Check size={16} color="#06140e" strokeWidth={2.8} />
                <Text style={styles.saveModalBtnText}>Apply Schedule Blocks</Text>
              </PressableScale>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.bgSolid,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: Platform.OS === "ios" ? 56 : 42,
    paddingBottom: 12,
    paddingHorizontal: 16,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  menuBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  headerSub: {
    color: "#b8d0c6",
    fontSize: 12,
    fontWeight: "600",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  todayChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: "rgba(255, 255, 255, 0.10)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.18)",
  },
  todayChipText: {
    color: "#e2ece7",
    fontSize: 11,
    fontWeight: "700",
  },
  addTaskHeaderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#10b981",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  addTaskHeaderText: {
    color: "#06140e",
    fontSize: 12,
    fontWeight: "900",
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 14,
  },
  statusToast: {
    backgroundColor: "rgba(16, 185, 129, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.4)",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  statusToastWarn: {
    backgroundColor: "rgba(245, 158, 11, 0.16)",
    borderColor: "rgba(245, 158, 11, 0.4)",
  },
  statusToastText: {
    color: "#a7f3d0",
    fontSize: 12,
    fontWeight: "700",
  },
  gcalLockedCard: {
    backgroundColor: "rgba(245, 158, 11, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.28)",
    borderRadius: 20,
    padding: 14,
    gap: 12,
  },
  gcalLockedBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(245, 158, 11, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  gcalLockedTitle: {
    color: "#fde68a",
    fontSize: 14,
    fontWeight: "800",
  },
  gcalLockedSub: {
    color: "#cbd5e1",
    fontSize: 11,
    lineHeight: 16,
    marginTop: 2,
  },
  gcalUpgradeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#f59e0b",
    paddingVertical: 10,
    borderRadius: 14,
  },
  gcalUpgradeBtnText: {
    color: "#06140e",
    fontSize: 13,
    fontWeight: "900",
  },
  gcalConnectCard: {
    backgroundColor: "rgba(16, 185, 129, 0.10)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.28)",
    borderRadius: 20,
    padding: 14,
    gap: 12,
  },
  gcalLogoBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  gcalConnectTitle: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "800",
  },
  gcalConnectSub: {
    color: "#b8d0c6",
    fontSize: 11,
    lineHeight: 16,
    marginTop: 2,
  },
  gcalConnectBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.16)",
    paddingVertical: 10,
    borderRadius: 14,
  },
  gcalConnectBtnText: {
    color: "#f8fafc",
    fontSize: 13,
    fontWeight: "800",
  },
  gcalExpiredCard: {
    backgroundColor: "rgba(245, 158, 11, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.35)",
    borderRadius: 18,
    padding: 12,
  },
  gcalExpiredTitle: {
    color: "#fde68a",
    fontSize: 13,
    fontWeight: "800",
  },
  gcalExpiredSub: {
    color: "#e2ece7",
    fontSize: 11,
    marginTop: 2,
  },
  reconnectBtn: {
    backgroundColor: "#f59e0b",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  reconnectBtnText: {
    color: "#06140e",
    fontSize: 12,
    fontWeight: "900",
  },
  gcalConnectedBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: "rgba(14, 25, 20, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.25)",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  gcalConnectedLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  liveGreenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#10b981",
  },
  gcalConnectedEmail: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "800",
  },
  gcalConnectedMeta: {
    color: "#a7f3d0",
    fontSize: 10,
    fontWeight: "600",
  },
  gcalConnectedActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  syncNowBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(16, 185, 129, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.35)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  syncNowText: {
    color: "#10b981",
    fontSize: 11,
    fontWeight: "800",
  },
  disconnectIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  calendarCard: {
    backgroundColor: "rgba(14, 25, 20, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 22,
    padding: 14,
  },
  calHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  calMonthNav: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  calArrowBtn: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  calMonthLabel: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "800",
  },
  expandTogglePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.3)",
  },
  expandToggleText: {
    color: "#10b981",
    fontSize: 11,
    fontWeight: "800",
  },
  weekdayRow: {
    flexDirection: "row",
    marginBottom: 6,
  },
  weekdayLabel: {
    width: "14.285%",
    textAlign: "center",
    color: "#8ea69b",
    fontSize: 10,
    fontWeight: "700",
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dayCell: {
    width: "14.285%",
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  dayCellSelected: {
    backgroundColor: "#10b981",
  },
  dayCellToday: {
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.5)",
    backgroundColor: "rgba(16, 185, 129, 0.10)",
  },
  dayCellNumber: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  dayCellMuted: {
    color: "#475569",
  },
  dayCellNumberSelected: {
    color: "#06140e",
  },
  dayDotsRow: {
    flexDirection: "row",
    gap: 3,
    height: 6,
    marginTop: 3,
    alignItems: "center",
  },
  microDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  digestCard: {
    backgroundColor: THEME.colors.cardBg,
    borderWidth: 1,
    borderColor: THEME.colors.cardBorder,
    borderRadius: 24,
    padding: 16,
    ...THEME.shadows.card,
  },
  digestHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  digestOverline: {
    color: THEME.colors.cardTextTertiary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.9,
  },
  digestTitle: {
    color: THEME.colors.cardTextPrimary,
    fontSize: 16,
    fontWeight: "900",
    marginTop: 1,
  },
  digestOverallPill: {
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.28)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  digestOverallText: {
    color: "#34d399",
    fontSize: 12,
    fontWeight: "900",
  },
  digestGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  digestMetricTile: {
    width: "48.6%",
    backgroundColor: "rgba(6, 15, 12, 0.72)",
    borderRadius: 16,
    padding: 11,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  digestMetricHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  digestMetricLabel: {
    color: THEME.colors.cardTextSecondary,
    fontSize: 11,
    fontWeight: "700",
  },
  digestMetricValue: {
    color: THEME.colors.cardTextPrimary,
    fontSize: 18,
    fontWeight: "900",
    marginTop: 4,
  },
  miniProgressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    marginTop: 5,
    overflow: "hidden",
  },
  miniProgressFill: {
    height: "100%",
    backgroundColor: "#10b981",
    borderRadius: 2,
  },
  digestMetricFoot: {
    color: THEME.colors.cardTextTertiary,
    fontSize: 10,
    fontWeight: "600",
    marginTop: 4,
  },
  digestFooter: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.cardDivider,
  },
  autoSyncRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  autoSyncLabel: {
    color: THEME.colors.cardTextSecondary,
    fontSize: 11,
    fontWeight: "700",
  },
  pushDigestBtn: {
    flex: 1,
    minWidth: 180,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.32)",
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 14,
  },
  pushDigestBtnLocked: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.32)",
  },
  pushDigestBtnText: {
    color: "#34d399",
    fontSize: 11,
    fontWeight: "800",
    flexShrink: 1,
  },
  segmentControlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  segmentPillGroup: {
    flexDirection: "row",
    flex: 1,
    backgroundColor: "rgba(14, 25, 20, 0.72)",
    borderRadius: 16,
    padding: 4,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: "center",
  },
  segmentItemActive: {
    backgroundColor: "#10b981",
  },
  segmentText: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "800",
  },
  segmentTextActive: {
    color: "#050b08",
  },
  aiOrganizeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#34d399",
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 16,
  },
  aiOrganizeText: {
    color: "#06140e",
    fontSize: 12,
    fontWeight: "900",
  },
  allDayCard: {
    backgroundColor: "rgba(59, 130, 246, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(59, 130, 246, 0.30)",
    borderRadius: 16,
    padding: 12,
    gap: 5,
  },
  allDayDigestCard: {
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderColor: "rgba(16, 185, 129, 0.32)",
  },
  allDayHolidayCard: {
    backgroundColor: "rgba(245, 158, 11, 0.12)",
    borderColor: "rgba(245, 158, 11, 0.36)",
  },
  allDayHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  sourceBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  sourceBadgePrimary: {
    backgroundColor: "rgba(59, 130, 246, 0.22)",
  },
  sourceBadgeHealth: {
    backgroundColor: "rgba(16, 185, 129, 0.22)",
  },
  sourceBadgeHoliday: {
    backgroundColor: "rgba(245, 158, 11, 0.24)",
  },
  sourceBadgeText: {
    color: "#e2ece7",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.4,
  },
  allDayTitle: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  allDayDesc: {
    color: "#cbd5e1",
    fontSize: 11,
    lineHeight: 16,
  },
  gapCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(16, 185, 129, 0.35)",
    backgroundColor: "rgba(16, 185, 129, 0.06)",
  },
  gapText: {
    flex: 1,
    color: "#a7f3d0",
    fontSize: 11,
    fontWeight: "700",
  },
  gcalEventCard: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 12,
    backgroundColor: "rgba(14, 25, 20, 0.78)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 16,
    padding: 12,
  },
  gcalHolidayCard: {
    backgroundColor: "rgba(245, 158, 11, 0.09)",
    borderColor: "rgba(245, 158, 11, 0.32)",
  },
  timelineAccentBar: {
    width: 4,
    borderRadius: 2,
  },
  timelineMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 4,
  },
  timelineTimeText: {
    color: "#b8d0c6",
    fontSize: 11,
    fontWeight: "700",
  },
  timelineTitle: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "800",
  },
  timelineSubText: {
    color: "#94a3b8",
    fontSize: 11,
  },
  taskCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "rgba(9, 20, 16, 0.90)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
    borderRadius: 16,
    padding: 12,
  },
  taskCardDone: {
    opacity: 0.62,
  },
  checkboxBtn: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: "#10b981",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxBtnDone: {
    backgroundColor: "#10b981",
  },
  taskTitleDone: {
    textDecorationLine: "line-through",
    color: "#94a3b8",
  },
  catChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  catChipText: {
    fontSize: 10,
    fontWeight: "800",
  },
  gcalMiniPill: {
    backgroundColor: "rgba(59, 130, 246, 0.2)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  gcalMiniPillText: {
    color: "#93c5fd",
    fontSize: 9,
    fontWeight: "800",
  },
  priorityDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  deleteTaskBtn: {
    padding: 6,
  },
  sectionMiniHeading: {
    color: "#b8d0c6",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.9,
  },
  emptyAgendaCard: {
    backgroundColor: "rgba(14, 25, 20, 0.65)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyAgendaTitle: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800",
  },
  emptyAgendaSub: {
    color: "#b8d0c6",
    fontSize: 12,
    textAlign: "center",
    lineHeight: 18,
  },
  emptyAgendaBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#10b981",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    marginTop: 6,
  },
  emptyAgendaBtnText: {
    color: "#06140e",
    fontSize: 12,
    fontWeight: "900",
  },
  filterPillsRow: {
    flexDirection: "row",
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  filterPillActive: {
    backgroundColor: "#10b981",
    borderColor: "#10b981",
  },
  filterPillText: {
    color: "#e2ece7",
    fontSize: 11,
    fontWeight: "700",
  },
  filterPillTextActive: {
    color: "#06140e",
    fontWeight: "900",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(5, 11, 8, 0.78)",
    justifyContent: "center",
    padding: 18,
  },
  modalSheet: {
    backgroundColor: "#10201a",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.30)",
    padding: 18,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  modalTitle: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "900",
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  fieldLabel: {
    color: "#b8d0c6",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginBottom: 6,
    marginTop: 6,
  },
  textInput: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.15)",
    borderRadius: 14,
    color: "#ffffff",
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.08)",
  },
  switchTitle: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  switchSub: {
    color: "#94a3b8",
    fontSize: 11,
    marginTop: 1,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 10,
  },
  miniChoiceChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 11,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  miniChoiceChipActive: {
    backgroundColor: "#10b981",
    borderColor: "#10b981",
  },
  miniChoiceText: {
    color: "#e2ece7",
    fontSize: 11,
    fontWeight: "700",
  },
  miniChoiceTextActive: {
    color: "#06140e",
    fontWeight: "900",
  },
  saveModalBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#10b981",
    paddingVertical: 13,
    borderRadius: 16,
    marginTop: 14,
  },
  saveModalBtnText: {
    color: "#06140e",
    fontSize: 14,
    fontWeight: "900",
  },
  aiSummaryCard: {
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.35)",
    borderRadius: 16,
    padding: 12,
  },
  aiFocusTitle: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  aiFocusSub: {
    color: "#a7f3d0",
    fontSize: 11,
    marginTop: 4,
    lineHeight: 16,
  },
  aiSuggestionItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
  },
  aiTimeBadge: {
    backgroundColor: "rgba(16, 185, 129, 0.2)",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  aiTimeText: {
    color: "#34d399",
    fontSize: 11,
    fontWeight: "900",
  },
  aiItemTitle: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  aiItemReason: {
    color: "#b8d0c6",
    fontSize: 11,
    marginTop: 2,
  },
  composerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(4, 9, 7, 0.76)",
    justifyContent: "flex-end",
  },
  composerSheet: {
    backgroundColor: "#0e1d17",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: "rgba(16, 185, 129, 0.28)",
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: Platform.OS === "ios" ? 28 : 18,
    maxWidth: 560,
    width: "100%",
    alignSelf: "center",
  },
  sheetHandleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    alignSelf: "center",
    marginBottom: 12,
  },
  composerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  composerOverline: {
    color: "#34d399",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.9,
    marginBottom: 2,
  },
  composerInputCard: {
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 10,
  },
  composerTitleInput: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "700",
    paddingVertical: 4,
  },
  composerDivider: {
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    marginVertical: 6,
  },
  composerNotesInput: {
    color: "#e2ece7",
    fontSize: 13,
    minHeight: 40,
    textAlignVertical: "top",
    paddingVertical: 4,
  },
  composerDateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  dateStepBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  composerDateCenter: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(16, 185, 129, 0.10)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.25)",
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 38,
  },
  composerDateText: {
    flex: 1,
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "800",
  },
  composerTodayBadge: {
    backgroundColor: "#10b981",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  composerTodayBadgeText: {
    color: "#06140e",
    fontSize: 9,
    fontWeight: "900",
  },
  composerTodayJump: {
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  composerTodayJumpText: {
    color: "#a7f3d0",
    fontSize: 9,
    fontWeight: "800",
  },
  timingCard: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 16,
    padding: 10,
    marginBottom: 10,
  },
  timingModePillRow: {
    flexDirection: "row",
    gap: 6,
    backgroundColor: "rgba(0, 0, 0, 0.25)",
    borderRadius: 12,
    padding: 3,
  },
  timingModeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 7,
    borderRadius: 10,
  },
  timingModeBtnActive: {
    backgroundColor: "#10b981",
  },
  timingModeText: {
    color: "#cbd5e1",
    fontSize: 12,
    fontWeight: "700",
  },
  timingModeTextActive: {
    color: "#06140e",
    fontWeight: "900",
  },
  timeInputWrap: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.16)",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignItems: "center",
    minWidth: 88,
  },
  timeInputField: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "900",
    textAlign: "center",
    padding: 0,
  },
  timePreviewSub: {
    color: "#34d399",
    fontSize: 10,
    fontWeight: "800",
    marginTop: 1,
  },
  composerCategoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10,
  },
  composerCategoryTile: {
    width: "31.5%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
  },
  composerCategoryLabel: {
    color: "#cbd5e1",
    fontSize: 11,
    fontWeight: "700",
  },
  composerPriorityRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  composerPriorityCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
  },
  composerPriorityText: {
    color: "#cbd5e1",
    fontSize: 12,
    fontWeight: "700",
  },
  composerIntegrationCard: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 6,
  },
  composerLockSignInPill: {
    backgroundColor: "rgba(245, 158, 11, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.4)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  composerLockSignInText: {
    color: "#fde68a",
    fontSize: 11,
    fontWeight: "800",
  },
  composerFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 10,
  },
  composerCancelBtn: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  composerCancelBtnText: {
    color: "#e2ece7",
    fontSize: 13,
    fontWeight: "800",
  },
  composerPrimaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#10b981",
    paddingVertical: 13,
    borderRadius: 16,
  },
});
