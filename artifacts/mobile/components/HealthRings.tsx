import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

const IS_WEB = Platform.OS === "web";
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface HealthRingProps {
  size: number;
  strokeWidth: number;
  percentage: number; // 0 to 100
  color: string;
  backgroundColor: string;
  icon?: string;
  delay?: number;
}

function HealthRingWeb({
  size,
  strokeWidth,
  percentage,
  color,
  backgroundColor,
  icon,
  delay = 0,
}: HealthRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedPercentage = Math.min(100, Math.max(0, percentage));
  const targetOffset = circumference - (clampedPercentage / 100) * circumference;

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), delay + 40);
    return () => clearTimeout(timer);
  }, [delay]);

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <svg width={size} height={size} style={{ position: "absolute" }}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={backgroundColor}
          strokeWidth={strokeWidth}
          fill="transparent"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={mounted ? targetOffset : circumference}
          strokeLinecap="round"
          fill="transparent"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{
            transition: "stroke-dashoffset 700ms cubic-bezier(0.16, 1, 0.3, 1)",
            willChange: "stroke-dashoffset",
          }}
        />
      </svg>
      {icon && (
        <View style={styles.iconContainer}>
          <Text style={styles.iconText}>{icon}</Text>
        </View>
      )}
    </View>
  );
}

function HealthRingNative({
  size,
  strokeWidth,
  percentage,
  color,
  backgroundColor,
  icon,
  delay = 0,
}: HealthRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedPercentage = Math.min(100, Math.max(0, percentage));
  const targetOffset = circumference - (clampedPercentage / 100) * circumference;

  const animatedOffset = useRef(new Animated.Value(circumference)).current;

  useEffect(() => {
    const anim = Animated.timing(animatedOffset, {
      toValue: targetOffset,
      duration: 700,
      delay,
      easing: Easing.out(Easing.exp),
      useNativeDriver: false,
    });
    anim.start();
    return () => {
      anim.stop();
    };
  }, [targetOffset, delay, animatedOffset]);

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size} style={styles.svg}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={backgroundColor}
          strokeWidth={strokeWidth}
          fill="transparent"
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={animatedOffset}
          strokeLinecap="round"
          fill="transparent"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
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

export function HealthRing(props: HealthRingProps) {
  return IS_WEB ? <HealthRingWeb {...props} /> : <HealthRingNative {...props} />;
}

interface MultiRingsProps {
  stepsPercent: number;
  sleepPercent: number;
  activePercent: number;
}

export function MultiHealthRings({
  stepsPercent,
  sleepPercent,
  activePercent,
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
