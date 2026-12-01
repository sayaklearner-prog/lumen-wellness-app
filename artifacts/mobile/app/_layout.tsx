import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Linking, Platform, StyleSheet, View, Text, Image } from "react-native";
import { Slot, useRouter, useSegments } from "expo-router";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useGetMyProfile, getGetMyProfileQueryKey, setBaseUrl } from "@workspace/api-client-react";
import { storage } from "@/services/storage";
import { isCalendarOAuthUrl, parseGoogleCalendarRedirect } from "@/services/googleAuth";
import "@/services/backNavigation";

const IS_WEB = Platform.OS === "web";

// Resolve backend API URL
function getBaseApiUrl() {
  if (typeof window !== "undefined") {
    if (process.env.EXPO_PUBLIC_API_URL) {
      return process.env.EXPO_PUBLIC_API_URL;
    }
    if (window.location.hostname.includes("onrender.com")) {
      return window.location.origin;
    }
    return "https://lumen-wellness-app.onrender.com";
  }
  return "https://lumen-wellness-app.onrender.com";
}

setBaseUrl(getBaseApiUrl());

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 5 * 60 * 1000,
    },
  },
});

let splashCssInjected = false;
function injectSplashCSS() {
  if (splashCssInjected || !IS_WEB || typeof document === "undefined") return;
  splashCssInjected = true;
  const style = document.createElement("style");
  style.id = "lumen-splash-dots";
  style.textContent = `
    @keyframes lumenDotPulse {
      0%, 100% { opacity: 0.3; transform: scale3d(0.75, 0.75, 1); }
      50%      { opacity: 1;   transform: scale3d(1.15, 1.15, 1); }
    }
    .lumen-splash-dot {
      width: 8px; height: 8px; border-radius: 4px;
      background-color: #10b981;
      box-shadow: 0 0 6px rgba(16, 185, 129, 0.7);
      will-change: opacity, transform;
    }
    .lumen-splash-dot-0 { animation: lumenDotPulse 1.02s cubic-bezier(0.4,0,0.6,1) 0ms infinite; }
    .lumen-splash-dot-1 { animation: lumenDotPulse 1.02s cubic-bezier(0.4,0,0.6,1) 160ms infinite; }
    .lumen-splash-dot-2 { animation: lumenDotPulse 1.02s cubic-bezier(0.4,0,0.6,1) 320ms infinite; }
    .lumen-splash-overlay-out {
      animation: lumenSplashBackdropOut 380ms cubic-bezier(0.4, 0, 0.2, 1) forwards;
    }
    @keyframes lumenSplashBackdropOut {
      from { opacity: 1; }
      to   { opacity: 0; }
    }
    .lumen-splash-content-out {
      animation: lumenSplashZoomOut 380ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    @keyframes lumenSplashZoomOut {
      from { transform: scale3d(1, 1, 1); }
      to   { transform: scale3d(1.03, 1.03, 1); }
    }
  `;
  document.head.appendChild(style);
}

function SplashPulsingDotsWeb() {
  injectSplashCSS();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading Lumen OS"
      style={{ flexDirection: "row", alignItems: "center", gap: 9, height: 20 }}
    >
      <div className="lumen-splash-dot lumen-splash-dot-0" />
      <div className="lumen-splash-dot lumen-splash-dot-1" />
      <div className="lumen-splash-dot lumen-splash-dot-2" />
    </View>
  );
}

function SplashPulsingDotsNative() {
  const dots = useRef(
    Array.from({ length: 3 }, () => new Animated.Value(0))
  ).current;

  useEffect(() => {
    const animations = dots.map((progress, index) =>
      Animated.sequence([
        Animated.delay(index * 160),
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
            Animated.delay(180),
          ])
        ),
      ])
    );

    animations.forEach((anim) => anim.start());
    return () => {
      animations.forEach((anim) => anim.stop());
    };
  }, [dots]);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading Lumen OS"
      style={{ flexDirection: "row", alignItems: "center", gap: 9, height: 20 }}
    >
      {dots.map((progress, index) => {
        const opacity = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0.3, 1],
        });
        const scale = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0.75, 1.15],
        });
        return (
          <Animated.View
            key={index}
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: "#10b981",
              opacity,
              transform: [{ scale }],
              shadowColor: "#10b981",
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.7,
              shadowRadius: 6,
            }}
          />
        );
      })}
    </View>
  );
}

function SplashBrandLockup() {
  return (
    <>
      <View
        style={{
          shadowColor: "#10b981",
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 0.35,
          shadowRadius: 24,
          elevation: 8,
        }}
      >
        <Image
          source={require("../assets/icon.png")}
          style={{ width: 72, height: 72, borderRadius: 20, marginBottom: 16 }}
          resizeMode="cover"
        />
      </View>
      <Text
        style={{
          color: "#f8fafc",
          fontSize: 24,
          fontWeight: "900",
          letterSpacing: 2.0,
          marginBottom: 5,
        }}
      >
        LUMEN OS
      </Text>
      <Text
        style={{
          color: "#10b981",
          fontSize: 10,
          fontWeight: "700",
          letterSpacing: 1.8,
          marginBottom: 24,
          textTransform: "uppercase",
        }}
      >
        Bio-Intelligence Platform
      </Text>
      {IS_WEB ? <SplashPulsingDotsWeb /> : <SplashPulsingDotsNative />}
    </>
  );
}

function SplashOverlayWeb({ showSplash }: { showSplash: boolean }) {
  injectSplashCSS();
  const [splashMounted, setSplashMounted] = useState(true);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (showSplash) {
      setSplashMounted(true);
      setExiting(false);
      return;
    }
    setExiting(true);
    const timer = setTimeout(() => setSplashMounted(false), 390);
    return () => clearTimeout(timer);
  }, [showSplash]);

  if (!splashMounted) return null;

  return (
    <div
      className={exiting ? "lumen-splash-overlay-out" : undefined}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 99999,
        overflow: "hidden",
        backgroundColor: "#050b08",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: showSplash ? "auto" : "none",
        willChange: "opacity",
      }}
    >
      <div
        className={exiting ? "lumen-splash-content-out" : undefined}
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          willChange: "transform",
        }}
      >
        <SplashBrandLockup />
      </div>
    </div>
  );
}

function SplashOverlayNative({ showSplash }: { showSplash: boolean }) {
  const [splashMounted, setSplashMounted] = useState(true);
  const splashOpacity = useRef(new Animated.Value(1)).current;
  const splashScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (showSplash) {
      setSplashMounted(true);
      splashOpacity.setValue(1);
      splashScale.setValue(1);
      return;
    }

    const anim = Animated.parallel([
      Animated.timing(splashOpacity, {
        toValue: 0,
        duration: 380,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(splashScale, {
        toValue: 1.03,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    anim.start(({ finished }) => {
      if (finished) {
        setSplashMounted(false);
      }
    });

    return () => {
      anim.stop();
    };
  }, [showSplash, splashOpacity, splashScale]);

  if (!splashMounted) return null;

  return (
    <Animated.View
      pointerEvents={showSplash ? "auto" : "none"}
      style={[
        StyleSheet.absoluteFillObject,
        {
          zIndex: 99999,
          overflow: "hidden",
          backgroundColor: "#050b08",
          alignItems: "center",
          justifyContent: "center",
          opacity: splashOpacity,
        },
      ]}
    >
      <Animated.View style={{ alignItems: "center", transform: [{ scale: splashScale }] }}>
        <SplashBrandLockup />
      </Animated.View>
    </Animated.View>
  );
}

function AuthGate() {
  const segments = useSegments();
  const router = useRouter();
  const qc = useQueryClient();
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const verifyAuth = async (): Promise<boolean> => {
    try {
      const token = await storage.getItem("lumen_auth_token");
      const webAuth =
        IS_WEB &&
        typeof localStorage !== "undefined" &&
        localStorage.getItem("lumen_authenticated") === "true";
      const authenticated = token === "authenticated" || webAuth;

      setIsAuthenticated(authenticated);
      return authenticated;
    } catch {
      setIsAuthenticated(false);
      return false;
    } finally {
      setAuthChecked(true);
    }
  };

  const { data: profile, isLoading } = useGetMyProfile({
    query: {
      queryKey: getGetMyProfileQueryKey(),
      enabled: isAuthenticated,
      retry: 2,
    },
  });

  useEffect(() => {
    if (IS_WEB && typeof document !== "undefined") {
      try {
        if (!document.getElementById("lumen-google-fonts")) {
          const fontLink = document.createElement("link");
          fontLink.id = "lumen-google-fonts";
          fontLink.rel = "stylesheet";
          fontLink.href =
            "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800;900&family=Inter:wght@400;500;600;700;800;900&display=swap";
          document.head.appendChild(fontLink);
        }
        if (!document.getElementById("lumen-font-style")) {
          const styleTag = document.createElement("style");
          styleTag.id = "lumen-font-style";
          styleTag.textContent = `
            *, html, body, div, span, p, a, button, input, select, textarea {
              font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Inter', 'SF Pro Display', Roboto, 'Segoe UI', Helvetica, Arial, sans-serif !important;
              -webkit-font-smoothing: antialiased;
              -moz-osx-font-smoothing: grayscale;
            }
          `;
          document.head.appendChild(styleTag);
        }
      } catch {}
    }

    if (!IS_WEB) {
      try {
        const { setupOfflineSync } = require("@/services/sync");
        setupOfflineSync(() => {
          qc.invalidateQueries();
        });
      } catch {}
    }
    verifyAuth();
  }, []);

  // Global listener for standalone Google Calendar OAuth callbacks (preserves OTP/Guest auth)
  useEffect(() => {
    let mounted = true;

    const handleCalendarCallbackUrl = async (urlOrHash?: string | null) => {
      if (!urlOrHash || !isCalendarOAuthUrl(urlOrHash)) return;
      const calConn = await parseGoogleCalendarRedirect(urlOrHash);
      if (!calConn || !mounted) return;
      if (IS_WEB && typeof window !== "undefined") {
        try {
          if (window.history?.replaceState && (window.location.hash || "").includes("access_token")) {
            window.history.replaceState({}, document.title, window.location.pathname);
          }
          window.dispatchEvent(new CustomEvent("lumenCalendarConnected", { detail: calConn }));
        } catch {}
      }
      router.replace("/(tabs)/calendar" as any);
    };

    const handleNativeRedirect = (e: any) => {
      handleCalendarCallbackUrl(e?.detail);
    };

    if (IS_WEB && typeof window !== "undefined") {
      const rawCallback = window.location.hash || window.location.search || "";
      if (isCalendarOAuthUrl(rawCallback)) {
        handleCalendarCallbackUrl(rawCallback);
      }
      window.addEventListener("googleOAuthRedirect", handleNativeRedirect);
    }

    const linkSub = Linking.addEventListener("url", (event) => {
      handleCalendarCallbackUrl(event.url);
    });

    return () => {
      mounted = false;
      linkSub.remove();
      if (IS_WEB && typeof window !== "undefined") {
        window.removeEventListener("googleOAuthRedirect", handleNativeRedirect);
      }
    };
  }, [router]);

  useEffect(() => {
    async function evaluateNavigation() {
      const authenticated = await verifyAuth();

      if (isLoading) return;

      const inAuthGroup = segments[0] === "(auth)";
      const inOnboarding = (segments as any).includes("onboarding");

      if (!authenticated) {
        if (!inAuthGroup) {
          router.replace("/(auth)/welcome");
        }
        return;
      }

      if (inOnboarding) {
        return;
      }

      const inOnboardingProcess =
        (IS_WEB &&
          typeof localStorage !== "undefined" &&
          localStorage.getItem("lumen_in_onboarding") === "true") ||
        (await storage.getItem("lumen_in_onboarding")) === "true";

      if (inOnboardingProcess) {
        router.replace("/(auth)/onboarding");
        return;
      }

      const localOnboardingDone =
        (IS_WEB &&
          typeof localStorage !== "undefined" &&
          localStorage.getItem("lumen_onboarding_completed") === "true") ||
        (await storage.getItem("lumen_onboarding_completed")) === "true";

      const onboardingComplete = (profile as any)?.onboardingComplete ?? localOnboardingDone;

      if (!onboardingComplete && !localOnboardingDone) {
        router.replace("/(auth)/onboarding");
      } else {
        if (inAuthGroup) {
          router.replace("/(tabs)");
        }
      }
    }

    evaluateNavigation();
  }, [segments, profile, isLoading]);

  const [loadingTimedOut, setLoadingTimedOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setLoadingTimedOut(true), 1500);
    return () => clearTimeout(timer);
  }, []);

  const showSplash =
    !authChecked ||
    (!isAuthenticated && segments[0] === "(tabs)") ||
    (isAuthenticated && isLoading && !loadingTimedOut);

  return (
    <View style={{ flex: 1, backgroundColor: "#050b08" }}>
      <Slot />
      {IS_WEB ? (
        <SplashOverlayWeb showSplash={showSplash} />
      ) : (
        <SplashOverlayNative showSplash={showSplash} />
      )}
    </View>
  );
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthGate />
    </QueryClientProvider>
  );
}
