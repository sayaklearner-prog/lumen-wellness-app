import React, { useCallback, useRef } from "react";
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

  const handlePressIn = useCallback(
    (e: GestureResponderEvent) => {
      if (!disabled) {
        const node = pressableRef.current as unknown as HTMLElement | null;
        if (node?.style) {
          node.style.transition =
            "transform 85ms cubic-bezier(0.25, 0.1, 0.25, 1), opacity 85ms cubic-bezier(0.25, 0.1, 0.25, 1)";
          node.style.transform = `scale3d(${scaleTo}, ${scaleTo}, 1)`;
          node.style.opacity = String(opacityTo);
        }
      }
      onPressIn?.(e);
    },
    [disabled, scaleTo, opacityTo, onPressIn]
  );

  const handlePressOut = useCallback(
    (e: GestureResponderEvent) => {
      const node = pressableRef.current as unknown as HTMLElement | null;
      if (node?.style) {
        node.style.transition =
          "transform 190ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 120ms ease-out";
        node.style.transform = "scale3d(1, 1, 1)";
        node.style.opacity = "1";
      }
      onPressOut?.(e);
    },
    [onPressOut]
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
