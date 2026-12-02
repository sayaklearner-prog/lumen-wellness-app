import React, { useState, useEffect, memo } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  Platform,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Moon, X, Minus, Plus, Check } from "lucide-react-native";
import THEME from "@/constants/theme";
import { SleepRecord, saveSleepSession } from "@/services/db";
import { storage } from "@/services/storage";
import { showToast } from "@/services/appFeedback";

const triggerHaptic = (style?: string) => {
  if (Platform.OS === "web") return;
  try {
    if (style === "success") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {}
};

export interface SleepModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved?: (record: SleepRecord) => void;
  initialHours?: number;
  initialQuality?: string;
}

export const SleepModal = memo(function SleepModal({
  visible,
  onClose,
  onSaved,
  initialHours = 7.5,
  initialQuality = "Restorative",
}: SleepModalProps) {
  const [sleepHoursLogged, setSleepHoursLogged] = useState(initialHours);
  const [sleepQuality, setSleepQuality] = useState(initialQuality);

  useEffect(() => {
    if (visible) {
      setSleepHoursLogged(initialHours);
      setSleepQuality(initialQuality);
    }
  }, [visible, initialHours, initialQuality]);

  const handleSaveSleepSession = async () => {
    triggerHaptic("success");
    const sleepRecord: SleepRecord = {
      id: `sleep-${Date.now()}`,
      durationHours: sleepHoursLogged,
      quality: sleepQuality,
      deepSleepHours: Math.round(sleepHoursLogged * 0.22 * 10) / 10,
      remSleepHours: Math.round(sleepHoursLogged * 0.25 * 10) / 10,
      loggedAt: new Date().toISOString(),
    };

    try {
      await saveSleepSession(sleepRecord);
      await storage.setItem(
        "lumen_sleep_session",
        JSON.stringify({
          hours: sleepHoursLogged,
          quality: sleepQuality,
          loggedAt: new Date().toISOString(),
        })
      );
    } catch (err) {
      console.warn("[SleepModal] Save error:", err);
    }

    onSaved?.(sleepRecord);
    onClose();
    showToast(
      "Sleep Logged",
      `Recorded ${sleepHoursLogged}h of ${sleepQuality.toLowerCase()} sleep.`,
      "success"
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />
        <View style={styles.modalPanel}>
          <View style={styles.specularRim} pointerEvents="none" />
          <View style={styles.grabberBar} />

          <View style={styles.modalHeader}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={[styles.modalIconBox, { backgroundColor: "rgba(245, 158, 11, 0.14)" }]}>
                <Moon size={18} color="#fbbf24" />
              </View>
              <View>
                <Text style={styles.modalTitle}>Sleep &amp; Recovery Session</Text>
                <Text style={styles.modalSub}>Log hours and nightly restoration</Text>
              </View>
            </View>
            <Pressable style={styles.modalCloseBtn} onPress={onClose} hitSlop={8}>
              <X size={16} color="#94a3b8" />
            </Pressable>
          </View>

          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <Text style={styles.modalSectionLabel}>DURATION SLEPT</Text>
            {sleepHoursLogged > 0 && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Pressable
                  style={styles.sleepStepperBtn}
                  onPress={() => {
                    triggerHaptic();
                    setSleepHoursLogged((prev) => Math.max(1, Number((prev - 0.5).toFixed(1))));
                  }}
                >
                  <Minus size={12} color="#fbbf24" />
                </Pressable>
                <Text style={{ fontSize: 13, fontWeight: "800", color: "#fbbf24" }}>
                  {sleepHoursLogged} hrs
                </Text>
                <Pressable
                  style={styles.sleepStepperBtn}
                  onPress={() => {
                    triggerHaptic();
                    setSleepHoursLogged((prev) => Math.min(16, Number((prev + 0.5).toFixed(1))));
                  }}
                >
                  <Plus size={12} color="#fbbf24" />
                </Pressable>
              </View>
            )}
          </View>

          <View style={styles.hoursChipsRow}>
            {[4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0, 10.0].map((h) => {
              const isSelected = sleepHoursLogged === h;
              return (
                <Pressable
                  key={h}
                  style={[styles.hoursChip, isSelected && styles.hoursChipActive]}
                  onPress={() => {
                    triggerHaptic();
                    setSleepHoursLogged(h);
                  }}
                >
                  <Text style={[styles.hoursChipText, isSelected && styles.hoursChipTextActive]}>
                    {h}h
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.modalSectionLabel, { marginTop: 14, marginBottom: 8 }]}>SLEEP QUALITY</Text>
          <View style={styles.qualityGrid}>
            {[
              { id: "Restorative", desc: "Woke up fully charged" },
              { id: "Deep", desc: "Long undisturbed rest" },
              { id: "Normal", desc: "Standard sleep cycle" },
              { id: "Restless", desc: "Woke up multiple times" },
            ].map((q) => {
              const isSelected = sleepQuality === q.id;
              return (
                <Pressable
                  key={q.id}
                  style={[styles.qualityCard, isSelected && styles.qualityCardActive]}
                  onPress={() => {
                    triggerHaptic();
                    setSleepQuality(q.id);
                  }}
                >
                  <Text style={[styles.qualityTitle, isSelected && styles.qualityTitleActive]}>
                    {q.id}
                  </Text>
                  <Text style={styles.qualityDesc}>{q.desc}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.telemetryCard}>
            <View style={styles.telemetryRow}>
              <Text style={styles.telemetryLabel}>Estimated Deep Sleep</Text>
              <Text style={styles.telemetryVal}>
                {Math.round(sleepHoursLogged * 0.22 * 10) / 10}h (22%)
              </Text>
            </View>
            <View style={styles.telemetryRow}>
              <Text style={styles.telemetryLabel}>Estimated REM Sleep</Text>
              <Text style={styles.telemetryVal}>
                {Math.round(sleepHoursLogged * 0.25 * 10) / 10}h (25%)
              </Text>
            </View>
          </View>

          <Pressable style={styles.modalPrimaryBtn} onPress={handleSaveSleepSession}>
            <Check size={16} color="#050b08" strokeWidth={2.8} />
            <Text style={styles.modalPrimaryBtnText}>Save Sleep Session</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(3, 9, 7, 0.84)",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  modalPanel: {
    width: "100%",
    maxWidth: 480,
    backgroundColor: THEME.colors.cardBgSolid,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: THEME.colors.cardBorder,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: Platform.OS === "ios" ? 38 : 26,
    overflow: "hidden",
  },
  specularRim: {
    position: "absolute",
    top: 0,
    left: 28,
    right: 28,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  grabberBar: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(148, 163, 184, 0.35)",
    marginBottom: 14,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  modalIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(251, 191, 36, 0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#f8fafc",
  },
  modalSub: {
    fontSize: 11.5,
    color: "#94a3b8",
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
  },
  modalSectionLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#94a3b8",
    letterSpacing: 1.1,
  },
  hoursChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 6,
  },
  hoursChip: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  hoursChipActive: {
    backgroundColor: "rgba(16, 185, 129, 0.16)",
    borderColor: "rgba(52, 211, 153, 0.45)",
  },
  hoursChipText: {
    color: "#cbd5e1",
    fontSize: 12.5,
    fontWeight: "700",
  },
  hoursChipTextActive: {
    color: "#34d399",
    fontWeight: "800",
  },
  sleepStepperBtn: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: "rgba(245, 158, 11, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(251, 191, 36, 0.30)",
    alignItems: "center",
    justifyContent: "center",
  },
  qualityGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  qualityCard: {
    width: "48%",
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
    borderRadius: 13,
    padding: 11,
  },
  qualityCardActive: {
    borderColor: "rgba(251, 191, 36, 0.50)",
    backgroundColor: "rgba(245, 158, 11, 0.12)",
  },
  qualityTitle: {
    color: "#f8fafc",
    fontSize: 13,
    fontWeight: "800",
  },
  qualityTitleActive: {
    color: "#fbbf24",
  },
  qualityDesc: {
    color: "#94a3b8",
    fontSize: 10.5,
    marginTop: 2,
  },
  telemetryCard: {
    backgroundColor: "rgba(6, 15, 12, 0.72)",
    borderRadius: 14,
    padding: 12,
    marginVertical: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.07)",
    gap: 6,
  },
  telemetryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  telemetryLabel: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "600",
  },
  telemetryVal: {
    color: "#34d399",
    fontSize: 12,
    fontWeight: "800",
  },
  modalPrimaryBtn: {
    flexDirection: "row",
    gap: 7,
    backgroundColor: "#10b981",
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  modalPrimaryBtnText: {
    color: "#050b08",
    fontSize: 14.5,
    fontWeight: "900",
  },
});
