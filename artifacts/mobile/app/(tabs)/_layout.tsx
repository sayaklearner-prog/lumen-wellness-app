import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { Tabs, useRouter } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  LayoutGrid,
  Sparkles,
  Activity,
  Utensils,
} from "lucide-react-native";
import { SlideMenuProvider, useSlideMenu } from "@/context/SlideMenuContext";
import { ControlCenterProvider, useControlCenter } from "@/context/ControlCenterContext";
import { SlideMenuDrawer } from "@/components/SlideMenuDrawer";
import { HealthOsControlCenterModal } from "@/components/controlcenter/HealthOsControlCenterModal";
import { GlobalStepTracker } from "@/components/GlobalStepTracker";
import { recordTabVisit } from "@/services/backNavigation";
import THEME from "@/constants/theme";

const IS_WEB = Platform.OS === "web";

// Inject GPU CSS for the sliding pill & active label fade on web
let pillCssInjected = false;
function injectPillCSS() {
  if (pillCssInjected || !IS_WEB || typeof document === "undefined") return;
  pillCssInjected = true;
  const style = document.createElement("style");
  style.id = "lumen-pill-transitions";
  style.textContent = `
    .lumen-tab-bar-shell {
      contain: layout style;
    }
    .lumen-scene-contain {
      contain: layout style;
    }
    .lumen-tab-btn {
      transition: transform 90ms cubic-bezier(0.25, 0.1, 0.25, 1);
    }
    .lumen-tab-btn:active {
      transform: scale3d(0.97, 0.97, 1);
    }
    .lumen-sliding-pill-pos {
      position: absolute;
      left: 0;
      height: 48px;
      opacity: 0;
      transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1),
                  width 180ms cubic-bezier(0.22, 1, 0.36, 1),
                  opacity 130ms cubic-bezier(0.22, 1, 0.36, 1);
      will-change: transform, width, opacity;
      pointer-events: none;
    }
    .lumen-sliding-pill-inner {
      width: 100%;
      height: 100%;
      border-radius: 24px;
      background-color: #ffffff;
      box-shadow: 0 2px 10px rgba(16, 185, 129, 0.25);
      will-change: transform;
    }
    .lumen-tab-label-enter {
      animation: lumenLabelFade 160ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    @keyframes lumenLabelFade {
      from { opacity: 0; transform: translate3d(0, 2px, 0); }
      to   { opacity: 1; transform: translate3d(0, 0, 0); }
    }
  `;
  document.head.appendChild(style);
}

/**
 * GPU-composited scene entry transition on Web/Capacitor.
 * Replaces JS-thread `@react-navigation/bottom-tabs` Animated scene interpolation
 * so switching tabs animates on Chromium's compositor thread with zero JS jank.
 */
let initialTabBootHandled = false;

function TabSceneTransition({ children }: { children: React.ReactNode }) {
  const isFocused = useIsFocused();
  const sceneRef = useRef<View>(null);
  const animRef = useRef<Animation | null>(null);
  const wasFocusedRef = useRef(false);

  useLayoutEffect(() => {
    if (!IS_WEB) return;
    const node = sceneRef.current as unknown as HTMLElement | null;
    if (!node) return;

    if (!isFocused) {
      wasFocusedRef.current = false;
      animRef.current?.cancel();
      animRef.current = null;
      node.style.opacity = "";
      node.style.transform = "";
      node.style.willChange = "";
      return;
    }

    if (wasFocusedRef.current) return;
    wasFocusedRef.current = true;

    // Render the first booted tab immediately (Splash overlay handles initial entrance).
    if (!initialTabBootHandled) {
      initialTabBootHandled = true;
      return;
    }

    animRef.current?.cancel();
    animRef.current = null;

    if (typeof node.animate !== "function") return;

    node.style.willChange = "opacity, transform";
    node.style.opacity = "0";
    node.style.transform = "translate3d(0, 8px, 0)";

    let raf1 = 0;
    let raf2 = 0;
    let cancelled = false;

    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (cancelled) return;
        const anim = node.animate(
          [
            { opacity: 0, transform: "translate3d(0, 8px, 0)" },
            { opacity: 1, transform: "translate3d(0, 0, 0)" },
          ],
          {
            duration: 195,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "none",
          }
        );
        node.style.opacity = "";
        node.style.transform = "";
        anim.onfinish = () => {
          node.style.willChange = "";
          if (animRef.current === anim) {
            animRef.current = null;
          }
        };
        anim.oncancel = () => {
          node.style.willChange = "";
        };
        animRef.current = anim;
      });
    });

    return () => {
      cancelled = true;
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      animRef.current?.cancel();
      animRef.current = null;
      node.style.opacity = "";
      node.style.transform = "";
      node.style.willChange = "";
    };
  }, [isFocused]);

  useEffect(() => {
    if (!IS_WEB) return;
    const node = sceneRef.current as unknown as HTMLElement | null;
    if (node) {
      node.classList.add("lumen-scene-contain");
    }
  }, []);

  if (!IS_WEB) {
    return <View style={styles.sceneContainer}>{children}</View>;
  }

  return (
    <View ref={sceneRef} style={styles.sceneContainer}>
      {children}
    </View>
  );
}

/**
 * EXACT 4 PRIMARY TABS ONLY
 * ─────────────────────────────────────────────────────────────
 * Strictly limits bottom navigation to the 4 core buttons:
 *  1. Home (Grid)
 *  2. Coach (Sparkles)
 *  3. Nutrition (Utensils)
 *  4. Activity (Activity Pulse)
 */
const PRIMARY_TABS: Record<
  string,
  { label: string; icon: (color: string, focused: boolean) => React.ReactNode }
> = {
  index: {
    label: "Home",
    icon: (color, focused) => (
      <LayoutGrid size={19} color={color} strokeWidth={focused ? 2.5 : 2.0} />
    ),
  },
  coach: {
    label: "Coach",
    icon: (color, focused) => (
      <Sparkles size={19} color={color} strokeWidth={focused ? 2.5 : 2.0} />
    ),
  },
  nutrition: {
    label: "Nutrition",
    icon: (color, focused) => (
      <Utensils size={19} color={color} strokeWidth={focused ? 2.5 : 2.0} />
    ),
  },
  activity: {
    label: "Activity",
    icon: (color, focused) => (
      <Activity size={19} color={color} strokeWidth={focused ? 2.5 : 2.0} />
    ),
  },
};

const FloatingCapsuleTabBar = React.memo(function FloatingCapsuleTabBar({
  state,
  navigation,
}: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const validRoutes = state.routes.filter((route) => route.name in PRIMARY_TABS);
  const bottomInset =
    Platform.OS === "ios"
      ? Math.max(insets.bottom, 20)
      : Math.max(insets.bottom + 12, 18);

  const activeRouteName = state.routes[state.index]?.name;
  const isPrimaryActive = Boolean(activeRouteName && activeRouteName in PRIMARY_TABS);

  const layoutsRef = useRef<Record<string, { x: number; width: number }>>({});
  const prevActiveRouteRef = useRef<string | undefined>(undefined);

  // Web CSS-driven pill refs
  const trackRef = useRef<View>(null);
  const slotNodeRefs = useRef<Record<string, HTMLElement | null>>({});
  const pillPosRef = useRef<HTMLDivElement | null>(null);
  const pillInnerRef = useRef<HTMLDivElement | null>(null);
  const pillPopWebAnimRef = useRef<Animation | null>(null);
  const pillInitializedWebRef = useRef(false);

  // Native Animated-driven pill values
  const pillX = useRef(new Animated.Value(0)).current;
  const pillW = useRef(new Animated.Value(0)).current;
  const pillOpacity = useRef(new Animated.Value(0)).current;
  const pillScale = useRef(new Animated.Value(1)).current;
  const labelOpacity = useRef(new Animated.Value(1)).current;
  const pillInitializedRef = useRef(false);
  const pillMoveAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const pillPopAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  if (IS_WEB) {
    injectPillCSS();
  }

  const triggerPillPopWeb = useCallback(() => {
    const innerEl = pillInnerRef.current;
    if (!innerEl || typeof innerEl.animate !== "function") return;
    pillPopWebAnimRef.current?.cancel();
    pillPopWebAnimRef.current = innerEl.animate(
      [
        { transform: "scale3d(1, 1, 1)" },
        { transform: "scale3d(1.06, 1.06, 1)", offset: 0.45 },
        { transform: "scale3d(1, 1, 1)" },
      ],
      {
        delay: 90,
        duration: 200,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      }
    );
  }, []);

  const measureActiveSlotWeb = useCallback((routeName: string) => {
    const trackEl = trackRef.current as unknown as HTMLElement | null;
    const slotEl = slotNodeRefs.current[routeName];
    if (!trackEl || !slotEl) return null;
    const trackRect = trackEl.getBoundingClientRect();
    const slotRect = slotEl.getBoundingClientRect();
    if (!slotRect.width) return null;
    const measured = {
      x: slotRect.left - trackRect.left,
      width: slotRect.width,
    };
    layoutsRef.current[routeName] = measured;
    return measured;
  }, []);

  const updatePillWeb = useCallback(
    (routeName: string, animate: boolean) => {
      const rect = measureActiveSlotWeb(routeName) ?? layoutsRef.current[routeName];
      const el = pillPosRef.current;
      if (!rect || !el) return;

      if (!animate) {
        el.style.transition = "none";
        el.style.width = `${rect.width}px`;
        el.style.transform = `translate3d(${rect.x}px, 0, 0)`;
        el.style.opacity = "1";
        pillInitializedWebRef.current = true;
        requestAnimationFrame(() => {
          if (pillPosRef.current) {
            pillPosRef.current.style.transition = "";
          }
        });
        return;
      }

      el.style.width = `${rect.width}px`;
      el.style.transform = `translate3d(${rect.x}px, 0, 0)`;
      el.style.opacity = "1";
    },
    [measureActiveSlotWeb]
  );

  const triggerPillPopNative = useCallback(() => {
    if (IS_WEB) return;
    pillPopAnimRef.current?.stop();
    pillScale.setValue(1);
    const popAnim = Animated.sequence([
      Animated.delay(90),
      Animated.timing(pillScale, {
        toValue: 1.06,
        duration: 110,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }),
      Animated.spring(pillScale, {
        toValue: 1,
        tension: 260,
        friction: 14,
        useNativeDriver: false,
      }),
    ]);
    pillPopAnimRef.current = popAnim;
    popAnim.start();
  }, [pillScale]);

  const animatePillToNative = useCallback(
    (routeName: string) => {
      if (IS_WEB) return;
      const rect = layoutsRef.current[routeName];
      if (!rect) return;

      if (!pillInitializedRef.current) {
        pillInitializedRef.current = true;
        pillX.setValue(rect.x);
        pillW.setValue(rect.width);
        pillOpacity.setValue(1);
        return;
      }

      pillMoveAnimRef.current?.stop();
      const moveAnim = Animated.parallel([
        Animated.spring(pillX, {
          toValue: rect.x,
          tension: 170,
          friction: 18,
          useNativeDriver: false,
        }),
        Animated.spring(pillW, {
          toValue: rect.width,
          tension: 170,
          friction: 18,
          useNativeDriver: false,
        }),
        Animated.timing(pillOpacity, {
          toValue: 1,
          duration: 160,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ]);
      pillMoveAnimRef.current = moveAnim;
      moveAnim.start();
    },
    [pillX, pillW, pillOpacity]
  );

  useLayoutEffect(() => {
    if (!isPrimaryActive || !activeRouteName) {
      prevActiveRouteRef.current = undefined;

      if (IS_WEB) {
        pillPopWebAnimRef.current?.cancel();
        if (pillPosRef.current) pillPosRef.current.style.opacity = "0";
      } else {
        pillPopAnimRef.current?.stop();
        pillScale.setValue(1);
        Animated.timing(pillOpacity, {
          toValue: 0,
          duration: 150,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }).start();
      }
      return;
    }

    const isInitialized = IS_WEB ? pillInitializedWebRef.current : pillInitializedRef.current;
    const didSwitchTab = isInitialized && prevActiveRouteRef.current !== activeRouteName;
    prevActiveRouteRef.current = activeRouteName;

    if (IS_WEB) {
      // Measure synchronously right after commit (before paint) to avoid stale ResizeObserver jumps.
      updatePillWeb(activeRouteName, isInitialized);
      if (didSwitchTab) {
        const raf = requestAnimationFrame(() => {
          triggerPillPopWeb();
        });
        return () => cancelAnimationFrame(raf);
      }
    } else {
      labelOpacity.setValue(0);
      Animated.timing(labelOpacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      animatePillToNative(activeRouteName);
      if (didSwitchTab) {
        triggerPillPopNative();
      }
    }
  }, [
    activeRouteName,
    isPrimaryActive,
    animatePillToNative,
    triggerPillPopNative,
    updatePillWeb,
    triggerPillPopWeb,
    pillOpacity,
    pillScale,
    labelOpacity,
  ]);

  useEffect(() => {
    if (!IS_WEB || typeof window === "undefined") return;
    const handleResize = () => {
      if (isPrimaryActive && activeRouteName) {
        updatePillWeb(activeRouteName, false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [activeRouteName, isPrimaryActive, updatePillWeb]);

  const renderPill = () => {
    if (IS_WEB) {
      return (
        <View ref={trackRef} style={styles.slidingPillTrack} pointerEvents="none">
          <div
            ref={(el) => {
              pillPosRef.current = el;
            }}
            className="lumen-sliding-pill-pos"
          >
            <div
              ref={(el) => {
                pillInnerRef.current = el;
              }}
              className="lumen-sliding-pill-inner"
            />
          </div>
        </View>
      );
    }
    return (
      <View style={styles.slidingPillTrack} pointerEvents="none">
        <Animated.View
          style={[
            styles.slidingPill,
            {
              width: pillW,
              opacity: pillOpacity,
              transform: [{ translateX: pillX }, { scale: pillScale }],
            },
          ]}
        />
      </View>
    );
  };

  return (
    <View style={[styles.floatingBarWrapper, { bottom: bottomInset }]} pointerEvents="box-none">
      <View style={styles.floatingBar} renderToHardwareTextureAndroid={true}>
        {renderPill()}

        {validRoutes.map((route) => {
          const tabConfig = PRIMARY_TABS[route.name];
          const isFocused = activeRouteName === route.name;

          const onPress = () => {
            const event = navigation.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              if (!IS_WEB) {
                try {
                  Haptics.selectionAsync();
                } catch {}
              }
              recordTabVisit(route.name);
              navigation.navigate(route.name);
            }
          };

          const onSlotLayout = (e: LayoutChangeEvent) => {
            if (IS_WEB) return;
            const { x, width } = e.nativeEvent.layout;
            const prev = layoutsRef.current[route.name];
            layoutsRef.current[route.name] = { x, width };

            if (
              isFocused &&
              (!prev ||
                Math.abs(prev.x - x) > 0.5 ||
                Math.abs(prev.width - width) > 0.5)
            ) {
              animatePillToNative(route.name);
            }
          };

          const renderLabel = () => {
            if (IS_WEB) {
              return (
                <span
                  key={activeRouteName}
                  className="lumen-tab-label-enter"
                  style={{
                    color: "#0b1612",
                    fontSize: 13,
                    fontWeight: 800,
                    letterSpacing: -0.2,
                  }}
                >
                  {tabConfig.label}
                </span>
              );
            }
            return (
              <Animated.Text style={[styles.activeCapsuleText, { opacity: labelOpacity }]}>
                {tabConfig.label}
              </Animated.Text>
            );
          };

          return (
            <Pressable
              key={route.key}
              ref={(el) => {
                if (IS_WEB) {
                  const node = el as unknown as HTMLElement | null;
                  slotNodeRefs.current[route.name] = node;
                  if (node && !node.classList.contains("lumen-tab-btn")) {
                    node.classList.add("lumen-tab-btn");
                  }
                }
              }}
              onLayout={IS_WEB ? undefined : onSlotLayout}
              onPress={onPress}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              style={
                IS_WEB
                  ? styles.tabPressable
                  : ({ pressed }) => [
                      styles.tabPressable,
                      pressed && { opacity: 0.84, transform: [{ scale: 0.965 }] },
                    ]
              }
            >
              {isFocused ? (
                <View style={styles.activeCapsuleSlot}>
                  {tabConfig.icon("#0b1612", true)}
                  {renderLabel()}
                </View>
              ) : (
                <View style={styles.inactiveIconCircle}>
                  {tabConfig.icon("#e2ece7", false)}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

function TabsContent() {
  const router = useRouter();
  const { isLeftOpen, closeLeftMenu } = useSlideMenu();
  const { isControlCenterOpen, closeControlCenter } = useControlCenter();

  // Listen to tab pop events triggered by Android hardware back button
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleNav = (e: any) => {
      const targetTab = e?.detail;
      if (targetTab) {
        router.replace(`/(tabs)/${targetTab === "index" ? "" : targetTab}` as any);
      }
    };
    window.addEventListener("lumenNavigateTab", handleNav);
    return () => window.removeEventListener("lumenNavigateTab", handleNav);
  }, [router]);

  return (
    <View style={{ flex: 1, backgroundColor: THEME.colors.bgSolid }}>
      {/* 24/7 Continuous Internal Device Step & Motion Tracker */}
      <GlobalStepTracker />

      <Tabs
        backBehavior="history"
        tabBar={(props) => <FloatingCapsuleTabBar {...props} />}
        screenLayout={({ children }) => (
          <TabSceneTransition>{children}</TabSceneTransition>
        )}
        screenOptions={
          IS_WEB
            ? {
                headerShown: false,
                animation: "fade",
                // Keep outgoing tab visible underneath during GPU crossfade (prevents 1-frame dark blink).
                transitionSpec: {
                  animation: "timing",
                  config: {
                    duration: 240,
                    easing: Easing.out(Easing.cubic),
                  },
                },
                sceneStyleInterpolator: () => ({ sceneStyle: {} }),
                sceneStyle: { backgroundColor: "transparent" },
              }
            : {
                headerShown: false,
                animation: "fade",
                sceneStyle: { backgroundColor: THEME.colors.bgSolid },
                transitionSpec: {
                  animation: "timing",
                  config: {
                    duration: 210,
                    easing: Easing.out(Easing.cubic),
                  },
                },
                sceneStyleInterpolator: ({ current }) => ({
                  sceneStyle: {
                    opacity: current.progress.interpolate({
                      inputRange: [-1, 0, 1],
                      outputRange: [0, 1, 0],
                    }),
                    transform: [
                      {
                        translateY: current.progress.interpolate({
                          inputRange: [-1, 0, 1],
                          outputRange: [8, 0, 8],
                        }),
                      },
                    ],
                  },
                }),
              }
        }
      >
        <Tabs.Screen name="index" options={{ title: "Home" }} />
        <Tabs.Screen name="coach" options={{ title: "Coach" }} />
        <Tabs.Screen name="nutrition" options={{ title: "Nutrition" }} />
        <Tabs.Screen name="activity" options={{ title: "Activity" }} />
        <Tabs.Screen name="calendar" options={{ href: null }} />
        <Tabs.Screen name="reminders" options={{ href: null }} />
        <Tabs.Screen name="profile" options={{ href: null }} />
        <Tabs.Screen name="analytics" options={{ href: null }} />
        <Tabs.Screen name="safety" options={{ href: null }} />
        <Tabs.Screen name="achievements" options={{ href: null }} />
      </Tabs>

      {/* Primary Left Slide Drawer */}
      <SlideMenuDrawer side="left" isOpen={isLeftOpen} onClose={closeLeftMenu} />

      {/* Health OS Control Center Modal (HUD) */}
      <HealthOsControlCenterModal visible={isControlCenterOpen} onClose={closeControlCenter} />
    </View>
  );
}

export default function TabsLayout() {
  return (
    <SlideMenuProvider>
      <ControlCenterProvider>
        <TabsContent />
      </ControlCenterProvider>
    </SlideMenuProvider>
  );
}

const styles = StyleSheet.create({
  sceneContainer: {
    flex: 1,
    backgroundColor: THEME.colors.bgSolid,
  },
  floatingBarWrapper: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
  },
  floatingBar: {
    width: "100%",
    maxWidth: 400,
    height: 64,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(14, 25, 20, 0.96)",
    borderRadius: 36,
    borderWidth: 1.5,
    borderColor: "rgba(255, 255, 255, 0.12)",
    paddingHorizontal: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 12,
  },
  tabPressable: {
    zIndex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  slidingPillTrack: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
  },
  slidingPill: {
    position: "absolute",
    left: 0,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#ffffff",
    shadowColor: "#10b981",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  activeCapsuleSlot: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 24,
    paddingHorizontal: 18,
  },
  activeCapsuleText: {
    color: "#0b1612",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  inactiveIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
});
