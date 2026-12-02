import React, { useState, useEffect, memo } from "react";
import { View, Text, StyleSheet, Modal, Pressable, Platform } from "react-native";
import * as Haptics from "expo-haptics";
import { Sparkles, Star, Check, X } from "lucide-react-native";
import THEME from "@/constants/theme";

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

export interface ReflectionModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (score: number, note: string) => void;
  initialScore?: number;
  initialNote?: string;
}

export const ReflectionModal = memo(function ReflectionModal({
  visible,
  onClose,
  onConfirm,
  initialScore = 5,
  initialNote = "",
}: ReflectionModalProps) {
  const [reflectionScore, setReflectionScore] = useState(initialScore);
  const [reflectionNote, setReflectionNote] = useState(initialNote);

  useEffect(() => {
    if (visible) {
      setReflectionScore(initialScore);
      setReflectionNote(initialNote);
    }
  }, [visible, initialScore, initialNote]);

  const handleConfirm = () => {
    triggerHaptic("success");
    onConfirm(reflectionScore, reflectionNote);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />
        <View style={styles.reflectionPanel}>
          <View style={styles.specularRim} pointerEvents="none" />
          <View style={styles.grabberBar} />

          <Pressable style={styles.closeBtn} onPress={onClose} hitSlop={10}>
            <X size={16} color="#94a3b8" />
          </Pressable>

          <View style={styles.iconBadge}>
            <Sparkles size={24} color="#34d399" />
          </View>
          <Text style={styles.reflectionTitle}>Focus Session Complete</Text>
          <Text style={styles.reflectionSub}>How focused did you feel during this session?</Text>

          <View style={styles.reflectionStarsRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Pressable
                key={star}
                onPress={() => {
                  triggerHaptic();
                  setReflectionScore(star);
                }}
                style={{ padding: 6 }}
              >
                <Star
                  size={28}
                  color={reflectionScore >= star ? "#f59e0b" : "#334155"}
                  fill={reflectionScore >= star ? "#f59e0b" : "transparent"}
                />
              </Pressable>
            ))}
          </View>

          <View style={styles.reflectionChipsRow}>
            {["Deep Flow", "High Output", "Minor Distractions", "Refreshed"].map((tag) => {
              const active = reflectionNote === tag;
              return (
                <Pressable
                  key={tag}
                  style={[styles.reflectionChip, active && styles.reflectionChipActive]}
                  onPress={() => {
                    triggerHaptic();
                    setReflectionNote(tag);
                  }}
                >
                  <Text style={[styles.reflectionChipText, active && styles.reflectionChipTextActive]}>
                    {tag}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable style={styles.modalPrimaryBtn} onPress={handleConfirm}>
            <Check size={16} color="#050b08" strokeWidth={2.8} />
            <Text style={styles.modalPrimaryBtnText}>Log to Health OS</Text>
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
  reflectionPanel: {
    width: "100%",
    maxWidth: 480,
    backgroundColor: THEME.colors.cardBgSolid,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: Platform.OS === "ios" ? 36 : 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: THEME.colors.cardBorder,
    alignItems: "center",
    overflow: "hidden",
  },
  specularRim: {
    position: "absolute",
    top: 0,
    left: 32,
    right: 32,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  grabberBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(148, 163, 184, 0.35)",
    marginBottom: 14,
  },
  closeBtn: {
    position: "absolute",
    top: 16,
    right: 18,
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
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  reflectionTitle: {
    color: "#f8fafc",
    fontSize: 18,
    fontWeight: "900",
    marginTop: 10,
  },
  reflectionSub: {
    color: "#94a3b8",
    fontSize: 12.5,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 14,
  },
  reflectionStarsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  reflectionChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center",
    marginBottom: 14,
  },
  reflectionChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 11,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
  },
  reflectionChipActive: {
    backgroundColor: "rgba(16, 185, 129, 0.16)",
    borderColor: "rgba(52, 211, 153, 0.45)",
  },
  reflectionChipText: {
    color: "#94a3b8",
    fontSize: 11.5,
    fontWeight: "700",
  },
  reflectionChipTextActive: {
    color: "#34d399",
    fontWeight: "800",
  },
  modalPrimaryBtn: {
    flexDirection: "row",
    gap: 7,
    width: "100%",
    height: 48,
    borderRadius: 14,
    backgroundColor: "#10b981",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  modalPrimaryBtnText: {
    color: "#050b08",
    fontSize: 14,
    fontWeight: "900",
  },
});
