import React, { useCallback, useEffect, useRef } from "react";
import { Tabs, useRouter } from "expo-router";
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { 
  LayoutGrid, 
  Sparkles, 
  Activity, 
  Utensils 
} from "lucide-react-native";
import { SlideMenuProvider, useSlideMenu } from "@/context/SlideMenuContext";
import { ControlCenterProvider, useControlCenter } from "@/context/ControlCenterContext";
import { SlideMenuDrawer } from "@/components/SlideMenuDrawer";
import { HealthOsControlCenterModal } from "@/components/controlcenter/HealthOsControlCenterModal";
import { GlobalStepTracker } from "@/components/GlobalStepTracker";
import { recordTabVisit } from "@/services/backNavigation";
import THEME from "@/constants/theme";

/**
 * EXACT 4 PRIMARY TABS ONLY
 * ─────────────────────────────────────────────────────────────
 * Strictly limits bottom navigation to the 4 core buttons:
 *  1. Home (Grid)
 *  2. Coach (Sparkles)
 *  3. Nutrition (Utensils)
 *  4. Activity (Activity Pulse)
 *
 * All other auxiliary screens (reminders, profile, analytics,
 * safety, achievements) are accessed exclusively via the slide
 * drawer and in-app triggers, never appearing in the bottom bar.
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

/**
 * Luxury 4-Button Floating Capsule Navigation Bar
 * ─────────────────────────────────────────────────────────────
 * Matches the reference design aesthetic (Image 1):
 *  - Exactly 4 balanced buttons (Home, Coach, Nutrition, Activity)
 *  - Active tab: Smooth rounded white capsule pill with dark icon & bold label
 *  - Inactive tabs: Clean circular touch targets with subtle glass rings & bright crisp icons
 *  - Elevated dark capsule bar with smooth rounded ends (radius 36)
 *  - Zero sharp squares, zero clipped labels, zero leaked auxiliary tabs
 */
const FloatingCapsuleTabBar = React.memo(function FloatingCapsuleTabBar({
  state,
  descriptors,
  navigation,
}: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  // STRICT FILTER: Only include the 4 allowed primary tabs
  const validRoutes = state.routes.filter((route) => route.name in PRIMARY_TABS);
  const bottomInset = Platform.OS === "ios"
    ? Math.max(insets.bottom, 20)
    : Math.max(insets.bottom + 12, 18);

  const activeRouteName = state.routes[state.index]?.name;
  const isPrimaryActive = Boolean(activeRouteName && activeRouteName in PRIMARY_TABS);

  const layoutsRef = useRef<Record<string, { x: number; width: number }>>({});
  const pillX = useRef(new Animated.Value(0)).current;
  const pillW = useRef(new Animated.Value(0)).current;
  const pillOpacity = useRef(new Animated.Value(0)).current;
  const pillScale = useRef(new Animated.Value(1)).current;
  const labelOpacity = useRef(new Animated.Value(1)).current;
  const pillInitializedRef = useRef(false);
  const prevActiveRouteRef = useRef<string | undefined>(undefined);
  const pillMoveAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const pillPopAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  const triggerPillPop = useCallback(() => {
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

  const animatePillTo = useCallback(
    (routeName: string) => {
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

  useEffect(() => {
    if (!isPrimaryActive || !activeRouteName) {
      prevActiveRouteRef.current = undefined;
      pillPopAnimRef.current?.stop();
      pillScale.setValue(1);
      Animated.timing(pillOpacity, {
        toValue: 0,
        duration: 150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
      return;
    }

    const didSwitchTab =
      pillInitializedRef.current &&
      prevActiveRouteRef.current !== activeRouteName;
    prevActiveRouteRef.current = activeRouteName;

    labelOpacity.setValue(0);
    Animated.timing(labelOpacity, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();

    animatePillTo(activeRouteName);
    if (didSwitchTab) {
      triggerPillPop();
    }
  }, [activeRouteName, isPrimaryActive, animatePillTo, triggerPillPop, pillOpacity, pillScale, labelOpacity]);

  return (
    <View style={[styles.floatingBarWrapper, { bottom: bottomInset }]} pointerEvents="box-none">
      <View style={styles.floatingBar} renderToHardwareTextureAndroid={true}>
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
              if (Platform.OS !== "web") {
                try {
                  Haptics.selectionAsync();
                } catch {}
              }
              recordTabVisit(route.name);
              navigation.navigate(route.name);
            }
          };

          const onSlotLayout = (e: LayoutChangeEvent) => {
            const { x, width } = e.nativeEvent.layout;
            const prev = layoutsRef.current[route.name];
            layoutsRef.current[route.name] = { x, width };

            if (
              isFocused &&
              (!prev ||
                Math.abs(prev.x - x) > 0.5 ||
                Math.abs(prev.width - width) > 0.5)
            ) {
              animatePillTo(route.name);
            }
          };

          return (
            <Pressable
              key={route.key}
              onLayout={onSlotLayout}
              onPress={onPress}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              style={({ pressed }) => [
                styles.tabPressable,
                pressed && { opacity: 0.84, transform: [{ scale: 0.965 }] },
              ]}
            >
              {isFocused ? (
                /* Active: Icon & label sit cleanly over the sliding white capsule pill */
                <View style={styles.activeCapsuleSlot}>
                  {tabConfig.icon("#0b1612", true)}
                  <Animated.Text style={[styles.activeCapsuleText, { opacity: labelOpacity }]}>
                    {tabConfig.label}
                  </Animated.Text>
                </View>
              ) : (
                /* Inactive: Clean round touch target with glass ring & bright crisp icon */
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
    <>
      {/* 24/7 Continuous Internal Device Step & Motion Tracker */}
      <GlobalStepTracker />

      <Tabs
        backBehavior="history"
        tabBar={(props) => <FloatingCapsuleTabBar {...props} />}
        screenOptions={{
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
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Home",
          }}
        />
        <Tabs.Screen
          name="coach"
          options={{
            title: "Coach",
          }}
        />
        <Tabs.Screen
          name="nutrition"
          options={{
            title: "Nutrition",
          }}
        />
        <Tabs.Screen
          name="activity"
          options={{
            title: "Activity",
          }}
        />
        <Tabs.Screen
          name="reminders"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen
          name="analytics"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen
          name="safety"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen
          name="achievements"
          options={{
            href: null,
          }}
        />
      </Tabs>

      {/* Primary Left Slide Drawer */}
      <SlideMenuDrawer side="left" isOpen={isLeftOpen} onClose={closeLeftMenu} />

      {/* Health OS Control Center Modal (HUD) */}
      <HealthOsControlCenterModal visible={isControlCenterOpen} onClose={closeControlCenter} />
    </>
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
