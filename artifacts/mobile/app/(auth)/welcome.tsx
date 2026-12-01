import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  Image,
  Animated,
  Easing,
  StyleSheet,
  Pressable,
  Platform,
  Modal,
  TextInput,
  Alert,
  ScrollView,
  useWindowDimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Linking from "expo-linking";
import * as Haptics from "expo-haptics";
import { storage } from "@/services/storage";
import { useQueryClient } from "@tanstack/react-query";
import { getGetMyProfileQueryKey } from "@workspace/api-client-react";
import { GoogleIcon } from "@/components/GoogleIcon";
import {
  saveGoogleUserSession,
  buildGoogleOAuthUrl,
  isCalendarOAuthUrl,
  parseGoogleAuthRedirect,
} from "@/services/googleAuth";
import { authService } from "@/services/authService";
import { sheetsTelemetryService } from "@/services/sheetsTelemetryService";
import { AmbientAtmosphere } from "@/components/AmbientAtmosphere";
import { AnimatedProgressCircle } from "@/components/HealthRings";
import { FadeGlideView } from "@/components/motion/FadeGlideView";
import { PressableScale } from "@/components/motion/PressableScale";
import { SplashDotRing } from "@/components/motion/SplashDotRing";
import Svg, { Defs, RadialGradient, LinearGradient, Stop, Rect, Circle } from "react-native-svg";
import {
  ArrowRight,
  ShieldCheck,
  Mail,
  CheckCircle2,
  X,
  KeyRound,
  AlertCircle,
  Lock,
  Sparkles,
  Activity,
  Watch,
  CalendarDays,
  Compass,
} from "lucide-react-native";

const IS_WEB = Platform.OS === "web";

const COVER_HIGHLIGHTS = [
  {
    id: "score",
    badge: "UNIFIED SCORE",
    title: "5-Pillar Daily Health Digest",
    desc: "Live synthesis of nutrition, movement, sleep recovery, hydration, and mindful screen balance.",
    accent: "#10b981",
    bg: "rgba(16, 185, 129, 0.14)",
    icon: "activity" as const,
  },
  {
    id: "watch",
    badge: "50HZ BIO-WATCH",
    title: "Real-Time Motion & BLE Telemetry",
    desc: "24/7 hardware step tracking, exertion zones, cadence, and BLE wearable sync in one watch dial.",
    accent: "#34d399",
    bg: "rgba(52, 211, 153, 0.14)",
    icon: "watch" as const,
  },
  {
    id: "coach",
    badge: "GEMINI + PLANNER",
    title: "Schedule-Aware AI Coaching",
    desc: "AI Coach reads your Google Calendar & Health Planner to recommend habits around your busy day.",
    accent: "#38bdf8",
    bg: "rgba(56, 189, 248, 0.14)",
    icon: "calendar" as const,
  },
  {
    id: "shield",
    badge: "WELLBEING + SAFETY",
    title: "UsageStats Focus & Clinical Shield",
    desc: "Exact Android screen session buckets, DND focus blocks, emergency ICE ID & medication alerts.",
    accent: "#a855f7",
    bg: "rgba(168, 85, 247, 0.14)",
    icon: "shield" as const,
  },
];

function renderHighlightIcon(kind: "activity" | "watch" | "calendar" | "shield", color: string) {
  switch (kind) {
    case "activity":
      return <Activity size={17} color={color} />;
    case "watch":
      return <Watch size={17} color={color} />;
    case "calendar":
      return <CalendarDays size={17} color={color} />;
    case "shield":
      return <ShieldCheck size={17} color={color} />;
  }
}

function BioCoreCrest({ compact }: { compact: boolean }) {
  const size = compact ? 156 : 182;
  const center = size / 2;
  const haloAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(haloAnim, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: !IS_WEB,
        }),
        Animated.timing(haloAnim, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: !IS_WEB,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [haloAnim]);

  const haloScale = haloAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.97, 1.04],
  });
  const haloOpacity = haloAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.45, 0.85],
  });

  const r1 = compact ? 66 : 78;
  const r2 = compact ? 54 : 64;
  const r3 = compact ? 42 : 50;
  const iconBoxSize = compact ? 58 : 68;

  return (
    <View style={styles.crestWrapper}>
      <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.crestHaloAura,
            {
              width: size + 26,
              height: size + 26,
              borderRadius: (size + 26) / 2,
              opacity: haloOpacity,
              transform: [{ scale: haloScale }],
            },
          ]}
        />

        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id="bioCoreGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
              <Stop offset="65%" stopColor="#06b6d4" stopOpacity="0.08" />
              <Stop offset="100%" stopColor="#050b08" stopOpacity="0" />
            </RadialGradient>
            <LinearGradient id="crestMoveGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#f43f5e" />
              <Stop offset="100%" stopColor="#fb923c" />
            </LinearGradient>
            <LinearGradient id="crestBioGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#10b981" />
              <Stop offset="100%" stopColor="#34d399" />
            </LinearGradient>
            <LinearGradient id="crestFocusGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#06b6d4" />
              <Stop offset="100%" stopColor="#38bdf8" />
            </LinearGradient>
          </Defs>

          <Circle cx={center} cy={center} r={size / 2} fill="url(#bioCoreGlow)" />

          {/* Outer precision chronograph tick ring */}
          <Circle
            cx={center}
            cy={center}
            r={r1 + 8}
            stroke="rgba(52, 211, 153, 0.24)"
            strokeWidth={1.5}
            strokeDasharray="1.5 7"
            fill="none"
          />

          {/* Track rings */}
          <Circle cx={center} cy={center} r={r1} stroke="rgba(244, 63, 94, 0.14)" strokeWidth={6} fill="none" />
          <Circle cx={center} cy={center} r={r2} stroke="rgba(16, 185, 129, 0.16)" strokeWidth={6} fill="none" />
          <Circle cx={center} cy={center} r={r3} stroke="rgba(56, 189, 248, 0.14)" strokeWidth={5.5} fill="none" />

          {/* Animated cascading concentric arcs */}
          <AnimatedProgressCircle
            cx={center}
            cy={center}
            r={r1}
            stroke="url(#crestMoveGrad)"
            strokeWidth={6}
            percentage={78}
            delay={40}
            duration={780}
            replayKey="welcome-crest"
          />
          <AnimatedProgressCircle
            cx={center}
            cy={center}
            r={r2}
            stroke="url(#crestBioGrad)"
            strokeWidth={6}
            percentage={89}
            delay={180}
            duration={780}
            replayKey="welcome-crest"
          />
          <AnimatedProgressCircle
            cx={center}
            cy={center}
            r={r3}
            stroke="url(#crestFocusGrad)"
            strokeWidth={5.5}
            percentage={72}
            delay={320}
            duration={780}
            replayKey="welcome-crest"
          />
        </Svg>

        {/* Official Glowing Emerald Emblem Center */}
        <View
          style={[
            styles.crestEmblemBox,
            {
              width: iconBoxSize,
              height: iconBoxSize,
              borderRadius: iconBoxSize / 2,
            },
          ]}
        >
          <Image
            source={require("../../assets/icon.png")}
            style={{
              width: iconBoxSize - 6,
              height: iconBoxSize - 6,
              borderRadius: (iconBoxSize - 6) / 2,
            }}
            resizeMode="cover"
          />
        </View>
      </View>

      {/* Compact Live System Badges */}
      <View style={styles.crestBadgeStrip}>
        <View style={styles.crestChip}>
          <View style={[styles.crestChipDot, { backgroundColor: "#10b981" }]} />
          <Text style={styles.crestChipText}>50Hz Motion</Text>
        </View>
        <View style={styles.crestChip}>
          <View style={[styles.crestChipDot, { backgroundColor: "#38bdf8" }]} />
          <Text style={styles.crestChipText}>Gemini AI</Text>
        </View>
        <View style={styles.crestChip}>
          <View style={[styles.crestChipDot, { backgroundColor: "#a855f7" }]} />
          <Text style={styles.crestChipText}>UsageStats</Text>
        </View>
      </View>
    </View>
  );
}

export default function WelcomeScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const isCompactHeight = winHeight < 750;
  const cardWidth = Math.min(Math.max(260, winWidth - 40), 420);
  const cardGap = 12;
  const snapStep = cardWidth + cardGap;

  // Carousel State
  const carouselRef = useRef<ScrollView>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const autoPausedUntilRef = useRef(0);

  // Mode: "signup" | "signin"
  const [authMode, setAuthMode] = useState<"signup" | "signin">("signup");
  const [isLoading, setIsLoading] = useState(false);

  // Email OTP Manual Sign-Up / Sign-In Modal State
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otpEmail, setOtpEmail] = useState("");
  const [otpStage, setOtpStage] = useState<"enter_email" | "enter_otp" | "verified">("enter_email");
  const [otpCode, setOtpCode] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpExpiresIn, setOtpExpiresIn] = useState(300);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpErrorMessage, setOtpErrorMessage] = useState("");

  // Google OAuth Browser Redirect State
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);

  const triggerHaptic = (style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) => {
    if (Platform.OS !== "web") {
      try {
        Haptics.impactAsync(style);
      } catch {}
    }
  };

  // Intercept Google OAuth redirect callback on page load or deep link return
  useEffect(() => {
    let isMounted = true;

    async function checkOAuthCallback() {
      try {
        if (Platform.OS === "web" && typeof window !== "undefined") {
          const hash = window.location.hash || "";
          const search = window.location.search || "";
          if (
            (hash.includes("access_token") ||
              hash.includes("id_token") ||
              search.includes("access_token")) &&
            !isCalendarOAuthUrl(hash || search)
          ) {
            setIsSigningInGoogle(true);
            const user = await parseGoogleAuthRedirect(hash || search);
            if (user && isMounted) {
              await saveGoogleUserSession(user, true);
              sheetsTelemetryService.logUserToSheet({
                email: user.email,
                name: user.name,
                event: "Google Sign-In",
              }).catch(() => {});
              qc.invalidateQueries({ queryKey: getGetMyProfileQueryKey() });
              if (window.history && window.history.replaceState) {
                window.history.replaceState({}, document.title, window.location.pathname);
              }
              router.replace("/(auth)/onboarding");
              return;
            }
            if (isMounted) setIsSigningInGoogle(false);
          }
        } else {
          const initialUrl = await Linking.getInitialURL();
          if (
            initialUrl &&
            (initialUrl.includes("access_token") || initialUrl.includes("id_token")) &&
            !isCalendarOAuthUrl(initialUrl)
          ) {
            setIsSigningInGoogle(true);
            const user = await parseGoogleAuthRedirect(initialUrl);
            if (user && isMounted) {
              await saveGoogleUserSession(user, true);
              sheetsTelemetryService.logUserToSheet({
                email: user.email,
                name: user.name,
                event: "Google Sign-In",
              }).catch(() => {});
              qc.invalidateQueries({ queryKey: getGetMyProfileQueryKey() });
              router.replace("/(auth)/onboarding");
              return;
            }
            if (isMounted) setIsSigningInGoogle(false);
          }
        }
      } catch (err) {
        if (isMounted) setIsSigningInGoogle(false);
      }
    }

    checkOAuthCallback();

    const sub = Linking.addEventListener("url", async (event) => {
      if (
        event.url &&
        (event.url.includes("access_token") || event.url.includes("id_token")) &&
        !isCalendarOAuthUrl(event.url)
      ) {
        setIsSigningInGoogle(true);
        const user = await parseGoogleAuthRedirect(event.url);
        if (user && isMounted) {
          await saveGoogleUserSession(user, true);
          sheetsTelemetryService.logUserToSheet({
            email: user.email,
            name: user.name,
            event: "Google Sign-In",
          }).catch(() => {});
          qc.invalidateQueries({ queryKey: getGetMyProfileQueryKey() });
          router.replace("/(auth)/onboarding");
        }
        if (isMounted) setIsSigningInGoogle(false);
      }
    });

    // Native Android Capacitor Bridge Event Listener
    const handleNativeOAuthEvent = async (e: any) => {
      const url = e?.detail;
      if (
        url &&
        (url.includes("access_token") || url.includes("id_token")) &&
        !isCalendarOAuthUrl(url)
      ) {
        setIsSigningInGoogle(true);
        const user = await parseGoogleAuthRedirect(url);
        if (user && isMounted) {
          await saveGoogleUserSession(user, true);
          sheetsTelemetryService.logUserToSheet({
            email: user.email,
            name: user.name,
            event: "Google Sign-In",
          }).catch(() => {});
          qc.invalidateQueries({ queryKey: getGetMyProfileQueryKey() });
          router.replace("/(auth)/onboarding");
        }
        if (isMounted) setIsSigningInGoogle(false);
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("googleOAuthRedirect", handleNativeOAuthEvent);
    }

    return () => {
      isMounted = false;
      sub.remove();
      if (typeof window !== "undefined") {
        window.removeEventListener("googleOAuthRedirect", handleNativeOAuthEvent);
      }
    };
  }, [router, qc]);

  // When user taps "Connect with Google" on the Cover Page:
  // Redirect directly to the official Google OAuth login browser page (accounts.google.com)
  const handleGoogleAuthPress = async () => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    setIsSigningInGoogle(true);

    try {
      const authUrl = buildGoogleOAuthUrl();
      if (Platform.OS === "web" && typeof window !== "undefined") {
        // Direct browser redirect to accounts.google.com
        window.location.href = authUrl;
      } else {
        // Open system browser on Android / iOS
        await Linking.openURL(authUrl);
      }
    } catch (err: any) {
      setIsSigningInGoogle(false);
      Alert.alert("Google Sign-In Error", "Could not open Google login page: " + err?.message);
    }
  };

  // Countdown timer for OTP expiry and resend cooldown
  useEffect(() => {
    let interval: any;
    if (showOtpModal && otpStage === "enter_otp") {
      interval = setInterval(() => {
        setOtpExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
        setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [showOtpModal, otpStage]);

  // Open Email OTP Modal for Manual Sign Up
  const handleOpenManualSignUp = () => {
    triggerHaptic();
    setAuthMode("signup");
    setOtpEmail("");
    setOtpCode("");
    setOtpStage("enter_email");
    setOtpErrorMessage("");
    setShowOtpModal(true);
  };

  // Open Email OTP Modal for Sign In
  const handleOpenManualSignIn = () => {
    triggerHaptic();
    setAuthMode("signin");
    setOtpEmail("");
    setOtpCode("");
    setOtpStage("enter_email");
    setOtpErrorMessage("");
    setShowOtpModal(true);
  };

  // Request 6-digit OTP code to user's email
  const handleRequestOtp = async () => {
    triggerHaptic();
    setOtpErrorMessage("");
    const cleanEmail = otpEmail.trim().toLowerCase();

    if (!cleanEmail) {
      setOtpErrorMessage("Please enter your email address.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setOtpErrorMessage("Please enter a valid email address (e.g., name@example.com).");
      return;
    }

    setOtpSending(true);
    try {
      const result = await authService.sendOtp(cleanEmail, authMode);
      if (result.success) {
        setOtpStage("enter_otp");
        setOtpExpiresIn(result.expiresInSeconds || 300);
        setResendCooldown(60);
        setOtpCode("");
      } else {
        if (result.cooldownRemainingSeconds) {
          setResendCooldown(result.cooldownRemainingSeconds);
        }
        setOtpErrorMessage(result.error || "Failed to dispatch verification code.");
      }
    } catch (err: any) {
      setOtpErrorMessage(err?.message || "Network error. Please try again.");
    } finally {
      setOtpSending(false);
    }
  };

  // Verify user's 6-digit OTP
  const handleVerifyOtp = async () => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    setOtpErrorMessage("");
    const cleanCode = otpCode.trim();

    if (cleanCode.length !== 6) {
      setOtpErrorMessage("Please enter the complete 6-digit verification code.");
      return;
    }

    setOtpVerifying(true);
    try {
      const result = await authService.verifyOtp(otpEmail, cleanCode, authMode);
      if (result.success && result.verified) {
        triggerHaptic(Haptics.ImpactFeedbackStyle.Heavy);
        setOtpStage("verified");

        setTimeout(async () => {
          setShowOtpModal(false);
          qc.invalidateQueries({ queryKey: getGetMyProfileQueryKey() });

          // Persist verified email so onboarding and profile can reference it
          await storage.setItem("lumen_verified_email", otpEmail);
          if (Platform.OS === "web" && typeof localStorage !== "undefined") {
            localStorage.setItem("lumen_verified_email", otpEmail);
          }

          if (authMode === "signup") {
            await storage.setItem("lumen_in_onboarding", "true");
            await storage.removeItem("lumen_onboarding_completed");
            if (Platform.OS === "web" && typeof localStorage !== "undefined") {
              localStorage.setItem("lumen_in_onboarding", "true");
              localStorage.removeItem("lumen_onboarding_completed");
            }
            router.replace("/(auth)/onboarding");
          } else {
            // Log user login to Google Sheets
            sheetsTelemetryService.logUserToSheet({
              email: otpEmail,
              event: "User Login",
            }).catch(() => {});

            await storage.removeItem("lumen_in_onboarding");
            if (Platform.OS === "web" && typeof localStorage !== "undefined") {
              localStorage.removeItem("lumen_in_onboarding");
            }
            router.replace("/(tabs)");
          }
        }, 1200);
      } else {
        setOtpErrorMessage(result.error || "Invalid verification code.");
      }
    } catch (err: any) {
      setOtpErrorMessage(err?.message || "Verification failed. Please try again.");
    } finally {
      setOtpVerifying(false);
    }
  };

  // Guest bypass fallback
  const handleGuestBypass = async () => {
    triggerHaptic();
    await storage.setItem("lumen_auth_token", "authenticated");
    await storage.setItem("lumen_auth_provider", "guest");
    await storage.removeItem("lumen_in_onboarding");
    await storage.removeItem("lumen_verified_email");
    await storage.removeItem("lumen_google_user");
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.setItem("lumen_authenticated", "true");
      localStorage.setItem("lumen_auth_provider", "guest");
      localStorage.removeItem("lumen_in_onboarding");
      localStorage.removeItem("lumen_verified_email");
      localStorage.removeItem("lumen_google_user");
    }
    qc.invalidateQueries({ queryKey: getGetMyProfileQueryKey() });
    router.replace("/(tabs)");
  };

  // Auto-advance showcase carousel smoothly every 4.2s unless paused or modal open
  useEffect(() => {
    const timer = setInterval(() => {
      if (showOtpModal || isSigningInGoogle) return;
      if (Date.now() < autoPausedUntilRef.current) return;
      setActiveSlide((prev) => {
        const next = (prev + 1) % COVER_HIGHLIGHTS.length;
        carouselRef.current?.scrollTo({ x: next * snapStep, animated: true });
        return next;
      });
    }, 4200);
    return () => clearInterval(timer);
  }, [showOtpModal, isSigningInGoogle, snapStep]);

  const handleCarouselScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetX = e.nativeEvent.contentOffset.x;
      if (snapStep <= 0) return;
      const idx = Math.max(
        0,
        Math.min(COVER_HIGHLIGHTS.length - 1, Math.round(offsetX / snapStep))
      );
      if (idx !== activeSlide) {
        setActiveSlide(idx);
      }
    },
    [snapStep, activeSlide]
  );

  const jumpToSlide = (idx: number) => {
    triggerHaptic();
    autoPausedUntilRef.current = Date.now() + 6000;
    setActiveSlide(idx);
    carouselRef.current?.scrollTo({ x: idx * snapStep, animated: true });
  };

  return (
    <View style={styles.container}>
      {/* ========================================================= */}
      {/* OBSIDIAN BIO-OS ATMOSPHERIC CANVAS                        */}
      {/* ========================================================= */}
      <AmbientAtmosphere variant="dashboard" />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFillObject} pointerEvents="none">
        <Defs>
          <RadialGradient id="welcomeTopAura" cx="50%" cy="28%" r="58%">
            <Stop offset="0%" stopColor="#10b981" stopOpacity="0.18" />
            <Stop offset="55%" stopColor="#0e3a2f" stopOpacity="0.10" />
            <Stop offset="100%" stopColor="#050b08" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#welcomeTopAura)" />
      </Svg>

      <ScrollView
        showsVerticalScrollIndicator={false}
        bounces={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 10, Platform.OS === "ios" ? 50 : 28),
            paddingBottom: Math.max(insets.bottom + 14, 22),
          },
        ]}
      >
        {/* Top Minimalist Obsidian Brand Bar */}
        <View style={styles.topHeader}>
          <View style={styles.brandLockupRow}>
            <Image
              source={require("../../assets/icon.png")}
              style={styles.topBrandIcon}
              resizeMode="cover"
            />
            <View>
              <View style={styles.brandTitleRow}>
                <Text style={styles.luxuryBrandTitle}>LUMEN OS</Text>
                <View style={styles.brandDot} />
              </View>
              <Text style={styles.topBrandSub}>BIO-INTELLIGENCE PLATFORM</Text>
            </View>
          </View>

          <PressableScale
            haptic="light"
            style={styles.topSignInPill}
            onPress={handleOpenManualSignIn}
            accessibilityLabel="Sign In"
          >
            <Text style={styles.topSignInPillText}>Sign In</Text>
          </PressableScale>
        </View>

        {/* Centerpiece: Glowing Emblem inside Concentric Health Rings + Clinical Headline */}
        <FadeGlideView triggerKey="welcome-hero" duration={260} distance={10}>
          <View style={[styles.heroBlock, isCompactHeight && { gap: 10 }]}>
            <BioCoreCrest compact={isCompactHeight} />

            <View style={styles.heroHeadlineWrap}>
              <Text style={[styles.heroHeadline, isCompactHeight && { fontSize: 25, lineHeight: 30 }]}>
                Your Daily{" "}
                <Text style={styles.heroHeadlineAccent}>Bio-Intelligence OS</Text>
              </Text>
              <Text style={styles.heroSubheadline}>
                Precision biomarkers, 50Hz motion telemetry, schedule-aware AI coaching & mindful screen protection.
              </Text>
            </View>
          </View>
        </FadeGlideView>

        {/* Swipeable 4-Card Feature Showcase Carousel */}
        <View style={styles.carouselSection}>
          <ScrollView
            ref={carouselRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={snapStep}
            snapToAlignment="start"
            scrollEventThrottle={32}
            style={IS_WEB ? ({ scrollSnapType: "x mandatory" } as any) : undefined}
            onScrollBeginDrag={() => {
              autoPausedUntilRef.current = Date.now() + 6500;
            }}
            onScroll={handleCarouselScroll}
            contentContainerStyle={styles.carouselTrack}
          >
            {COVER_HIGHLIGHTS.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.featureCard,
                  { width: cardWidth, marginRight: cardGap },
                  IS_WEB ? ({ scrollSnapAlign: "start" } as any) : undefined,
                ]}
              >
                <View style={[styles.featureIconBadge, { backgroundColor: item.bg, borderColor: item.accent + "45" }]}>
                  {renderHighlightIcon(item.icon, item.accent)}
                </View>
                <View style={styles.featureCopyCol}>
                  <Text style={[styles.featureOverline, { color: item.accent }]} numberOfLines={1}>
                    {item.badge}
                  </Text>
                  <Text style={styles.featureTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.featureDesc} numberOfLines={2}>
                    {item.desc}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>

          {/* Animated Pagination Indicator Dots */}
          <View style={styles.dotsRow}>
            {COVER_HIGHLIGHTS.map((item, idx) => {
              const isActive = idx === activeSlide;
              return (
                <Pressable
                  key={item.id}
                  hitSlop={8}
                  onPress={() => jumpToSlide(idx)}
                  accessibilityLabel={`Show feature ${idx + 1}`}
                  style={[
                    styles.carouselDot,
                    isActive && styles.carouselDotActive,
                  ]}
                />
              );
            })}
          </View>
        </View>

        {/* Bottom Auth Dock: Get Started + Google Sign-In + Clean Footer Row */}
        <View style={styles.bottomActionContainer}>
          <PressableScale
            haptic="medium"
            style={styles.getStartedPillNew}
            onPress={handleOpenManualSignUp}
          >
            <Text style={styles.getStartedTextNew}>Get Started</Text>
            <View style={styles.arrowCircleNew}>
              <ArrowRight size={18} color="#050b08" strokeWidth={2.6} />
            </View>
          </PressableScale>

          <PressableScale
            haptic="light"
            style={styles.coverGoogleBtnNew}
            onPress={handleGoogleAuthPress}
            disabled={isLoading || isSigningInGoogle}
          >
            {isSigningInGoogle ? (
              <SplashDotRing size={22} />
            ) : (
              <>
                <GoogleIcon size={20} />
                <Text style={styles.coverGoogleBtnTextNew}>Continue with Google</Text>
              </>
            )}
          </PressableScale>

          {/* Clean Footer Row: Sign In + Explore as Guest */}
          <View style={styles.footerAuthRow}>
            <Pressable onPress={handleOpenManualSignIn} hitSlop={8}>
              <Text style={styles.signInPromptText}>
                Member? <Text style={styles.signInLinkText}>Sign In</Text>
              </Text>
            </Pressable>
            <View style={styles.footerDotSeparator} />
            <Pressable
              onPress={handleGuestBypass}
              hitSlop={8}
              style={styles.guestFooterBtn}
            >
              <Compass size={13} color="#94a3b8" />
              <Text style={styles.guestFooterText}>Explore as Guest</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* ========================================================= */}
      {/* REDESIGNED LUXURY EMAIL VERIFICATION POP-UP                */}
      {/* ========================================================= */}
      <Modal
        visible={showOtpModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowOtpModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setShowOtpModal(false)} />
          <View style={styles.modalPanel}>
            {/* Top Handle */}
            <View style={styles.modalHandle} />

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalScrollContent}
            >
              {/* TWO SECTIONS: Sign Up vs Already Signed Up (Member Sign In) */}
              <View style={styles.authModeSegment}>
                <Pressable
                  style={[
                    styles.segmentTab,
                    authMode === "signup" && styles.segmentTabActive,
                  ]}
                  onPress={() => {
                    triggerHaptic();
                    setAuthMode("signup");
                    if (otpErrorMessage) setOtpErrorMessage("");
                  }}
                >
                  <Sparkles size={13} color={authMode === "signup" ? "#0b1612" : "#9cb6ae"} />
                  <Text
                    style={[
                      styles.segmentTabText,
                      authMode === "signup" && styles.segmentTabTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    Sign Up
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.segmentTab,
                    authMode === "signin" && styles.segmentTabActive,
                  ]}
                  onPress={() => {
                    triggerHaptic();
                    setAuthMode("signin");
                    if (otpErrorMessage) setOtpErrorMessage("");
                  }}
                >
                  <KeyRound size={13} color={authMode === "signin" ? "#0b1612" : "#9cb6ae"} />
                  <Text
                    style={[
                      styles.segmentTabText,
                      authMode === "signin" && styles.segmentTabTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    Sign In
                  </Text>
                </Pressable>
              </View>

              {/* Modal Header */}
              <View style={styles.modalHeader}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, marginRight: 8 }}>
                  <View style={styles.modalIconGlowCircle}>
                    <Mail size={20} color="#f5ede4" strokeWidth={2.2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalHeaderTitle} numberOfLines={1}>
                      {authMode === "signup" ? "Create Account" : "Welcome Back"}
                    </Text>
                    <Text style={styles.modalHeaderSub} numberOfLines={1}>
                      {otpStage === "enter_email"
                        ? "Enter email to receive your 6-digit code"
                        : otpStage === "enter_otp"
                        ? "Enter the 6-digit verification code"
                        : "Verification Confirmed"}
                    </Text>
                  </View>
                </View>
                <Pressable
                  style={styles.modalCloseBtn}
                  onPress={() => setShowOtpModal(false)}
                  disabled={otpSending || otpVerifying}
                >
                  <X size={16} color="#ffffff" strokeWidth={2.5} />
                </Pressable>
              </View>

            {/* Error Banner if any */}
            {otpErrorMessage ? (
              <View style={styles.errorBanner}>
                <AlertCircle size={15} color="#ef4444" />
                <Text style={styles.errorBannerText}>{otpErrorMessage}</Text>
              </View>
            ) : null}

            {/* STAGE 1: ENTER EMAIL & 1-CLICK OPTIONS */}
            {otpStage === "enter_email" && (
              <View style={{ gap: 14 }}>
                {/* 1-Click Google Access */}
                <Pressable
                  style={styles.modalGoogleBtn}
                  onPress={handleGoogleAuthPress}
                  disabled={isLoading || isSigningInGoogle}
                >
                  <GoogleIcon size={20} />
                  <Text style={styles.modalGoogleBtnText}>
                    {authMode === "signup" ? "Continue with Google" : "Sign In with Google"}
                  </Text>
                </Pressable>

                {/* Aesthetic Divider */}
                <View style={styles.modalDividerRow}>
                  <View style={styles.modalDividerLine} />
                  <Text style={styles.modalDividerText}>OR WITH EMAIL</Text>
                  <View style={styles.modalDividerLine} />
                </View>

                {/* Email Input Field */}
                <View style={styles.modalInputBox}>
                  <Mail size={18} color="#10b981" />
                  <TextInput
                    style={styles.modalTextInput}
                    placeholder="Enter your email"
                    placeholderTextColor="#64748b"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={otpEmail}
                    onChangeText={(t) => {
                      setOtpEmail(t);
                      if (otpErrorMessage) setOtpErrorMessage("");
                    }}
                    onSubmitEditing={handleRequestOtp}
                  />
                </View>

                {/* Security Tag */}
                <View style={styles.securityRow}>
                  <Lock size={12} color="#10b981" />
                  <Text style={styles.securityText}>
                    Passwordless secure login. We'll send a 6-digit confirmation code.
                  </Text>
                </View>

                {/* Send Button */}
                <Pressable
                  style={[styles.modalActionPillBtn, otpSending && { opacity: 0.7 }]}
                  onPress={handleRequestOtp}
                  disabled={otpSending}
                >
                  {otpSending ? (
                    <SplashDotRing size={20} />
                  ) : (
                    <>
                      <Text style={styles.modalActionPillText}>
                        {authMode === "signup" ? "Send Sign Up Code" : "Send Login Code"}
                      </Text>
                      <ArrowRight size={18} color="#161b18" strokeWidth={2.4} />
                    </>
                  )}
                </Pressable>

                {/* Switch Section Link */}
                <Pressable
                  style={styles.switchSectionBtn}
                  onPress={() => {
                    triggerHaptic();
                    setAuthMode(authMode === "signup" ? "signin" : "signup");
                    if (otpErrorMessage) setOtpErrorMessage("");
                  }}
                >
                  <Text style={styles.switchSectionPrompt}>
                    {authMode === "signup" ? "Already have an account? " : "New to Lumen? "}
                    <Text style={styles.switchSectionLink}>
                      {authMode === "signup" ? "Member Sign In" : "Create Account"}
                    </Text>
                  </Text>
                </Pressable>

                {/* Guest Offline Link */}
                <Pressable style={styles.guestLinkBox} onPress={handleGuestBypass}>
                  <Text style={styles.guestLinkText}>Explore as Guest / Offline</Text>
                </Pressable>
              </View>
            )}

            {/* STAGE 2: ENTER 6-DIGIT OTP CODE */}
            {otpStage === "enter_otp" && (
              <View style={{ gap: 16 }}>
                {/* Active Target Email Notice */}
                <View style={styles.targetEmailRow}>
                  <Text style={styles.targetEmailText} numberOfLines={1}>
                    Code sent to <Text style={{ color: "#ffffff", fontWeight: "800" }}>{otpEmail}</Text>
                  </Text>
                  <Pressable
                    onPress={() => {
                      setOtpStage("enter_email");
                      setOtpErrorMessage("");
                    }}
                  >
                    <Text style={styles.changeEmailLink}>Edit</Text>
                  </Pressable>
                </View>

                {/* Big 6-Digit OTP Code Input */}
                <View style={styles.otpCardBox}>
                  <View style={styles.otpHeaderRow}>
                    <Text style={styles.otpHeaderLabel}>6-DIGIT VERIFICATION CODE</Text>
                    <Text style={styles.expiryTimerText}>
                      Expires in {Math.floor(otpExpiresIn / 60)}:{(otpExpiresIn % 60).toString().padStart(2, "0")}
                    </Text>
                  </View>
                  <TextInput
                    style={styles.otpCodeInput}
                    placeholder="• • • • • •"
                    placeholderTextColor="rgba(255, 255, 255, 0.25)"
                    keyboardType="number-pad"
                    maxLength={6}
                    value={otpCode}
                    onChangeText={(val) => {
                      const clean = val.replace(/[^0-9]/g, "");
                      setOtpCode(clean);
                      if (otpErrorMessage) setOtpErrorMessage("");
                    }}
                    onSubmitEditing={handleVerifyOtp}
                    autoFocus
                  />
                  <Text style={styles.otpInboxHint}>
                    Check your inbox (and spam folder) for the 6-digit Lumen Health OS code.
                  </Text>
                </View>

                {/* Resend actions */}
                <View style={styles.resendRow}>
                  <Text style={styles.resendPrompt}>Didn't receive code?</Text>
                  {resendCooldown > 0 ? (
                    <Text style={styles.resendCooldownText}>Resend in {resendCooldown}s</Text>
                  ) : (
                    <Pressable onPress={handleRequestOtp} disabled={otpSending}>
                      <Text style={styles.resendActionLink}>Resend Code</Text>
                    </Pressable>
                  )}
                </View>

                {/* Verify Button */}
                <Pressable
                  style={[
                    styles.verifyActionBtn,
                    (otpCode.length !== 6 || otpVerifying) && { opacity: otpCode.length === 6 ? 0.7 : 0.5 },
                  ]}
                  onPress={handleVerifyOtp}
                  disabled={otpCode.length !== 6 || otpVerifying}
                >
                  {otpVerifying ? (
                    <SplashDotRing size={20} />
                  ) : (
                    <>
                      <ShieldCheck size={18} color="#ffffff" strokeWidth={2.4} />
                      <Text style={styles.verifyActionText}>Verify & Continue</Text>
                    </>
                  )}
                </Pressable>
              </View>
            )}

            {/* STAGE 3: VERIFIED CELEBRATION */}
            {otpStage === "verified" && (
              <View style={styles.verifiedContainer}>
                <View style={styles.verifiedIconBadge}>
                  <CheckCircle2 size={44} color="#10b981" />
                </View>
                <Text style={styles.verifiedTitle}>Verification Confirmed</Text>
                <Text style={styles.verifiedSub}>
                  Preparing your personalized biometric environment...
                </Text>
              </View>
            )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ========================================================= */}
      {/* GOOGLE BROWSER AUTHENTICATION OVERLAY                     */}
      {/* ========================================================= */}
      {isSigningInGoogle && (
        <View style={styles.googleRedirectOverlay}>
          <View style={styles.googleRedirectBox}>
            <SplashDotRing size={38} />
            <Text style={styles.googleRedirectTitle}>Connecting to Google...</Text>
            <Text style={styles.googleRedirectSub}>
              Opening official accounts.google.com in browser
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#050b08",
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    justifyContent: "space-between",
    gap: 16,
  },

  // Top Minimalist Obsidian Header
  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandLockupRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  topBrandIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.35)",
  },
  brandTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  luxuryBrandTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#ffffff",
    letterSpacing: 2.2,
    textTransform: "uppercase",
  },
  topBrandSub: {
    fontSize: 8.5,
    fontWeight: "700",
    color: "#10b981",
    letterSpacing: 1.4,
    marginTop: 1,
  },
  brandDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#10b981",
    shadowColor: "#10b981",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 3,
  },
  topSignInPill: {
    backgroundColor: "rgba(255, 255, 255, 0.07)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.30)",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  topSignInPillText: {
    color: "#e2ece7",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.2,
  },

  // Bio-Core Crest & Hero Headline
  heroBlock: {
    alignItems: "center",
    gap: 14,
  },
  crestWrapper: {
    alignItems: "center",
    gap: 10,
  },
  crestHaloAura: {
    position: "absolute",
    backgroundColor: "rgba(16, 185, 129, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.16)",
  },
  crestEmblemBox: {
    position: "absolute",
    backgroundColor: "#06140e",
    borderWidth: 1.5,
    borderColor: "rgba(52, 211, 153, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#10b981",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
  crestBadgeStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 7,
  },
  crestChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(10, 24, 19, 0.9)",
    borderWidth: 1,
    borderColor: "rgba(200, 218, 210, 0.14)",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  crestChipDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  crestChipText: {
    color: "#cbd5e1",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  heroHeadlineWrap: {
    alignItems: "center",
    paddingHorizontal: 6,
    gap: 6,
  },
  heroHeadline: {
    fontSize: 28,
    fontWeight: "900",
    color: "#ffffff",
    lineHeight: 33,
    letterSpacing: -0.7,
    textAlign: "center",
  },
  heroHeadlineAccent: {
    color: "#34d399",
  },
  heroSubheadline: {
    fontSize: 13,
    fontWeight: "500",
    color: "#94a3b8",
    lineHeight: 19,
    textAlign: "center",
    maxWidth: 340,
  },

  // 4-Card Auto-Advancing Feature Carousel
  carouselSection: {
    width: "100%",
    gap: 10,
  },
  carouselTrack: {
    paddingRight: 4,
  },
  featureCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "rgba(9, 22, 17, 0.92)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.24)",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  featureIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  featureCopyCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  featureOverline: {
    fontSize: 9.5,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  featureTitle: {
    color: "#f8fafc",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  featureDesc: {
    color: "#94a3b8",
    fontSize: 11.5,
    lineHeight: 15.5,
    fontWeight: "500",
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  carouselDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(148, 163, 184, 0.35)",
  },
  carouselDotActive: {
    width: 22,
    backgroundColor: "#10b981",
  },

  // Bottom Action Container & Buttons
  bottomActionContainer: {
    width: "100%",
    gap: 10,
  },
  getStartedPillNew: {
    height: 54,
    backgroundColor: "#10b981",
    borderRadius: 27,
    paddingLeft: 24,
    paddingRight: 7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: "#10b981",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  getStartedTextNew: {
    color: "#050b08",
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: -0.2,
  },
  arrowCircleNew: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  coverGoogleBtnNew: {
    height: 50,
    backgroundColor: "#ffffff",
    borderRadius: 25,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  coverGoogleBtnTextNew: {
    color: "#0b1612",
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  footerAuthRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingTop: 4,
  },
  signInPromptText: {
    color: "rgba(255, 255, 255, 0.72)",
    fontSize: 12.5,
    fontWeight: "500",
  },
  signInLinkText: {
    color: "#34d399",
    fontSize: 12.5,
    fontWeight: "800",
  },
  footerDotSeparator: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: "rgba(148, 163, 184, 0.45)",
  },
  guestFooterBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  guestFooterText: {
    color: "#94a3b8",
    fontSize: 12.5,
    fontWeight: "700",
  },

  actionsColumn: {
    gap: 12,
    marginTop: 20,
  },

  // 1-Tap Google Connect Button on Cover Page
  coverGoogleBtn: {
    height: 46,
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    borderRadius: 23,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    alignSelf: "flex-start",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  coverGoogleBtnText: {
    color: "#0b1612",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: -0.2,
  },

  // Iconic Frosted Champagne Action Pill from Reference
  getStartedPill: {
    backgroundColor: "#f5ede4",
    borderRadius: 34,
    paddingVertical: 6,
    paddingLeft: 22,
    paddingRight: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    alignSelf: "flex-start",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  getStartedText: {
    color: "#161b18",
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: -0.2,
  },
  arrowCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#161b18",
    alignItems: "center",
    justifyContent: "center",
  },

  // Bottom Section: Frosted Brand Tag & Pillars
  bottomSection: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingBottom: 4,
    gap: 12,
  },
  frostedBrandTagPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.22)",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
    maxWidth: "68%",
  },
  brandTagDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#10b981",
    shadowColor: "#10b981",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 5,
    elevation: 3,
  },
  brandTagText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.3,
  },

  pillarsCol: {
    flexDirection: "row",
    alignItems: "center",
  },
  pillarsDivider: {
    width: 1,
    height: 62,
    backgroundColor: "rgba(255, 255, 255, 0.35)",
    marginRight: 12,
  },
  pillarsList: {
    gap: 3,
  },
  pillarItem: {
    color: "rgba(255, 255, 255, 0.88)",
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.4,
  },

  // Modal Backdrop & Luxury Panel
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(8, 14, 11, 0.72)",
    justifyContent: "flex-end",
  },
  modalPanel: {
    width: "100%",
    maxHeight: "88%",
    backgroundColor: "rgba(14, 25, 20, 0.98)",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    borderColor: "rgba(255, 255, 255, 0.16)",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 36 : 22,
    overflow: "hidden",
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.28)",
    alignSelf: "center",
    marginBottom: 8,
  },
  modalScrollContent: {
    gap: 14,
    paddingBottom: 12,
  },

  // Two Section Switcher: Sign Up vs Already Signed Up
  authModeSegment: {
    flexDirection: "row",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 22,
    padding: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    marginBottom: 4,
  },
  segmentTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 9,
    borderRadius: 18,
    gap: 6,
  },
  segmentTabActive: {
    backgroundColor: "#ffffff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 3,
  },
  segmentTabText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#a3c2b6",
  },
  segmentTabTextActive: {
    color: "#0b1612",
    fontWeight: "900",
  },

  switchSectionBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
  },
  switchSectionPrompt: {
    color: "#b4cbbf",
    fontSize: 12,
    fontWeight: "600",
  },
  switchSectionLink: {
    color: "#10b981",
    fontWeight: "800",
    textDecorationLine: "underline",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalIconGlowCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(245, 237, 228, 0.12)",
    borderWidth: 1.5,
    borderColor: "rgba(245, 237, 228, 0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalHeaderTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#ffffff",
    letterSpacing: -0.3,
  },
  modalHeaderSub: {
    fontSize: 12,
    color: "#b4cbbf",
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },

  // Google 1-Click Fast Button
  modalGoogleBtn: {
    height: 52,
    backgroundColor: "#ffffff",
    borderRadius: 26,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  modalGoogleBtnText: {
    color: "#0b1612",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: -0.2,
  },

  modalDividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginVertical: 2,
  },
  modalDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
  },
  modalDividerText: {
    color: "#8fae9f",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },

  // Input Box
  modalInputBox: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: "rgba(215, 230, 224, 0.85)",
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  modalTextInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
    color: "#0b1612",
  },

  securityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 4,
  },
  securityText: {
    color: "#b4cbbf",
    fontSize: 11,
    lineHeight: 16,
    flex: 1,
  },

  modalActionPillBtn: {
    height: 54,
    backgroundColor: "#f5ede4",
    borderRadius: 27,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
    marginTop: 4,
  },
  modalActionPillText: {
    color: "#161b18",
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: -0.2,
  },

  guestLinkBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  guestLinkText: {
    color: "#b4cbbf",
    fontSize: 12,
    fontWeight: "700",
    textDecorationLine: "underline",
  },

  // OTP Stage
  targetEmailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.15)",
  },
  targetEmailText: {
    color: "#dbeae3",
    fontSize: 12,
    flex: 1,
    marginRight: 8,
  },
  changeEmailLink: {
    color: "#10b981",
    fontSize: 12,
    fontWeight: "800",
  },

  otpCardBox: {
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: "rgba(16, 185, 129, 0.45)",
    gap: 8,
  },
  otpHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  otpHeaderLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#10b981",
    letterSpacing: 0.8,
  },
  expiryTimerText: {
    color: "#10b981",
    fontSize: 11,
    fontWeight: "800",
  },
  otpCodeInput: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    color: "#ffffff",
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: 10,
    textAlign: "center",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },

  resendRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  resendPrompt: {
    color: "#b4cbbf",
    fontSize: 12,
  },
  resendCooldownText: {
    color: "#8fae9f",
    fontSize: 12,
    fontWeight: "700",
  },
  resendActionLink: {
    color: "#10b981",
    fontSize: 12,
    fontWeight: "800",
  },

  verifyActionBtn: {
    height: 54,
    backgroundColor: "#10b981",
    borderRadius: 27,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
  },
  verifyActionText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: -0.2,
  },

  // Verified Celebration
  verifiedContainer: {
    alignItems: "center",
    paddingVertical: 24,
    gap: 12,
  },
  verifiedIconBadge: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "rgba(16, 185, 129, 0.18)",
    borderWidth: 2,
    borderColor: "rgba(16, 185, 129, 0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  verifiedTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: "#ffffff",
  },
  verifiedSub: {
    fontSize: 13,
    color: "#b4cbbf",
    textAlign: "center",
  },

  // Banners
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.35)",
  },
  errorBannerText: {
    color: "#fca5a5",
    fontSize: 12,
    fontWeight: "600",
    flex: 1,
  },
  otpInboxHint: {
    color: "#9cb6ae",
    fontSize: 11,
    textAlign: "center",
    marginTop: 4,
  },

  // Google Account Chooser Styles
  googleChooserPanel: {
    backgroundColor: "#111c16",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    borderColor: "rgba(255, 255, 255, 0.14)",
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: Platform.OS === "ios" ? 40 : 26,
  },
  googleChooserHeader: {
    alignItems: "center",
    marginBottom: 20,
    position: "relative",
  },
  googleIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  googleChooserTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#ffffff",
    letterSpacing: -0.3,
  },
  googleChooserSub: {
    fontSize: 13,
    color: "#8ea69b",
    marginTop: 2,
    fontWeight: "600",
  },
  googleChooserCloseBtn: {
    position: "absolute",
    right: 0,
    top: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  googleSigningInBox: {
    paddingVertical: 32,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  googleSigningInTitle: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "800",
    marginTop: 12,
  },
  googleSigningInAccount: {
    color: "#d4f933",
    fontSize: 13,
    fontWeight: "700",
  },
  googleSigningInSub: {
    color: "#8ea69b",
    fontSize: 12,
    marginTop: 4,
  },
  googleAccountsList: {
    borderRadius: 18,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    overflow: "hidden",
  },
  googleAccountRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.06)",
  },
  googleAccountRowPressed: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  googleAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  googleAvatarInitial: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "800",
  },
  googleAccountInfoCol: {
    flex: 1,
  },
  googleAccountName: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "800",
  },
  googleAccountEmail: {
    color: "#8ea69b",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 1,
  },
  googleAddAccountRow: {
    borderBottomWidth: 0,
  },
  googleAddAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(255, 255, 255, 0.2)",
  },
  googleAddAccountText: {
    color: "#c2d4cb",
    fontSize: 13,
    fontWeight: "700",
  },
  googleChooserDisclaimer: {
    color: "#6b8377",
    fontSize: 11,
    lineHeight: 15,
    textAlign: "center",
    paddingHorizontal: 8,
    marginTop: 4,
  },
  googleInputSectionTitle: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "800",
  },
  googleCancelAddBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  googleCancelAddBtnText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "700",
  },
  googleConfirmAddBtn: {
    flex: 2,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#d4f933",
    alignItems: "center",
    justifyContent: "center",
  },
  googleConfirmAddBtnText: {
    color: "#0b120f",
    fontSize: 14,
    fontWeight: "900",
  },
  googleRedirectOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 9999,
  },
  googleRedirectBox: {
    backgroundColor: "#0d1b15",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(66, 133, 244, 0.4)",
    paddingVertical: 28,
    paddingHorizontal: 24,
    alignItems: "center",
    maxWidth: 320,
    width: "85%",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 10,
  },
  googleRedirectTitle: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "800",
    marginTop: 16,
    textAlign: "center",
  },
  googleRedirectSub: {
    color: "#94a3b8",
    fontSize: 12,
    marginTop: 6,
    textAlign: "center",
    lineHeight: 17,
  },
});
