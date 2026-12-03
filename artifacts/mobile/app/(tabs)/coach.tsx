import { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Platform,
  KeyboardAvoidingView,
  Modal,
  Linking,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import {
  useGetProfile,
  useListConversations,
  useCreateConversation,
  useSendAnthropicMessage,
  getListConversationsQueryKey,
  getGetTodayDashboardQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Brain,
  Send,
  Mic,
  Sparkles,
  User,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  Utensils,
  Moon,
  Activity,
  Smartphone,
  ShieldCheck,
  Plus,
  RefreshCw,
  Check,
  Zap,
  X,
  Key,
  CalendarDays,
  Menu,
  ExternalLink,
} from "lucide-react-native";
import { speakText, stopSpeaking, parseVoiceCommand } from "@/services/voice";
import { showAlert, showToast } from "@/services/appFeedback";
import { useSlideMenu } from "@/context/SlideMenuContext";
import THEME from "@/constants/theme";
import { registerBackHandler } from "@/services/backNavigation";
import { AmbientAtmosphere } from "@/components/AmbientAtmosphere";
import {
  getCoachMessages,
  saveCoachMessage,
  clearCoachMessages,
  CoachMessageRecord,
  formatDateKey,
} from "@/services/db";
import { getCalendarConnection, hasPersistentCalendarSession } from "@/services/googleAuth";
import {
  addDaysToDateKey,
  pullAndReconcileGoogleCalendar,
} from "@/services/googleCalendarService";
import {
  buildFullHealthContextModel,
  extractAndStoreMemories,
  generateLocalCoachResponse,
  HealthContextModel,
} from "@/services/coachMemory";
import {
  askGeminiCoach,
  getGeminiApiKey,
  setGeminiApiKey,
  testGeminiApiKey,
  isValidGeminiApiKey,
  DEFAULT_GEMINI_API_KEY,
} from "@/services/geminiAi";

function FormattedMessage({ content, isUser }: { content: string; isUser: boolean }) {
  if (isUser) {
    return <Text style={[styles.bubbleText, styles.userBubbleText]}>{content}</Text>;
  }

  const lines = content.split("\n");

  return (
    <View style={styles.formattedContainer}>
      {lines.map((line, lIdx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <View key={lIdx} style={{ height: 6 }} />;
        }

        const isBullet = trimmed.startsWith("•") || trimmed.startsWith("- ") || trimmed.startsWith("* ");
        const cleanLine = isBullet ? trimmed.replace(/^(\u2022|\-|\*)\s*/, "") : trimmed;
        const parts = cleanLine.split(/(\*\*[^*]+\*\*)/g);

        return (
          <View key={lIdx} style={isBullet ? styles.bulletRow : styles.lineBlock}>
            {isBullet && <View style={styles.bulletDot} />}
            <Text style={[styles.bubbleText, styles.coachBubbleText, isBullet && styles.bulletText]}>
              {parts.map((part, pIdx) => {
                if (part.startsWith("**") && part.endsWith("**")) {
                  return (
                    <Text key={pIdx} style={styles.boldCoachText}>
                      {part.slice(2, -2)}
                    </Text>
                  );
                }
                return <Text key={pIdx}>{part}</Text>;
              })}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export default function CoachScreen() {
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const qc = useQueryClient();
  const { openLeftMenu } = useSlideMenu();
  const scrollViewRef = useRef<ScrollView>(null);

  const bottomBarClearance = Platform.OS === "ios"
    ? Math.max(insets.bottom + 76, 96)
    : Math.max(insets.bottom + 80, 92);

  const [inputText, setInputText] = useState("");
  const { data: profile } = useGetProfile();
  const { data: conversations } = useListConversations();
  const createConversation = useCreateConversation();
  const sendMessageMutation = useSendAnthropicMessage();

  const [activeConvoId, setActiveConvoId] = useState<number | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [spokenMessageId, setSpokenMessageId] = useState<string | null>(null);
  const [localMessages, setLocalMessages] = useState<Array<CoachMessageRecord>>([]);
  const [isThinking, setIsThinking] = useState(false);

  // Health Context Model & Memory Engine state
  const [healthContext, setHealthContext] = useState<HealthContextModel | null>(null);
  const [showContextRadar, setShowContextRadar] = useState(false);

  // Google Gemini AI Engine State
  const [showGeminiModal, setShowGeminiModal] = useState(false);
  const [geminiKeyInput, setGeminiKeyInput] = useState("");
  const [isTestingGemini, setIsTestingGemini] = useState(false);
  const [geminiTestFeedback, setGeminiTestFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!showGeminiModal) return;
    return registerBackHandler("coach-gemini-modal", 80, () => {
      setShowGeminiModal(false);
      return true;
    });
  }, [showGeminiModal]);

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
            content: `Hello ${ctx.profile.name}! I am Lumen Coach, your personalized bio-intelligence advisor.\n\nMy Memory Engine is connected to your **Nutrition** (${ctx.nutrition.totalCalories} kcal), **Sleep** (${ctx.sleep.durationHours}h), **Activity** (${ctx.activity.steps.toLocaleString()} steps), **Screen Time** (${ctx.screenTime.hoursStr}), and your live **Google Calendar & Health Planner**.\n\nAsk me anything about your biometrics or what you have planned right now and coming up next!`,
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

    // 1. Always rebuild fresh time-aware Schedule + Biometric context before answering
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

    // Immediately render user message and activate thinking indicator
    setLocalMessages((prev) => [...prev, userMsg]);
    setIsThinking(true);

    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 50);

    // Concurrently persist user message and extract memories in the background without delaying AI request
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

    // 3. Primary: High-Speed Streaming Google Gemini AI Engine
    try {
      assistantResponseText = await askGeminiCoach(
        cleanText,
        localMessages.map((m) => ({ role: m.role, content: m.content })),
        currentContext,
        (streamedSoFar) => {
          // As soon as the first token arrives, turn off thinking spinner and start streaming into message bubble!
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
              prev.map((m) => (m.id === assistantMsgId ? { ...m, content: streamedSoFar } : m))
            );
          }
          scrollViewRef.current?.scrollToEnd({ animated: false });
        }
      );
    } catch (geminiErr: any) {
      console.warn("Direct Gemini call returned error, attempting backend/local fallback:", geminiErr);
      
      // Secondary: Try backend server if reachable
      try {
        let targetConvoId = activeConvoId || 1;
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
      // Persist final Assistant Response to SQLite Master Database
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
        } else {
          return [...prev, finalMsg];
        }
      });

      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  };

  const handleMicPress = () => {
    if (isListening) {
      setIsListening(false);
      const mockSpeech = "How is my nutrition and calories today?";
      const result = parseVoiceCommand(mockSpeech);
      handleSend(mockSpeech);
    } else {
      setIsListening(true);
      setTimeout(() => {
        setIsListening(false);
        const mockSpeech = "Give me an AI summary of my progress today.";
        handleSend(mockSpeech);
      }, 2000);
    }
  };

  const toggleSpeakMessage = (messageId: string, content: string) => {
    if (spokenMessageId === messageId) {
      stopSpeaking();
      setSpokenMessageId(null);
    } else {
      setSpokenMessageId(messageId);
      speakText(content, () => setSpokenMessageId(null));
    }
  };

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
      showToast("Empty Key", "Please paste a valid Google Gemini API key from Google AI Studio.", "warn");
      return;
    }
    await setGeminiApiKey(cleanKey);
    showToast("Gemini Key Activated", "Your Google Gemini API key is saved for AI Coach & Food Scanner.", "success");
    setShowGeminiModal(false);
  };

  const handleClearHistory = () => {
    showAlert(
      "Clear Chat History",
      "Reset consultation history? (Your health data and memories remain intact in the database).",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: async () => {
            await clearCoachMessages("1");
            const ctx = healthContext || (await buildFullHealthContextModel());
            const welcomeMsg: CoachMessageRecord = {
              id: `msg-${Date.now()}`,
              conversationId: "1",
              role: "assistant",
              content: `Chat history cleared. I'm ready to assist you based on your live health telemetry (${ctx.nutrition.totalCalories} kcal, ${ctx.activity.steps.toLocaleString()} steps, ${ctx.sleep.durationHours}h sleep).`,
              timestamp: new Date().toISOString(),
            };
            await saveCoachMessage(welcomeMsg);
            setLocalMessages([welcomeMsg]);
          },
        },
      ]
    );
  };

  const suggestedPrompts = [
    {
      text: "Schedule & Next Plans",
      action:
        "Look at my Google Calendar and Health Planner—what do I have scheduled right now and coming up next, and how should I plan my day?",
    },
    { text: "Bio-Intelligence Summary", action: "Give me an AI summary of my progress today." },
    { text: "Nutrition & Macros Status", action: "How is my calorie, protein, and nutrition status today?" },
    { text: "Sleep & Circadian Analysis", action: "How was my sleep recovery and bedtime rhythm?" },
    { text: "Digital Wellbeing & Screen", action: "How is my phone screen time and focus balance today?" },
  ];

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      {/* Ambient atmospheric backlight glow */}
      <AmbientAtmosphere variant="dashboard" />

      {/* Header */}
      <View style={styles.header}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
            <Pressable
              onPress={openLeftMenu}
              style={styles.menuBtn}
              accessibilityLabel="Open Navigation Menu"
            >
              <Menu size={18} color="#f8fafc" />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.logoRow}>
                <Image
                  source={require("../../assets/icon-ui.png")}
                  style={{ width: 24, height: 24, borderRadius: 7 }}
                  resizeMode="cover"
                />
                <Text style={styles.logoText} numberOfLines={1}>Lumen Coach</Text>
              </View>
              <Text style={styles.logoSub} numberOfLines={1}>
                Ground-Truth Memory Engine & Context Model
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Pressable
              style={styles.geminiBadgePill}
              onPress={() => setShowGeminiModal(true)}
              accessibilityLabel="Gemini AI Settings"
            >
              <Sparkles size={11} color="#38bdf8" />
              <Text style={styles.geminiBadgeText}>Gemini AI</Text>
              <View style={styles.geminiActiveDot} />
            </Pressable>

            <Pressable
              onPress={handleClearHistory}
              style={styles.clearBtn}
              accessibilityLabel="Reset Chat"
            >
              <RefreshCw size={14} color="#94a3b8" />
            </Pressable>

            <Pressable onPress={openLeftMenu} accessibilityLabel="Profile Menu">
              <View style={styles.avatarCircleSmall}>
                <Text style={styles.avatarInitialSmall}>
                  {profile?.name ? profile.name[0].toUpperCase() : "L"}
                </Text>
              </View>
            </Pressable>
          </View>
        </View>

        {/* ========================================================= */}
        {/* INTERACTIVE MEMORY ENGINE & CONTEXT RADAR BAR             */}
        {/* ========================================================= */}
        <Pressable
          style={styles.contextPillBar}
          onPress={() => setShowContextRadar(!showContextRadar)}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
            <View style={styles.pulseGreenDot} />
            <Text style={styles.contextPillText} numberOfLines={1}>
              {healthContext
                ? `Memory Engine • Bio + ${
                    healthContext.planner.googleConnected ? "Google Calendar" : "Planner"
                  } (${
                    healthContext.planner.happeningNow.length +
                    healthContext.planner.laterToday.length +
                    healthContext.planner.anytimeToday.length
                  } today)`
                : "Memory Engine Active • 6 Live Telemetry Streams Connected"}
            </Text>
          </View>
          {showContextRadar ? (
            <ChevronUp size={14} color="#10b981" />
          ) : (
            <ChevronDown size={14} color="#10b981" />
          )}
        </Pressable>

        {/* Expandable Live Context Telemetry Radar */}
        {showContextRadar && healthContext && (
          <View style={styles.contextRadarDrawer}>
            <Text style={styles.radarSectionTitle}>LIVE BIO-TELEMETRY & PLANNER SNAPSHOT</Text>

            <View style={styles.radarMetricsGrid}>
              <View style={styles.radarMetricCard}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Utensils size={11} color="#10b981" />
                  <Text style={styles.radarCardLabel}>Nutrition</Text>
                </View>
                <Text style={styles.radarCardVal}>{healthContext.nutrition.totalCalories} kcal</Text>
                <Text style={styles.radarCardSub}>{healthContext.nutrition.totalProtein}g protein</Text>
              </View>

              <View style={styles.radarMetricCard}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Moon size={11} color="#f59e0b" />
                  <Text style={styles.radarCardLabel}>Sleep</Text>
                </View>
                <Text style={styles.radarCardVal}>{healthContext.sleep.durationHours}h</Text>
                <Text style={styles.radarCardSub}>{healthContext.sleep.quality}</Text>
              </View>

              <View style={styles.radarMetricCard}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Activity size={11} color="#06b6d4" />
                  <Text style={styles.radarCardLabel}>Activity</Text>
                </View>
                <Text style={styles.radarCardVal}>{healthContext.activity.steps.toLocaleString()}</Text>
                <Text style={styles.radarCardSub}>{healthContext.activity.activeCaloriesBurned} kcal</Text>
              </View>

              <View style={styles.radarMetricCard}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Smartphone size={11} color="#a855f7" />
                  <Text style={styles.radarCardLabel}>Screen</Text>
                </View>
                <Text style={styles.radarCardVal}>{healthContext.screenTime.hoursStr}</Text>
                <Text style={styles.radarCardSub}>{healthContext.screenTime.status}</Text>
              </View>
            </View>

            {/* Google Calendar & Planner Schedule Context Card */}
            <View style={styles.plannerRadarCard}>
              <View style={styles.plannerRadarHeader}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <CalendarDays size={12} color="#10b981" />
                  <Text style={styles.plannerRadarTitle}>
                    {healthContext.planner.googleConnected
                      ? "GOOGLE CALENDAR & PLANNER SYNCED"
                      : "LOCAL HEALTH PLANNER"}
                  </Text>
                </View>
                <Text style={styles.plannerRadarTime}>
                  {healthContext.planner.currentTimeStr}
                </Text>
              </View>
              <Text style={styles.plannerRadarLine} numberOfLines={1}>
                Now:{" "}
                {healthContext.planner.happeningNow[0]?.title ||
                  "Free right now"}
              </Text>
              <Text style={styles.plannerRadarLine} numberOfLines={1}>
                Next:{" "}
                {healthContext.planner.laterToday[0]
                  ? `${healthContext.planner.laterToday[0].startTime || ""} ${
                      healthContext.planner.laterToday[0].title
                    }`.trim()
                  : healthContext.planner.upcomingDays[0]
                    ? `${healthContext.planner.upcomingDays[0].dateKey}: ${healthContext.planner.upcomingDays[0].title}`
                    : "No upcoming events in the next 7 days"}
              </Text>
            </View>

            {/* Long-Term Memory Vectors */}
            <View style={styles.memoryVectorsSection}>
              <Text style={styles.radarSectionTitle}>
                LEARNED LONG-TERM MEMORIES ({healthContext.memories.length})
              </Text>
              {healthContext.memories.slice(0, 3).map((m) => (
                <View key={m.id} style={styles.memoryItemRow}>
                  <ShieldCheck size={11} color="#10b981" style={{ marginTop: 2 }} />
                  <Text style={styles.memoryFactText} numberOfLines={2}>
                    <Text style={{ color: "#10b981", fontWeight: "bold" }}>
                      [{m.category.toUpperCase()}]:{" "}
                    </Text>
                    {m.keyFact}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </View>

      {/* Main chat window */}
      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {localMessages.map((m, idx) => {
          const isUser = m.role === "user";
          const messageId = m.id || String(idx);
          return (
            <View
              key={messageId}
              style={[
                styles.bubbleContainer,
                isUser ? styles.userBubbleContainer : styles.coachBubbleContainer,
              ]}
            >
              {!isUser && (
                <View style={styles.coachAvatar}>
                  <Brain size={12} color="#10b981" />
                </View>
              )}
              <View style={[styles.bubble, isUser ? styles.userBubble : styles.coachBubble]}>
                <FormattedMessage content={m.content} isUser={isUser} />

                {!isUser && (
                  <Pressable
                    onPress={() => toggleSpeakMessage(messageId, m.content)}
                    style={styles.voiceIndicator}
                  >
                    {spokenMessageId === messageId ? (
                      <VolumeX size={12} color="#10b981" />
                    ) : (
                      <Volume2 size={12} color="#64748b" />
                    )}
                  </Pressable>
                )}
              </View>
              {isUser && (
                <View style={styles.userAvatar}>
                  <User size={12} color="#050b08" />
                </View>
              )}
            </View>
          );
        })}

        {isThinking && (
          <View style={[styles.bubbleContainer, styles.coachBubbleContainer]}>
            <View style={styles.coachAvatar}>
              <Brain size={12} color="#10b981" />
            </View>
            <View
              style={[
                styles.bubble,
                styles.coachBubble,
                { flexDirection: "row", alignItems: "center", gap: 8, paddingBottom: 12 },
              ]}
            >
              <Sparkles size={14} color="#38bdf8" />
              <Text style={[styles.bubbleText, styles.coachBubbleText, { fontStyle: "italic", color: "#94a3b8" }]}>
                Lumen Coach is analyzing your live biometrics with Google Gemini AI...
              </Text>
            </View>
          </View>
        )}

        {/* Suggested Quick Prompts */}
        <View style={styles.suggestions}>
          <Text style={styles.suggestionsTitle}>QUICK BIO-METRIC CONSULTATIONS</Text>
          <View style={styles.suggestionsList}>
            {suggestedPrompts.map((s, idx) => (
              <Pressable
                key={idx}
                style={styles.suggestionCard}
                onPress={() => handleSend(s.action)}
              >
                <Sparkles size={14} color="#10b981" />
                <Text style={styles.suggestionText}>{s.text}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={{ height: 20 }} />
      </ScrollView>

      {/* Input Bar elevated cleanly above floating capsule tab bar */}
      <View style={[styles.inputBar, { paddingBottom: bottomBarClearance }]}>
        <View style={styles.inputInnerRow}>
          <Pressable
            style={[styles.iconBtn, isListening && styles.listeningMic]}
            onPress={handleMicPress}
          >
            <Mic size={18} color={isListening ? "#050b08" : "#94a3b8"} />
          </Pressable>

          <TextInput
            style={styles.textInput}
            placeholder="Ask Lumen Coach anything..."
            placeholderTextColor="#64748b"
            value={inputText}
            onChangeText={setInputText}
            onSubmitEditing={() => handleSend(inputText)}
            returnKeyType="send"
          />

          <Pressable
            style={[styles.sendBtn, !inputText.trim() && { opacity: 0.5 }]}
            onPress={() => handleSend(inputText)}
            disabled={!inputText.trim()}
          >
            <Send size={16} color="#050b08" />
          </Pressable>
        </View>
      </View>

      {/* ========================================================= */}
      {/* MODAL: GEMINI API KEY & MODEL SETTINGS                   */}
      {/* ========================================================= */}
      <Modal visible={showGeminiModal} transparent animationType="slide" onRequestClose={() => setShowGeminiModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.geminiModalContent}>
            <View style={styles.geminiModalHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Sparkles size={18} color="#38bdf8" />
                <Text style={styles.geminiModalTitle}>Google Gemini AI Advisor</Text>
              </View>
              <Pressable onPress={() => setShowGeminiModal(false)}>
                <X size={20} color="#94a3b8" />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ gap: 14, paddingVertical: 10 }}>
              <Text style={styles.geminiModalDesc}>
                Lumen connects directly to Google Gemini to power your personalized bio-intelligence advisor and instant food photo nutrition scanner.
              </Text>

              {/* Get Free Key Action Banner */}
              <Pressable
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  backgroundColor: "rgba(56, 189, 248, 0.12)",
                  borderWidth: 1,
                  borderColor: "rgba(56, 189, 248, 0.35)",
                  borderRadius: 12,
                  padding: 12,
                }}
                onPress={() => Linking.openURL("https://aistudio.google.com/app/apikey")}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ color: "#38bdf8", fontSize: 12, fontWeight: "800" }}>
                    Get Free Google Gemini Key
                  </Text>
                  <Text style={{ color: THEME.colors.textOnDarkSecondary, fontSize: 10, marginTop: 2 }}>
                    Open Google AI Studio in browser • 100% free • Takes 30s
                  </Text>
                </View>
                <ExternalLink size={16} color="#38bdf8" />
              </Pressable>

              <View>
                <Text style={styles.fieldLabel}>Active Gemini API Key</Text>
                <TextInput
                  style={styles.keyInput}
                  value={geminiKeyInput}
                  onChangeText={(text) => {
                    setGeminiKeyInput(text);
                    setGeminiTestFeedback(null);
                  }}
                  placeholder="Paste Gemini API Key (AQ. or AIza)..."
                  placeholderTextColor="#64748b"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              {/* Real-time Format Feedback */}
              {isValidGeminiApiKey(geminiKeyInput) && (
                <View style={[styles.testResultBox, styles.testResultSuccess, { flexDirection: "row", alignItems: "center", gap: 6 }]}>
                  <Check size={13} color="#34d399" />
                  <Text style={[styles.testResultText, { color: "#86efac", flex: 1 }]}>
                    Valid Google Gemini API Key format (Google AI Studio)
                  </Text>
                </View>
              )}

              {geminiTestFeedback && (
                <View style={[styles.testResultBox, geminiTestFeedback.includes("Connected") ? styles.testResultSuccess : styles.testResultInfo]}>
                  <Text style={styles.testResultText}>{geminiTestFeedback}</Text>
                </View>
              )}

              <View style={{ flexDirection: "row", gap: 10 }}>
                <Pressable
                  style={styles.testKeyBtn}
                  onPress={handleTestGeminiKey}
                  disabled={isTestingGemini}
                >
                  <Zap size={14} color="#38bdf8" />
                  <Text style={styles.testKeyBtnText}>
                    {isTestingGemini ? "Testing..." : "Test Connection"}
                  </Text>
                </Pressable>

                <Pressable style={styles.saveKeyBtn} onPress={handleSaveGeminiKey}>
                  <Check size={14} color="#050b08" strokeWidth={3} />
                  <Text style={styles.saveKeyBtnText}>Save Key</Text>
                </Pressable>
              </View>

              <View style={{ backgroundColor: "rgba(6, 15, 12, 0.72)", borderWidth: 1, borderColor: "rgba(255, 255, 255, 0.08)", borderRadius: 10, padding: 10, gap: 4 }}>
                <Text style={{ color: THEME.colors.textOnDarkPrimary, fontSize: 10, fontWeight: "700" }}>Quick Setup Guide:</Text>
                <Text style={{ color: THEME.colors.textOnDarkSecondary, fontSize: 9 }}>1. Tap "Get Free Google Gemini Key" above.</Text>
                <Text style={{ color: THEME.colors.textOnDarkSecondary, fontSize: 9 }}>2. Sign in with Google and click "Create API key".</Text>
                <Text style={{ color: THEME.colors.textOnDarkSecondary, fontSize: 9 }}>3. Copy your key (starts with AIzaSy...) and paste it above.</Text>
                <Text style={{ color: THEME.colors.textOnDarkSecondary, fontSize: 9 }}>4. Tap "Save Key" — Coach chat and food scanner work immediately!</Text>
              </View>

              <View style={styles.modelBadgeRow}>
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
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.bgSolid,
  },
  header: {
    paddingTop: Platform.OS === "ios" ? 52 : 36,
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.08)",
    backgroundColor: "rgba(5, 11, 8, 0.96)",
  },
  menuBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
    alignItems: "center",
    justifyContent: "center",
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  logoBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: "rgba(16, 185, 129, 0.15)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: {
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 18,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  logoSub: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 11,
    marginTop: 2,
    fontWeight: "600",
  },
  clearBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarCircleSmall: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderWidth: 1.5,
    borderColor: THEME.colors.accentGreen,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitialSmall: {
    color: THEME.colors.accentGreen,
    fontSize: 13,
    fontWeight: "bold",
  },
  contextPillBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(16, 185, 129, 0.09)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.24)",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 10,
  },
  pulseGreenDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: THEME.colors.accentGreen,
  },
  contextPillText: {
    color: THEME.colors.accentGreen,
    fontSize: 11,
    fontWeight: "700",
  },
  contextRadarDrawer: {
    backgroundColor: "rgba(9, 20, 16, 0.94)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
    padding: 12,
    marginTop: 8,
  },
  radarSectionTitle: {
    fontSize: 9,
    fontWeight: "800",
    color: THEME.colors.textOnDarkSecondary,
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  radarMetricsGrid: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 10,
  },
  radarMetricCard: {
    flex: 1,
    backgroundColor: "rgba(6, 15, 12, 0.72)",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    padding: 8,
  },
  radarCardLabel: {
    color: THEME.colors.cardTextSecondary,
    fontSize: 9,
    fontWeight: "700",
  },
  radarCardVal: {
    color: THEME.colors.cardTextPrimary,
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2,
  },
  radarCardSub: {
    color: THEME.colors.cardTextTertiary,
    fontSize: 9,
    marginTop: 1,
  },
  plannerRadarCard: {
    backgroundColor: "rgba(16, 185, 129, 0.08)",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.24)",
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
    gap: 3,
  },
  plannerRadarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  plannerRadarTitle: {
    color: "#34d399",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  plannerRadarTime: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 9.5,
    fontWeight: "700",
  },
  plannerRadarLine: {
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 11,
    fontWeight: "600",
  },
  memoryVectorsSection: {
    borderTopWidth: 1,
    borderTopColor: "rgba(200, 218, 210, 0.15)",
    paddingTop: 8,
    gap: 5,
  },
  memoryItemRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
  },
  memoryFactText: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 11,
    flex: 1,
    lineHeight: 15,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 20,
    gap: 12,
  },
  bubbleContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    width: "100%",
  },
  userBubbleContainer: {
    alignSelf: "flex-end",
    justifyContent: "flex-end",
    maxWidth: "85%",
  },
  coachBubbleContainer: {
    alignSelf: "flex-start",
    width: "100%",
    maxWidth: "100%",
  },
  coachAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(232, 241, 237, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(200, 218, 210, 0.3)",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  userAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: THEME.colors.accentGreen,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  bubble: {
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    position: "relative",
  },
  userBubble: {
    backgroundColor: "rgba(16, 185, 129, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.35)",
    borderBottomRightRadius: 4,
    flexShrink: 1,
  },
  coachBubble: {
    backgroundColor: THEME.colors.cardBg,
    borderWidth: 1,
    borderColor: THEME.colors.cardBorder,
    borderTopColor: "rgba(255, 255, 255, 0.14)",
    borderBottomLeftRadius: 4,
    paddingBottom: 26,
    paddingRight: 32,
    flex: 1,
    flexShrink: 1,
    ...THEME.shadows.cardLight,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 21,
    flexWrap: "wrap",
  },
  userBubbleText: {
    color: "#f8fafc",
    fontWeight: "600",
  },
  coachBubbleText: {
    color: THEME.colors.cardTextPrimary,
  },
  formattedContainer: {
    gap: 4,
    width: "100%",
  },
  lineBlock: {
    width: "100%",
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    width: "100%",
    paddingLeft: 2,
  },
  bulletDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: THEME.colors.accentGreen,
    marginTop: 8,
  },
  bulletText: {
    flex: 1,
    flexShrink: 1,
  },
  boldCoachText: {
    fontWeight: "700",
    color: THEME.colors.cardTextPrimary,
  },
  voiceIndicator: {
    position: "absolute",
    right: 12,
    bottom: 8,
  },
  suggestions: {
    marginTop: 20,
    gap: 10,
  },
  suggestionsTitle: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  suggestionsList: {
    gap: 8,
  },
  suggestionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: THEME.colors.cardBg,
    borderWidth: 1,
    borderColor: THEME.colors.cardBorder,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 12,
    ...THEME.shadows.cardLight,
  },
  suggestionText: {
    color: THEME.colors.cardTextPrimary,
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
    flexShrink: 1,
  },
  inputBar: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.08)",
    backgroundColor: "rgba(5, 11, 8, 0.96)",
    paddingTop: 10,
    paddingHorizontal: 14,
  },
  inputInnerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  textInput: {
    flex: 1,
    height: 44,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 22,
    paddingHorizontal: 16,
    color: "#f8fafc",
    fontSize: 14,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
  },
  listeningMic: {
    backgroundColor: THEME.colors.accentGreen,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: THEME.colors.accentGreen,
    alignItems: "center",
    justifyContent: "center",
  },

  // Gemini AI Badge & Modal Styles
  geminiBadgePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(16, 185, 129, 0.15)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.35)",
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 12,
  },
  geminiBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: THEME.colors.accentGreen,
    letterSpacing: 0.3,
  },
  geminiActiveDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: THEME.colors.accentGreen,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(2, 6, 4, 0.8)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  geminiModalContent: {
    backgroundColor: "#091410",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 24,
    padding: 20,
    width: "100%",
    maxWidth: 480,
    maxHeight: "85%",
  },
  geminiModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.08)",
    paddingBottom: 12,
  },
  geminiModalTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: THEME.colors.textOnDarkPrimary,
  },
  geminiModalDesc: {
    fontSize: 11,
    color: THEME.colors.textOnDarkSecondary,
    lineHeight: 16,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: THEME.colors.textOnDarkSecondary,
    marginBottom: 4,
  },
  keyInput: {
    backgroundColor: "rgba(6, 15, 12, 0.78)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 12,
    color: THEME.colors.textOnDarkPrimary,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  testResultBox: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  testResultSuccess: {
    backgroundColor: "rgba(16, 185, 129, 0.15)",
    borderColor: "rgba(16, 185, 129, 0.35)",
  },
  testResultInfo: {
    backgroundColor: "rgba(56, 189, 248, 0.12)",
    borderColor: "rgba(56, 189, 248, 0.3)",
  },
  testResultText: {
    fontSize: 11,
    color: THEME.colors.textOnDarkPrimary,
    lineHeight: 15,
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
    paddingVertical: 10,
    borderRadius: 12,
  },
  testKeyBtnText: {
    fontSize: 11,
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
    paddingVertical: 10,
    borderRadius: 12,
  },
  saveKeyBtnText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#050b08",
  },
  modelBadgeRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  modelChip: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
  },
  modelChipText: {
    fontSize: 9,
    fontWeight: "700",
    color: THEME.colors.textOnDarkSecondary,
  },
});
