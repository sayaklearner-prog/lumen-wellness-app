import React from "react";
import { View, Text, StyleSheet, Image } from "react-native";
import {
  Plus,
  Trash2,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Utensils,
} from "lucide-react-native";
import { PressableScale } from "@/components/motion/PressableScale";
import { MealSlotType } from "./MealLoggingSheet";

interface MealTimelineSectionProps {
  meals: Array<any>;
  isViewingToday: boolean;
  dateLabel: string;
  totalCalories: number;
  onAddForSlot: (slot: MealSlotType) => void;
  onDeleteMeal: (id: string, name: string) => void;
}

const SLOT_META: Record<
  MealSlotType,
  { label: string; accent: string; tint: string }
> = {
  breakfast: { label: "Breakfast", accent: "#10b981", tint: "rgba(16, 185, 129, 0.14)" },
  lunch: { label: "Lunch", accent: "#38bdf8", tint: "rgba(56, 189, 248, 0.14)" },
  dinner: { label: "Dinner", accent: "#f59e0b", tint: "rgba(245, 158, 11, 0.14)" },
  snack: { label: "Snack", accent: "#a78bfa", tint: "rgba(167, 139, 250, 0.14)" },
};

function renderSlotIcon(slot: MealSlotType, size = 15) {
  const color = SLOT_META[slot]?.accent || "#10b981";
  switch (slot) {
    case "breakfast":
      return <Sunrise size={size} color={color} />;
    case "lunch":
      return <Sun size={size} color={color} />;
    case "dinner":
      return <Sunset size={size} color={color} />;
    case "snack":
      return <Moon size={size} color={color} />;
  }
}

function formatSourceAndTime(m: any): string {
  const rawIso = m.loggedAt || m.logged_at;
  let timeStr = "";
  if (rawIso) {
    try {
      const dt = new Date(rawIso);
      if (!isNaN(dt.getTime())) {
        const hh = dt.getHours();
        const mm = dt.getMinutes();
        const period = hh >= 12 ? "PM" : "AM";
        const hr12 = hh % 12 || 12;
        timeStr = `${hr12}:${String(mm).padStart(2, "0")} ${period}`;
      }
    } catch {}
  }

  const src =
    m.source === "ai_camera"
      ? "AI Vision"
      : m.source === "ai_text"
      ? "AI Estimate"
      : "Manual";

  return timeStr ? `${timeStr} · ${src}` : src;
}

export function MealTimelineSection({
  meals,
  isViewingToday,
  dateLabel,
  totalCalories,
  onAddForSlot,
  onDeleteMeal,
}: MealTimelineSectionProps) {
  const mealTypes: MealSlotType[] = ["breakfast", "lunch", "dinner", "snack"];

  return (
    <View style={styles.wrapper}>
      <View style={styles.sectionHeadingRow}>
        <View>
          <Text style={styles.sectionTitle}>
            {isViewingToday ? "Today's Fuel Log" : `Fuel Log · ${dateLabel}`}
          </Text>
          <Text style={styles.sectionSubtitle}>
            {meals.length > 0
              ? `${meals.length} logged ${meals.length === 1 ? "entry" : "entries"} · ${totalCalories} kcal`
              : "Tap any meal slot below to add food"}
          </Text>
        </View>
      </View>

      <View style={styles.slotsList}>
        {mealTypes.map((slot) => {
          const meta = SLOT_META[slot];
          const slotMeals = meals.filter((m) => (m.mealType || m.meal_type) === slot);
          const subtotalCal = slotMeals.reduce((acc, m) => acc + (m.calories || 0), 0);

          // Smart Collapsed Strip when no meals logged yet for this slot
          if (slotMeals.length === 0) {
            return (
              <PressableScale
                key={slot}
                scaleTo={0.985}
                haptic="light"
                style={styles.collapsedSlotBar}
                onPress={() => onAddForSlot(slot)}
              >
                <View style={styles.collapsedLeft}>
                  <View style={[styles.slotIconCircle, { backgroundColor: meta.tint }]}>
                    {renderSlotIcon(slot, 14)}
                  </View>
                  <Text style={styles.collapsedSlotTitle}>{meta.label}</Text>
                </View>

                <View style={styles.collapsedRight}>
                  <Text style={styles.collapsedHint}>Add entry</Text>
                  <View style={styles.slotAddCircle}>
                    <Plus size={13.5} color="#34d399" strokeWidth={2.5} />
                  </View>
                </View>
              </PressableScale>
            );
          }

          // Expanded Obsidian Slot Card when populated
          return (
            <View key={slot} style={styles.expandedSlotCard}>
              <View style={styles.expandedHeader}>
                <View style={styles.collapsedLeft}>
                  <View style={[styles.slotIconCircle, { backgroundColor: meta.tint }]}>
                    {renderSlotIcon(slot, 14)}
                  </View>
                  <Text style={styles.expandedSlotTitle}>{meta.label}</Text>
                  <View style={styles.subtotalBadge}>
                    <Text style={styles.subtotalText}>{subtotalCal} kcal</Text>
                  </View>
                </View>

                <PressableScale
                  scaleTo={0.92}
                  haptic="light"
                  style={styles.slotAddCircle}
                  onPress={() => onAddForSlot(slot)}
                  hitSlop={8}
                >
                  <Plus size={14} color="#34d399" strokeWidth={2.5} />
                </PressableScale>
              </View>

              <View style={styles.mealsStack}>
                {slotMeals.map((m, idx) => {
                  const p = m.proteinGrams ?? m.protein_grams ?? 0;
                  const c = m.carbsGrams ?? m.carbs_grams ?? 0;
                  const f = m.fatGrams ?? m.fat_grams ?? 0;
                  const photoUri = m.photoUrl || m.photo_url;

                  return (
                    <View key={m.id || idx} style={styles.mealRowCard}>
                      {/* Left: Photo Thumbnail or Category Tile */}
                      {photoUri ? (
                        <Image
                          source={{ uri: photoUri }}
                          style={styles.mealThumb}
                          resizeMode="cover"
                        />
                      ) : (
                        <View style={[styles.mealThumbPlaceholder, { backgroundColor: meta.tint }]}>
                          <Utensils size={16} color={meta.accent} />
                        </View>
                      )}

                      {/* Middle: Name + Source/Time + Colored Macro Chips */}
                      <View style={styles.mealMiddle}>
                        <Text numberOfLines={1} style={styles.mealName}>
                          {m.name}
                        </Text>
                        <Text numberOfLines={1} style={styles.mealMeta}>
                          {formatSourceAndTime(m)}
                        </Text>

                        <View style={styles.macroPillRow}>
                          <Text style={[styles.microMacroTag, { color: "#7dd3fc" }]}>P {p}g</Text>
                          <Text style={styles.macroDotSep}>·</Text>
                          <Text style={[styles.microMacroTag, { color: "#c4b5fd" }]}>C {c}g</Text>
                          <Text style={styles.macroDotSep}>·</Text>
                          <Text style={[styles.microMacroTag, { color: "#fcd34d" }]}>F {f}g</Text>
                        </View>

                        {m.vitamins ? (
                          <Text numberOfLines={1} style={styles.mealVitamins}>
                            {m.vitamins}
                          </Text>
                        ) : null}
                      </View>

                      {/* Right: Calorie KPI + Subtle Remove */}
                      <View style={styles.mealRightCol}>
                        <View style={styles.kcalAlign}>
                          <Text style={styles.mealKcal}>{m.calories || 0}</Text>
                          <Text style={styles.mealKcalUnit}>kcal</Text>
                        </View>

                        <PressableScale
                          scaleTo={0.9}
                          haptic="light"
                          style={styles.deleteBtn}
                          onPress={() => onDeleteMeal(m.id, m.name)}
                          hitSlop={10}
                        >
                          <Trash2 size={14} color="#64748b" />
                        </PressableScale>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 10,
  },
  sectionHeadingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: "900",
    color: "#f8fafc",
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#94a3b8",
    marginTop: 2,
  },
  slotsList: {
    gap: 9,
  },
  collapsedSlotBar: {
    height: 48,
    borderRadius: 15,
    backgroundColor: "rgba(9, 20, 16, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  collapsedLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  slotIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  collapsedSlotTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#cbd5e1",
  },
  collapsedRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  collapsedHint: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748b",
  },
  slotAddCircle: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.30)",
    alignItems: "center",
    justifyContent: "center",
  },
  expandedSlotCard: {
    borderRadius: 20,
    backgroundColor: "rgba(9, 20, 16, 0.90)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
    padding: 13,
    gap: 10,
  },
  expandedHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.07)",
  },
  expandedSlotTitle: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#f8fafc",
  },
  subtotalBadge: {
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 7,
  },
  subtotalText: {
    fontSize: 10.5,
    fontWeight: "800",
    color: "#34d399",
  },
  mealsStack: {
    gap: 8,
  },
  mealRowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: "rgba(6, 15, 12, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
    borderRadius: 14,
    padding: 10,
  },
  mealThumb: {
    width: 46,
    height: 46,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
  },
  mealThumbPlaceholder: {
    width: 46,
    height: 46,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  mealMiddle: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  mealName: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#f8fafc",
  },
  mealMeta: {
    fontSize: 10.5,
    fontWeight: "600",
    color: "#64748b",
  },
  macroPillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  microMacroTag: {
    fontSize: 10.5,
    fontWeight: "800",
  },
  macroDotSep: {
    fontSize: 10,
    color: "#475569",
  },
  mealVitamins: {
    fontSize: 10,
    fontWeight: "600",
    color: "#34d399",
    marginTop: 1,
  },
  mealRightCol: {
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 6,
  },
  kcalAlign: {
    alignItems: "flex-end",
  },
  mealKcal: {
    fontSize: 15,
    fontWeight: "900",
    color: "#f8fafc",
    lineHeight: 17,
  },
  mealKcalUnit: {
    fontSize: 9.5,
    fontWeight: "700",
    color: "#34d399",
  },
  deleteBtn: {
    padding: 4,
  },
});
