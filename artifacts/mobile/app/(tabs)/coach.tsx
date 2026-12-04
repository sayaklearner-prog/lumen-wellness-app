import { useCallback, useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import {
  useListConversations,
  useSendAnthropicMessage,
} from "@workspace/api-client-react";
import {
  ChevronRight,
  Menu,
  Mic,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react-native";
import { speakText, stopSpeaking } from "@/services/voice";
import { showAlert, showToast } from "@/services/appFeedback";
import { useSlideMenu } from "@/context/SlideMenuContext";
import THEME from "@/constants/theme";
import { registerBackHandler } from "@/services/backNavigation";
import { AmbientAtmosphere } from "@/components/AmbientAtmosphere";
import { PressableScale } from "@/components/motion/PressableScale";
import {
  CoachBriefHero,
  COACH_PROMPT_PRESETS,
} from "@/components/coach/CoachBriefHero";
import {
  CoachMessageBubble,
  CoachThinkingBubble,
} from "@/components/coach/CoachMessageBubble";
import { CoachTelemetrySheet } from "@/components/coach/CoachTelemetrySheet";
import { GeminiSettingsModal } from "@/components/coach/GeminiSettingsModal";
import {
  CoachMessageRecord,
  clearCoachMessages,
  formatDateKey,
  getCoachMessages,
  saveCoachMessage,
} from "@/services/db";
import {
  getCalendarConnection,
  hasPersistentCalendarSession,
} from "@/services/googleAuth";
import {
  addDaysToDateKey,
  pullAndReconcileGoogleCalendar,
} from "@/services/googleCalendarService";
import {
  HealthContextModel,
  buildFullHealthContextModel,
  extractAndStoreMemories,
  generateLocalCoachResponse,
} from "@/services/coachMemory";
import {
  askGeminiCoach,
  getGeminiApiKey,
  isValidGeminiApiKey,
  setGeminiApiKey,
  testGeminiApiKey,
} from "@/services/geminiAi";

const EXTRA_PROMPT_CHIP = {
  id: "wellbeing",
  label: "Digital Wellbeing",
  accent: "#38bdf8",
  action: "How is my phone screen time and focus balance today?",
};

export default function CoachScreen() {
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const { openLeftMenu } = useSlideMenu();
  const scrollViewRef = useRef<ScrollView>(null);

  // Float composer cleanly above the FloatingCapsuleTabBar
  const bottomBarClearance =
    Platform.OS === "ios"
      ? Math.max(insets.bottom + 76, 90)
      : Math.max(insets.bottom + 74, 88);

  const [inputText, setInputText] = useState("");
  const [inputFocused, setInputFocused] = useState(false);
  const { data: conversations } = useListConversations();
  const sendMessageMutation = useSendAnthropicMessage();

  const [activeConvoId, setActiveConvoId] = useState<number | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [spokenMessageId, setSpokenMessageId] = useState<string | null>(null);
  const [localMessages, setLocalMessages] = useState<Array<CoachMessageRecord>>([]);
  const [isThinking, setIsThinking] = useState(false);

  // Health Context Model & Memory Engine state
  const [healthContext, setHealthContext] = useState<HealthContextModel | null>(null);
  const [showTelemetrySheet, setShowTelemetrySheet] = useState(false);

  // Google Gemini AI Engine State
  const [showGeminiModal, setShowGeminiModal] = useState(false);
  const [geminiKeyInput, setGeminiKeyInput] = useState("");
  const [isTestingGemini, setIsTestingGemini] = useState(false);
  const [geminiTestFeedback, setGeminiTestFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!showGeminiModal && !showTelemetrySheet) return;
    return registerBackHandler("coach-modals", 80, () => {
      if (showGeminiModal) {
        setShowGeminiModal(false);
        return true;
      }
      if (showTelemetrySheet) {
        setShowTelemetrySheet(false);
        return true;
      }
      return false;
    });
  }, [showGeminiModal, showTelemetrySheet]);

  // Initialize master SQLite chat history & telemetry context
  useEffect(() => {
    async function initChatAndContext() {
      try {
        const currentKey = await getGeminiApiKey();
        if (currentKey) {
          setGeminiKeyInput(currentKey);
        }

        const ctx = await buildFullHealthContextModel();
        setHealthContext(ctx);

        const storedMsgs = await getCoachMessages("1");
        if (storedMsgs && storedMsgs.length > 0) {
          setLocalMessages(storedMsgs);
        } else {
          const welcomeMsg: CoachMessageRecord = {
            id: `msg-${Date.now()}`,
            conversationId: "1",
            role: "assistant",
            content: `Hello ${ctx.profile.name}! I am **Lumen Coach**, your personalized bio-intelligence advisor.\n\nMy Memory Engine is synced with your live **Nutrition** (${ctx.nutrition.totalCalories} kcal), **Sleep** (${ctx.sleep.durationHours}h), **Activity** (${ctx.activity.steps.toLocaleString()} steps), **Screen Time** (${ctx.screenTime.hoursStr}), and your **Google Calendar & Health Planner**.\n\nTap a consultation card above or ask me anything below!`,
            timestamp: new Date().toISOString(),
          };
          await saveCoachMessage(welcomeMsg);
          setLocalMessages([welcomeMsg]);
        }
      } catch (err) {
        console.warn("Failed to load coach context / messages:", err);
      }
    }
    initChatAndContext();
  }, []);

  // Refresh live schedule & biometric context whenever Coach tab focuses (and silently sync GCal if stale)
  useEffect(() => {
    if (!isFocused) return;
    let active = true;
    async function refreshOnFocus() {
      try {
        const fresh = await buildFullHealthContextModel();
        if (active) setHealthContext(fresh);

        const conn = await getCalendarConnection().catch(() => null);
        if (conn && hasPersistentCalendarSession(conn)) {
          const lastMs = conn.lastSyncAt ? new Date(conn.lastSyncAt).getTime() : 0;
          if (!lastMs || Date.now() - lastMs > 2 * 60 * 1000) {
            const todayKey = formatDateKey();
            await pullAndReconcileGoogleCalendar(
              todayKey,
              addDaysToDateKey(todayKey, 7),
              conn
            );
            if (active) {
              const afterSync = await buildFullHealthContextModel();
              if (active) setHealthContext(afterSync);
            }
          }
        }
      } catch {}
    }
    refreshOnFocus();
    return () => {
      active = false;
    };
  }, [isFocused]);

  // Auto-select or create conversation
  useEffect(() => {
    if (!activeConvoId && Array.isArray(conversations) && conversations.length > 0) {
      setActiveConvoId(conversations[0].id);
    }
  }, [conversations, activeConvoId]);

  const handleSend = async (text: string) => {
    if (!text.trim()) return;
    const cleanText = text.trim();
    setInputText("");

    // 1. Rebuild fresh time-aware Schedule + Biometric context before answering
    const currentContext = await buildFullHealthContextModel();
    setHealthContext(currentContext);

    // 2. Prepare user message and assistant placeholder
    const userMsgId = `u-${Date.now()}`;
    const userMsg: CoachMessageRecord = {
      id: userMsgId,
      conversationId: "1",
      role: "user",
      content: cleanText,
      timestamp: new Date().toISOString(),
    };

    const assistantMsgId = `a-${Date.now()}`;
    let hasCreatedAssistantBubble = false;

    setLocalMessages((prev) => [...prev, userMsg]);
    setIsThinking(true);

    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 50);

    saveCoachMessage(userMsg).catch((e) => console.warn("Save user msg error:", e));
    extractAndStoreMemories(cleanText, currentContext)
      .then(async (extracted) => {
        if (extracted) {
          const updatedCtx = await buildFullHealthContextModel();
          setHealthContext(updatedCtx);
        }
      })
      .catch((e) => console.warn("Extract memory error:", e));

    let assistantResponseText = "";

    // 3. Primary: Streaming Google Gemini AI Engine
    try {
      assistantResponseText = await askGeminiCoach(
        cleanText,
        localMessages.map((m) => ({ role: m.role, content: m.content })),
        currentContext,
        (streamedSoFar) => {
          setIsThinking(false);
          if (!hasCreatedAssistantBubble) {
            hasCreatedAssistantBubble = true;
            setLocalMessages((prev) => [
              ...prev,
              {
                id: assistantMsgId,
                conversationId: "1",
                role: "assistant",
                content: streamedSoFar,
                timestamp: new Date().toISOString(),
              },
            ]);
          } else {
            setLocalMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, content: streamedSoFar } : m
              )
            );
          }
          scrollViewRef.current?.scrollToEnd({ animated: false });
        }
      );
    } catch (geminiErr: any) {
      console.warn(
        "Direct Gemini call returned error, attempting backend/local fallback:",
        geminiErr
      );

      // Secondary: Backend server fallback
      try {
        const targetConvoId = activeConvoId || 1;
        const augmentedPrompt = `${cleanText}\n\n[CURRENT USER BIO-METRICS CONTEXT]:\n${currentContext.compiledTelemetrySnapshot}`;

        const res = await sendMessageMutation.mutateAsync({
          conversationId: String(targetConvoId),
          data: { content: augmentedPrompt },
        });

        if (res && (res as any).content) {
          assistantResponseText = (res as any).content;
        } else {
          assistantResponseText = generateLocalCoachResponse(
            cleanText,
            currentContext,
            localMessages.map((m) => ({ role: m.role, content: m.content }))
          );
        }
      } catch (backendErr) {
        // Tertiary offline fallback: Local Neural-Heuristic Context Model
        console.log("Using Local Context Memory Model for coach answer:", backendErr);
        assistantResponseText = generateLocalCoachResponse(
          cleanText,
          currentContext,
          localMessages.map((m) => ({ role: m.role, content: m.content }))
        );
      }
    } finally {
      setIsThinking(false);
      const finalMsg: CoachMessageRecord = {
        id: assistantMsgId,
        conversationId: "1",
        role: "assistant",
        content: assistantResponseText,
        timestamp: new Date().toISOString(),
      };
      await saveCoachMessage(finalMsg);

      setLocalMessages((prev) => {
        const exists = prev.some((m) => m.id === assistantMsgId);
        if (exists) {
          return prev.map((m) => (m.id === assistantMsgId ? finalMsg : m));
        }
        return [...prev, finalMsg];
      });

      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  };

  const handleMicPress = () => {
    if (isListening) {
      setIsListening(false);
      return;
    }

    // Use Web Speech API when available in browser/WebView; fallback cleanly otherwise
    const SpeechRec =
      typeof window !== "undefined"
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (SpeechRec) {
      try {
        const recognition = new SpeechRec();
        recognition.lang = "en-US";
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        setIsListening(true);

        recognition.onresult = (event: any) => {
          setIsListening(false);
          const transcript = event?.results?.[0]?.[0]?.transcript;
          if (transcript) {
            handleSend(transcript);
          }
        };
        recognition.onerror = () => {
          setIsListening(false);
          handleSend("Give me an AI summary of my progress today.");
        };
        recognition.onend = () => {
          setIsListening(false);
        };
        recognition.start();
        return;
      } catch {
        setIsListening(false);
      }
    }

    setIsListening(true);
    setTimeout(() => {
      setIsListening(false);
      handleSend("Give me an AI summary of my progress today.");
    }, 1400);
  };

  const toggleSpeakMessage = useCallback(
    (messageId: string, content: string) => {
      if (spokenMessageId === messageId) {
        stopSpeaking();
        setSpokenMessageId(null);
      } else {
        setSpokenMessageId(messageId);
        speakText(content, () => setSpokenMessageId(null));
      }
    },
    [spokenMessageId]
  );

  const handleTestGeminiKey = async () => {
    setIsTestingGemini(true);
    setGeminiTestFeedback(null);
    try {
      const res = await testGeminiApiKey(geminiKeyInput);
      setGeminiTestFeedback(res.message);
      if (res.success) {
        await setGeminiApiKey(geminiKeyInput);
      }
    } catch (e: any) {
      setGeminiTestFeedback("Error: " + e.message);
    } finally {
      setIsTestingGemini(false);
    }
  };

  const handleSaveGeminiKey = async () => {
    const cleanKey = geminiKeyInput.trim();
    if (!cleanKey) {
      showToast(
        "Empty Key",
        "Please paste a valid Google Gemini API key from Google AI Studio.",
        "warn"
      );
      return;
    }
    await setGeminiApiKey(cleanKey);
    showToast(
      "Gemini Key Activated",
      "Your Google Gemini API key is saved for AI Coach & Food Scanner.",
      "success"
    );
    setShowGeminiModal(false);
  };

  const handleClearHistory = () => {
    showAlert(
      "Reset Coach Chat",
      "Start a fresh conversation? Your biometrics, calendar, and learned memories stay intact.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: async () => {
            await clearCoachMessages("1");
            const ctx = healthContext || (await buildFullHealthContextModel());
            const welcomeMsg: CoachMessageRecord = {
              id: `msg-${Date.now()}`,
              conversationId: "1",
              role: "assistant",
              content: `Fresh session ready! Live telemetry active (**${ctx.nutrition.totalCalories} kcal**, **${ctx.activity.steps.toLocaleString()} steps**, **${ctx.sleep.durationHours}h sleep**). What should we focus on next?`,
              timestamp: new Date().toISOString(),
            };
            await saveCoachMessage(welcomeMsg);
            setLocalMessages([welcomeMsg]);
          },
        },
      ]
    );
  };

  const isFreshConversation = localMessages.length <= 1;
  const horizontalPromptChips = [
    ...COACH_PROMPT_PRESETS.map((p) => ({
      id: p.id,
      label: p.label,
      accent: p.accent,
      action: p.action,
    })),
    EXTRA_PROMPT_CHIP,
  ];

  const todayEventCount = healthContext
    ? healthContext.planner.happeningNow.length +
      healthContext.planner.laterToday.length +
      healthContext.planner.anytimeToday.length
    : 0;

  const handleCopiedToast = useCallback(() => {
    showToast("Copied", "Coach response copied to clipboard.", "info");
  }, []);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      {/* Ambient Obsidian atmospheric backlight glow */}
      <AmbientAtmosphere variant="dashboard" />

      {/* Clean Obsidian Top Bar */}
      <View style={styles.topBar}>
        <PressableScale
          scaleTo={0.94}
          haptic="light"
          onPress={openLeftMenu}
          style={styles.menuBtn}
          accessibilityLabel="Open Navigation Menu"
        >
          <Menu size={19} color="#10b981" />
        </PressableScale>

        <View style={styles.titleLockup}>
          <Text style={styles.kickerTitle} numberOfLines={1}>
            BIO-INTELLIGENCE ENGINE
          </Text>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Lumen Coach
          </Text>
        </View>

        <View style={styles.headerActions}>
          <PressableScale
            scaleTo={0.95}
            haptic="light"
            style={styles.geminiPillBtn}
            onPress={() => setShowGeminiModal(true)}
            accessibilityLabel="Gemini AI Settings"
          >
            <Sparkles size={12} color="#38bdf8" />
            <Text style={styles.geminiPillText}>Gemini</Text>
            <View style={styles.geminiActiveDot} />
          </PressableScale>

          <PressableScale
            scaleTo={0.94}
            haptic="light"
            onPress={handleClearHistory}
            style={styles.resetIconBtn}
            accessibilityLabel="Reset Chat"
          >
            <RefreshCw size={15} color="#94a3b8" />
          </PressableScale>
        </View>
      </View>

      {/* Single-Line Live Telemetry & Memory Ribbon (opens Obsidian Bottom Sheet) */}
      <PressableScale
        scaleTo={0.985}
        haptic="selection"
        style={styles.telemetryRibbon}
        onPress={() => setShowTelemetrySheet(true)}
      >
        <View style={styles.telemetryLeft}>
          <View style={styles.pulseGreenDot} />
          <Text style={styles.telemetryText} numberOfLines={1}>
            {healthContext
              ? `Memory Engine • ${healthContext.nutrition.totalCalories} kcal · ${healthContext.activity.steps.toLocaleString()} steps · ${
                  healthContext.planner.googleConnected ? "GCal" : "Planner"
                } (${todayEventCount})`
              : "Memory Engine • Connecting 6 live biometric streams..."}
          </Text>
        </View>
        <View style={styles.inspectBadge}>
          <Text style={styles.inspectText}>Radar</Text>
          <ChevronRight size={13} color="#34d399" />
        </View>
      </PressableScale>

      {/* Chat Messages + Zero-State Brief Hero */}
      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {isFreshConversation && (
          <CoachBriefHero
            healthContext={healthContext}
            onSelectPrompt={handleSend}
            onInspectTelemetry={() => setShowTelemetrySheet(true)}
          />
        )}

        {localMessages.map((m, idx) => (
          <CoachMessageBubble
            key={m.id || String(idx)}
            message={m}
            isSpeaking={spokenMessageId === (m.id || String(idx))}
            onToggleSpeak={toggleSpeakMessage}
            onCopied={handleCopiedToast}
          />
        ))}

        {isThinking && <CoachThinkingBubble />}
      </ScrollView>

      {/* Bottom Floating Quick Chips (when active) + Floating Glass Composer */}
      <View style={[styles.composerDock, { paddingBottom: bottomBarClearance }]}>
        {!isFreshConversation && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickChipsRow}
            keyboardShouldPersistTaps="handled"
          >
            {horizontalPromptChips.map((chip) => (
              <PressableScale
                key={chip.id}
                scaleTo={0.95}
                haptic="selection"
                style={styles.quickChipPill}
                onPress={() => handleSend(chip.action)}
              >
                <View style={[styles.chipDot, { backgroundColor: chip.accent }]} />
                <Text style={styles.quickChipText}>{chip.label}</Text>
              </PressableScale>
            ))}
          </ScrollView>
        )}

        <View
          style={[
            styles.composerCapsule,
            inputFocused && styles.composerCapsuleFocused,
          ]}
        >
          <View style={styles.composerSpecularRim} pointerEvents="none" />

          <PressableScale
            scaleTo={0.92}
            haptic="light"
            style={[styles.micBtn, isListening && styles.micBtnListening]}
            onPress={handleMicPress}
            accessibilityLabel={isListening ? "Stop voice prompt" : "Voice briefing"}
          >
            <Mic size={17} color={isListening ? "#050b08" : "#94a3b8"} />
          </PressableScale>

          <TextInput
            style={styles.composerInput}
            placeholder={
              isListening ? "Listening for your voice..." : "Ask Lumen Coach anything..."
            }
            placeholderTextColor="#64748b"
            value={inputText}
            onChangeText={setInputText}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            multiline
            maxLength={1500}
            returnKeyType="send"
            onKeyPress={(e: any) => {
              if (
                Platform.OS === "web" &&
                e?.nativeEvent?.key === "Enter" &&
                !e?.shiftKey &&
                !e?.nativeEvent?.shiftKey
              ) {
                e.preventDefault?.();
                if (inputText.trim()) {
                  handleSend(inputText);
                }
              }
            }}
            onSubmitEditing={() => {
              if (Platform.OS !== "web" || inputText.trim()) {
                handleSend(inputText);
              }
            }}
          />

          <PressableScale
            scaleTo={0.92}
            haptic="light"
            style={[
              styles.sendBtn,
              !inputText.trim() && styles.sendBtnDisabled,
            ]}
            onPress={() => handleSend(inputText)}
            disabled={!inputText.trim()}
            accessibilityLabel="Send message"
          >
            <Send
              size={15}
              color={inputText.trim() ? "#050b08" : "#64748b"}
              strokeWidth={2.4}
            />
          </PressableScale>
        </View>
      </View>

      {/* Live Bio-Telemetry & Memory Bottom Sheet */}
      <CoachTelemetrySheet
        visible={showTelemetrySheet}
        onClose={() => setShowTelemetrySheet(false)}
        healthContext={healthContext}
        onOpenGeminiSettings={() => setShowGeminiModal(true)}
      />

      {/* Google Gemini AI Key & Model Sheet */}
      <GeminiSettingsModal
        visible={showGeminiModal}
        onClose={() => setShowGeminiModal(false)}
        geminiKeyInput={geminiKeyInput}
        onChangeKeyInput={(text) => {
          setGeminiKeyInput(text);
          setGeminiTestFeedback(null);
        }}
        isTestingGemini={isTestingGemini}
        geminiTestFeedback={geminiTestFeedback}
        onTestKey={handleTestGeminiKey}
        onSaveKey={handleSaveGeminiKey}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.bgSolid,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: Platform.OS === "ios" ? 56 : 40,
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 10,
  },
  menuBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  titleLockup: {
    flex: 1,
    minWidth: 0,
  },
  kickerTitle: {
    color: "#34d399",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.0,
  },
  headerTitle: {
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: -0.3,
    marginTop: 1,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  geminiPillBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(56, 189, 248, 0.11)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.30)",
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  geminiPillText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#e0f2fe",
    letterSpacing: 0.2,
  },
  geminiActiveDot: {
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
    backgroundColor: "#10b981",
  },
  resetIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  telemetryRibbon: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: "rgba(9, 20, 16, 0.88)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.24)",
    gap: 8,
  },
  telemetryLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flex: 1,
    minWidth: 0,
  },
  pulseGreenDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: "#10b981",
  },
  telemetryText: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 11.5,
    fontWeight: "600",
    flex: 1,
  },
  inspectBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  inspectText: {
    color: "#34d399",
    fontSize: 10.5,
    fontWeight: "800",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 18,
    gap: 12,
  },
  composerDock: {
    paddingTop: 6,
    backgroundColor: "transparent",
  },
  quickChipsRow: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 8,
  },
  quickChipPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(9, 20, 16, 0.90)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.11)",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  quickChipText: {
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 11.5,
    fontWeight: "700",
  },
  composerCapsule: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginHorizontal: 14,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 26,
    backgroundColor: "rgba(10, 21, 17, 0.95)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    gap: 8,
    overflow: "hidden",
    ...THEME.shadows.card,
  },
  composerCapsuleFocused: {
    borderColor: "rgba(16, 185, 129, 0.48)",
  },
  composerSpecularRim: {
    position: "absolute",
    top: 0,
    left: 24,
    right: 24,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
  },
  micBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
    alignItems: "center",
    justifyContent: "center",
  },
  micBtnListening: {
    backgroundColor: THEME.colors.accentGreen,
    borderColor: "#34d399",
  },
  composerInput: {
    flex: 1,
    minHeight: 36,
    maxHeight: 112,
    paddingHorizontal: 4,
    paddingTop: Platform.OS === "ios" ? 8 : 7,
    paddingBottom: Platform.OS === "ios" ? 8 : 7,
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 14,
    lineHeight: 20,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: THEME.colors.accentGreen,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
});
