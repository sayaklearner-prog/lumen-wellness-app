import React, { memo, useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Brain, Check, Copy, Sparkles, User, Volume2, VolumeX } from "lucide-react-native";
import { CoachMessageRecord } from "@/services/db";
import { FadeGlideView } from "@/components/motion/FadeGlideView";
import THEME from "@/constants/theme";

function copyTextSafe(text: string): boolean {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
    return true;
  }
  if (typeof document !== "undefined") {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      return true;
    } catch {}
  }
  return false;
}

function formatMessageTime(iso?: string): string {
  if (!iso) return "";
  try {
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return "";
    return dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function renderInlineFormatted(text: string, isUser: boolean) {
  // Split **bold** and `code` spans cleanly
  const segments = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return segments.map((part, pIdx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <Text
          key={pIdx}
          style={[styles.boldCoachText, isUser && styles.boldUserText]}
        >
          {part.slice(2, -2)}
        </Text>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <Text key={pIdx} style={styles.inlineCodeText}>
          {" "}
          {part.slice(1, -1)}{" "}
        </Text>
      );
    }
    return <Text key={pIdx}>{part}</Text>;
  });
}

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

        if (/^---+$/.test(trimmed)) {
          return <View key={lIdx} style={styles.markdownRule} />;
        }

        const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
        if (headingMatch) {
          return (
            <View key={lIdx} style={styles.headingBlock}>
              <Text style={styles.markdownHeading}>
                {renderInlineFormatted(headingMatch[2]!, false)}
              </Text>
            </View>
          );
        }

        const numberedMatch = trimmed.match(/^(\d+\.)\s+(.+)$/);
        if (numberedMatch) {
          return (
            <View key={lIdx} style={styles.bulletRow}>
              <Text style={styles.numberBullet}>{numberedMatch[1]}</Text>
              <Text style={[styles.bubbleText, styles.coachBubbleText, styles.bulletText]}>
                {renderInlineFormatted(numberedMatch[2]!, false)}
              </Text>
            </View>
          );
        }

        const isBullet =
          trimmed.startsWith("•") || trimmed.startsWith("- ") || trimmed.startsWith("* ");
        const cleanLine = isBullet ? trimmed.replace(/^(\u2022|\-|\*)\s*/, "") : trimmed;

        return (
          <View key={lIdx} style={isBullet ? styles.bulletRow : styles.lineBlock}>
            {isBullet && <View style={styles.bulletDot} />}
            <Text style={[styles.bubbleText, styles.coachBubbleText, isBullet && styles.bulletText]}>
              {renderInlineFormatted(cleanLine, false)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

interface CoachMessageBubbleProps {
  message: CoachMessageRecord;
  isSpeaking: boolean;
  onToggleSpeak: (messageId: string, content: string) => void;
  onCopied?: (content: string) => void;
}

export const CoachMessageBubble = memo(function CoachMessageBubble({
  message,
  isSpeaking,
  onToggleSpeak,
  onCopied,
}: CoachMessageBubbleProps) {
  const isUser = message.role === "user";
  const [justCopied, setJustCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopy = () => {
    copyTextSafe(message.content);
    setJustCopied(true);
    onCopied?.(message.content);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setJustCopied(false), 1800);
  };

  const timeLabel = formatMessageTime(message.timestamp);

  return (
    <FadeGlideView triggerKey={message.id} distance={6} duration={180}>
      <View
        style={[
          styles.bubbleContainer,
          isUser ? styles.userBubbleContainer : styles.coachBubbleContainer,
        ]}
      >
        {!isUser && (
          <View style={styles.coachAvatar}>
            <Brain size={13} color="#34d399" />
          </View>
        )}

        <View style={[styles.bubble, isUser ? styles.userBubble : styles.coachBubble]}>
          {!isUser && <View style={styles.coachSpecularRim} pointerEvents="none" />}

          <FormattedMessage content={message.content} isUser={isUser} />

          {!isUser && (
            <View style={styles.coachFooterBar}>
              <Text style={styles.timestampText}>{timeLabel || "Live AI"}</Text>

              <View style={styles.footerActionsRow}>
                <Pressable
                  onPress={() => onToggleSpeak(message.id, message.content)}
                  style={[styles.footerChipBtn, isSpeaking && styles.footerChipBtnActive]}
                  hitSlop={6}
                >
                  {isSpeaking ? (
                    <VolumeX size={11.5} color="#10b981" />
                  ) : (
                    <Volume2 size={11.5} color="#94a3b8" />
                  )}
                  <Text
                    style={[
                      styles.footerChipText,
                      isSpeaking && { color: "#34d399" },
                    ]}
                  >
                    {isSpeaking ? "Stop" : "Listen"}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleCopy}
                  style={[styles.footerChipBtn, justCopied && styles.footerChipBtnActive]}
                  hitSlop={6}
                >
                  {justCopied ? (
                    <Check size={11.5} color="#10b981" />
                  ) : (
                    <Copy size={11.5} color="#94a3b8" />
                  )}
                  <Text
                    style={[
                      styles.footerChipText,
                      justCopied && { color: "#34d399" },
                    ]}
                  >
                    {justCopied ? "Copied" : "Copy"}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        {isUser && (
          <View style={styles.userAvatar}>
            <User size={12} color="#050b08" strokeWidth={2.5} />
          </View>
        )}
      </View>
    </FadeGlideView>
  );
});

export function CoachThinkingBubble() {
  const dot1 = useRef(new Animated.Value(0.35)).current;
  const dot2 = useRef(new Animated.Value(0.35)).current;
  const dot3 = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const useNative = Platform.OS !== "web";
    const pulse = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 360,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: useNative,
          }),
          Animated.timing(val, {
            toValue: 0.3,
            duration: 360,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: useNative,
          }),
        ])
      );

    const a1 = pulse(dot1, 0);
    const a2 = pulse(dot2, 160);
    const a3 = pulse(dot3, 320);
    a1.start();
    a2.start();
    a3.start();

    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [dot1, dot2, dot3]);

  return (
    <View style={[styles.bubbleContainer, styles.coachBubbleContainer]}>
      <View style={styles.coachAvatar}>
        <Brain size={13} color="#34d399" />
      </View>
      <View style={[styles.bubble, styles.coachBubble, styles.thinkingBubble]}>
        <View style={styles.coachSpecularRim} pointerEvents="none" />
        <View style={styles.thinkingRow}>
          <Sparkles size={13} color="#38bdf8" />
          <Text style={styles.thinkingText}>Analyzing live biometrics</Text>
          <View style={styles.dotsRow}>
            {[dot1, dot2, dot3].map((anim, i) => (
              <Animated.View
                key={i}
                style={[styles.thinkingDot, { opacity: anim }]}
              />
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
    width: 30,
    height: 30,
    borderRadius: 11,
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.34)",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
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
    paddingHorizontal: 15,
    paddingVertical: 12,
    position: "relative",
    overflow: "hidden",
  },
  userBubble: {
    backgroundColor: "rgba(16, 185, 129, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.38)",
    borderBottomRightRadius: 6,
    flexShrink: 1,
  },
  coachBubble: {
    backgroundColor: THEME.colors.cardBg,
    borderWidth: 1,
    borderColor: THEME.colors.cardBorder,
    borderTopLeftRadius: 6,
    flex: 1,
    flexShrink: 1,
    ...THEME.shadows.cardLight,
  },
  coachSpecularRim: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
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
  headingBlock: {
    paddingTop: 6,
    paddingBottom: 2,
  },
  markdownHeading: {
    color: "#34d399",
    fontSize: 13.5,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  markdownRule: {
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    marginVertical: 6,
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
  numberBullet: {
    color: "#34d399",
    fontSize: 13,
    fontWeight: "800",
    minWidth: 18,
    lineHeight: 21,
  },
  bulletText: {
    flex: 1,
    flexShrink: 1,
  },
  boldCoachText: {
    fontWeight: "800",
    color: "#ffffff",
  },
  boldUserText: {
    fontWeight: "800",
    color: "#ffffff",
  },
  inlineCodeText: {
    backgroundColor: "rgba(56, 189, 248, 0.14)",
    color: "#38bdf8",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 12.5,
  },
  coachFooterBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.07)",
  },
  timestampText: {
    color: THEME.colors.textOnDarkTertiary,
    fontSize: 10.5,
    fontWeight: "600",
  },
  footerActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  footerChipBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  footerChipBtnActive: {
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderColor: "rgba(16, 185, 129, 0.34)",
  },
  footerChipText: {
    color: "#94a3b8",
    fontSize: 10.5,
    fontWeight: "700",
  },
  thinkingBubble: {
    paddingVertical: 14,
  },
  thinkingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  thinkingText: {
    color: THEME.colors.textOnDarkSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginLeft: 2,
  },
  thinkingDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: "#34d399",
  },
});
