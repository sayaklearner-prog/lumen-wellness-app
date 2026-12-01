import React, { useEffect, useRef } from "react";
import { Animated, Easing, Platform, View } from "react-native";

const IS_WEB = Platform.OS === "web";

const DOT_COUNT = 6;
const RING_SIZE = 36;
const DOT_SIZE = 6.5;
const ORBIT_RADIUS = 13;

let splashRingCssInjected = false;
function injectSplashRingCSS() {
  if (splashRingCssInjected || !IS_WEB || typeof document === "undefined") return;
  splashRingCssInjected = true;
  const style = document.createElement("style");
  style.id = "lumen-splash-dot-ring";
  style.textContent = `
    @keyframes lumenRingDotPulse {
      0%, 100% {
        opacity: 0.24;
        transform: scale3d(0.72, 0.72, 1);
      }
      45% {
        opacity: 1;
        transform: scale3d(1.18, 1.18, 1);
      }
    }
    @keyframes lumenRingHaloBreath {
      0%, 100% {
        opacity: 0.25;
        transform: scale3d(0.94, 0.94, 1);
      }
      50% {
        opacity: 0.6;
        transform: scale3d(1.06, 1.06, 1);
      }
    }
    .lumen-dot-ring-halo {
      position: absolute;
      inset: 2px;
      border-radius: 999px;
      border: 1px solid rgba(16, 185, 129, 0.32);
      animation: lumenRingHaloBreath 1.6s cubic-bezier(0.4, 0, 0.6, 1) infinite;
      will-change: transform, opacity;
      pointer-events: none;
    }
    .lumen-dot-ring-node {
      position: absolute;
      width: ${DOT_SIZE}px;
      height: ${DOT_SIZE}px;
      border-radius: 999px;
      background-color: #10b981;
      box-shadow: 0 0 7px rgba(16, 185, 129, 0.75);
      animation: lumenRingDotPulse 1.08s cubic-bezier(0.4, 0, 0.6, 1) infinite;
      will-change: transform, opacity;
      pointer-events: none;
    }
  `;
  document.head.appendChild(style);
}

const DOT_POSITIONS = Array.from({ length: DOT_COUNT }, (_, idx) => {
  const angleRad = (idx / DOT_COUNT) * Math.PI * 2 - Math.PI / 2;
  const cx = RING_SIZE / 2 + Math.cos(angleRad) * ORBIT_RADIUS - DOT_SIZE / 2;
  const cy = RING_SIZE / 2 + Math.sin(angleRad) * ORBIT_RADIUS - DOT_SIZE / 2;
  return { cx, cy, delayMs: idx * 140 };
});

function SplashDotRingWeb({ size = RING_SIZE }: { size?: number }) {
  injectSplashRingCSS();
  const scaleRatio = size / RING_SIZE;

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading Lumen OS"
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          position: "relative",
          width: RING_SIZE,
          height: RING_SIZE,
          transform: scaleRatio === 1 ? undefined : `scale(${scaleRatio})`,
        }}
      >
        <div className="lumen-dot-ring-halo" />
        {DOT_POSITIONS.map((dot, idx) => (
          <div
            key={idx}
            className="lumen-dot-ring-node"
            style={{
              left: dot.cx,
              top: dot.cy,
              animationDelay: `${dot.delayMs}ms`,
            }}
          />
        ))}
      </div>
    </View>
  );
}

function SplashDotRingNative({ size = RING_SIZE }: { size?: number }) {
  const dots = useRef(
    Array.from({ length: DOT_COUNT }, () => new Animated.Value(0))
  ).current;

  useEffect(() => {
    const animations = dots.map((progress, index) =>
      Animated.sequence([
        Animated.delay(index * 140),
        Animated.loop(
          Animated.sequence([
            Animated.timing(progress, {
              toValue: 1,
              duration: 420,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(progress, {
              toValue: 0,
              duration: 420,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.delay(240),
          ])
        ),
      ])
    );

    animations.forEach((anim) => anim.start());
    return () => {
      animations.forEach((anim) => anim.stop());
    };
  }, [dots]);

  const scaleRatio = size / RING_SIZE;

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading Lumen OS"
      style={{
        width: size,
        height: size,
        position: "relative",
        transform: scaleRatio === 1 ? undefined : [{ scale: scaleRatio }],
      }}
    >
      <View
        style={{
          position: "absolute",
          top: 2,
          left: 2,
          right: 2,
          bottom: 2,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: "rgba(16, 185, 129, 0.3)",
        }}
      />
      {dots.map((progress, idx) => {
        const dot = DOT_POSITIONS[idx];
        const opacity = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0.24, 1],
        });
        const scale = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0.72, 1.18],
        });
        return (
          <Animated.View
            key={idx}
            style={{
              position: "absolute",
              left: dot.cx,
              top: dot.cy,
              width: DOT_SIZE,
              height: DOT_SIZE,
              borderRadius: DOT_SIZE / 2,
              backgroundColor: "#10b981",
              opacity,
              transform: [{ scale }],
              shadowColor: "#10b981",
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.75,
              shadowRadius: 6,
            }}
          />
        );
      })}
    </View>
  );
}

/**
 * Custom pulsing emerald orbital dot ring replacing stock spinners during splash/boot.
 */
export function SplashDotRing({ size = RING_SIZE }: { size?: number }) {
  return IS_WEB ? (
    <SplashDotRingWeb size={size} />
  ) : (
    <SplashDotRingNative size={size} />
  );
}
