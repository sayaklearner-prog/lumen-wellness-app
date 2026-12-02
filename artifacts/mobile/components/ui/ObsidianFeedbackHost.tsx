import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  AlertCircle,
  CheckCircle2,
  Info,
  AlertTriangle,
  X,
} from "lucide-react-native";
import { FadeGlideView } from "@/components/motion/FadeGlideView";
import { PressableScale } from "@/components/motion/PressableScale";
import { registerBackHandler } from "@/services/backNavigation";
import {
  DialogPayload,
  FeedbackButton,
  FeedbackTone,
  subscribeFeedback,
  ToastPayload,
} from "@/services/appFeedback";

const TONE_COLOR: Record<FeedbackTone, string> = {
  success: "#34d399",
  info: "#38bdf8",
  warn: "#fbbf24",
  error: "#f87171",
};

function renderToneIcon(tone: FeedbackTone) {
  const color = TONE_COLOR[tone];
  switch (tone) {
    case "success":
      return <CheckCircle2 size={16} color={color} />;
    case "warn":
      return <AlertTriangle size={16} color={color} />;
    case "error":
      return <AlertCircle size={16} color={color} />;
    default:
      return <Info size={16} color={color} />;
  }
}

export function ObsidianFeedbackHost() {
  const [toast, setToast] = useState<ToastPayload | null>(null);
  const [dialog, setDialog] = useState<DialogPayload | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsub = subscribeFeedback(({ toast: nextToast, dialog: nextDialog }) => {
      if (nextToast) {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToast(nextToast);
        toastTimerRef.current = setTimeout(() => {
          toastTimerRef.current = null;
          setToast(null);
        }, nextToast.durationMs);
      }
      if (nextDialog) {
        setDialog(nextDialog);
      }
    });

    return () => {
      unsub();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!dialog) return;
    return registerBackHandler("obsidian-feedback-dialog", 130, () => {
      const cancelBtn = dialog.buttons.find((b) => b.style === "cancel");
      setDialog(null);
      cancelBtn?.onPress?.();
      return true;
    });
  }, [dialog]);

  const handlePressDialogBtn = (btn: FeedbackButton) => {
    setDialog(null);
    if (btn.onPress) {
      btn.onPress();
    }
  };

  return (
    <>
      {toast && (
        <View style={styles.toastLayer} pointerEvents="box-none">
          <FadeGlideView triggerKey={toast.id} duration={180} distance={10}>
            <Pressable
              onPress={() => setToast(null)}
              style={[
                styles.toastPill,
                { borderColor: `${TONE_COLOR[toast.tone]}55` },
              ]}
            >
              {renderToneIcon(toast.tone)}
              <View style={styles.toastTextCol}>
                <Text numberOfLines={1} style={styles.toastTitle}>
                  {toast.title}
                </Text>
                {toast.message ? (
                  <Text numberOfLines={2} style={styles.toastMessage}>
                    {toast.message}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          </FadeGlideView>
        </View>
      )}

      <Modal
        visible={Boolean(dialog)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          const cancelBtn = dialog?.buttons.find((b) => b.style === "cancel");
          setDialog(null);
          cancelBtn?.onPress?.();
        }}
      >
        <View style={styles.dialogBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => {
              const cancelBtn = dialog?.buttons.find((b) => b.style === "cancel");
              if (cancelBtn || (dialog?.buttons.length ?? 0) <= 1) {
                setDialog(null);
                cancelBtn?.onPress?.();
              }
            }}
          />

          {dialog && (
            <View style={styles.dialogCard}>
              <View style={styles.specularRim} pointerEvents="none" />

              <View style={styles.dialogHeader}>
                <Text style={styles.dialogTitle}>{dialog.title}</Text>
                <PressableScale
                  scaleTo={0.92}
                  haptic="light"
                  style={styles.dialogCloseBtn}
                  onPress={() => {
                    const cancelBtn = dialog.buttons.find((b) => b.style === "cancel");
                    setDialog(null);
                    cancelBtn?.onPress?.();
                  }}
                >
                  <X size={16} color="#94a3b8" />
                </PressableScale>
              </View>

              {dialog.message ? (
                <ScrollView
                  style={styles.dialogMessageScroll}
                  showsVerticalScrollIndicator={false}
                >
                  <Text style={styles.dialogMessage}>{dialog.message}</Text>
                </ScrollView>
              ) : null}

              <View
                style={[
                  styles.dialogActions,
                  dialog.buttons.length > 2 && styles.dialogActionsVertical,
                ]}
              >
                {dialog.buttons.map((btn, idx) => {
                  const isCancel = btn.style === "cancel";
                  const isDestructive = btn.style === "destructive";
                  return (
                    <PressableScale
                      key={`${btn.text || idx}`}
                      scaleTo={0.97}
                      haptic="light"
                      onPress={() => handlePressDialogBtn(btn)}
                      style={[
                        styles.dialogBtn,
                        dialog.buttons.length <= 2 && { flex: 1 },
                        isCancel && styles.dialogBtnCancel,
                        isDestructive && styles.dialogBtnDestructive,
                        !isCancel && !isDestructive && styles.dialogBtnPrimary,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dialogBtnText,
                          isCancel && styles.dialogBtnTextCancel,
                          isDestructive && styles.dialogBtnTextDestructive,
                          !isCancel && !isDestructive && styles.dialogBtnTextPrimary,
                        ]}
                      >
                        {btn.text || "OK"}
                      </Text>
                    </PressableScale>
                  );
                })}
              </View>
            </View>
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  toastLayer: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: Platform.OS === "ios" ? 108 : 98,
    alignItems: "center",
    zIndex: 9999,
  },
  toastPill: {
    width: "100%",
    maxWidth: 440,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#0a1b14",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.48,
    shadowRadius: 18,
    elevation: 12,
  },
  toastTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 1.5,
  },
  toastTitle: {
    fontSize: 12.5,
    fontWeight: "800",
    color: "#f8fafc",
  },
  toastMessage: {
    fontSize: 11.5,
    fontWeight: "500",
    color: "#94a3b8",
    lineHeight: 15,
  },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: "rgba(3, 9, 7, 0.84)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  dialogCard: {
    width: "100%",
    maxWidth: 400,
    borderRadius: 24,
    backgroundColor: "#091511",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    padding: 20,
    gap: 14,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.55,
    shadowRadius: 24,
    elevation: 16,
  },
  specularRim: {
    position: "absolute",
    top: 0,
    left: 24,
    right: 24,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.20)",
  },
  dialogHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  dialogTitle: {
    flex: 1,
    fontSize: 16.5,
    fontWeight: "900",
    color: "#f8fafc",
    letterSpacing: -0.3,
  },
  dialogCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  dialogMessageScroll: {
    maxHeight: 260,
  },
  dialogMessage: {
    fontSize: 13,
    fontWeight: "500",
    color: "#cbd5e1",
    lineHeight: 19,
  },
  dialogActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 2,
  },
  dialogActionsVertical: {
    flexDirection: "column",
  },
  dialogBtn: {
    height: 44,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  dialogBtnCancel: {
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
  },
  dialogBtnPrimary: {
    backgroundColor: "#10b981",
  },
  dialogBtnDestructive: {
    backgroundColor: "rgba(239, 68, 68, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(248, 113, 113, 0.45)",
  },
  dialogBtnText: {
    fontSize: 13,
    fontWeight: "800",
  },
  dialogBtnTextCancel: {
    color: "#cbd5e1",
  },
  dialogBtnTextPrimary: {
    color: "#050b08",
    fontWeight: "900",
  },
  dialogBtnTextDestructive: {
    color: "#fca5a5",
  },
});
