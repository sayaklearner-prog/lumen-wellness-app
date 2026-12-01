import React, { useEffect, useLayoutEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

const IS_WEB = Platform.OS === "web";
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface AnimatedProgressCircleProps {
  cx: number;
  cy: number;
  r: number;
  stroke: string;
  strokeWidth: number;
  percentage: number; // 0 to 100
  delay?: number;
  duration?: number;
  strokeLinecap?: "round" | "butt" | "square";
  replayKey?: string | number | boolean;
}

function AnimatedProgressCircleWeb({
  cx,
  cy,
  r,
  stroke,
  strokeWidth,
  percentage,
  delay = 0,
  duration = 680,
  strokeLinecap = "round",
  replayKey,
}: AnimatedProgressCircleProps) {
  const circumference = 2 * Math.PI * r;
  const clamped = Math.min(100, Math.max(0, Number.isFinite(percentage) ? percentage : 0));
  const targetOffset = circumference - (clamped / 100) * circumference;

  const circleRef = useRef<SVGCircleElement | null>(null);
  const initializedRef = useRef(false);
  const lastReplayKeyRef = useRef(replayKey);
  const lastTargetOffsetRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = circleRef.current;
    if (!el) return;

    const replayChanged =
      !initializedRef.current || lastReplayKeyRef.current !== replayKey;

    if (replayKey === false) {
      lastReplayKeyRef.current = replayKey;
      initializedRef.current = true;
      lastTargetOffsetRef.current = null;
      el.style.transition = "none";
      el.style.strokeDashoffset = `${circumference}px`;
      return;
    }

    if (replayChanged) {
      initializedRef.current = true;
      lastReplayKeyRef.current = replayKey;
      lastTargetOffsetRef.current = targetOffset;

      el.style.transition = "none";
      el.style.strokeDashoffset = `${circumference}px`;

      let raf1 = 0;
      let raf2 = 0;
      let cancelled = false;

      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          if (cancelled) return;
          el.style.transition = `stroke-dashoffset ${duration}ms cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms`;
          el.style.strokeDashoffset = `${targetOffset}px`;
        });
      });

      return () => {
        cancelled = true;
        if (raf1) cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
      };
    }

    if (
      lastTargetOffsetRef.current === null ||
      Math.abs(lastTargetOffsetRef.current - targetOffset) > 0.25
    ) {
      lastTargetOffsetRef.current = targetOffset;
      el.style.transition = "stroke-dashoffset 420ms cubic-bezier(0.22, 1, 0.36, 1)";
      el.style.strokeDashoffset = `${targetOffset}px`;
    }
  }, [circumference, targetOffset, delay, duration, replayKey]);

  return React.createElement("circle", {
    ref: circleRef,
    cx,
    cy,
    r,
    stroke,
    strokeWidth,
    strokeDasharray: `${circumference} ${circumference}`,
    strokeDashoffset: circumference,
    strokeLinecap,
    fill: "transparent",
    transform: `rotate(-90 ${cx} ${cy})`,
  });
}

function AnimatedProgressCircleNative({
  cx,
  cy,
  r,
  stroke,
  strokeWidth,
  percentage,
  delay = 0,
  duration = 680,
  strokeLinecap = "round",
  replayKey,
}: AnimatedProgressCircleProps) {
  const circumference = 2 * Math.PI * r;
  const clamped = Math.min(100, Math.max(0, Number.isFinite(percentage) ? percentage : 0));
  const targetOffset = circumference - (clamped / 100) * circumference;

  const animatedOffset = useRef(new Animated.Value(circumference)).current;
  const lastReplayKeyRef = useRef(replayKey);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (replayKey === false) {
      lastReplayKeyRef.current = replayKey;
      initializedRef.current = true;
      animatedOffset.setValue(circumference);
      return;
    }

    const replayChanged =
      !initializedRef.current || lastReplayKeyRef.current !== replayKey;
    if (replayChanged) {
      initializedRef.current = true;
      lastReplayKeyRef.current = replayKey;
      animatedOffset.setValue(circumference);
    }

    const anim = Animated.timing(animatedOffset, {
      toValue: targetOffset,
      duration: replayChanged ? duration : 420,
      delay: replayChanged ? delay : 0,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => {
      anim.stop();
    };
  }, [targetOffset, circumference, delay, duration, replayKey, animatedOffset]);

  return (
    <AnimatedCircle
      cx={cx}
      cy={cy}
      r={r}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeDasharray={`${circumference} ${circumference}`}
      strokeDashoffset={animatedOffset}
      strokeLinecap={strokeLinecap}
      fill="transparent"
      transform={`rotate(-90 ${cx} ${cy})`}
    />
  );
}

/**
 * Reusable animated SVG ring stroke supporting both solid hex colors and `url(#grad)` fills.
 */
export function AnimatedProgressCircle(props: AnimatedProgressCircleProps) {
  return IS_WEB ? (
    <AnimatedProgressCircleWeb {...props} />
  ) : (
    <AnimatedProgressCircleNative {...props} />
  );
}

interface HealthRingProps {
  size: number;
  strokeWidth: number;
  percentage: number; // 0 to 100
  color: string;
  backgroundColor: string;
  icon?: string;
  delay?: number;
  replayKey?: string | number | boolean;
}

export function HealthRing({
  size,
  strokeWidth,
  percentage,
  color,
  backgroundColor,
  icon,
  delay = 0,
  replayKey,
}: HealthRingProps) {
  const radius = (size - strokeWidth) / 2;
  const center = size / 2;

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size} style={styles.svg}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={backgroundColor}
          strokeWidth={strokeWidth}
          fill="transparent"
        />
        <AnimatedProgressCircle
          cx={center}
          cy={center}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          percentage={percentage}
          delay={delay}
          duration={700}
          replayKey={replayKey}
        />
      </Svg>
      {icon && (
        <View style={styles.iconContainer}>
          <Text style={styles.iconText}>{icon}</Text>
        </View>
      )}
    </View>
  );
}

interface MultiRingsProps {
  stepsPercent: number;
  sleepPercent: number;
  activePercent: number;
  replayKey?: string | number | boolean;
}

export function MultiHealthRings({
  stepsPercent,
  sleepPercent,
  activePercent,
  replayKey,
}: MultiRingsProps) {
  return (
    <View style={styles.multiContainer}>
      {/* Steps Ring */}
      <HealthRing
        size={110}
        strokeWidth={12}
        percentage={stepsPercent}
        color="#10b981" // Emerald
        backgroundColor="rgba(16, 185, 129, 0.15)"
        icon="👟"
        delay={0}
        replayKey={replayKey}
      />

      {/* Sleep Ring */}
      <View style={[styles.absoluteRing, { left: 15, top: 15 }]}>
        <HealthRing
          size={80}
          strokeWidth={12}
          percentage={sleepPercent}
          color="#3b82f6" // Blue
          backgroundColor="rgba(59, 130, 246, 0.15)"
          icon="🌙"
          delay={150}
          replayKey={replayKey}
        />
      </View>

      {/* Active Ring */}
      <View style={[styles.absoluteRing, { left: 30, top: 30 }]}>
        <HealthRing
          size={50}
          strokeWidth={10}
          percentage={activePercent}
          color="#f59e0b" // Amber
          backgroundColor="rgba(245, 158, 11, 0.15)"
          icon="⚡"
          delay={300}
          replayKey={replayKey}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  svg: {
    position: "absolute",
  },
  iconContainer: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  iconText: {
    fontSize: 12,
  },
  multiContainer: {
    width: 110,
    height: 110,
    position: "relative",
  },
  absoluteRing: {
    position: "absolute",
  },
});
