import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  Platform,
  ScrollView,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from "react-native";
import Svg, {
  Defs,
  RadialGradient,
  LinearGradient as SvgLinearGradient,
  Stop,
  Rect,
  Circle,
  Path,
} from "react-native-svg";
import {
  Activity,
  Watch,
  Sparkles,
  ShieldCheck,
  CalendarDays,
  Lock,
  BellOff,
} from "lucide-react-native";
import { AnimatedProgressCircle } from "@/components/HealthRings";
import { PressableScale } from "@/components/motion/PressableScale";

const IS_WEB = Platform.OS === "web";

export interface CoverModuleMeta {
  id: "score" | "watch" | "coach" | "shield";
  num: string;
  shortLabel: string;
  accent: string;
  glow: string;
  title: string;
}

export const COVER_SHOWCASE_MODULES: CoverModuleMeta[] = [
  {
    id: "score",
    num: "01",
    shortLabel: "Score",
    accent: "#10b981",
    glow: "rgba(16, 185, 129, 0.16)",
    title: "Unified Daily Digest",
  },
  {
    id: "watch",
    num: "02",
    shortLabel: "Watch",
    accent: "#38bdf8",
    glow: "rgba(56, 189, 248, 0.16)",
    title: "Lumen Bio-Watch 50Hz",
  },
  {
    id: "coach",
    num: "03",
    shortLabel: "Coach",
    accent: "#a78bfa",
    glow: "rgba(167, 139, 250, 0.16)",
    title: "Gemini Coach + Planner",
  },
  {
    id: "shield",
    num: "04",
    shortLabel: "Shield",
    accent: "#f59e0b",
    glow: "rgba(245, 158, 11, 0.15)",
    title: "Digital Wellbeing & ICE",
  },
];

/**
 * Subtle ambient ECG / telemetry wave canvas rendered behind the hero & preview stage.
 */
export function BackdropTelemetryWave() {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 3600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: !IS_WEB,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 3600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: !IS_WEB,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const waveOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 0.95],
  });

  const waveShiftY = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -4],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFillObject,
        {
          opacity: waveOpacity,
          transform: [{ translateY: waveShiftY }],
        },
      ]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 400 760" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="bioStageGlow" cx="50%" cy="46%" r="48%">
            <Stop offset="0%" stopColor="#10b981" stopOpacity="0.16" />
            <Stop offset="55%" stopColor="#0ea5e9" stopOpacity="0.06" />
            <Stop offset="100%" stopColor="#050b08" stopOpacity="0" />
          </RadialGradient>
          <SvgLinearGradient id="ecgWaveGrad" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0%" stopColor="#10b981" stopOpacity="0" />
            <Stop offset="25%" stopColor="#34d399" stopOpacity="0.28" />
            <Stop offset="55%" stopColor="#38bdf8" stopOpacity="0.24" />
            <Stop offset="100%" stopColor="#10b981" stopOpacity="0" />
          </SvgLinearGradient>
        </Defs>
        <Rect x="0" y="0" width="400" height="760" fill="url(#bioStageGlow)" />
        {/* Faint biometric baseline & drifting telemetry wave behind preview stage */}
        <Path
          d="M -20 355 Q 60 335 125 352 T 218 350 L 230 336 L 241 372 L 254 316 L 266 364 L 278 348 Q 335 338 420 354"
          fill="none"
          stroke="url(#ecgWaveGrad)"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M -20 398 C 70 384, 140 416, 220 396 C 295 376, 340 406, 420 390"
          fill="none"
          stroke="#38bdf8"
          strokeOpacity="0.10"
          strokeWidth="1"
          strokeDasharray="4 6"
        />
      </Svg>
    </Animated.View>
  );
}

interface CoverShowcaseStageProps {
  activeSlide: number;
  cardWidth: number;
  snapStep: number;
  cardGap?: number;
  horizontalInset?: number;
  compact?: boolean;
  carouselRef: React.RefObject<ScrollView>;
  onSelectTab: (index: number) => void;
  onCarouselScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onUserInteract: () => void;
}

export function CoverShowcaseStage({
  activeSlide,
  cardWidth,
  snapStep,
  cardGap = 12,
  horizontalInset = 0,
  compact = false,
  carouselRef,
  onSelectTab,
  onCarouselScroll,
  onUserInteract,
}: CoverShowcaseStageProps) {
  const activeMeta = COVER_SHOWCASE_MODULES[activeSlide] ?? COVER_SHOWCASE_MODULES[0];

  return (
    <View style={[styles.wrapper, { width: cardWidth, alignSelf: "center" }, compact && { gap: 8 }]}>
      {/* Numbered interactive module tabs (01 Score · 02 Watch · 03 Coach · 04 Shield) */}
      <View style={[styles.tabRow, { paddingHorizontal: horizontalInset }]}>
        {COVER_SHOWCASE_MODULES.map((mod, idx) => {
          const isActive = idx === activeSlide;
          return (
            <PressableScale
              key={mod.id}
              scaleTo={0.96}
              haptic="none"
              onPress={() => onSelectTab(idx)}
              style={[
                styles.tabPill,
                isActive && {
                  backgroundColor: mod.glow,
                  borderColor: `${mod.accent}66`,
                },
              ]}
            >
              <Text
                style={[
                  styles.tabNum,
                  isActive && { color: mod.accent },
                ]}
              >
                {mod.num}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.tabLabel,
                  isActive && styles.tabLabelActive,
                ]}
              >
                {mod.shortLabel}
              </Text>
            </PressableScale>
          );
        })}
      </View>

      {/* Stacked-Depth Obsidian Glass Preview Stage */}
      <View style={styles.stageContainer}>
        {/* Back depth plate creates hardware-stacked card dimensionality */}
        <View
          pointerEvents="none"
          style={[
            styles.ghostBackCard,
            {
              left: horizontalInset + 10,
              right: horizontalInset + 10,
              borderColor: `${activeMeta.accent}24`,
            },
          ]}
        />

        <ScrollView
          ref={carouselRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={snapStep}
          snapToAlignment="start"
          scrollEventThrottle={16}
          onScrollBeginDrag={onUserInteract}
          onScroll={onCarouselScroll}
          contentContainerStyle={{
            paddingHorizontal: horizontalInset,
          }}
          style={
            IS_WEB
              ? ({ scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch" } as any)
              : undefined
          }
        >
          {COVER_SHOWCASE_MODULES.map((mod, idx) => {
            const isActive = idx === activeSlide;
            return (
              <View
                key={mod.id}
                style={[
                  styles.cardShell,
                  compact && styles.cardShellCompact,
                  {
                    width: cardWidth,
                    marginRight: idx < COVER_SHOWCASE_MODULES.length - 1 ? cardGap : 0,
                    borderColor: isActive
                      ? "rgba(255, 255, 255, 0.14)"
                      : "rgba(255, 255, 255, 0.07)",
                  },
                  IS_WEB ? ({ scrollSnapAlign: "start" } as any) : undefined,
                ]}
              >
                {/* Internal subtle ambient glow matched to active module accent */}
                <Svg
                  width="100%"
                  height="100%"
                  style={StyleSheet.absoluteFillObject}
                  pointerEvents="none"
                >
                  <Defs>
                    <RadialGradient id={`cardGlow-${mod.id}`} cx="14%" cy="10%" r="72%">
                      <Stop offset="0%" stopColor={mod.accent} stopOpacity="0.14" />
                      <Stop offset="100%" stopColor="#09130f" stopOpacity="0" />
                    </RadialGradient>
                  </Defs>
                  <Rect
                    x="0"
                    y="0"
                    width="100%"
                    height="100%"
                    rx="22"
                    fill={`url(#cardGlow-${mod.id})`}
                  />
                </Svg>

                {/* Crisp 1px top specular highlight rim */}
                <View style={styles.specularRim} pointerEvents="none" />

                {mod.id === "score" && (
                  <ScorePreviewContent isActive={isActive} compact={compact} />
                )}
                {mod.id === "watch" && (
                  <WatchPreviewContent isActive={isActive} compact={compact} />
                )}
                {mod.id === "coach" && (
                  <CoachPreviewContent compact={compact} />
                )}
                {mod.id === "shield" && (
                  <ShieldPreviewContent compact={compact} />
                )}
              </View>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

/* ========================================================================= */
/* 01. UNIFIED DAILY DIGEST PREVIEW VIGNETTE                                 */
/* ========================================================================= */
function ScorePreviewContent({ isActive, compact }: { isActive: boolean; compact: boolean }) {
  const ringSize = compact ? 74 : 84;
  const center = ringSize / 2;
  const radius = compact ? 29 : 34;

  return (
    <View style={styles.vignetteInner}>
      <View style={styles.cardHeaderRow}>
        <View style={styles.cardBadgeRow}>
          <View style={[styles.liveDot, { backgroundColor: "#10b981" }]} />
          <Text style={styles.cardKicker}>DAILY BIO-SCORE</Text>
        </View>
        <View style={[styles.statusChip, { backgroundColor: "rgba(16, 185, 129, 0.14)" }]}>
          <Text style={[styles.statusChipText, { color: "#34d399" }]}>92% OPTIMAL</Text>
        </View>
      </View>

      <View style={styles.scoreSplitRow}>
        {/* Left: Sweeping 9.2 Score Gauge */}
        <View style={{ width: ringSize, height: ringSize, alignItems: "center", justifyContent: "center" }}>
          <Svg width={ringSize} height={ringSize}>
            <Circle
              cx={center}
              cy={center}
              r={radius}
              stroke="rgba(16, 185, 129, 0.14)"
              strokeWidth={6.5}
              fill="none"
            />
            <AnimatedProgressCircle
              cx={center}
              cy={center}
              r={radius}
              stroke="#10b981"
              strokeWidth={6.5}
              percentage={92}
              duration={820}
              replayKey={isActive ? 1 : 0}
            />
          </Svg>
          <View style={styles.gaugeCenterLabel}>
            <Text style={[styles.gaugeBigValue, compact && { fontSize: 19 }]}>9.2</Text>
            <Text style={styles.gaugeSubValue}>/ 10</Text>
          </View>
        </View>

        {/* Right: 7-Day Sparkline + 3 Micro Pillar Bars */}
        <View style={{ flex: 1, gap: compact ? 5 : 7 }}>
          <View style={styles.sparkCard}>
            <View style={styles.sparkHeaderRow}>
              <Text style={styles.sparkLabel}>7-Day Readiness</Text>
              <Text style={styles.sparkDelta}>+14%</Text>
            </View>
            <Svg width="100%" height={20} viewBox="0 0 130 22" preserveAspectRatio="none">
              <Defs>
                <SvgLinearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor="#34d399" stopOpacity="0.28" />
                  <Stop offset="100%" stopColor="#34d399" stopOpacity="0" />
                </SvgLinearGradient>
              </Defs>
              <Path
                d="M 2 17 L 22 14 L 44 15 L 66 10 L 88 11 L 108 6 L 126 3 L 126 22 L 2 22 Z"
                fill="url(#sparkFill)"
              />
              <Path
                d="M 2 17 L 22 14 L 44 15 L 66 10 L 88 11 L 108 6 L 126 3"
                fill="none"
                stroke="#34d399"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Circle cx="126" cy="3" r="2.6" fill="#6ee7b7" />
            </Svg>
          </View>

          <MiniPillarBar label="Nutrition" value="1,840 kcal" pct="78%" color="#10b981" />
          <MiniPillarBar label="Sleep" value="7h 50m" pct="86%" color="#38bdf8" />
          <MiniPillarBar label="Water" value="7 / 8" pct="88%" color="#2dd4bf" />
        </View>
      </View>

      <Text numberOfLines={1} style={styles.cardFooterCaption}>
        Clinical daily digest · Nutrition, Sleep & Water unified
      </Text>
    </View>
  );
}

function MiniPillarBar({
  label,
  value,
  pct,
  color,
}: {
  label: string;
  value: string;
  pct: string;
  color: string;
}) {
  return (
    <View style={{ gap: 2.5 }}>
      <View style={styles.miniBarLabelRow}>
        <Text style={styles.miniBarLabel}>{label}</Text>
        <Text style={styles.miniBarValue}>{value}</Text>
      </View>
      <View style={styles.miniBarTrack}>
        <View style={[styles.miniBarFill, { width: pct as any, backgroundColor: color }]} />
      </View>
    </View>
  );
}

/* ========================================================================= */
/* 02. LUMEN BIO-WATCH 50HZ PREVIEW VIGNETTE                                 */
/* ========================================================================= */
function WatchPreviewContent({ isActive, compact }: { isActive: boolean; compact: boolean }) {
  const size = compact ? 76 : 86;
  const c = size / 2;
  const r1 = compact ? 31 : 36;
  const r2 = compact ? 23 : 27;
  const r3 = compact ? 15 : 18;

  return (
    <View style={styles.vignetteInner}>
      <View style={styles.cardHeaderRow}>
        <View style={styles.cardBadgeRow}>
          <Watch size={12} color="#38bdf8" />
          <Text style={styles.cardKicker}>LUMEN BIO-WATCH</Text>
        </View>
        <View style={[styles.statusChip, { backgroundColor: "rgba(56, 189, 248, 0.14)" }]}>
          <Text style={[styles.statusChipText, { color: "#38bdf8" }]}>50HZ IMU</Text>
        </View>
      </View>

      <View style={styles.scoreSplitRow}>
        {/* Left: Cascading 3-Ring Dial */}
        <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
          <Svg width={size} height={size}>
            <Circle cx={c} cy={c} r={r1} stroke="rgba(16, 185, 129, 0.14)" strokeWidth={5.2} fill="none" />
            <AnimatedProgressCircle
              cx={c}
              cy={c}
              r={r1}
              stroke="#10b981"
              strokeWidth={5.2}
              percentage={80}
              duration={780}
              replayKey={isActive ? 1 : 0}
            />
            <Circle cx={c} cy={c} r={r2} stroke="rgba(56, 189, 248, 0.14)" strokeWidth={5.2} fill="none" />
            <AnimatedProgressCircle
              cx={c}
              cy={c}
              r={r2}
              stroke="#38bdf8"
              strokeWidth={5.2}
              percentage={86}
              delay={120}
              duration={820}
              replayKey={isActive ? 1 : 0}
            />
            <Circle cx={c} cy={c} r={r3} stroke="rgba(167, 139, 250, 0.15)" strokeWidth={5.2} fill="none" />
            <AnimatedProgressCircle
              cx={c}
              cy={c}
              r={r3}
              stroke="#a78bfa"
              strokeWidth={5.2}
              percentage={68}
              delay={220}
              duration={820}
              replayKey={isActive ? 1 : 0}
            />
          </Svg>
          <View style={styles.gaugeCenterLabel}>
            <Activity size={13} color="#38bdf8" />
          </View>
        </View>

        {/* Right: Steps Readout + 50Hz Motion Waveform Strip */}
        <View style={{ flex: 1, gap: compact ? 6 : 8 }}>
          <View style={styles.watchTopMetricRow}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 5 }}>
              <Text style={[styles.heroMetricNumber, compact && { fontSize: 19 }]}>7,840</Text>
              <Text style={styles.heroMetricUnit}>steps</Text>
            </View>
            <View style={styles.zoneBadge}>
              <Text style={styles.zoneBadgeText}>Zone 3</Text>
            </View>
          </View>

          <View style={styles.waveformStrip}>
            <Svg width="100%" height={24} viewBox="0 0 150 26" preserveAspectRatio="none">
              <Path
                d="M 2 14 L 18 14 L 24 8 L 29 20 L 35 4 L 41 18 L 46 14 L 64 14 L 70 9 L 76 19 L 82 5 L 88 21 L 94 14 L 112 14 L 118 8 L 124 19 L 130 6 L 136 17 L 148 14"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>

          <View style={styles.watchMetaPills}>
            <Text style={styles.watchMetaText}>412 kcal burn</Text>
            <Text style={styles.watchMetaDot}>•</Text>
            <Text style={styles.watchMetaText}>38m active</Text>
            <Text style={styles.watchMetaDot}>•</Text>
            <Text style={[styles.watchMetaText, { color: "#34d399" }]}>Peak 1.8G</Text>
          </View>
        </View>
      </View>

      <Text numberOfLines={1} style={styles.cardFooterCaption}>
        Hardware accelerometer + gyro exertion & stride engine
      </Text>
    </View>
  );
}

/* ========================================================================= */
/* 03. GEMINI COACH + GOOGLE PLANNER PREVIEW VIGNETTE                        */
/* ========================================================================= */
function CoachPreviewContent({ compact }: { compact: boolean }) {
  return (
    <View style={styles.vignetteInner}>
      <View style={styles.cardHeaderRow}>
        <View style={styles.cardBadgeRow}>
          <Sparkles size={12} color="#a78bfa" />
          <Text style={styles.cardKicker}>GEMINI AI COACH</Text>
        </View>
        <View style={[styles.statusChip, { backgroundColor: "rgba(167, 139, 250, 0.16)" }]}>
          <Text style={[styles.statusChipText, { color: "#c4b5fd" }]}>PLANNER SYNC</Text>
        </View>
      </View>

      <View style={{ gap: compact ? 6 : 8, flex: 1, justifyContent: "center" }}>
        {/* Synced Google Calendar Event Pill */}
        <View style={styles.calendarEventRow}>
          <View style={styles.calendarIconWrap}>
            <CalendarDays size={12} color="#34d399" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.calendarEventTime}>TODAY · 3:30 PM (GOOGLE CALENDAR)</Text>
            <Text numberOfLines={1} style={styles.calendarEventTitle}>
              Leg Day — Squat & Recovery Window
            </Text>
          </View>
        </View>

        {/* Coach Insight Bubble */}
        <View style={styles.coachBubble}>
          <View style={styles.coachAccentStripe} />
          <Text numberOfLines={2} style={[styles.coachQuoteText, compact && { fontSize: 11.5 }]}>
            &ldquo;45m open before 3:30 PM Leg Day — aim for 25g protein &amp; 350ml water now.&rdquo;
          </Text>
        </View>

        <View style={styles.coachPillRow}>
          <View style={styles.coachMicroChip}>
            <Text style={styles.coachMicroChipText}>Readiness 89%</Text>
          </View>
          <View style={styles.coachMicroChip}>
            <Text style={[styles.coachMicroChipText, { color: "#34d399" }]}>
              Macro window ready
            </Text>
          </View>
        </View>
      </View>

      <Text numberOfLines={1} style={styles.cardFooterCaption}>
        Schedule-aware AI guidance tuned to your live calendar
      </Text>
    </View>
  );
}

/* ========================================================================= */
/* 04. DIGITAL WELLBEING & CLINICAL SHIELD PREVIEW VIGNETTE                  */
/* ========================================================================= */
function ShieldPreviewContent({ compact }: { compact: boolean }) {
  return (
    <View style={styles.vignetteInner}>
      <View style={styles.cardHeaderRow}>
        <View style={styles.cardBadgeRow}>
          <ShieldCheck size={12} color="#f59e0b" />
          <Text style={styles.cardKicker}>DIGITAL &amp; ICE SHIELD</Text>
        </View>
        <View style={[styles.statusChip, { backgroundColor: "rgba(245, 158, 11, 0.14)" }]}>
          <Text style={[styles.statusChipText, { color: "#fbbf24" }]}>USAGESTATS</Text>
        </View>
      </View>

      <View style={{ gap: compact ? 6 : 8, flex: 1, justifyContent: "center" }}>
        <View style={styles.watchTopMetricRow}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 5 }}>
            <Text style={[styles.heroMetricNumber, compact && { fontSize: 19 }]}>1h 48m</Text>
            <Text style={styles.heroMetricUnit}>/ 4h budget</Text>
          </View>
          <View style={[styles.zoneBadge, { backgroundColor: "rgba(245, 158, 11, 0.15)" }]}>
            <Text style={[styles.zoneBadgeText, { color: "#fbbf24" }]}>45% Used</Text>
          </View>
        </View>

        {/* Multi-segment category bar */}
        <View style={{ gap: 5 }}>
          <View style={styles.segmentTrack}>
            <View style={{ width: "36%", backgroundColor: "#10b981", height: "100%" }} />
            <View style={{ width: "22%", backgroundColor: "#f59e0b", height: "100%" }} />
            <View style={{ width: "16%", backgroundColor: "#38bdf8", height: "100%" }} />
          </View>
          <View style={styles.legendRow}>
            <LegendDot color="#10b981" label="Prod 48m" />
            <LegendDot color="#f59e0b" label="Social 34m" />
            <LegendDot color="#38bdf8" label="Media 26m" />
          </View>
        </View>

        <View style={styles.shieldPillsRow}>
          <View style={[styles.shieldPill, { borderColor: "rgba(56, 189, 248, 0.25)" }]}>
            <BellOff size={10.5} color="#38bdf8" />
            <Text style={[styles.shieldPillText, { color: "#7dd3fc" }]}>DND Focus Active</Text>
          </View>
          <View style={[styles.shieldPill, { borderColor: "rgba(16, 185, 129, 0.28)" }]}>
            <Lock size={10.5} color="#34d399" />
            <Text style={[styles.shieldPillText, { color: "#6ee7b7" }]}>ICE Card Locked</Text>
          </View>
        </View>
      </View>

      <Text numberOfLines={1} style={styles.cardFooterCaption}>
        Private on-device UsageStats &amp; clinical ICE emergency profile
      </Text>
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 10,
  },
  tabRow: {
    flexDirection: "row",
    gap: 6,
  },
  tabPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.035)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  tabNum: {
    fontSize: 10,
    fontWeight: "800",
    color: "rgba(148, 163, 184, 0.55)",
    letterSpacing: 0.4,
  },
  tabLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#94a3b8",
  },
  tabLabelActive: {
    color: "#f8fafc",
    fontWeight: "800",
  },
  stageContainer: {
    position: "relative",
    paddingBottom: 6,
  },
  ghostBackCard: {
    position: "absolute",
    top: 10,
    bottom: 0,
    borderRadius: 22,
    backgroundColor: "rgba(11, 24, 19, 0.66)",
    borderWidth: 1,
    transform: [{ scale: 0.96 }],
  },
  cardShell: {
    minHeight: 192,
    borderRadius: 22,
    backgroundColor: "rgba(9, 19, 15, 0.94)",
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 10,
  },
  cardShellCompact: {
    minHeight: 164,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  specularRim: {
    position: "absolute",
    top: 0,
    left: 22,
    right: 22,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
  },
  vignetteInner: {
    flex: 1,
    justifyContent: "space-between",
    gap: 8,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  cardKicker: {
    fontSize: 10,
    fontWeight: "800",
    color: "#94a3b8",
    letterSpacing: 1.1,
  },
  statusChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  statusChipText: {
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  scoreSplitRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  gaugeCenterLabel: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  gaugeBigValue: {
    fontSize: 22,
    fontWeight: "900",
    color: "#f8fafc",
    letterSpacing: -0.6,
    lineHeight: 24,
  },
  gaugeSubValue: {
    fontSize: 9,
    fontWeight: "700",
    color: "#34d399",
  },
  sparkCard: {
    backgroundColor: "rgba(16, 185, 129, 0.06)",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.14)",
  },
  sparkHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  sparkLabel: {
    fontSize: 9.5,
    fontWeight: "700",
    color: "#cbd5e1",
  },
  sparkDelta: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#34d399",
  },
  miniBarLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  miniBarLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: "#94a3b8",
  },
  miniBarValue: {
    fontSize: 10,
    fontWeight: "700",
    color: "#e2e8f0",
  },
  miniBarTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.07)",
    overflow: "hidden",
  },
  miniBarFill: {
    height: "100%",
    borderRadius: 2,
  },
  cardFooterCaption: {
    fontSize: 10.5,
    fontWeight: "600",
    color: "rgba(148, 163, 184, 0.78)",
  },
  watchTopMetricRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroMetricNumber: {
    fontSize: 21,
    fontWeight: "900",
    color: "#f8fafc",
    letterSpacing: -0.6,
  },
  heroMetricUnit: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94a3b8",
  },
  zoneBadge: {
    backgroundColor: "rgba(56, 189, 248, 0.14)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  zoneBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#38bdf8",
  },
  waveformStrip: {
    backgroundColor: "rgba(56, 189, 248, 0.06)",
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.16)",
  },
  watchMetaPills: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  watchMetaText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#cbd5e1",
  },
  watchMetaDot: {
    fontSize: 10,
    color: "rgba(148, 163, 184, 0.45)",
  },
  calendarEventRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "rgba(167, 139, 250, 0.22)",
  },
  calendarIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  calendarEventTime: {
    fontSize: 9,
    fontWeight: "800",
    color: "#34d399",
    letterSpacing: 0.6,
  },
  calendarEventTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#f8fafc",
  },
  coachBubble: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(167, 139, 250, 0.08)",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "rgba(167, 139, 250, 0.16)",
  },
  coachAccentStripe: {
    width: 2.5,
    alignSelf: "stretch",
    borderRadius: 2,
    backgroundColor: "#a78bfa",
  },
  coachQuoteText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#e2e8f0",
    lineHeight: 16.5,
  },
  coachPillRow: {
    flexDirection: "row",
    gap: 6,
  },
  coachMicroChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  coachMicroChipText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#cbd5e1",
  },
  segmentTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(255, 255, 255, 0.07)",
    flexDirection: "row",
    overflow: "hidden",
    gap: 1.5,
  },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  legendText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#cbd5e1",
  },
  shieldPillsRow: {
    flexDirection: "row",
    gap: 8,
  },
  shieldPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
  },
  shieldPillText: {
    fontSize: 10.5,
    fontWeight: "700",
  },
});
