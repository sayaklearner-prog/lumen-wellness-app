import React from "react";
import { View, Text, StyleSheet } from "react-native";
import Svg, { Defs, RadialGradient, Stop, Rect } from "react-native-svg";
import {
  CalendarDays,
  Sparkles,
  Utensils,
  Moon,
  ArrowUpRight,
} from "lucide-react-native";
import { HealthContextModel } from "@/services/coachMemory";
import { PressableScale } from "@/components/motion/PressableScale";
import THEME from "@/constants/theme";

export interface CoachPromptPreset {
  id: string;
  label: string;
  sublabel: string;
  action: string;
  accent: string;
  bgTint: string;
  borderTint: string;
}

export const COACH_PROMPT_PRESETS: CoachPromptPreset[] = [
  {
    id: "schedule",
    label: "Schedule & Plans",
    sublabel: "Next events & free blocks",
    action:
      "Look at my Google Calendar and Health Planner—what do I have scheduled right now and coming up next, and how should I plan my day?",
    accent: "#10b981",
    bgTint: "rgba(16, 185, 129, 0.14)",
    borderTint: "rgba(16, 185, 129, 0.28)",
  },
  {
    id: "summary",
    label: "Bio Summary",
    sublabel: "Full daily readiness review",
    action: "Give me an AI summary of my progress today.",
    accent: "#38bdf8",
    bgTint: "rgba(56, 189, 248, 0.14)",
    borderTint: "rgba(56, 189, 248, 0.28)",
  },
  {
    id: "nutrition",
    label: "Nutrition & Macros",
    sublabel: "Calories & protein pacing",
    action: "How is my calorie, protein, and nutrition status today?",
    accent: "#f97316",
    bgTint: "rgba(249, 115, 22, 0.14)",
    borderTint: "rgba(249, 115, 22, 0.28)",
  },
  {
    id: "sleep",
    label: "Sleep & Focus",
    sublabel: "Recovery & screen load",
    action: "How was my sleep recovery, bedtime rhythm, and screen time balance today?",
    accent: "#a855f7",
    bgTint: "rgba(168, 85, 247, 0.14)",
    borderTint: "rgba(168, 85, 247, 0.28)",
  },
];

function renderPresetIcon(id: string, color: string) {
  switch (id) {
    case "schedule":
      return <CalendarDays size={15} color={color} />;
    case "nutrition":
      return <Utensils size={15} color={color} />;
    case "sleep":
      return <Moon size={15} color={color} />;
    default:
      return <Sparkles size={15} color={color} />;
  }
}

interface CoachBriefHeroProps {
  healthContext: HealthContextModel | null;
  onSelectPrompt: (promptAction: string) => void;
  onInspectTelemetry: () => void;
}

export function CoachBriefHero({
  healthContext,
  onSelectPrompt,
  onInspectTelemetry,
}: CoachBriefHeroProps) {
  const cal = healthContext?.nutrition.totalCalories ?? 0;
  const calTarget = healthContext?.nutrition.calorieTarget ?? 2100;
  const steps = healthContext?.activity.steps ?? 0;
  const sleep = healthContext?.sleep.durationHours ?? 0;
  const upcomingCount = healthContext
    ? healthContext.planner.happeningNow.length +
      healthContext.planner.laterToday.length +
      healthContext.planner.anytimeToday.length
    : 0;

  return (
    <View style={styles.heroCard}>
      {/* Subtle Obsidian ambient radial glow */}
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFillObject} pointerEvents="none">
        <Defs>
          <RadialGradient id="coachHeroGlow" cx="12%" cy="10%" r="80%">
            <Stop offset="0%" stopColor="#10b981" stopOpacity="0.16" />
            <Stop offset="55%" stopColor="#38bdf8" stopOpacity="0.06" />
            <Stop offset="100%" stopColor="#091410" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" rx="24" fill="url(#coachHeroGlow)" />
      </Svg>

      {/* Top 1px specular glass rim */}
      <View style={styles.specularRim} pointerEvents="none" />

      {/* Hero Header */}
      <View style={styles.heroTopRow}>
        <View style={styles.kickerLockup}>
          <View style={styles.liveDot} />
          <Text style={styles.kickerText}>BIO-INTELLIGENCE BRIEF</Text>
        </View>

        <PressableScale
          scaleTo={0.95}
          haptic="light"
          onPress={onInspectTelemetry}
          style={styles.streamsBadge}
        >
          <Text style={styles.streamsBadgeText}>
            {healthContext?.planner.googleConnected ? "GCal Synced" : "Live Context"}
          </Text>
          <ArrowUpRight size={11} color="#34d399" />
        </PressableScale>
      </View>

      <Text style={styles.heroHeadline}>
        Ready to optimize your{" "}
        <Text style={styles.heroHeadlineAccent}>bio-rhythm</Text> today
      </Text>

      {/* Live 4-Metric Glance Strip */}
      <View style={styles.glanceStrip}>
        <View style={styles.glanceItem}>
          <Text style={styles.glanceLabel}>Fuel</Text>
          <Text style={styles.glanceVal} numberOfLines={1}>
            {cal}/{calTarget}
          </Text>
        </View>
        <View style={styles.glanceDivider} />
        <View style={styles.glanceItem}>
          <Text style={styles.glanceLabel}>Steps</Text>
          <Text style={styles.glanceVal} numberOfLines={1}>
            {steps.toLocaleString()}
          </Text>
        </View>
        <View style={styles.glanceDivider} />
        <View style={styles.glanceItem}>
          <Text style={styles.glanceLabel}>Sleep</Text>
          <Text style={styles.glanceVal} numberOfLines={1}>
            {sleep > 0 ? `${sleep}h` : "--"}
          </Text>
        </View>
        <View style={styles.glanceDivider} />
        <View style={styles.glanceItem}>
          <Text style={styles.glanceLabel}>Plans</Text>
          <Text style={styles.glanceVal} numberOfLines={1}>
            {upcomingCount} today
          </Text>
        </View>
      </View>

      {/* 2x2 Quick Consultation Cards */}
      <Text style={styles.gridTitle}>QUICK BIO-CONSULTATIONS</Text>
      <View style={styles.promptGrid}>
        {COACH_PROMPT_PRESETS.map((preset) => (
          <PressableScale
            key={preset.id}
            scaleTo={0.96}
            haptic="light"
            onPress={() => onSelectPrompt(preset.action)}
            style={styles.promptCard}
          >
            <View
              style={[
                styles.promptIconBadge,
                { backgroundColor: preset.bgTint, borderColor: preset.borderTint },
              ]}
            >
              {renderPresetIcon(preset.id, preset.accent)}
            </View>
            <Text style={styles.promptTitle} numberOfLines={1}>
              {preset.label}
            </Text>
            <Text style={styles.promptSub} numberOfLines={1}>
              {preset.sublabel}
            </Text>
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    backgroundColor: THEME.colors.cardBg,
    borderWidth: 1,
    borderColor: THEME.colors.cardBorder,
    borderRadius: 24,
    padding: 18,
    overflow: "hidden",
    marginBottom: 4,
    ...THEME.shadows.card,
  },
  specularRim: {
    position: "absolute",
    top: 0,
    left: 24,
    right: 24,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  kickerLockup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: "#10b981",
  },
  kickerText: {
    color: "#34d399",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.1,
  },
  streamsBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.28)",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  streamsBadgeText: {
    color: "#34d399",
    fontSize: 10,
    fontWeight: "700",
  },
  heroHeadline: {
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 18,
    fontWeight: "800",
    lineHeight: 24,
    letterSpacing: -0.3,
    marginBottom: 14,
  },
  heroHeadlineAccent: {
    color: "#34d399",
  },
  glanceStrip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(5, 11, 8, 0.65)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginBottom: 14,
  },
  glanceItem: {
    flex: 1,
    alignItems: "center",
  },
  glanceLabel: {
    color: THEME.colors.textOnDarkTertiary,
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  glanceVal: {
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2,
  },
  glanceDivider: {
    width: 1,
    height: 22,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  gridTitle: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.0,
    marginBottom: 9,
  },
  promptGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  promptCard: {
    width: "48.6%",
    backgroundColor: "rgba(13, 28, 22, 0.78)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
    borderTopColor: "rgba(255, 255, 255, 0.14)",
    borderRadius: 16,
    padding: 12,
  },
  promptIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  promptTitle: {
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 12.5,
    fontWeight: "800",
  },
  promptSub: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 10.5,
    marginTop: 2,
  },
});
