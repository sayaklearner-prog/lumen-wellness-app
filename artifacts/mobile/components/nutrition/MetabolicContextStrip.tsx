import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Watch, CalendarDays } from "lucide-react-native";
import { fitnessWatchSensor } from "@/services/fitnessWatchSensor";
import {
  getPlannerTasksForDate,
  getCachedGcalEventsForDate,
} from "@/services/db";

interface MetabolicContextStripProps {
  isViewingToday: boolean;
  totalCalories: number;
  activeDateKey: string;
}

interface UpcomingWindow {
  title: string;
  timeLabel: string;
}

function formatTime12h(hhmm: string): string {
  const parts = hhmm.split(":").map(Number);
  if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return hhmm;
  const period = parts[0] >= 12 ? "PM" : "AM";
  const hr12 = parts[0] % 12 || 12;
  return `${hr12}:${String(parts[1]).padStart(2, "0")} ${period}`;
}

function formatIsoClock(iso: string): string {
  try {
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return "";
    const hh = dt.getHours();
    const mm = dt.getMinutes();
    const period = hh >= 12 ? "PM" : "AM";
    const hr12 = hh % 12 || 12;
    return `${hr12}:${String(mm).padStart(2, "0")} ${period}`;
  } catch {
    return "";
  }
}

export function MetabolicContextStrip({
  isViewingToday,
  totalCalories,
  activeDateKey,
}: MetabolicContextStripProps) {
  const [watchActiveBurn, setWatchActiveBurn] = useState<number>(0);
  const [nextWindow, setNextWindow] = useState<UpcomingWindow | null>(null);

  useEffect(() => {
    if (!isViewingToday) {
      setWatchActiveBurn(0);
      return;
    }
    const unsub = fitnessWatchSensor.subscribe((snap) => {
      const burn = Math.max(0, Math.round(snap.dailyActiveCalories || 0));
      setWatchActiveBurn(burn);
    });
    return unsub;
  }, [isViewingToday]);

  useEffect(() => {
    let active = true;
    async function loadScheduleWindow() {
      try {
        const [tasks, gcalEvents] = await Promise.all([
          getPlannerTasksForDate(activeDateKey),
          getCachedGcalEventsForDate(activeDateKey),
        ]);

        if (!active) return;

        const nowMs = Date.now();
        const nowHHMM = (() => {
          const d = new Date();
          return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
        })();

        const candidates: Array<{ sortKey: string; title: string; timeLabel: string }> = [];

        for (const t of tasks) {
          if (t.completed || !t.startTime) continue;
          if (isViewingToday && t.startTime < nowHHMM) continue;
          candidates.push({
            sortKey: t.startTime,
            title: t.title,
            timeLabel: formatTime12h(t.startTime),
          });
        }

        for (const ev of gcalEvents) {
          if (ev.isAllDay || ev.isLumenDigest || !ev.startIso || !ev.summary) continue;
          const evTime = Date.parse(ev.startIso);
          if (isViewingToday && !isNaN(evTime) && evTime < nowMs - 5 * 60000) continue;
          const label = formatIsoClock(ev.startIso);
          if (!label) continue;
          candidates.push({
            sortKey: ev.startIso.slice(11, 16) || "23:59",
            title: ev.summary,
            timeLabel: label,
          });
        }

        candidates.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
        if (candidates.length > 0) {
          setNextWindow({
            title: candidates[0].title,
            timeLabel: candidates[0].timeLabel,
          });
        } else {
          setNextWindow(null);
        }
      } catch {
        if (active) setNextWindow(null);
      }
    }

    loadScheduleWindow();
    return () => {
      active = false;
    };
  }, [activeDateKey, isViewingToday]);

  if (!isViewingToday && !nextWindow) return null;
  if (isViewingToday && watchActiveBurn <= 0 && !nextWindow) return null;

  const netKcal = Math.max(0, totalCalories - watchActiveBurn);

  return (
    <View style={styles.strip}>
      {isViewingToday && watchActiveBurn > 0 && (
        <View style={styles.pillRow}>
          <View style={[styles.iconBadge, { backgroundColor: "rgba(56, 189, 248, 0.14)" }]}>
            <Watch size={12} color="#38bdf8" />
          </View>
          <Text numberOfLines={1} style={styles.label}>
            Net <Text style={styles.highlightCyan}>{netKcal} kcal</Text>
            {" · "}
            <Text style={styles.mutedVal}>-{watchActiveBurn} Bio-Watch burn</Text>
          </Text>
        </View>
      )}

      {nextWindow && (
        <View style={styles.pillRow}>
          <View style={[styles.iconBadge, { backgroundColor: "rgba(167, 139, 250, 0.14)" }]}>
            <CalendarDays size={12} color="#a78bfa" />
          </View>
          <Text numberOfLines={1} style={styles.label}>
            Next <Text style={styles.highlightViolet}>{nextWindow.title}</Text>
            {" at "}
            <Text style={styles.mutedVal}>{nextWindow.timeLabel}</Text>
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    borderRadius: 16,
    backgroundColor: "rgba(9, 20, 16, 0.78)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 6,
  },
  pillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBadge: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: "600",
    color: "#94a3b8",
  },
  highlightCyan: {
    color: "#38bdf8",
    fontWeight: "800",
  },
  highlightViolet: {
    color: "#c4b5fd",
    fontWeight: "800",
  },
  mutedVal: {
    color: "#cbd5e1",
    fontWeight: "700",
  },
});
