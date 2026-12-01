import React, { memo, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  ScrollView,
  Image,
  Switch,
  Platform,
} from "react-native";
import {
  Smartphone,
  Timer,
  Sliders,
  X,
  CheckCircle2,
  RotateCw,
  AlertCircle,
  Zap,
  ChevronRight,
  ChevronLeft,
  Play,
  Pause,
  Wind,
  Check,
  Star,
  Moon,
  Sun,
  Shield,
  ShieldCheck,
  Briefcase,
  MessageCircle,
  Tv,
  Gamepad2,
  Unlock,
  TrendingUp,
  BellOff,
} from "lucide-react-native";
import {
  FOCUS_PRESETS,
  DISTRACTING_CATEGORIES,
  LiveFocusState,
  FocusSessionType,
  ScreenTimeTelemetry,
  digitalWellbeingService,
  isAndroidNativeApp,
} from "@/services/digitalWellbeingService";
import { FocusSessionRecord, ScreenTimeDaySummary } from "@/services/db";

const triggerHaptic = (style?: "success" | "selection" | "light") => {
  if (Platform.OS === "web") return;
  try {
    const Haptics = require("expo-haptics");
    if (style === "success") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (style === "selection") {
      Haptics.selectionAsync();
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {}
};

function formatDurationExact(totalSeconds: number, fallbackMinutes: number): string {
  const secs = totalSeconds > 0 ? totalSeconds : fallbackMinutes * 60;
  if (secs <= 0) return "0m";
  if (secs < 60) return `${secs}s`;
  const mins = Math.round(secs / 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function formatCompactMinutes(minutes: number): string {
  if (minutes <= 0) return "0m";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function formatTime12h(hhmm: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || "").trim());
  if (!match) return hhmm || "--:--";
  const h = Math.max(0, Math.min(23, Number(match[1])));
  const m = Math.max(0, Math.min(59, Number(match[2])));
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

function stepTimeHHMM(hhmm: string, deltaMinutes: number): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || "").trim());
  const baseMins = match
    ? Number(match[1]) * 60 + Number(match[2])
    : 22 * 60 + 30;
  const wrapped = ((baseMins + deltaMinutes) % 1440 + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

type AppCategoryKey = "productivity" | "social" | "entertainment" | "gaming" | "other";

const CATEGORY_CONFIG: Record<
  AppCategoryKey,
  { label: string; color: string; bg: string }
> = {
  productivity: { label: "Productivity", color: "#10b981", bg: "rgba(16, 185, 129, 0.16)" },
  social: { label: "Social", color: "#a855f7", bg: "rgba(168, 85, 247, 0.16)" },
  entertainment: { label: "Media", color: "#38bdf8", bg: "rgba(56, 189, 248, 0.16)" },
  gaming: { label: "Gaming", color: "#ef4444", bg: "rgba(239, 68, 68, 0.16)" },
  other: { label: "Utilities", color: "#94a3b8", bg: "rgba(148, 163, 184, 0.16)" },
};

function renderCatIcon(cat: AppCategoryKey, size = 14) {
  const color = CATEGORY_CONFIG[cat].color;
  switch (cat) {
    case "productivity":
      return <Briefcase size={size} color={color} />;
    case "social":
      return <MessageCircle size={size} color={color} />;
    case "entertainment":
      return <Tv size={size} color={color} />;
    case "gaming":
      return <Gamepad2 size={size} color={color} />;
    default:
      return <Zap size={size} color={color} />;
  }
}

export interface ScreenTimeModalProps {
  visible: boolean;
  onClose: () => void;
  wellbeingTab: "usage" | "focus" | "limits";
  setWellbeingTab: (tab: "usage" | "focus" | "limits") => void;
  screenTelemetry: ScreenTimeTelemetry;
  screenMinutesToday: number;
  screenLimitMinutes: number;
  setScreenLimitMinutes: (mins: number) => void;
  dynamicScreenScore: number;
  usagePermissionGranted: boolean | null;
  dndGranted?: boolean | null;
  isScreenRefreshing: boolean;
  history7Days?: ScreenTimeDaySummary[];
  refreshScreenTime: () => void;
  requestUsagePermission: () => void;
  requestDndPermission?: () => void;
  requestAccessibilityAndUsagePermission: () => void;
  openDndSettings: () => void;
  liveFocus: LiveFocusState;
  selectedFocusPreset: FocusSessionType;
  setSelectedFocusPreset: (preset: FocusSessionType) => void;
  selectedFocusMinutes: number;
  setSelectedFocusMinutes: (mins: number) => void;
  blockedCategories: string[];
  toggleCategoryBlock: (catId: string) => void;
  handleStartFocus: () => void;
  handlePauseFocus: () => void;
  handleResumeFocus: () => void;
  handleCancelFocus: () => void;
  handlePromptCompleteFocus: () => void;
  onOpenBreathing: () => void;
  todayFocusSessions: FocusSessionRecord[];
  windDownActive: boolean;
  setWindDownActive: (active: boolean) => void;
  bedtimeHour: string;
  setBedtimeHour?: (hhmm: string) => void;
  wakeHour: string;
  setWakeHour?: (hhmm: string) => void;
  dndAutoToggle: boolean;
  setDndAutoToggle: (val: boolean) => void;
  handleSaveWellbeing: () => void;
}

export const ScreenTimeModal = memo(function ScreenTimeModal({
  visible,
  onClose,
  wellbeingTab,
  setWellbeingTab,
  screenTelemetry,
  screenMinutesToday,
  screenLimitMinutes,
  setScreenLimitMinutes,
  dynamicScreenScore,
  usagePermissionGranted,
  dndGranted,
  isScreenRefreshing,
  history7Days = [],
  refreshScreenTime,
  requestUsagePermission,
  requestDndPermission,
  requestAccessibilityAndUsagePermission,
  openDndSettings,
  liveFocus,
  selectedFocusPreset,
  setSelectedFocusPreset,
  selectedFocusMinutes,
  setSelectedFocusMinutes,
  blockedCategories,
  toggleCategoryBlock,
  handleStartFocus,
  handlePauseFocus,
  handleResumeFocus,
  handleCancelFocus,
  handlePromptCompleteFocus,
  onOpenBreathing,
  todayFocusSessions,
  windDownActive,
  setWindDownActive,
  bedtimeHour,
  setBedtimeHour,
  wakeHour,
  setWakeHour,
  dndAutoToggle,
  setDndAutoToggle,
  handleSaveWellbeing,
}: ScreenTimeModalProps) {
  const isAndroidDevice = isAndroidNativeApp();
  const [showSetupGuide, setShowSetupGuide] = useState(false);

  const totalSecondsToday =
    screenTelemetry?.totalScreenSeconds > 0
      ? screenTelemetry.totalScreenSeconds
      : screenMinutesToday * 60;
  const effectiveMinutes =
    screenMinutesToday > 0
      ? screenMinutesToday
      : totalSecondsToday > 0
      ? Math.round(totalSecondsToday / 60)
      : 0;

  const balanceMeta = useMemo(() => {
    const minsForScore =
      screenMinutesToday > 0
        ? screenMinutesToday
        : totalSecondsToday > 0
        ? totalSecondsToday / 60
        : 0;
    if (minsForScore === 0) {
      return {
        label: usagePermissionGranted ? "Monitoring" : "Standby",
        color: "#10b981",
        bg: "rgba(16, 185, 129, 0.16)",
        border: "rgba(16, 185, 129, 0.35)",
      };
    }
    const telemetry = digitalWellbeingService.computeTelemetry(
      minsForScore,
      screenLimitMinutes
    );
    const toneColor = telemetry.statusBadgeColor;
    const bg =
      toneColor === "#10b981"
        ? "rgba(16, 185, 129, 0.16)"
        : toneColor === "#f59e0b"
        ? "rgba(245, 158, 11, 0.18)"
        : "rgba(239, 68, 68, 0.18)";
    const border =
      toneColor === "#10b981"
        ? "rgba(16, 185, 129, 0.36)"
        : toneColor === "#f59e0b"
        ? "rgba(245, 158, 11, 0.4)"
        : "rgba(239, 68, 68, 0.4)";
    return {
      label: telemetry.statusLabel,
      color: toneColor,
      bg,
      border,
    };
  }, [screenMinutesToday, totalSecondsToday, screenLimitMinutes, usagePermissionGranted]);

  const categoryEntries = useMemo(() => {
    const cats = screenTelemetry?.categories;
    const keys: AppCategoryKey[] = [
      "productivity",
      "social",
      "entertainment",
      "gaming",
      "other",
    ];
    return keys
      .map((key) => {
        const d = cats?.[key];
        const sec = d?.seconds ?? (d?.minutes || 0) * 60;
        const min = d?.minutes ?? 0;
        const pct = d?.percentage ?? 0;
        return {
          key,
          ...CATEGORY_CONFIG[key],
          seconds: sec,
          minutes: min,
          percentage: pct,
        };
      })
      .filter((c) => c.seconds > 0 || c.minutes > 0 || c.percentage > 0)
      .sort((a, b) => b.seconds - a.seconds);
  }, [screenTelemetry?.categories]);

  const budgetUsagePct = useMemo(() => {
    if (screenLimitMinutes <= 0) return 0;
    const exactMins = totalSecondsToday > 0 ? totalSecondsToday / 60 : effectiveMinutes;
    return Math.min(100, Math.round((exactMins / screenLimitMinutes) * 100));
  }, [totalSecondsToday, effectiveMinutes, screenLimitMinutes]);

  const unlockCadenceText = useMemo(() => {
    const unlocks = screenTelemetry?.unlockCount || 0;
    if (unlocks === 0) {
      return usagePermissionGranted ? "No unlocks yet" : "Awaiting access";
    }
    if (effectiveMinutes <= 0) return `${unlocks} wakeups`;
    const avgGap = Math.max(1, Math.round(effectiveMinutes / unlocks));
    return `~${avgGap}m / pickup`;
  }, [screenTelemetry?.unlockCount, effectiveMinutes, usagePermissionGranted]);

  const remainingBudgetText = useMemo(() => {
    const diff = screenLimitMinutes - effectiveMinutes;
    if (diff >= 0) return `${formatCompactMinutes(diff)} left`;
    return `${formatCompactMinutes(Math.abs(diff))} over`;
  }, [screenLimitMinutes, effectiveMinutes]);

  const focusMinutesToday = useMemo(() => {
    const totalSecs = (todayFocusSessions || []).reduce(
      (acc, s) => acc + (s.completedSeconds || s.targetMinutes * 60 || 0),
      0
    );
    return Math.round(totalSecs / 60);
  }, [todayFocusSessions]);

  // Build 7-day trend metrics cleanly, ensuring today matches live telemetry
  const chartDays = useMemo(() => {
    const base =
      history7Days.length > 0
        ? history7Days.map((d, idx) =>
            idx === history7Days.length - 1
              ? {
                  ...d,
                  screenMinutes: Math.max(d.screenMinutes, effectiveMinutes),
                  limitMinutes: screenLimitMinutes,
                }
              : d
          )
        : [
            {
              dateKey: "today",
              dayLabel: "Today",
              screenMinutes: effectiveMinutes,
              limitMinutes: screenLimitMinutes,
              unlockCount: screenTelemetry?.unlockCount || 0,
              hasData: effectiveMinutes > 0,
            },
          ];

    const maxVal = Math.max(
      screenLimitMinutes * 1.15,
      ...base.map((d) => d.screenMinutes),
      60
    );
    const activeDays = base.filter((d) => d.screenMinutes > 0);
    const avgMinutes =
      activeDays.length > 0
        ? Math.round(
            activeDays.reduce((s, d) => s + d.screenMinutes, 0) / activeDays.length
          )
        : 0;

    return {
      bars: base.map((d, idx) => ({
        ...d,
        isToday: idx === base.length - 1,
        heightPct: Math.max(d.screenMinutes > 0 ? 8 : 3, Math.round((d.screenMinutes / maxVal) * 100)),
        overLimit: d.screenMinutes > d.limitMinutes,
      })),
      limitLineBottomPct: Math.min(95, Math.max(8, Math.round((screenLimitMinutes / maxVal) * 100))),
      avgMinutes,
    };
  }, [history7Days, effectiveMinutes, screenLimitMinutes, screenTelemetry?.unlockCount]);

  const syncedClockText = useMemo(() => {
    if (!screenTelemetry?.syncedAt) return null;
    const dt = new Date(screenTelemetry.syncedAt);
    if (isNaN(dt.getTime())) return null;
    return dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }, [screenTelemetry?.syncedAt]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={{ flex: 1 }}
          onPress={onClose}
          accessibilityLabel="Close Digital Wellbeing sheet"
        />
        <View style={styles.sheet}>
          <View style={styles.handleBar} />

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.headerIconBadge}>
                <Smartphone size={18} color="#a855f7" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle}>Digital Wellbeing & Focus</Text>
                <View style={styles.headerMetaRow}>
                  <View
                    style={[
                      styles.liveDot,
                      {
                        backgroundColor: usagePermissionGranted
                          ? "#10b981"
                          : isAndroidDevice
                          ? "#f59e0b"
                          : "#38bdf8",
                      },
                    ]}
                  />
                  <Text style={styles.headerSub} numberOfLines={1}>
                    {usagePermissionGranted
                      ? `UsageStats Live${syncedClockText ? ` • ${syncedClockText}` : ""}`
                      : isAndroidDevice
                      ? "Usage Access permission required"
                      : "Android OS sensor telemetry"}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.headerActions}>
              {(usagePermissionGranted || isAndroidDevice) && (
                <Pressable
                  onPress={() => {
                    triggerHaptic("light");
                    refreshScreenTime();
                  }}
                  disabled={isScreenRefreshing}
                  accessibilityLabel="Refresh screen time"
                  style={styles.iconBtn}
                >
                  <RotateCw
                    size={15}
                    color={isScreenRefreshing ? "#64748b" : "#10b981"}
                  />
                </Pressable>
              )}
              <Pressable
                onPress={onClose}
                accessibilityLabel="Close modal"
                style={styles.iconBtn}
              >
                <X size={16} color="#94a3b8" />
              </Pressable>
            </View>
          </View>

          {/* Segmented Navigation Pill */}
          <View style={styles.segmentRail}>
            <Pressable
              style={[
                styles.segmentPill,
                wellbeingTab === "usage" && styles.segmentPillActive,
              ]}
              onPress={() => {
                triggerHaptic("selection");
                setWellbeingTab("usage");
              }}
            >
              <Smartphone
                size={13}
                color={wellbeingTab === "usage" ? "#06140e" : "#94a3b8"}
              />
              <Text
                style={[
                  styles.segmentText,
                  wellbeingTab === "usage" && styles.segmentTextActive,
                ]}
              >
                Overview
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.segmentPill,
                wellbeingTab === "focus" && styles.segmentPillActive,
              ]}
              onPress={() => {
                triggerHaptic("selection");
                setWellbeingTab("focus");
              }}
            >
              <Timer
                size={13}
                color={wellbeingTab === "focus" ? "#06140e" : "#94a3b8"}
              />
              <Text
                style={[
                  styles.segmentText,
                  wellbeingTab === "focus" && styles.segmentTextActive,
                ]}
              >
                Focus Shield
              </Text>
              {liveFocus.isActive && (
                <View
                  style={[
                    styles.liveTabDot,
                    { backgroundColor: liveFocus.isPaused ? "#f59e0b" : "#10b981" },
                  ]}
                />
              )}
            </Pressable>

            <Pressable
              style={[
                styles.segmentPill,
                wellbeingTab === "limits" && styles.segmentPillActive,
              ]}
              onPress={() => {
                triggerHaptic("selection");
                setWellbeingTab("limits");
              }}
            >
              <Sliders
                size={13}
                color={wellbeingTab === "limits" ? "#06140e" : "#94a3b8"}
              />
              <Text
                style={[
                  styles.segmentText,
                  wellbeingTab === "limits" && styles.segmentTextActive,
                ]}
              >
                Limits & Sleep
              </Text>
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 18, gap: 12 }}
          >
            {/* ================= TAB 1: OVERVIEW ================= */}
            {wellbeingTab === "usage" && (
              <>
                {/* Permission Banner ONLY if permission is not granted */}
                {!usagePermissionGranted && (
                  <View
                    style={[
                      styles.permissionBanner,
                      !isAndroidDevice && styles.permissionBannerInfo,
                    ]}
                  >
                    <View style={styles.permissionTopRow}>
                      <View style={styles.permissionIconCircle}>
                        {isAndroidDevice ? (
                          <AlertCircle size={17} color="#fbbf24" />
                        ) : (
                          <Smartphone size={17} color="#38bdf8" />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.permissionTitle}>
                          {isAndroidDevice
                            ? "Usage Access Permission Needed"
                            : "Android UsageStats Sensor"}
                        </Text>
                        <Text style={styles.permissionSub}>
                          {isAndroidDevice
                            ? "Allow Lumen in Android Usage Access settings to read real phone screen time, app breakdown, and unlocks."
                            : "Live foreground app telemetry runs on native Android devices via UsageStatsManager."}
                        </Text>
                      </View>
                    </View>

                    {isAndroidDevice && (
                      <>
                        <View style={styles.permissionActions}>
                          <Pressable
                            style={styles.permissionPrimaryBtn}
                            onPress={requestUsagePermission}
                          >
                            <ShieldCheck size={14} color="#06140e" />
                            <Text style={styles.permissionPrimaryText}>
                              Grant Usage Access
                            </Text>
                          </Pressable>
                          <Pressable
                            style={styles.permissionSecondaryBtn}
                            onPress={() => {
                              triggerHaptic("selection");
                              setShowSetupGuide((prev) => !prev);
                            }}
                          >
                            <Text style={styles.permissionSecondaryText}>
                              {showSetupGuide ? "Hide Guide" : "Setup Guide"}
                            </Text>
                          </Pressable>
                          <Pressable
                            style={styles.permissionSecondaryBtn}
                            onPress={refreshScreenTime}
                          >
                            <Text style={styles.permissionSecondaryText}>Verify Now</Text>
                          </Pressable>
                        </View>

                        {showSetupGuide && (
                          <View style={styles.setupGuideBox}>
                            <Text style={styles.setupGuideTitle}>
                              How to enable on Android 13 / 14 / 15:
                            </Text>
                            <Text style={styles.setupGuideStep}>
                              1. Tap <Text style={styles.setupGuideBold}>Grant Usage Access</Text> → select{" "}
                              <Text style={styles.setupGuideBold}>Lumen</Text> → turn on{" "}
                              <Text style={styles.setupGuideBold}>Permit usage access</Text>.
                            </Text>
                            <Text style={styles.setupGuideStep}>
                              2. If the toggle is greyed out ("Restricted setting"), tap{" "}
                              <Text style={styles.setupGuideBold}>Open App Info</Text> below → tap{" "}
                              <Text style={styles.setupGuideBold}>⋮ (top right)</Text> →{" "}
                              <Text style={styles.setupGuideBold}>Allow restricted settings</Text>, then retry Step 1.
                            </Text>
                            <View style={styles.permissionActions}>
                              <Pressable
                                style={styles.permissionSecondaryBtn}
                                onPress={() => digitalWellbeingService.openAppInfoSettings()}
                              >
                                <Text style={styles.permissionSecondaryText}>Open App Info</Text>
                              </Pressable>
                              <Pressable
                                style={styles.permissionSecondaryBtn}
                                onPress={openDndSettings}
                              >
                                <Text style={styles.permissionSecondaryText}>DND Policy</Text>
                              </Pressable>
                            </View>
                          </View>
                        )}
                      </>
                    )}
                  </View>
                )}

                {/* Hero Usage Card */}
                <View style={styles.heroCard}>
                  <View style={styles.heroHeaderRow}>
                    <Text style={styles.overline}>TODAY&apos;S SCREEN EXPOSURE</Text>
                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: balanceMeta.bg, borderColor: balanceMeta.border },
                      ]}
                    >
                      <Text style={[styles.statusBadgeText, { color: balanceMeta.color }]}>
                        {dynamicScreenScore > 0
                          ? `${dynamicScreenScore.toFixed(1)} • ${balanceMeta.label}`
                          : balanceMeta.label}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.heroMetricRow}>
                    <Text style={styles.heroDuration}>
                      {formatDurationExact(totalSecondsToday, effectiveMinutes)}
                    </Text>
                    <Text style={styles.heroBudgetFraction}>
                      / {formatCompactMinutes(screenLimitMinutes)} goal
                    </Text>
                  </View>

                  {/* Multi-Segment Category Stacked Usage Bar */}
                  <View style={styles.stackedTrack}>
                    {categoryEntries.length > 0 ? (
                      <View
                        style={[
                          styles.stackedFillGroup,
                          { width: `${Math.max(4, budgetUsagePct)}%` },
                        ]}
                      >
                        {categoryEntries.map((cat) => (
                          <View
                            key={cat.key}
                            style={{
                              flex: Math.max(1, cat.seconds || cat.minutes),
                              height: "100%",
                              backgroundColor: cat.color,
                            }}
                          />
                        ))}
                      </View>
                    ) : (
                      <View
                        style={{
                          width: `${budgetUsagePct}%`,
                          height: "100%",
                          backgroundColor: "#a855f7",
                          borderRadius: 4,
                        }}
                      />
                    )}
                  </View>

                  <View style={styles.heroFooterRow}>
                    <Text style={styles.heroFootText}>
                      {budgetUsagePct}% of daily mindful allowance used
                    </Text>
                    {usagePermissionGranted && (
                      <Text style={styles.heroFootAccent}>
                        Includes Lumen OS
                      </Text>
                    )}
                  </View>
                </View>

                {/* 3-Tile Telemetry Insight Strip */}
                <View style={styles.statStrip}>
                  <View style={styles.statTile}>
                    <View style={styles.statTileHead}>
                      <Unlock size={13} color="#a855f7" />
                      <Text style={styles.statTileLabel}>Unlocks</Text>
                    </View>
                    <Text style={styles.statTileValue}>
                      {screenTelemetry?.unlockCount ?? 0}
                    </Text>
                    <Text style={styles.statTileSub} numberOfLines={1}>
                      {unlockCadenceText}
                    </Text>
                  </View>

                  <View style={styles.statTile}>
                    <View style={styles.statTileHead}>
                      <Sliders size={13} color="#10b981" />
                      <Text style={styles.statTileLabel}>Budget</Text>
                    </View>
                    <Text style={styles.statTileValue}>
                      {formatCompactMinutes(screenLimitMinutes)}
                    </Text>
                    <Text
                      style={[
                        styles.statTileSub,
                        {
                          color:
                            effectiveMinutes > screenLimitMinutes ? "#f87171" : "#34d399",
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {remainingBudgetText}
                    </Text>
                  </View>

                  <View style={styles.statTile}>
                    <View style={styles.statTileHead}>
                      <Timer size={13} color="#38bdf8" />
                      <Text style={styles.statTileLabel}>Focus</Text>
                    </View>
                    <Text style={styles.statTileValue}>
                      {focusMinutesToday}m
                    </Text>
                    <Text style={styles.statTileSub} numberOfLines={1}>
                      {todayFocusSessions.length} session
                      {todayFocusSessions.length === 1 ? "" : "s"}
                    </Text>
                  </View>
                </View>

                {/* 7-Day Screen Time Trend Chart */}
                <View style={styles.sectionCard}>
                  <View style={styles.sectionHeaderRow}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <TrendingUp size={14} color="#10b981" />
                      <Text style={styles.sectionCardTitle}>7-Day Exposure Trend</Text>
                    </View>
                    <Text style={styles.sectionMetaPill}>
                      {chartDays.avgMinutes > 0
                        ? `Avg ${formatCompactMinutes(chartDays.avgMinutes)}/d`
                        : "7-Day History"}
                    </Text>
                  </View>

                  <View style={styles.chartCanvas}>
                    {/* Daily Budget Dashed Line */}
                    <View
                      style={[
                        styles.chartLimitLine,
                        { bottom: `${chartDays.limitLineBottomPct}%` },
                      ]}
                    />
                    <View style={styles.chartBarsRow}>
                      {chartDays.bars.map((bar) => (
                        <View key={bar.dateKey} style={styles.chartBarCol}>
                          <Text style={styles.chartBarTopLabel}>
                            {bar.screenMinutes > 0
                              ? bar.screenMinutes >= 60
                                ? `${(bar.screenMinutes / 60).toFixed(1)}h`
                                : `${bar.screenMinutes}m`
                              : "-"}
                          </Text>
                          <View style={styles.chartBarTrack}>
                            <View
                              style={[
                                styles.chartBarFill,
                                {
                                  height: `${bar.heightPct}%`,
                                  backgroundColor:
                                    bar.screenMinutes === 0
                                      ? "rgba(148, 163, 184, 0.25)"
                                      : bar.overLimit
                                      ? "#f43f5e"
                                      : bar.isToday
                                      ? "#a855f7"
                                      : "#10b981",
                                  borderWidth: bar.isToday ? 1 : 0,
                                  borderColor: "#ffffff",
                                },
                              ]}
                            />
                          </View>
                          <Text
                            style={[
                              styles.chartBarDay,
                              bar.isToday && styles.chartBarDayToday,
                            ]}
                          >
                            {bar.isToday ? "Today" : bar.dayLabel}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                </View>

                {/* Category Breakdown */}
                <View style={styles.sectionCard}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionCardTitle}>Category Breakdown</Text>
                    <Text style={styles.sectionMetaLabel}>
                      {categoryEntries.length > 0
                        ? `${categoryEntries.length} active`
                        : "Real-time buckets"}
                    </Text>
                  </View>

                  {categoryEntries.length === 0 ? (
                    <View style={styles.emptyBlock}>
                      <CheckCircle2
                        size={18}
                        color={usagePermissionGranted ? "#10b981" : "#64748b"}
                      />
                      <Text style={styles.emptyBlockText}>
                        {usagePermissionGranted
                          ? "Monitoring active. Foreground app usage for today will populate here automatically."
                          : "Grant Usage Access above to inspect Productivity, Social, Media & Gaming distribution."}
                      </Text>
                    </View>
                  ) : (
                    <View style={{ gap: 10 }}>
                      {categoryEntries.map((cat) => (
                        <View key={cat.key}>
                          <View style={styles.catHeaderRow}>
                            <View style={styles.catLabelLeft}>
                              <View style={[styles.catIconDot, { backgroundColor: cat.bg }]}>
                                {renderCatIcon(cat.key, 12)}
                              </View>
                              <Text style={styles.catLabelText}>{cat.label}</Text>
                            </View>
                            <Text style={[styles.catDurationText, { color: cat.color }]}>
                              {formatDurationExact(cat.seconds, cat.minutes)} ({cat.percentage}%)
                            </Text>
                          </View>
                          <View style={styles.slimTrack}>
                            <View
                              style={[
                                styles.slimFill,
                                {
                                  width: `${Math.max(4, cat.percentage)}%`,
                                  backgroundColor: cat.color,
                                },
                              ]}
                            />
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </View>

                {/* Top Apps Used Today */}
                {screenTelemetry?.apps && screenTelemetry.apps.length > 0 && (
                  <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                      <Text style={styles.sectionCardTitle}>Top Apps Today</Text>
                      <Text style={styles.sectionMetaLabel}>
                        {screenTelemetry.apps.length} tracked
                      </Text>
                    </View>

                    <View style={{ gap: 10 }}>
                      {screenTelemetry.apps.slice(0, 12).map((app, idx) => {
                        const catMeta = CATEGORY_CONFIG[app.category || "other"];
                        const appSecs = app.screenSeconds || app.screenMinutes * 60;
                        const sharePct =
                          totalSecondsToday > 0
                            ? Math.round((appSecs / totalSecondsToday) * 100)
                            : 0;
                        return (
                          <View
                            key={app.packageName || `${app.appName}-${idx}`}
                            style={styles.appRow}
                          >
                            {app.icon ? (
                              <Image source={{ uri: app.icon }} style={styles.appIconImg} />
                            ) : (
                              <View style={styles.appIconFallback}>
                                <Text style={styles.appIconInitial}>
                                  {app.appName.charAt(0).toUpperCase()}
                                </Text>
                              </View>
                            )}

                            <View style={{ flex: 1, marginLeft: 10 }}>
                              <View style={styles.appTopLine}>
                                <View style={styles.appTitleGroup}>
                                  <Text style={styles.appName} numberOfLines={1}>
                                    {app.appName}
                                  </Text>
                                  <View
                                    style={[
                                      styles.appCatPill,
                                      { backgroundColor: catMeta.bg },
                                    ]}
                                  >
                                    <Text
                                      style={[styles.appCatPillText, { color: catMeta.color }]}
                                    >
                                      {catMeta.label}
                                    </Text>
                                  </View>
                                </View>
                                <Text style={styles.appTimeText}>
                                  {formatDurationExact(appSecs, app.screenMinutes)}
                                </Text>
                              </View>

                              <View style={styles.appBarRow}>
                                <View style={[styles.slimTrack, { flex: 1, marginTop: 0 }]}>
                                  <View
                                    style={[
                                      styles.slimFill,
                                      {
                                        width: `${Math.min(100, Math.max(4, sharePct))}%`,
                                        backgroundColor: catMeta.color,
                                      },
                                    ]}
                                  />
                                </View>
                                <Text style={styles.appPctText}>{sharePct}%</Text>
                              </View>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                )}

                {/* Quick Jump to Focus Shield */}
                <Pressable
                  style={styles.focusBannerBtn}
                  onPress={() => {
                    triggerHaptic("selection");
                    setWellbeingTab("focus");
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <View style={styles.focusBannerIcon}>
                      <Zap size={16} color="#10b981" />
                    </View>
                    <View>
                      <Text style={styles.focusBannerTitle}>Enter Deep Focus Mode</Text>
                      <Text style={styles.focusBannerSub}>
                        Start a Pomodoro timer & mute distracting notifications
                      </Text>
                    </View>
                  </View>
                  <ChevronRight size={17} color="#34d399" />
                </Pressable>
              </>
            )}

            {/* ================= TAB 2: FOCUS SHIELD ================= */}
            {wellbeingTab === "focus" && (
              <>
                {liveFocus.isActive ? (
                  <View style={styles.focusHudCard}>
                    <View style={styles.sectionHeaderRow}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <View
                          style={[
                            styles.liveDot,
                            { backgroundColor: liveFocus.isPaused ? "#f59e0b" : "#10b981" },
                          ]}
                        />
                        <Text style={styles.focusTypeLabel}>
                          {liveFocus.sessionType.toUpperCase().replace("_", " ")}
                        </Text>
                      </View>
                      <Text style={styles.focusProgressBadge}>
                        {liveFocus.progressPercent}% COMPLETE
                      </Text>
                    </View>

                    <View style={styles.focusClockWrap}>
                      <Text style={styles.focusClockDigits}>
                        {Math.floor(liveFocus.remainingSeconds / 60)
                          .toString()
                          .padStart(2, "0")}
                        :{(liveFocus.remainingSeconds % 60).toString().padStart(2, "0")}
                      </Text>
                      <Text style={styles.focusClockSub}>
                        {liveFocus.isPaused
                          ? "Paused • Resume whenever ready"
                          : "Focus Shield Engaged"}
                      </Text>
                    </View>

                    <View style={[styles.slimTrack, { height: 7, marginBottom: 14 }]}>
                      <View
                        style={[
                          styles.slimFill,
                          {
                            height: 7,
                            width: `${liveFocus.progressPercent}%`,
                            backgroundColor: liveFocus.isPaused ? "#f59e0b" : "#10b981",
                          },
                        ]}
                      />
                    </View>

                    <View style={styles.quoteBox}>
                      <Text style={styles.quoteText}>
                        &ldquo;{liveFocus.currentQuote?.text || "Stay present in this moment."}&rdquo;
                      </Text>
                      <Text style={styles.quoteAuthor}>
                        — {liveFocus.currentQuote?.author || "Lumen OS"}
                      </Text>
                    </View>

                    <View style={{ gap: 10, marginTop: 14 }}>
                      <View style={{ flexDirection: "row", gap: 10 }}>
                        {liveFocus.isPaused ? (
                          <Pressable
                            style={[styles.focusCtrlBtn, { backgroundColor: "#10b981", flex: 1 }]}
                            onPress={handleResumeFocus}
                          >
                            <Play size={16} color="#06140e" />
                            <Text style={styles.focusCtrlDarkText}>Resume</Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            style={[styles.focusCtrlBtn, { backgroundColor: "#f59e0b", flex: 1 }]}
                            onPress={handlePauseFocus}
                          >
                            <Pause size={16} color="#06140e" />
                            <Text style={styles.focusCtrlDarkText}>Pause</Text>
                          </Pressable>
                        )}
                        <Pressable
                          style={[styles.focusSecondaryBtn, { flex: 1 }]}
                          onPress={onOpenBreathing}
                        >
                          <Wind size={15} color="#38bdf8" />
                          <Text style={styles.focusSecondaryBtnText}>Breathe (60s)</Text>
                        </Pressable>
                      </View>

                      <View style={{ flexDirection: "row", gap: 10 }}>
                        <Pressable
                          style={[styles.focusFinishBtn, { flex: 1 }]}
                          onPress={handlePromptCompleteFocus}
                        >
                          <Check size={15} color="#34d399" />
                          <Text style={styles.focusFinishBtnText}>Finish & Reflect</Text>
                        </Pressable>
                        <Pressable
                          style={[styles.focusEndBtn, { flex: 1 }]}
                          onPress={handleCancelFocus}
                        >
                          <X size={15} color="#f87171" />
                          <Text style={styles.focusEndBtnText}>End Early</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                ) : (
                  <View style={{ gap: 12 }}>
                    <View style={styles.sectionCard}>
                      <Text style={styles.overline}>FOCUS INTERVAL PRESETS</Text>
                      <View style={styles.presetGrid}>
                        {FOCUS_PRESETS.map((p) => {
                          const isSelected = selectedFocusPreset === p.type;
                          return (
                            <Pressable
                              key={p.type}
                              style={[
                                styles.presetTile,
                                isSelected && {
                                  borderColor: p.accentColor,
                                  backgroundColor: "rgba(16, 185, 129, 0.10)",
                                },
                              ]}
                              onPress={() => {
                                triggerHaptic("selection");
                                setSelectedFocusPreset(p.type);
                                setSelectedFocusMinutes(p.minutes);
                              }}
                            >
                              <View style={styles.presetHead}>
                                <Text
                                  style={[
                                    styles.presetTitle,
                                    isSelected && { color: p.accentColor },
                                  ]}
                                >
                                  {p.title}
                                </Text>
                                <View
                                  style={[
                                    styles.presetMinBadge,
                                    { backgroundColor: `${p.accentColor}26` },
                                  ]}
                                >
                                  <Text style={[styles.presetMinText, { color: p.accentColor }]}>
                                    {p.minutes}m
                                  </Text>
                                </View>
                              </View>
                              <Text style={styles.presetDesc}>{p.description}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    <View style={styles.sectionCard}>
                      <View style={styles.sectionHeaderRow}>
                        <Text style={styles.overline}>DISTRACTION SHIELD CATEGORIES</Text>
                        <Shield size={13} color="#a855f7" />
                      </View>
                      <View style={{ gap: 8 }}>
                        {DISTRACTING_CATEGORIES.map((cat) => {
                          const isBlocked = blockedCategories.includes(cat.id);
                          return (
                            <Pressable
                              key={cat.id}
                              style={[
                                styles.blockRow,
                                isBlocked && styles.blockRowActive,
                              ]}
                              onPress={() => toggleCategoryBlock(cat.id)}
                            >
                              <View style={{ flex: 1 }}>
                                <Text
                                  style={[
                                    styles.blockName,
                                    isBlocked && { color: "#a7f3d0" },
                                  ]}
                                >
                                  {cat.name}
                                </Text>
                                <Text style={styles.blockDesc}>{cat.description}</Text>
                              </View>
                              <View
                                style={[
                                  styles.checkBox,
                                  isBlocked && styles.checkBoxActive,
                                ]}
                              >
                                {isBlocked && <Check size={12} color="#06140e" strokeWidth={3} />}
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    <Pressable style={styles.primaryCtaBtn} onPress={handleStartFocus}>
                      <Zap size={16} color="#06140e" strokeWidth={2.5} />
                      <Text style={styles.primaryCtaText}>
                        Start {selectedFocusMinutes}m Focus Session
                      </Text>
                    </Pressable>
                  </View>
                )}

                {todayFocusSessions && todayFocusSessions.length > 0 && (
                  <View style={styles.sectionCard}>
                    <Text style={styles.overline}>TODAY&apos;S COMPLETED SESSIONS</Text>
                    <View style={{ gap: 8 }}>
                      {todayFocusSessions.map((s, idx) => (
                        <View key={s.id || idx} style={styles.historyRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.historyTitle}>
                              {s.sessionType.toUpperCase().replace("_", " ")} • {s.targetMinutes}m
                            </Text>
                            <Text style={styles.historySub} numberOfLines={1}>
                              {s.reflectionNote || "Completed session"}
                            </Text>
                          </View>
                          <View style={{ flexDirection: "row", gap: 2 }}>
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                size={12}
                                color={
                                  (s.reflectionScore || 5) >= star ? "#f59e0b" : "#334155"
                                }
                                fill={
                                  (s.reflectionScore || 5) >= star
                                    ? "#f59e0b"
                                    : "transparent"
                                }
                              />
                            ))}
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>
                )}
              </>
            )}

            {/* ================= TAB 3: LIMITS & SLEEP ================= */}
            {wellbeingTab === "limits" && (
              <>
                <View style={styles.sectionCard}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.overline}>DAILY SCREEN TIME BUDGET</Text>
                    <Text style={styles.budgetPreviewChip}>
                      {formatCompactMinutes(screenLimitMinutes)}
                    </Text>
                  </View>

                  <View style={styles.limitStepperBar}>
                    <Pressable
                      onPress={() => {
                        triggerHaptic("selection");
                        setScreenLimitMinutes(Math.max(60, screenLimitMinutes - 15));
                      }}
                      style={styles.stepperBtn}
                    >
                      <ChevronLeft size={16} color="#e2ece7" />
                    </Pressable>
                    <View style={{ alignItems: "center" }}>
                      <Text style={styles.limitStepperValue}>
                        {formatCompactMinutes(screenLimitMinutes)}
                      </Text>
                      <Text style={styles.limitStepperSub}>Adjust in 15m increments</Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        triggerHaptic("selection");
                        setScreenLimitMinutes(Math.min(720, screenLimitMinutes + 15));
                      }}
                      style={styles.stepperBtn}
                    >
                      <ChevronRight size={16} color="#e2ece7" />
                    </Pressable>
                  </View>

                  <View style={styles.presetLimitsRow}>
                    {[120, 180, 240, 300, 360].map((mins) => {
                      const active = screenLimitMinutes === mins;
                      return (
                        <Pressable
                          key={mins}
                          style={[
                            styles.limitPresetPill,
                            active && styles.limitPresetPillActive,
                          ]}
                          onPress={() => {
                            triggerHaptic("selection");
                            setScreenLimitMinutes(mins);
                          }}
                        >
                          <Text
                            style={[
                              styles.limitPresetText,
                              active && styles.limitPresetTextActive,
                            ]}
                          >
                            {mins / 60}h
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* Wind Down & Editable Bedtime / Wake Pickers */}
                <View style={styles.sectionCard}>
                  <Text style={styles.overline}>CIRCADIAN WIND-DOWN SCHEDULE</Text>

                  <View style={styles.switchRow}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Moon size={14} color="#38bdf8" />
                        <Text style={styles.switchTitle}>Bedtime Wind Down</Text>
                      </View>
                      <Text style={styles.switchSub}>
                        Dim alerts 30m before sleep to protect deep & REM stages
                      </Text>
                    </View>
                    <Switch
                      value={windDownActive}
                      onValueChange={(val) => {
                        triggerHaptic("selection");
                        setWindDownActive(val);
                      }}
                      trackColor={{ false: "#334155", true: "#38bdf8" }}
                      thumbColor="#ffffff"
                    />
                  </View>

                  {/* Editable Time Steppers */}
                  <View style={styles.timePickersGrid}>
                    <View style={styles.timePickerCard}>
                      <View style={styles.timePickerLabelRow}>
                        <Moon size={14} color="#38bdf8" />
                        <Text style={styles.timePickerLabel}>Bedtime</Text>
                      </View>
                      <Text style={styles.timePickerValue}>
                        {formatTime12h(bedtimeHour)}
                      </Text>
                      <View style={styles.timePickerBtns}>
                        <Pressable
                          style={styles.miniStepBtn}
                          onPress={() => {
                            triggerHaptic("selection");
                            setBedtimeHour?.(stepTimeHHMM(bedtimeHour, -15));
                          }}
                        >
                          <Text style={styles.miniStepBtnText}>-15m</Text>
                        </Pressable>
                        <Pressable
                          style={styles.miniStepBtn}
                          onPress={() => {
                            triggerHaptic("selection");
                            setBedtimeHour?.(stepTimeHHMM(bedtimeHour, 15));
                          }}
                        >
                          <Text style={styles.miniStepBtnText}>+15m</Text>
                        </Pressable>
                      </View>
                    </View>

                    <View style={styles.timePickerCard}>
                      <View style={styles.timePickerLabelRow}>
                        <Sun size={14} color="#10b981" />
                        <Text style={styles.timePickerLabel}>Wake Up</Text>
                      </View>
                      <Text style={styles.timePickerValue}>
                        {formatTime12h(wakeHour)}
                      </Text>
                      <View style={styles.timePickerBtns}>
                        <Pressable
                          style={styles.miniStepBtn}
                          onPress={() => {
                            triggerHaptic("selection");
                            setWakeHour?.(stepTimeHHMM(wakeHour, -15));
                          }}
                        >
                          <Text style={styles.miniStepBtnText}>-15m</Text>
                        </Pressable>
                        <Pressable
                          style={styles.miniStepBtn}
                          onPress={() => {
                            triggerHaptic("selection");
                            setWakeHour?.(stepTimeHHMM(wakeHour, 15));
                          }}
                        >
                          <Text style={styles.miniStepBtnText}>+15m</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>

                  <View style={[styles.switchRow, { borderTopWidth: 1, marginTop: 10 }]}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <BellOff size={14} color="#a855f7" />
                        <Text style={styles.switchTitle}>Auto DND During Sleep</Text>
                      </View>
                      <Text style={styles.switchSub}>
                        {dndGranted
                          ? "System DND access granted • Silences non-starred alerts"
                          : "Enable Do Not Disturb Policy access for automatic sleep silence"}
                      </Text>
                    </View>
                    <Switch
                      value={dndAutoToggle}
                      onValueChange={(val) => {
                        triggerHaptic("selection");
                        setDndAutoToggle(val);
                      }}
                      trackColor={{ false: "#334155", true: "#a855f7" }}
                      thumbColor="#ffffff"
                    />
                  </View>

                  {isAndroidDevice && !dndGranted && (
                    <Pressable
                      onPress={() =>
                        requestDndPermission ? requestDndPermission() : openDndSettings()
                      }
                      style={styles.dndPermissionPill}
                    >
                      <ShieldCheck size={13} color="#fde68a" />
                      <Text style={styles.dndPermissionText}>
                        Tap to Grant System Do Not Disturb Access
                      </Text>
                    </Pressable>
                  )}
                </View>

                <Pressable style={styles.primaryCtaBtn} onPress={handleSaveWellbeing}>
                  <Check size={16} color="#06140e" strokeWidth={2.8} />
                  <Text style={styles.primaryCtaText}>Save Wellbeing Calibration</Text>
                </Pressable>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(3, 8, 6, 0.78)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#0c1813",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: "rgba(16, 185, 129, 0.28)",
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: Platform.OS === "ios" ? 32 : 18,
    maxHeight: "91%",
    maxWidth: 560,
    width: "100%",
    alignSelf: "center",
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    alignSelf: "center",
    marginBottom: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 14,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headerIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(168, 85, 247, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(168, 85, 247, 0.32)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: -0.2,
  },
  headerMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  headerSub: {
    color: "#94a3b8",
    fontSize: 11,
    fontWeight: "600",
    flex: 1,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  segmentRail: {
    flexDirection: "row",
    gap: 6,
    backgroundColor: "rgba(0, 0, 0, 0.34)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
  },
  segmentPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    borderRadius: 10,
  },
  segmentPillActive: {
    backgroundColor: "#10b981",
  },
  segmentText: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "700",
  },
  segmentTextActive: {
    color: "#06140e",
    fontWeight: "900",
  },
  liveTabDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  permissionBanner: {
    backgroundColor: "rgba(245, 158, 11, 0.10)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.34)",
    borderRadius: 18,
    padding: 13,
    gap: 10,
  },
  permissionBannerInfo: {
    backgroundColor: "rgba(56, 189, 248, 0.10)",
    borderColor: "rgba(56, 189, 248, 0.30)",
  },
  permissionTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  permissionIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  permissionTitle: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  permissionSub: {
    color: "#cbd5e1",
    fontSize: 11,
    lineHeight: 16,
    marginTop: 2,
  },
  permissionActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  permissionPrimaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#f59e0b",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  permissionPrimaryText: {
    color: "#06140e",
    fontSize: 12,
    fontWeight: "900",
  },
  permissionSecondaryBtn: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  permissionSecondaryText: {
    color: "#e2ece7",
    fontSize: 11,
    fontWeight: "700",
  },
  setupGuideBox: {
    backgroundColor: "rgba(6, 16, 12, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.25)",
    borderRadius: 12,
    padding: 11,
    gap: 6,
  },
  setupGuideTitle: {
    color: "#fde68a",
    fontSize: 11.5,
    fontWeight: "800",
  },
  setupGuideStep: {
    color: "#cbd5e1",
    fontSize: 11,
    lineHeight: 16,
  },
  setupGuideBold: {
    color: "#ffffff",
    fontWeight: "800",
  },
  heroCard: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(168, 85, 247, 0.28)",
    borderRadius: 20,
    padding: 15,
    gap: 10,
  },
  heroHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  overline: {
    color: "#94a3b8",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.9,
  },
  statusBadge: {
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: "800",
  },
  heroMetricRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
  },
  heroDuration: {
    color: "#ffffff",
    fontSize: 32,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  heroBudgetFraction: {
    color: "#94a3b8",
    fontSize: 13,
    fontWeight: "700",
  },
  stackedTrack: {
    height: 8,
    backgroundColor: "rgba(255, 255, 255, 0.09)",
    borderRadius: 4,
    overflow: "hidden",
  },
  stackedFillGroup: {
    height: "100%",
    flexDirection: "row",
    borderRadius: 4,
    overflow: "hidden",
  },
  heroFooterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  heroFootText: {
    color: "#cbd5e1",
    fontSize: 11,
    fontWeight: "600",
  },
  heroFootAccent: {
    color: "#34d399",
    fontSize: 10,
    fontWeight: "800",
  },
  statStrip: {
    flexDirection: "row",
    gap: 8,
  },
  statTile: {
    flex: 1,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
    borderRadius: 16,
    padding: 11,
    gap: 3,
  },
  statTileHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  statTileLabel: {
    color: "#94a3b8",
    fontSize: 10,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  statTileValue: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  statTileSub: {
    color: "#94a3b8",
    fontSize: 10,
    fontWeight: "700",
  },
  sectionCard: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionCardTitle: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  sectionMetaPill: {
    color: "#34d399",
    fontSize: 10.5,
    fontWeight: "800",
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  sectionMetaLabel: {
    color: "#94a3b8",
    fontSize: 11,
    fontWeight: "700",
  },
  chartCanvas: {
    position: "relative",
    paddingTop: 6,
  },
  chartLimitLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(245, 158, 11, 0.45)",
    marginBottom: 20,
  },
  chartBarsRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 6,
    height: 112,
  },
  chartBarCol: {
    flex: 1,
    alignItems: "center",
    height: "100%",
    justifyContent: "flex-end",
  },
  chartBarTopLabel: {
    color: "#94a3b8",
    fontSize: 9,
    fontWeight: "700",
    marginBottom: 4,
  },
  chartBarTrack: {
    width: "70%",
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderRadius: 6,
    overflow: "hidden",
  },
  chartBarFill: {
    width: "100%",
    borderRadius: 6,
  },
  chartBarDay: {
    color: "#94a3b8",
    fontSize: 10,
    fontWeight: "700",
    marginTop: 5,
  },
  chartBarDayToday: {
    color: "#e2ece7",
    fontWeight: "900",
  },
  emptyBlock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderRadius: 12,
    padding: 12,
  },
  emptyBlockText: {
    flex: 1,
    color: "#94a3b8",
    fontSize: 11.5,
    lineHeight: 16,
  },
  catHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 5,
  },
  catLabelLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  catIconDot: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  catLabelText: {
    color: "#e2ece7",
    fontSize: 12,
    fontWeight: "700",
  },
  catDurationText: {
    fontSize: 12,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  slimTrack: {
    height: 4.5,
    borderRadius: 2.5,
    backgroundColor: "rgba(255, 255, 255, 0.09)",
    overflow: "hidden",
  },
  slimFill: {
    height: "100%",
    borderRadius: 2.5,
  },
  appRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 14,
    padding: 10,
  },
  appIconImg: {
    width: 34,
    height: 34,
    borderRadius: 9,
  },
  appIconFallback: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: "rgba(168, 85, 247, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(168, 85, 247, 0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  appIconInitial: {
    color: "#e9d5ff",
    fontSize: 14,
    fontWeight: "900",
  },
  appTopLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 6,
  },
  appTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  appName: {
    color: "#ffffff",
    fontSize: 12.5,
    fontWeight: "800",
    flexShrink: 1,
  },
  appCatPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  appCatPillText: {
    fontSize: 9,
    fontWeight: "800",
  },
  appTimeText: {
    color: "#e2ece7",
    fontSize: 11.5,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  appBarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  appPctText: {
    color: "#94a3b8",
    fontSize: 10,
    fontWeight: "700",
    minWidth: 28,
    textAlign: "right",
  },
  focusBannerBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(16, 185, 129, 0.10)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.28)",
    borderRadius: 16,
    padding: 13,
  },
  focusBannerIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: "rgba(16, 185, 129, 0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  focusBannerTitle: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  focusBannerSub: {
    color: "#a7f3d0",
    fontSize: 11,
    marginTop: 1,
  },
  focusHudCard: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.30)",
    borderRadius: 20,
    padding: 16,
  },
  focusTypeLabel: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
  },
  focusProgressBadge: {
    color: "#34d399",
    fontSize: 10.5,
    fontWeight: "800",
  },
  focusClockWrap: {
    alignItems: "center",
    paddingVertical: 18,
  },
  focusClockDigits: {
    color: "#ffffff",
    fontSize: 52,
    fontWeight: "900",
    letterSpacing: 2,
    fontVariant: ["tabular-nums"],
  },
  focusClockSub: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 4,
  },
  quoteBox: {
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderLeftWidth: 3,
    borderLeftColor: "#10b981",
    borderRadius: 12,
    padding: 12,
  },
  quoteText: {
    color: "#e2ece7",
    fontSize: 12,
    fontStyle: "italic",
    lineHeight: 17,
  },
  quoteAuthor: {
    color: "#94a3b8",
    fontSize: 10.5,
    fontWeight: "700",
    marginTop: 4,
    textAlign: "right",
  },
  focusCtrlBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 12,
    borderRadius: 12,
  },
  focusCtrlDarkText: {
    color: "#06140e",
    fontSize: 13,
    fontWeight: "900",
  },
  focusSecondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "rgba(56, 189, 248, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.30)",
  },
  focusSecondaryBtnText: {
    color: "#38bdf8",
    fontSize: 13,
    fontWeight: "800",
  },
  focusFinishBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.32)",
  },
  focusFinishBtnText: {
    color: "#34d399",
    fontSize: 12,
    fontWeight: "800",
  },
  focusEndBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "rgba(239, 68, 68, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.32)",
  },
  focusEndBtnText: {
    color: "#f87171",
    fontSize: 12,
    fontWeight: "800",
  },
  presetGrid: {
    gap: 8,
  },
  presetTile: {
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
    borderRadius: 14,
    padding: 12,
  },
  presetHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  presetTitle: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  presetMinBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  presetMinText: {
    fontSize: 11,
    fontWeight: "900",
  },
  presetDesc: {
    color: "#94a3b8",
    fontSize: 11,
    marginTop: 4,
  },
  blockRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  blockRowActive: {
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderColor: "rgba(16, 185, 129, 0.32)",
  },
  blockName: {
    color: "#e2ece7",
    fontSize: 12.5,
    fontWeight: "800",
  },
  blockDesc: {
    color: "#94a3b8",
    fontSize: 10.5,
    marginTop: 2,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: "rgba(255, 255, 255, 0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  checkBoxActive: {
    backgroundColor: "#10b981",
    borderColor: "#10b981",
  },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.08)",
  },
  historyTitle: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "800",
  },
  historySub: {
    color: "#94a3b8",
    fontSize: 10.5,
    marginTop: 2,
  },
  budgetPreviewChip: {
    color: "#34d399",
    fontSize: 12,
    fontWeight: "900",
  },
  limitStepperBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
    borderRadius: 14,
    padding: 8,
  },
  stepperBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  limitStepperValue: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  limitStepperSub: {
    color: "#94a3b8",
    fontSize: 10,
    fontWeight: "600",
  },
  presetLimitsRow: {
    flexDirection: "row",
    gap: 8,
  },
  limitPresetPill: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 11,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
  },
  limitPresetPillActive: {
    backgroundColor: "#10b981",
    borderColor: "#10b981",
  },
  limitPresetText: {
    color: "#cbd5e1",
    fontSize: 12,
    fontWeight: "800",
  },
  limitPresetTextActive: {
    color: "#06140e",
    fontWeight: "900",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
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
    marginTop: 2,
    lineHeight: 15,
  },
  timePickersGrid: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  timePickerCard: {
    flex: 1,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
    borderRadius: 14,
    padding: 11,
    alignItems: "center",
    gap: 6,
  },
  timePickerLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  timePickerLabel: {
    color: "#94a3b8",
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  timePickerValue: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  timePickerBtns: {
    flexDirection: "row",
    gap: 6,
  },
  miniStepBtn: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  miniStepBtnText: {
    color: "#e2ece7",
    fontSize: 11,
    fontWeight: "800",
  },
  dndPermissionPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "rgba(245, 158, 11, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.34)",
    borderRadius: 10,
    paddingVertical: 8,
    marginTop: 4,
  },
  dndPermissionText: {
    color: "#fde68a",
    fontSize: 11.5,
    fontWeight: "800",
  },
  primaryCtaBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#10b981",
    paddingVertical: 14,
    borderRadius: 16,
  },
  primaryCtaText: {
    color: "#06140e",
    fontSize: 14,
    fontWeight: "900",
  },
});
