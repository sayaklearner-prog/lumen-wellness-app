import React, { useEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleProp, View, ViewStyle } from "react-native";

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

const IS_WEB = Platform.OS === "web";
const USE_NATIVE_DRIVER = !IS_WEB;

function FadeGlideViewWeb({
  triggerKey,
  children,
  style,
  duration = 200,
  distance = 8,
}: FadeGlideViewProps) {
  const viewRef = useRef<View>(null);
  const animRef = useRef<Animation | null>(null);
  const prevKeyRef = useRef<string | number>(triggerKey);

  useEffect(() => {
    // Skip duplicate fade on initial mount (TabSceneTransition already animates tab entry)
    if (prevKeyRef.current === triggerKey) return;
    prevKeyRef.current = triggerKey;

    const node = viewRef.current as unknown as HTMLElement | null;
    if (!node || typeof node.animate !== "function") return;

    animRef.current?.cancel();
    animRef.current = node.animate(
      [
        { opacity: 0.01, transform: `translate3d(0, ${distance}px, 0)` },
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
      ],
      {
        duration: duration + 20,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      }
    );

    return () => {
      animRef.current?.cancel();
    };
  }, [triggerKey, duration, distance]);

  return (
    <View ref={viewRef} style={style}>
      {children}
    </View>
  );
}

function FadeGlideViewNative({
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

/**
 * Reusable motion container that transitions its content with a soft fade
 * and subtle upward micro-glide whenever `triggerKey` changes.
 *
 * On web/Capacitor: uses GPU-composited Web Animations API directly on View
 * (zero React re-renders, preserves flex layout).
 * On native: uses React Native Animated API with native driver.
 */
export function FadeGlideView(props: FadeGlideViewProps) {
  return IS_WEB ? <FadeGlideViewWeb {...props} /> : <FadeGlideViewNative {...props} />;
}
