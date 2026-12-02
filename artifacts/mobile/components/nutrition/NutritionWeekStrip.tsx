import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { Calendar, RotateCcw } from "lucide-react-native";
import { addDaysToDateKey } from "@/services/googleCalendarService";
import { PressableScale } from "@/components/motion/PressableScale";

interface NutritionWeekStripProps {
  activeTodayKey: string;
  selectedDateKey: string;
  loggedDateSet: Set<string>;
  olderDates: string[];
  onSelectDate: (dateKey: string) => void;
}

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseDateParts(dateKey: string): { weekday: string; dayNum: string; humanShort: string } {
  const parts = dateKey.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => isNaN(n))) {
    return { weekday: "---", dayNum: "--", humanShort: dateKey };
  }
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const weekday = WEEKDAY_SHORT[dt.getDay()] ?? "---";
  const month = MONTH_SHORT[dt.getMonth()] ?? "";
  return {
    weekday,
    dayNum: String(parts[2]),
    humanShort: `${month} ${parts[2]}`,
  };
}

export function NutritionWeekStrip({
  activeTodayKey,
  selectedDateKey,
  loggedDateSet,
  olderDates,
  onSelectDate,
}: NutritionWeekStripProps) {
  const [showArchiveDrawer, setShowArchiveDrawer] = useState(false);

  const weekKeys = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(activeTodayKey, i - 6));
  const isViewingOlderArchive = !weekKeys.includes(selectedDateKey);
  const selectedParts = parseDateParts(selectedDateKey);

  return (
    <View style={styles.container}>
      <View style={styles.weekRow}>
        {weekKeys.map((dateKey) => {
          const isToday = dateKey === activeTodayKey;
          const isSelected = dateKey === selectedDateKey;
          const hasLogs = loggedDateSet.has(dateKey);
          const { weekday, dayNum } = parseDateParts(dateKey);

          return (
            <PressableScale
              key={dateKey}
              scaleTo={0.95}
              haptic="selection"
              onPress={() => {
                setShowArchiveDrawer(false);
                onSelectDate(dateKey);
              }}
              style={[
                styles.dayPill,
                isSelected && styles.dayPillActive,
              ]}
            >
              <Text style={[styles.weekdayText, isSelected && styles.weekdayTextActive]}>
                {isToday ? "Today" : weekday}
              </Text>
              <Text style={[styles.dayNumText, isSelected && styles.dayNumTextActive]}>
                {dayNum}
              </Text>
              <View
                style={[
                  styles.loggedDot,
                  hasLogs && styles.loggedDotVisible,
                  isSelected && hasLogs && { backgroundColor: "#34d399" },
                ]}
              />
            </PressableScale>
          );
        })}
      </View>

      {(olderDates.length > 0 || isViewingOlderArchive) && (
        <View style={styles.metaBar}>
          {isViewingOlderArchive ? (
            <View style={styles.archiveViewingRow}>
              <Text style={styles.archiveViewingLabel}>
                Archive: <Text style={styles.archiveDateHighlight}>{selectedParts.humanShort}</Text>
              </Text>
              <PressableScale
                scaleTo={0.96}
                haptic="light"
                style={styles.backTodayPill}
                onPress={() => {
                  setShowArchiveDrawer(false);
                  onSelectDate(activeTodayKey);
                }}
              >
                <RotateCcw size={11} color="#34d399" />
                <Text style={styles.backTodayText}>Today</Text>
              </PressableScale>
            </View>
          ) : (
            <PressableScale
              scaleTo={0.97}
              haptic="light"
              style={styles.archiveToggleBtn}
              onPress={() => setShowArchiveDrawer((prev) => !prev)}
            >
              <Calendar size={12} color="#38bdf8" />
              <Text style={styles.archiveToggleText}>
                {showArchiveDrawer ? "Hide older logs" : `Older archives (${olderDates.length})`}
              </Text>
            </PressableScale>
          )}

          {showArchiveDrawer && olderDates.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.olderScroll}
            >
              {olderDates.map((dateStr) => {
                const isSelected = selectedDateKey === dateStr;
                const { humanShort } = parseDateParts(dateStr);
                return (
                  <PressableScale
                    key={dateStr}
                    scaleTo={0.96}
                    haptic="selection"
                    style={[styles.olderChip, isSelected && styles.olderChipActive]}
                    onPress={() => onSelectDate(dateStr)}
                  >
                    <Text style={[styles.olderChipText, isSelected && styles.olderChipTextActive]}>
                      {humanShort}
                    </Text>
                  </PressableScale>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  weekRow: {
    flexDirection: "row",
    gap: 6,
  },
  dayPill: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 2,
    borderRadius: 14,
    backgroundColor: "rgba(9, 20, 16, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.07)",
    gap: 3,
  },
  dayPillActive: {
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderColor: "rgba(52, 211, 153, 0.48)",
  },
  weekdayText: {
    fontSize: 9.5,
    fontWeight: "700",
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  weekdayTextActive: {
    color: "#34d399",
    fontWeight: "800",
  },
  dayNumText: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#cbd5e1",
  },
  dayNumTextActive: {
    color: "#f8fafc",
    fontWeight: "900",
  },
  loggedDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "transparent",
  },
  loggedDotVisible: {
    backgroundColor: "#10b981",
  },
  metaBar: {
    gap: 8,
  },
  archiveToggleBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: "rgba(56, 189, 248, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.22)",
  },
  archiveToggleText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#7dd3fc",
  },
  archiveViewingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(9, 20, 16, 0.85)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.25)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  archiveViewingLabel: {
    fontSize: 11.5,
    color: "#94a3b8",
    fontWeight: "600",
  },
  archiveDateHighlight: {
    color: "#f8fafc",
    fontWeight: "800",
  },
  backTodayPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.35)",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  backTodayText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#34d399",
  },
  olderScroll: {
    gap: 6,
    paddingVertical: 2,
  },
  olderChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
  },
  olderChipActive: {
    backgroundColor: "rgba(56, 189, 248, 0.15)",
    borderColor: "rgba(56, 189, 248, 0.45)",
  },
  olderChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94a3b8",
  },
  olderChipTextActive: {
    color: "#f8fafc",
  },
});
