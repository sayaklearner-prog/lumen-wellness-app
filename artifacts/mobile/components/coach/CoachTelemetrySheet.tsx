import React from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  Activity,
  CalendarDays,
  Moon,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Utensils,
  X,
} from "lucide-react-native";
import { HealthContextModel } from "@/services/coachMemory";
import { PressableScale } from "@/components/motion/PressableScale";
import THEME from "@/constants/theme";

interface CoachTelemetrySheetProps {
  visible: boolean;
  onClose: () => void;
  healthContext: HealthContextModel | null;
  onOpenGeminiSettings: () => void;
}

export function CoachTelemetrySheet({
  visible,
  onClose,
  healthContext,
  onOpenGeminiSettings,
}: CoachTelemetrySheetProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.specularRim} pointerEvents="none" />
          <View style={styles.grabberBar} />

          {/* Header */}
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.kickerRow}>
                <View style={styles.liveDot} />
                <Text style={styles.kicker}>GROUND-TRUTH MEMORY ENGINE</Text>
              </View>
              <Text style={styles.title}>Live Bio-Telemetry Radar</Text>
            </View>

            <View style={styles.headerActions}>
              <PressableScale
                scaleTo={0.95}
                haptic="light"
                onPress={() => {
                  onClose();
                  onOpenGeminiSettings();
                }}
                style={styles.geminiShortcutBtn}
              >
                <Sparkles size={12} color="#38bdf8" />
                <Text style={styles.geminiShortcutText}>Gemini Key</Text>
              </PressableScale>

              <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={10}>
                <X size={17} color="#94a3b8" />
              </Pressable>
            </View>
          </View>

          <ScrollView
            contentContainerStyle={styles.scrollBody}
            showsVerticalScrollIndicator={false}
          >
            {healthContext ? (
              <>
                {/* 2x2 Biometric Telemetry Grid */}
                <View style={styles.grid}>
                  <View style={styles.metricCard}>
                    <View style={styles.cardTopRow}>
                      <View style={[styles.iconPill, { backgroundColor: "rgba(16, 185, 129, 0.14)" }]}>
                        <Utensils size={13} color="#10b981" />
                      </View>
                      <Text style={styles.cardLabel}>Nutrition</Text>
                    </View>
                    <Text style={styles.cardVal}>
                      {healthContext.nutrition.totalCalories} kcal
                    </Text>
                    <Text style={styles.cardSub}>
                      {healthContext.nutrition.totalProtein}g protein · {healthContext.nutrition.mealsCount} meals
                    </Text>
                  </View>

                  <View style={styles.metricCard}>
                    <View style={styles.cardTopRow}>
                      <View style={[styles.iconPill, { backgroundColor: "rgba(6, 182, 212, 0.14)" }]}>
                        <Activity size={13} color="#06b6d4" />
                      </View>
                      <Text style={styles.cardLabel}>Activity</Text>
                    </View>
                    <Text style={styles.cardVal}>
                      {healthContext.activity.steps.toLocaleString()} steps
                    </Text>
                    <Text style={styles.cardSub}>
                      {healthContext.activity.activeCaloriesBurned} kcal · {healthContext.activity.stepsPercent}% goal
                    </Text>
                  </View>

                  <View style={styles.metricCard}>
                    <View style={styles.cardTopRow}>
                      <View style={[styles.iconPill, { backgroundColor: "rgba(245, 158, 11, 0.14)" }]}>
                        <Moon size={13} color="#f59e0b" />
                      </View>
                      <Text style={styles.cardLabel}>Sleep</Text>
                    </View>
                    <Text style={styles.cardVal}>
                      {healthContext.sleep.durationHours > 0
                        ? `${healthContext.sleep.durationHours}h`
                        : "--"}
                    </Text>
                    <Text style={styles.cardSub}>{healthContext.sleep.quality}</Text>
                  </View>

                  <View style={styles.metricCard}>
                    <View style={styles.cardTopRow}>
                      <View style={[styles.iconPill, { backgroundColor: "rgba(168, 85, 247, 0.14)" }]}>
                        <Smartphone size={13} color="#a855f7" />
                      </View>
                      <Text style={styles.cardLabel}>Screen Time</Text>
                    </View>
                    <Text style={styles.cardVal}>{healthContext.screenTime.hoursStr}</Text>
                    <Text style={styles.cardSub}>{healthContext.screenTime.status}</Text>
                  </View>
                </View>

                {/* Google Calendar & Planner Card */}
                <View style={styles.plannerCard}>
                  <View style={styles.plannerHeader}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <CalendarDays size={14} color="#34d399" />
                      <Text style={styles.plannerTitle}>
                        {healthContext.planner.googleConnected
                          ? "GOOGLE CALENDAR & PLANNER LINKED"
                          : "LOCAL HEALTH PLANNER"}
                      </Text>
                    </View>
                    <Text style={styles.plannerTime}>
                      {healthContext.planner.currentTimeStr}
                    </Text>
                  </View>

                  <Text style={styles.plannerLine} numberOfLines={2}>
                    <Text style={styles.plannerKey}>Now: </Text>
                    {healthContext.planner.happeningNow[0]?.title || "Open block right now"}
                  </Text>
                  <Text style={styles.plannerLine} numberOfLines={2}>
                    <Text style={styles.plannerKey}>Next: </Text>
                    {healthContext.planner.laterToday[0]
                      ? `${healthContext.planner.laterToday[0].startTime || ""} ${
                          healthContext.planner.laterToday[0].title
                        }`.trim()
                      : healthContext.planner.upcomingDays[0]
                        ? `${healthContext.planner.upcomingDays[0].dateKey}: ${healthContext.planner.upcomingDays[0].title}`
                        : "No upcoming events in the next 7 days"}
                  </Text>
                </View>

                {/* Learned Long-Term Memories */}
                <View style={styles.memoriesBox}>
                  <Text style={styles.memoriesTitle}>
                    LEARNED LONG-TERM MEMORIES ({healthContext.memories.length})
                  </Text>
                  {healthContext.memories.length > 0 ? (
                    healthContext.memories.slice(0, 6).map((m) => (
                      <View key={m.id} style={styles.memoryRow}>
                        <ShieldCheck size={13} color="#10b981" style={{ marginTop: 2 }} />
                        <Text style={styles.memoryText}>
                          <Text style={styles.memoryCategory}>
                            [{m.category.toUpperCase()}]{" "}
                          </Text>
                          {m.keyFact}
                        </Text>
                      </View>
                    ))
                  ) : (
                    <Text style={styles.emptyMemories}>
                      Mention goals, dietary preferences, or constraints in chat and Lumen will automatically remember them here.
                    </Text>
                  )}
                </View>
              </>
            ) : (
              <Text style={styles.emptyMemories}>Loading live telemetry streams...</Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: THEME.colors.overlay,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#08130f",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    maxHeight: "82%",
  },
  specularRim: {
    position: "absolute",
    top: 0,
    left: 40,
    right: 40,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  grabberBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
    alignSelf: "center",
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.08)",
  },
  kickerRow: {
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
  kicker: {
    color: "#34d399",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  title: {
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 18,
    fontWeight: "900",
    marginTop: 2,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  geminiShortcutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(56, 189, 248, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.3)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  geminiShortcutText: {
    color: "#38bdf8",
    fontSize: 11,
    fontWeight: "800",
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  scrollBody: {
    paddingTop: 14,
    gap: 12,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  metricCard: {
    width: "48.4%",
    backgroundColor: "rgba(13, 28, 22, 0.85)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
    borderRadius: 16,
    padding: 12,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 8,
  },
  iconPill: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  cardLabel: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 11.5,
    fontWeight: "700",
  },
  cardVal: {
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 15,
    fontWeight: "900",
  },
  cardSub: {
    color: THEME.colors.textOnDarkTertiary,
    fontSize: 11,
    marginTop: 3,
  },
  plannerCard: {
    backgroundColor: "rgba(16, 185, 129, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.25)",
    borderRadius: 16,
    padding: 13,
    gap: 5,
  },
  plannerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  plannerTitle: {
    color: "#34d399",
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.7,
  },
  plannerTime: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 11,
    fontWeight: "700",
  },
  plannerLine: {
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 12.5,
    fontWeight: "600",
    lineHeight: 17,
  },
  plannerKey: {
    color: "#34d399",
    fontWeight: "800",
  },
  memoriesBox: {
    backgroundColor: "rgba(9, 20, 16, 0.9)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 16,
    padding: 13,
    gap: 8,
  },
  memoriesTitle: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  memoryRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
  },
  memoryText: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
  },
  memoryCategory: {
    color: "#34d399",
    fontWeight: "800",
  },
  emptyMemories: {
    color: THEME.colors.textOnDarkTertiary,
    fontSize: 12,
    lineHeight: 17,
  },
});
