import React, { useState, useEffect, memo } from "react";
import { View, Text, StyleSheet, Modal, Pressable } from "react-native";
import { Wind, X } from "lucide-react-native";
import THEME from "@/constants/theme";

export interface BreathingModalProps {
  visible: boolean;
  onClose: () => void;
  initialSeconds?: number;
}

export const BreathingModal = memo(function BreathingModal({
  visible,
  onClose,
  initialSeconds = 60,
}: BreathingModalProps) {
  const [breathingSeconds, setBreathingSeconds] = useState(initialSeconds);

  useEffect(() => {
    if (!visible) return;
    setBreathingSeconds(initialSeconds);
    const interval = setInterval(() => {
      setBreathingSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [visible, initialSeconds]);

  useEffect(() => {
    if (visible && breathingSeconds === 0) {
      onClose();
    }
  }, [visible, breathingSeconds, onClose]);

  // Elapsed time increments cleanly forward: Inhale (0-4) -> Hold (4-8) -> Exhale (8-12) -> Rest (12-16)
  const elapsed = Math.max(0, initialSeconds - breathingSeconds);
  const phaseSec = elapsed % 16;
  const phaseLabel =
    phaseSec < 4
      ? "Inhale Deeply"
      : phaseSec < 8
      ? "Hold Breath"
      : phaseSec < 12
      ? "Exhale Slowly"
      : "Rest & Be Still";

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.breathingBackdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />
        <View style={styles.breathingPanel}>
          <View style={styles.specularRim} pointerEvents="none" />
          <Pressable style={styles.closeBtn} onPress={onClose} hitSlop={10}>
            <X size={16} color="#94a3b8" />
          </Pressable>

          <View style={styles.iconBadge}>
            <Wind size={28} color="#38bdf8" />
          </View>
          <Text style={styles.breathingTitle}>Mindful Breath</Text>
          <Text style={styles.breathingSub}>
            Box Breathing: Inhale 4s • Hold 4s • Exhale 4s • Rest 4s
          </Text>

          <View style={styles.breathingCircle}>
            <Text style={styles.breathingCounter}>{breathingSeconds}s</Text>
            <Text style={styles.breathingPill}>{phaseLabel}</Text>
          </View>

          <Pressable style={styles.breathingDismissBtn} onPress={onClose}>
            <Text style={styles.breathingDismissText}>Return to Focus</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  breathingBackdrop: {
    flex: 1,
    backgroundColor: "rgba(3, 9, 7, 0.90)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  breathingPanel: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: THEME.colors.cardBgSolid,
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: THEME.colors.cardBorder,
    alignItems: "center",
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
  closeBtn: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
    alignItems: "center",
    justifyContent: "center",
  },
  iconBadge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: "rgba(56, 189, 248, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.28)",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  breathingTitle: {
    color: "#f8fafc",
    fontSize: 19,
    fontWeight: "900",
    marginTop: 12,
  },
  breathingSub: {
    color: "#94a3b8",
    fontSize: 12,
    textAlign: "center",
    marginTop: 5,
    marginBottom: 22,
  },
  breathingCircle: {
    width: 176,
    height: 176,
    borderRadius: 88,
    backgroundColor: "rgba(56, 189, 248, 0.08)",
    borderWidth: 2,
    borderColor: "rgba(56, 189, 248, 0.48)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 22,
  },
  breathingCounter: {
    color: "#f8fafc",
    fontSize: 38,
    fontWeight: "900",
  },
  breathingPill: {
    color: "#7dd3fc",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 4,
  },
  breathingDismissBtn: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
  },
  breathingDismissText: {
    color: "#e2e8f0",
    fontWeight: "800",
    fontSize: 13,
  },
});
