import React, { useEffect, useRef } from "react";
import {
  Animated,
  DimensionValue,
  Easing,
  Platform,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import THEME from "@/constants/theme";

interface SkeletonCardProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  lines?: number;
  style?: StyleProp<ViewStyle>;
}

const IS_WEB = Platform.OS === "web";
const USE_NATIVE_DRIVER = !IS_WEB;

function SkeletonLines({ lines }: { lines: number }) {
  if (lines <= 0) return null;
  return (
    <View style={styles.linesWrap}>
      {Array.from({ length: lines }).map((_, idx) => (
        <View
          key={idx}
          style={[
            styles.line,
            idx === 0
              ? { width: "48%", height: 12 }
              : idx === lines - 1
              ? { width: "72%", height: 10 }
              : { width: "88%", height: 10 },
          ]}
        />
      ))}
    </View>
  );
}

let skeletonCssInjected = false;
function injectSkeletonCSS() {
  if (skeletonCssInjected || !IS_WEB || typeof document === "undefined") return;
  skeletonCssInjected = true;
  const style = document.createElement("style");
  style.id = "lumen-skeleton-breath";
  style.textContent = `
    @keyframes lumenSkeletonBreath {
      0%, 100% {
        opacity: 0.38;
        transform: scale3d(0.985, 0.985, 1);
      }
      50% {
        opacity: 0.88;
        transform: scale3d(1, 1, 1);
      }
    }
    .lumen-skeleton-breath {
      animation: lumenSkeletonBreath 1.45s cubic-bezier(0.4, 0, 0.6, 1) infinite;
      will-change: opacity, transform;
    }
  `;
  document.head.appendChild(style);
}

function SkeletonCardWeb({
  width = "100%",
  height = 84,
  borderRadius = THEME.radii.xl,
  lines = 2,
  style,
}: SkeletonCardProps) {
  injectSkeletonCSS();
  const cardRef = useRef<View>(null);

  useEffect(() => {
    const node = cardRef.current as unknown as HTMLElement | null;
    if (!node) return;
    node.classList.add("lumen-skeleton-breath");
    return () => {
      node.classList.remove("lumen-skeleton-breath");
    };
  }, []);

  return (
    <View
      ref={cardRef}
      style={[styles.card, { width, minHeight: height, borderRadius }, style]}
    >
      <SkeletonLines lines={lines} />
    </View>
  );
}

function SkeletonCardNative({
  width = "100%",
  height = 84,
  borderRadius = THEME.radii.xl,
  lines = 2,
  style,
}: SkeletonCardProps) {
  const pulse = useRef(new Animated.Value(0.35)).current;
  const scale = pulse.interpolate({
    inputRange: [0.35, 0.85],
    outputRange: [0.985, 1],
    extrapolate: "clamp",
  });

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.85,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(pulse, {
          toValue: 0.35,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );

    loop.start();
    return () => {
      loop.stop();
    };
  }, [pulse]);

  return (
    <Animated.View
      style={[
        styles.card,
        {
          width,
          minHeight: height,
          borderRadius,
          opacity: pulse,
          transform: [{ scale }],
        },
        style,
      ]}
    >
      <SkeletonLines lines={lines} />
    </Animated.View>
  );
}

/**
 * Pulsing glass/shimmer placeholder matching Lumen's frosted-card radii.
 *
 * On web/Capacitor: uses GPU-composited Web Animations API (zero JS per frame).
 * On native: uses React Native Animated API.
 */
export function SkeletonCard(props: SkeletonCardProps) {
  return IS_WEB ? <SkeletonCardWeb {...props} /> : <SkeletonCardNative {...props} />;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "rgba(16, 185, 129, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.15)",
    paddingHorizontal: 16,
    paddingVertical: 14,
    justifyContent: "center",
  },
  linesWrap: {
    gap: 10,
  },
  line: {
    borderRadius: 6,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
  },
});
