import React, { useEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleProp, ViewStyle } from "react-native";

interface FadeGlideViewProps {
  /** Changing this key triggers a soft fade + upward micro-glide settle. */
  triggerKey: string | number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Animation duration in milliseconds (default: 200ms). */
  duration?: number;
  /** Vertical offset in pixels to settle from (default: 8px). */
  distance?: number;
}

const USE_NATIVE_DRIVER = Platform.OS !== "web";

/**
 * Reusable motion container that transitions its content with a soft fade
 * and subtle upward micro-glide whenever `triggerKey` changes.
 */
export function FadeGlideView({
  triggerKey,
  children,
  style,
  duration = 200,
  distance = 8,
}: FadeGlideViewProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(distance)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    animRef.current?.stop();
    opacity.setValue(0);
    translateY.setValue(distance);

    const anim = Animated.stagger(30, [
      Animated.timing(opacity, {
        toValue: 1,
        duration: duration + 40,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        tension: 220,
        friction: 22,
        overshootClamping: true,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]);

    animRef.current = anim;
    anim.start();

    return () => {
      anim.stop();
    };
  }, [triggerKey, duration, distance, opacity, translateY]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
