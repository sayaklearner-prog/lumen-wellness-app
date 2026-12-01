import React, { useCallback, useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  GestureResponderEvent,
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  View,
  ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";

export type TactileHaptic = "light" | "medium" | "selection" | "none";

interface PressableScaleProps extends Omit<PressableProps, "style"> {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Target scale while pressed (default: 0.965). */
  scaleTo?: number;
  /** Target opacity while pressed (default: 0.88). */
  opacityTo?: number;
  /** Optional haptic feedback fired on press (skipped on web). */
  haptic?: TactileHaptic;
}

const IS_WEB = Platform.OS === "web";
const USE_NATIVE_DRIVER = !IS_WEB;
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function fireHaptic(haptic: TactileHaptic) {
  if (haptic === "none" || IS_WEB) return;
  try {
    if (haptic === "selection") {
      Haptics.selectionAsync();
    } else if (haptic === "medium") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Ignore haptic errors on unsupported environments
  }
}

function PressableScaleWeb({
  children,
  style,
  scaleTo = 0.965,
  opacityTo = 0.88,
  haptic = "none",
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  ...rest
}: PressableScaleProps) {
  const pressableRef = useRef<View>(null);
  const pressedAtRef = useRef<number>(0);
  const isPressedRef = useRef<boolean>(false);
  const releaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cleanupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const engagePressVisual = useCallback(() => {
    if (disabled || isPressedRef.current) return;
    if (releaseTimerRef.current) {
      clearTimeout(releaseTimerRef.current);
      releaseTimerRef.current = null;
    }
    if (cleanupTimerRef.current) {
      clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }
    isPressedRef.current = true;
    pressedAtRef.current = typeof performance !== "undefined" ? performance.now() : Date.now();
    const node = pressableRef.current as unknown as HTMLElement | null;
    if (node?.style) {
      node.style.willChange = "transform, opacity";
      node.style.transition =
        "transform 80ms cubic-bezier(0.25, 0.1, 0.25, 1), opacity 80ms cubic-bezier(0.25, 0.1, 0.25, 1)";
      node.style.transform = `scale3d(${scaleTo}, ${scaleTo}, 1)`;
      node.style.opacity = String(opacityTo);
    }
  }, [disabled, scaleTo, opacityTo]);

  const releasePressVisual = useCallback((immediate = false) => {
    if (!isPressedRef.current && !immediate) return;
    isPressedRef.current = false;

    const applyRelease = () => {
      const node = pressableRef.current as unknown as HTMLElement | null;
      if (!node?.style) return;
      node.style.transition =
        "transform 190ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 130ms ease-out";
      node.style.transform = "scale3d(1, 1, 1)";
      node.style.opacity = "1";
      cleanupTimerRef.current = setTimeout(() => {
        const current = pressableRef.current as unknown as HTMLElement | null;
        if (current?.style && !isPressedRef.current) {
          current.style.transition = "";
          current.style.transform = "";
          current.style.opacity = "";
          current.style.willChange = "";
        }
      }, 210);
    };

    if (immediate) {
      if (releaseTimerRef.current) {
        clearTimeout(releaseTimerRef.current);
        releaseTimerRef.current = null;
      }
      applyRelease();
      return;
    }

    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const elapsed = now - pressedAtRef.current;
    const minHoldMs = 70;
    if (elapsed < minHoldMs) {
      releaseTimerRef.current = setTimeout(() => {
        releaseTimerRef.current = null;
        applyRelease();
      }, minHoldMs - elapsed);
    } else {
      applyRelease();
    }
  }, []);

  useEffect(() => {
    const node = pressableRef.current as unknown as HTMLElement | null;
    if (!node || typeof node.addEventListener !== "function") return;

    const onPointerDown = () => engagePressVisual();
    const onPointerUp = () => releasePressVisual(false);
    const onPointerCancel = () => releasePressVisual(true);

    node.addEventListener("pointerdown", onPointerDown, { passive: true });
    node.addEventListener("pointerup", onPointerUp, { passive: true });
    node.addEventListener("pointercancel", onPointerCancel, { passive: true });
    node.addEventListener("pointerleave", onPointerCancel, { passive: true });

    return () => {
      node.removeEventListener("pointerdown", onPointerDown);
      node.removeEventListener("pointerup", onPointerUp);
      node.removeEventListener("pointercancel", onPointerCancel);
      node.removeEventListener("pointerleave", onPointerCancel);
      if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current);
      if (cleanupTimerRef.current) clearTimeout(cleanupTimerRef.current);
    };
  }, [engagePressVisual, releasePressVisual]);

  const handlePressIn = useCallback(
    (e: GestureResponderEvent) => {
      engagePressVisual();
      onPressIn?.(e);
    },
    [engagePressVisual, onPressIn]
  );

  const handlePressOut = useCallback(
    (e: GestureResponderEvent) => {
      releasePressVisual(false);
      onPressOut?.(e);
    },
    [releasePressVisual, onPressOut]
  );

  const handlePress = useCallback(
    (e: GestureResponderEvent) => {
      if (!disabled) fireHaptic(haptic);
      onPress?.(e);
    },
    [disabled, haptic, onPress]
  );

  return (
    <Pressable
      {...rest}
      ref={pressableRef}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      style={style}
    >
      {children}
    </Pressable>
  );
}

function PressableScaleNative({
  children,
  style,
  scaleTo = 0.965,
  opacityTo = 0.88,
  haptic = "none",
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  ...rest
}: PressableScaleProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  const handlePressIn = (e: GestureResponderEvent) => {
    if (!disabled) {
      Animated.parallel([
        Animated.timing(scale, {
          toValue: scaleTo,
          duration: 90,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(opacity, {
          toValue: opacityTo,
          duration: 90,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start();
    }
    onPressIn?.(e);
  };

  const handlePressOut = (e: GestureResponderEvent) => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        tension: 300,
        friction: 14,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 120,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
    onPressOut?.(e);
  };

  const handlePress = (e: GestureResponderEvent) => {
    if (!disabled) {
      fireHaptic(haptic);
    }
    onPress?.(e);
  };

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      style={[
        style,
        {
          opacity,
          transform: [{ scale }],
        },
      ]}
    >
      {children}
    </AnimatedPressable>
  );
}

/**
 * Tactile Pressable wrapper that compresses subtly on press-in and springs back
 * on release, with optional cross-platform-safe Expo Haptics feedback.
 *
 * On web/Capacitor: uses direct GPU CSS transitions on Pressable host element
 * (zero React re-renders, 100% preserves flex layout).
 * On native: uses React Native Animated API with native driver.
 */
export function PressableScale(props: PressableScaleProps) {
  return IS_WEB ? <PressableScaleWeb {...props} /> : <PressableScaleNative {...props} />;
}
