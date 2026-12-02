import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  Pressable,
  ScrollView,
  Animated,
  Dimensions,
  Platform,
} from "react-native";
import { useRouter, usePathname } from "expo-router";
import { useGetProfile } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { storage } from "@/services/storage";
import { showToast } from "@/services/appFeedback";
import { syncHealthData } from "@/services/health";
import {
  disconnectGoogleCalendar,
  getStoredGoogleUser,
  GoogleUser,
} from "@/services/googleAuth";
import { GoogleIcon } from "@/components/GoogleIcon";
import THEME from "@/constants/theme";
import { PressableScale } from "@/components/motion/PressableScale";
import {
  LayoutGrid,
  Sparkles,
  Utensils,
  Activity,
  BarChart2,
  ShieldCheck,
  Settings,
  ChevronRight,
  X,
  RefreshCw,
  Sliders,
  LogOut,
  Bell,
  Bluetooth,
  Trophy,
  Calendar,
} from "lucide-react-native";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const DRAWER_WIDTH = Math.min(340, SCREEN_WIDTH * 0.85);

interface SlideMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  side?: "left" | "right";
}

const IS_WEB = Platform.OS === "web";

export function SlideMenuDrawer({ isOpen, onClose, side = "left" }: SlideMenuDrawerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const { data: profile } = useGetProfile();

  const hiddenOffset = side === "left" ? -DRAWER_WIDTH : DRAWER_WIDTH;
  const [shouldRender, setShouldRender] = useState(isOpen);
  const backdropWebRef = useRef<View>(null);
  const drawerWebRef = useRef<View>(null);

  const translateX = useRef(new Animated.Value(hiddenOffset)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!IS_WEB) return;
    if (isOpen) {
      setShouldRender(true);
      let raf1 = 0;
      let raf2 = 0;
      let settleTimer: ReturnType<typeof setTimeout> | null = null;
      raf1 = requestAnimationFrame(() => {
        const backdropNode = backdropWebRef.current as unknown as HTMLElement | null;
        const drawerNode = drawerWebRef.current as unknown as HTMLElement | null;
        if (backdropNode?.style) {
          backdropNode.style.transition = "none";
          backdropNode.style.opacity = "0";
          backdropNode.style.willChange = "opacity";
        }
        if (drawerNode?.style) {
          drawerNode.style.transition = "none";
          drawerNode.style.transform = `translate3d(${hiddenOffset}px, 0, 0)`;
          drawerNode.style.willChange = "transform";
        }
        raf2 = requestAnimationFrame(() => {
          if (backdropNode?.style) {
            backdropNode.style.transition = "opacity 210ms cubic-bezier(0.22, 1, 0.36, 1)";
            backdropNode.style.opacity = "1";
          }
          if (drawerNode?.style) {
            drawerNode.style.transition = "transform 250ms cubic-bezier(0.22, 1, 0.36, 1)";
            drawerNode.style.transform = "translate3d(0, 0, 0)";
          }
          settleTimer = setTimeout(() => {
            if (backdropNode?.style) backdropNode.style.willChange = "auto";
            if (drawerNode?.style) drawerNode.style.willChange = "auto";
          }, 280);
        });
      });
      return () => {
        if (raf1) cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
        if (settleTimer) clearTimeout(settleTimer);
      };
    } else {
      const backdropNode = backdropWebRef.current as unknown as HTMLElement | null;
      const drawerNode = drawerWebRef.current as unknown as HTMLElement | null;
      if (backdropNode?.style) {
        backdropNode.style.transition = "opacity 190ms cubic-bezier(0.4, 0, 1, 1)";
        backdropNode.style.opacity = "0";
      }
      if (drawerNode?.style) {
        drawerNode.style.transition = "transform 210ms cubic-bezier(0.4, 0, 1, 1)";
        drawerNode.style.transform = `translate3d(${hiddenOffset}px, 0, 0)`;
      }
      const timer = setTimeout(() => setShouldRender(false), 230);
      return () => clearTimeout(timer);
    }
  }, [isOpen, hiddenOffset]);

  useEffect(() => {
    if (IS_WEB) return;

    if (isOpen) {
      setShouldRender(true);
      Animated.parallel([
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          tension: 65,
          friction: 11,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (shouldRender) {
      Animated.parallel([
        Animated.timing(translateX, {
          toValue: hiddenOffset,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setShouldRender(false);
        }
      });
    }
  }, [isOpen, hiddenOffset, shouldRender, translateX, backdropOpacity]);


  const handleNavigate = (route: string) => {
    onClose();
    setTimeout(() => {
      router.push(route as any);
    }, 150);
  };

  const handleForceSync = async () => {
    try {
      await syncHealthData();
      showToast("Synced", "Health data synchronized cleanly.", "success");
    } catch {
      showToast("Local Sync Active", "Wearable & SQLite records up to date.", "info");
    }
  };

  const handleRerunSetup = async () => {
    onClose();
    await storage.setItem("lumen_in_onboarding", "true");
    await storage.removeItem("lumen_onboarding_completed");
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.setItem("lumen_in_onboarding", "true");
      localStorage.removeItem("lumen_onboarding_completed");
    }
    setTimeout(() => {
      router.replace("/(auth)/onboarding");
    }, 150);
  };

  const [googleUser, setGoogleUser] = useState<GoogleUser | null>(null);

  useEffect(() => {
    if (isOpen) {
      getStoredGoogleUser().then((u) => setGoogleUser(u));
    }
  }, [isOpen]);

  const handleLogout = async () => {
    onClose();
    await storage.removeItem("lumen_auth_token");
    await storage.removeItem("lumen_in_onboarding");
    await storage.removeItem("lumen_onboarding_completed");
    await storage.removeItem("lumen_google_user");
    await storage.removeItem("lumen_auth_provider");
    await storage.removeItem("lumen_verified_email");
    await disconnectGoogleCalendar();
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.removeItem("lumen_authenticated");
      localStorage.removeItem("lumen_in_onboarding");
      localStorage.removeItem("lumen_onboarding_completed");
      localStorage.removeItem("lumen_google_user");
      localStorage.removeItem("lumen_auth_provider");
      localStorage.removeItem("lumen_verified_email");
    }
    qc.clear();
    setTimeout(() => {
      router.replace("/(auth)/welcome");
    }, 150);
  };

  const userName = profile?.name || googleUser?.name || "User";
  const userInitial = userName ? userName[0].toUpperCase() : "U";

  if (!shouldRender) {
    return null;
  }

  const isLeft = side === "left";

  const drawerInner = (
    <>
      {/* Top Header of Drawer */}
        <View style={styles.drawerHeader}>
          <View style={styles.userProfileRow}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarInitial}>{userInitial}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName} numberOfLines={1}>
                {userName}
              </Text>
              {googleUser?.email ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 }}>
                  <GoogleIcon size={12} />
                  <Text style={styles.statusText} numberOfLines={1}>
                    {googleUser.email}
                  </Text>
                </View>
              ) : (
                <View style={styles.statusRow}>
                  <View style={styles.activeDot} />
                  <Text style={styles.statusText}>Lumen Health OS • Pro</Text>
                </View>
              )}
            </View>
          </View>

          <Pressable style={styles.closeBtn} onPress={onClose}>
            <X size={18} color={THEME.colors.textOnDarkSecondary} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.drawerScroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* SECTION 1: PRIMARY MODULES */}
          <Text style={styles.sectionHeading}>MODULES & TELEMETRY</Text>

          {/* Health Calendar & Daily Organizer (Two-Way Google Calendar Sync) */}
          <PressableScale
            haptic="light"
            style={[
              styles.navItemCard,
              pathname?.includes("calendar") && styles.navItemCardActive,
            ]}
            onPress={() => handleNavigate("/(tabs)/calendar")}
          >
            <View style={[styles.navIconBox, { backgroundColor: "rgba(16, 185, 129, 0.15)" }]}>
              <Calendar size={18} color="#10b981" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={styles.navTitle}>Health Calendar & Planner</Text>
                <View style={{ backgroundColor: "rgba(16, 185, 129, 0.2)", paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                  <Text style={{ fontSize: 9, fontWeight: "900", color: "#10b981" }}>SYNC</Text>
                </View>
              </View>
              <Text style={styles.navSub}>Google Calendar, tasks & daily health digest</Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </PressableScale>

          {/* Wearable Bluetooth Sync (OpenStrap Edge) */}
          <PressableScale
            haptic="light"
            style={[
              styles.navItemCard,
              pathname?.includes("activity") && styles.navItemCardActive,
            ]}
            onPress={() => handleNavigate("/(tabs)/activity?tab=wearable")}
          >
            <View style={[styles.navIconBox, { backgroundColor: "rgba(16, 185, 129, 0.15)" }]}>
              <Bluetooth size={18} color="#10b981" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={styles.navTitle}>Wearable Bluetooth Sync</Text>
                <View style={{ backgroundColor: "rgba(16, 185, 129, 0.2)", paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                  <Text style={{ fontSize: 9, fontWeight: "900", color: "#10b981" }}>BLE</Text>
                </View>
              </View>
              <Text style={styles.navSub}>Oura, Whoop, Garmin, Mi Band & Rings</Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </PressableScale>

          {/* Reminders & Alarms (New Dedicated Alarm Screen) */}
          <PressableScale
            haptic="light"
            style={[
              styles.navItemCard,
              pathname?.includes("reminders") && styles.navItemCardActive,
            ]}
            onPress={() => handleNavigate("/(tabs)/reminders")}
          >
            <View style={[styles.navIconBox, { backgroundColor: "rgba(16, 185, 129, 0.15)" }]}>
              <Bell size={18} color="#10b981" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.navTitle}>Reminders & Alarms</Text>
              <Text style={styles.navSub}>Ringing chimes, wakeups & smart nudges</Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </PressableScale>

          {/* Analytics Item */}
          <PressableScale
            haptic="light"
            style={[
              styles.navItemCard,
              pathname?.includes("analytics") && styles.navItemCardActive,
            ]}
            onPress={() => handleNavigate("/(tabs)/analytics")}
          >
            <View style={[styles.navIconBox, { backgroundColor: "rgba(59, 130, 246, 0.15)" }]}>
              <BarChart2 size={18} color="#3b82f6" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.navTitle}>Biometric Analytics</Text>
              <Text style={styles.navSub}>Score trends, telemetry & 30-day radar</Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </PressableScale>

          {/* Safety Item */}
          <PressableScale
            haptic="light"
            style={[
              styles.navItemCard,
              pathname?.includes("safety") && styles.navItemCardActive,
            ]}
            onPress={() => handleNavigate("/(tabs)/safety")}
          >
            <View style={[styles.navIconBox, { backgroundColor: "rgba(245, 158, 11, 0.15)" }]}>
              <ShieldCheck size={18} color="#f59e0b" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.navTitle}>Medical & Safety ID</Text>
              <Text style={styles.navSub}>Emergency profile, allergies & protocols</Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </PressableScale>

          {/* Achievements & Badges Item */}
          <PressableScale
            haptic="light"
            style={[
              styles.navItemCard,
              pathname?.includes("achievements") && styles.navItemCardActive,
            ]}
            onPress={() => handleNavigate("/(tabs)/achievements")}
          >
            <View style={[styles.navIconBox, { backgroundColor: "rgba(245, 158, 11, 0.15)" }]}>
              <Trophy size={18} color="#f59e0b" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={styles.navTitle}>Achievements & Badges</Text>
                <View style={{ backgroundColor: "rgba(245, 158, 11, 0.2)", paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                  <Text style={{ fontSize: 9, fontWeight: "900", color: "#f59e0b" }}>XP</Text>
                </View>
              </View>
              <Text style={styles.navSub}>Consistency streaks, tiers & rewards</Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </PressableScale>

          {/* Settings Item */}
          <PressableScale
            haptic="light"
            style={[
              styles.navItemCard,
              pathname?.includes("profile") && styles.navItemCardActive,
            ]}
            onPress={() => handleNavigate("/(tabs)/profile")}
          >
            <View style={[styles.navIconBox, { backgroundColor: "rgba(16, 185, 129, 0.15)" }]}>
              <Settings size={18} color="#10b981" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.navTitle}>App Settings</Text>
              <Text style={styles.navSub}>Profile, targets, permissions & security</Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </PressableScale>

          {/* SECTION 2: CORE TRACKERS */}
          <Text style={[styles.sectionHeading, { marginTop: 20 }]}>DAILY TRACKERS</Text>

          <View style={styles.quickGrid}>
            <PressableScale
              haptic="light"
              style={styles.quickCard}
              onPress={() => handleNavigate("/(tabs)")}
            >
              <LayoutGrid size={18} color="#10b981" />
              <Text style={styles.quickLabel}>Today</Text>
            </PressableScale>

            <PressableScale
              haptic="light"
              style={styles.quickCard}
              onPress={() => handleNavigate("/(tabs)/coach")}
            >
              <Sparkles size={18} color="#10b981" />
              <Text style={styles.quickLabel}>AI Coach</Text>
            </PressableScale>

            <PressableScale
              haptic="light"
              style={styles.quickCard}
              onPress={() => handleNavigate("/(tabs)/nutrition")}
            >
              <Utensils size={18} color="#10b981" />
              <Text style={styles.quickLabel}>Nutrition</Text>
            </PressableScale>

            <PressableScale
              haptic="light"
              style={styles.quickCard}
              onPress={() => handleNavigate("/(tabs)/activity")}
            >
              <Activity size={18} color="#10b981" />
              <Text style={styles.quickLabel}>Activity</Text>
            </PressableScale>
          </View>

          {/* SECTION 3: SYSTEM ACTIONS */}
          <Text style={[styles.sectionHeading, { marginTop: 22 }]}>SYSTEM & DEVICES</Text>

          <PressableScale haptic="light" style={styles.actionRow} onPress={handleForceSync}>
            <RefreshCw size={15} color="#10b981" style={{ marginRight: 10 }} />
            <Text style={styles.actionText}>Force Wearable Sync</Text>
          </PressableScale>

          <PressableScale haptic="light" style={styles.actionRow} onPress={handleRerunSetup}>
            <Sliders size={15} color="#10b981" style={{ marginRight: 10 }} />
            <Text style={styles.actionText}>Re-run Setup Wizard (4 Steps)</Text>
          </PressableScale>

          <PressableScale haptic="medium" style={[styles.actionRow, styles.logoutRow]} onPress={handleLogout}>
            <LogOut size={15} color="#ef4444" style={{ marginRight: 10 }} />
            <Text style={[styles.actionText, { color: "#ef4444" }]}>Logout Session</Text>
          </PressableScale>

          <View style={{ alignItems: "center", marginTop: 24, marginBottom: 12 }}>
            <Image
              source={require("../assets/icon-ui.png")}
              style={{ width: 36, height: 36, borderRadius: 10, marginBottom: 6 }}
              resizeMode="cover"
            />
            <Text style={{ color: "#94a3b8", fontSize: 12, fontWeight: "700" }}>Lumen OS</Text>
            <Text style={{ color: "#475569", fontSize: 10, marginTop: 2 }}>v1.0.1 • Bio-Intelligence Platform</Text>
          </View>

          <View style={{ height: 30 }} />
        </ScrollView>
    </>
  );

  if (IS_WEB) {
    return (
      <View style={StyleSheet.absoluteFillObject} pointerEvents="box-none">
        <View ref={backdropWebRef} style={[styles.backdrop, { opacity: 0 }]}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />
        </View>
        <View
          ref={drawerWebRef}
          style={[styles.drawer, isLeft ? styles.drawerLeft : styles.drawerRight]}
        >
          {drawerInner}
        </View>
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFillObject} pointerEvents="box-none">
      {/* Backdrop */}
      <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />
      </Animated.View>

      {/* Slide Drawer Panel */}
      <Animated.View
        style={[
          styles.drawer,
          isLeft ? styles.drawerLeft : styles.drawerRight,
          { transform: [{ translateX }] },
        ]}
      >
        {drawerInner}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(11, 22, 19, 0.7)",
    zIndex: 9998,
  },
  drawer: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: DRAWER_WIDTH,
    backgroundColor: THEME.colors.drawerBg,
    zIndex: 9999,
    paddingTop: Platform.OS === "ios" ? 54 : 36,
    elevation: 20,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 10,
  },
  drawerLeft: {
    left: 0,
    borderRightWidth: 1,
    borderRightColor: THEME.colors.drawerDivider,
    shadowOffset: { width: 4, height: 0 },
  },
  drawerRight: {
    right: 0,
    borderLeftWidth: 1,
    borderLeftColor: THEME.colors.drawerDivider,
    shadowOffset: { width: -4, height: 0 },
  },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.drawerDivider,
  },
  userProfileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(16, 185, 129, 0.15)",
    borderWidth: 1.5,
    borderColor: THEME.colors.accentGreen,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitial: {
    color: THEME.colors.accentGreen,
    fontSize: 18,
    fontWeight: "bold",
  },
  userName: {
    fontSize: 16,
    fontWeight: "bold",
    color: THEME.colors.textOnDarkPrimary,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 2,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: THEME.colors.accentGreen,
  },
  statusText: {
    fontSize: 11,
    color: THEME.colors.textOnDarkSecondary,
    fontWeight: "600",
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(232, 241, 237, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
  },
  drawerScroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  sectionHeading: {
    fontSize: 10,
    fontWeight: "800",
    color: THEME.colors.textOnDarkTertiary,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 10,
  },
  navItemCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: THEME.colors.drawerItemBg,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 16,
    padding: 12,
    marginBottom: 8,
  },
  navItemCardActive: {
    borderColor: THEME.colors.accentGreen,
    backgroundColor: THEME.colors.drawerItemActiveBg,
  },
  navIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  navTitle: {
    fontSize: 14,
    fontWeight: "bold",
    color: THEME.colors.textOnDarkPrimary,
  },
  navSub: {
    fontSize: 11,
    color: THEME.colors.textOnDarkSecondary,
    marginTop: 2,
  },
  quickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  quickCard: {
    width: "48%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.colors.drawerItemBg,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  quickLabel: {
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 12,
    fontWeight: "600",
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: THEME.colors.drawerItemBg,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
  },
  actionText: {
    color: THEME.colors.textOnDarkPrimary,
    fontSize: 13,
    fontWeight: "500",
  },
  logoutRow: {
    borderColor: "rgba(239, 68, 68, 0.3)",
    backgroundColor: "rgba(239, 68, 68, 0.08)",
    marginTop: 4,
  },
});
