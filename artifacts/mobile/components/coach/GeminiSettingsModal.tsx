import React, { useState } from "react";
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Sparkles,
  X,
  Zap,
} from "lucide-react-native";
import { isValidGeminiApiKey } from "@/services/geminiAi";
import { PressableScale } from "@/components/motion/PressableScale";
import THEME from "@/constants/theme";

interface GeminiSettingsModalProps {
  visible: boolean;
  onClose: () => void;
  geminiKeyInput: string;
  onChangeKeyInput: (val: string) => void;
  isTestingGemini: boolean;
  geminiTestFeedback: string | null;
  onTestKey: () => void;
  onSaveKey: () => void;
}

export function GeminiSettingsModal({
  visible,
  onClose,
  geminiKeyInput,
  onChangeKeyInput,
  isTestingGemini,
  geminiTestFeedback,
  onTestKey,
  onSaveKey,
}: GeminiSettingsModalProps) {
  const [showKey, setShowKey] = useState(false);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.specularRim} pointerEvents="none" />
          <View style={styles.grabberBar} />

          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <View style={styles.sparkleBadge}>
                <Sparkles size={16} color="#38bdf8" />
              </View>
              <Text style={styles.modalTitle}>Google Gemini AI Advisor</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={10}>
              <X size={17} color="#94a3b8" />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
            <Text style={styles.descText}>
              Lumen connects directly to Google Gemini for real-time coaching and food photo vision analysis.
            </Text>

            <PressableScale
              scaleTo={0.97}
              haptic="light"
              style={styles.getFreeKeyBanner}
              onPress={() => Linking.openURL("https://aistudio.google.com/app/apikey")}
            >
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.getFreeKeyTitle}>Get Free Google Gemini Key</Text>
                <Text style={styles.getFreeKeySub}>
                  Open Google AI Studio in browser • Free tier • Takes 30s
                </Text>
              </View>
              <ExternalLink size={16} color="#38bdf8" />
            </PressableScale>

            <View>
              <Text style={styles.fieldLabel}>Active Gemini API Key</Text>
              <View style={styles.keyInputWrap}>
                <TextInput
                  style={styles.keyInput}
                  value={geminiKeyInput}
                  onChangeText={onChangeKeyInput}
                  placeholder="Paste Gemini API Key (AQ. or AIza)..."
                  placeholderTextColor="#64748b"
                  secureTextEntry={!showKey}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Pressable
                  onPress={() => setShowKey((prev) => !prev)}
                  style={styles.eyeBtn}
                  hitSlop={8}
                  accessibilityLabel={showKey ? "Hide API Key" : "Show API Key"}
                >
                  {showKey ? (
                    <EyeOff size={16} color="#94a3b8" />
                  ) : (
                    <Eye size={16} color="#94a3b8" />
                  )}
                </Pressable>
              </View>
            </View>

            {isValidGeminiApiKey(geminiKeyInput) && (
              <View style={[styles.feedbackBox, styles.feedbackSuccess]}>
                <Check size={14} color="#34d399" />
                <Text style={[styles.feedbackText, { color: "#86efac" }]}>
                  Valid Google Gemini API Key format
                </Text>
              </View>
            )}

            {geminiTestFeedback && (
              <View
                style={[
                  styles.feedbackBox,
                  geminiTestFeedback.includes("Connected")
                    ? styles.feedbackSuccess
                    : styles.feedbackInfo,
                ]}
              >
                <Text style={styles.feedbackText}>{geminiTestFeedback}</Text>
              </View>
            )}

            <View style={styles.actionsRow}>
              <PressableScale
                scaleTo={0.96}
                haptic="light"
                style={styles.testKeyBtn}
                onPress={onTestKey}
                disabled={isTestingGemini}
              >
                <Zap size={14} color="#38bdf8" />
                <Text style={styles.testKeyBtnText}>
                  {isTestingGemini ? "Testing..." : "Test Connection"}
                </Text>
              </PressableScale>

              <PressableScale
                scaleTo={0.96}
                haptic="light"
                style={styles.saveKeyBtn}
                onPress={onSaveKey}
              >
                <Check size={14} color="#050b08" strokeWidth={3} />
                <Text style={styles.saveKeyBtnText}>Save Key</Text>
              </PressableScale>
            </View>

            <View style={styles.guideBox}>
              <Text style={styles.guideHeading}>Quick Setup Guide</Text>
              <Text style={styles.guideStep}>1. Tap "Get Free Google Gemini Key" above.</Text>
              <Text style={styles.guideStep}>2. Sign in with Google and click "Create API key".</Text>
              <Text style={styles.guideStep}>3. Copy your key and paste it in the field above.</Text>
              <Text style={styles.guideStep}>4. Tap "Save Key" — Coach and Food Scanner activate right away.</Text>
            </View>

            <View style={styles.modelChipsRow}>
              <View style={styles.modelChip}>
                <Text style={styles.modelChipText}>Model: gemini-flash-lite-latest</Text>
              </View>
              <View style={styles.modelChip}>
                <Text style={styles.modelChipText}>Multi-Turn Memory: Active</Text>
              </View>
            </View>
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
    maxHeight: "86%",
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
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.08)",
    paddingBottom: 12,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  sparkleBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "rgba(56, 189, 248, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: THEME.colors.textOnDarkPrimary,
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
    gap: 14,
  },
  descText: {
    fontSize: 12.5,
    color: THEME.colors.textOnDarkSecondary,
    lineHeight: 18,
  },
  getFreeKeyBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(56, 189, 248, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.34)",
    borderRadius: 14,
    padding: 13,
  },
  getFreeKeyTitle: {
    color: "#38bdf8",
    fontSize: 13,
    fontWeight: "800",
  },
  getFreeKeySub: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    color: THEME.colors.textOnDarkSecondary,
    marginBottom: 6,
  },
  keyInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(6, 15, 12, 0.85)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  keyInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 12.5,
    color: THEME.colors.textOnDarkPrimary,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  eyeBtn: {
    padding: 6,
    marginLeft: 6,
  },
  feedbackBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  feedbackSuccess: {
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderColor: "rgba(16, 185, 129, 0.35)",
  },
  feedbackInfo: {
    backgroundColor: "rgba(56, 189, 248, 0.12)",
    borderColor: "rgba(56, 189, 248, 0.3)",
  },
  feedbackText: {
    fontSize: 11.5,
    color: THEME.colors.textOnDarkPrimary,
    lineHeight: 16,
    flex: 1,
  },
  actionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  testKeyBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    paddingVertical: 12,
    borderRadius: 14,
  },
  testKeyBtnText: {
    fontSize: 12,
    fontWeight: "800",
    color: THEME.colors.textOnDarkPrimary,
  },
  saveKeyBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: THEME.colors.accentGreen,
    paddingVertical: 12,
    borderRadius: 14,
  },
  saveKeyBtnText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#050b08",
  },
  guideBox: {
    backgroundColor: "rgba(6, 15, 12, 0.78)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 14,
    padding: 12,
    gap: 5,
  },
  guideHeading: {
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 11.5,
    fontWeight: "800",
    marginBottom: 2,
  },
  guideStep: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  modelChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  modelChip: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
  },
  modelChipText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: THEME.colors.textOnDarkSecondary,
  },
});
