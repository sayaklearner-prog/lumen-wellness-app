import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Linking, Platform, StyleSheet, View, Text, Image } from "react-native";
import { Slot, useRouter, useSegments } from "expo-router";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useGetMyProfile, getGetMyProfileQueryKey, setBaseUrl } from "@workspace/api-client-react";
import { storage } from "@/services/storage";
import {
  consumePendingNativeOAuthUrl,
  isCalendarOAuthUrl,
  parseGoogleCalendarRedirect,
} from "@/services/googleAuth";
import { SplashDotRing } from "@/components/motion/SplashDotRing";
import { ObsidianFeedbackHost } from "@/components/ui/ObsidianFeedbackHost";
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

const MIN_SPLASH_MS = 480;

let splashCssInjected = false;
function injectSplashCSS() {
  if (splashCssInjected || !IS_WEB || typeof document === "undefined") return;
  splashCssInjected = true;
  const style = document.createElement("style");
  style.id = "lumen-splash-transition";
  style.textContent = `
    .lumen-splash-overlay {
      opacity: 1;
      transition: opacity 380ms cubic-bezier(0.22, 1, 0.36, 1);
      will-change: opacity;
    }
    .lumen-splash-overlay--out {
      opacity: 0;
    }
    .lumen-splash-content {
      transform: scale3d(1, 1, 1);
      transition: transform 380ms cubic-bezier(0.22, 1, 0.36, 1);
      will-change: transform;
    }
    .lumen-splash-content--out {
      transform: scale3d(1.03, 1.03, 1);
    }
  `;
  document.head.appendChild(style);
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
          source={require("../assets/icon-ui.png")}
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
      <SplashDotRing size={36} />
    </>
  );
}

function SplashOverlayWeb({ showSplash }: { showSplash: boolean }) {
  injectSplashCSS();
  const [splashMounted, setSplashMounted] = useState(true);
  const [exiting, setExiting] = useState(false);
  const mountedAtRef = useRef(Date.now());

  useEffect(() => {
    if (showSplash) {
      mountedAtRef.current = Date.now();
      setSplashMounted(true);
      setExiting(false);
      return;
    }

    let raf1 = 0;
    let raf2 = 0;
    let finishTimer: ReturnType<typeof setTimeout> | null = null;
    const remaining = Math.max(0, MIN_SPLASH_MS - (Date.now() - mountedAtRef.current));

    const startTimer = setTimeout(() => {
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setExiting(true);
          finishTimer = setTimeout(() => setSplashMounted(false), 430);
        });
      });
    }, remaining);

    return () => {
      clearTimeout(startTimer);
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      if (finishTimer) clearTimeout(finishTimer);
    };
  }, [showSplash]);

  if (!splashMounted) return null;

  return (
    <div
      className={
        exiting
          ? "lumen-splash-overlay lumen-splash-overlay--out"
          : "lumen-splash-overlay"
      }
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 99999,
        overflow: "hidden",
        backgroundColor: "#050b08",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: showSplash && !exiting ? "auto" : "none",
      }}
    >
      <div
        className={
          exiting
            ? "lumen-splash-content lumen-splash-content--out"
            : "lumen-splash-content"
        }
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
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
  const mountedAtRef = useRef(Date.now());

  useEffect(() => {
    if (showSplash) {
      mountedAtRef.current = Date.now();
      setSplashMounted(true);
      splashOpacity.setValue(1);
      splashScale.setValue(1);
      return;
    }

    let anim: Animated.CompositeAnimation | null = null;
    const remaining = Math.max(0, MIN_SPLASH_MS - (Date.now() - mountedAtRef.current));
    const startTimer = setTimeout(() => {
      anim = Animated.parallel([
        Animated.timing(splashOpacity, {
          toValue: 0,
          duration: 380,
          easing: Easing.out(Easing.cubic),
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
    }, remaining);

    return () => {
      clearTimeout(startTimer);
      anim?.stop();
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
          fontLink.media = "print";
          fontLink.onload = () => {
            fontLink.media = "all";
          };
          fontLink.href =
            "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700;800&display=swap";
          document.head.appendChild(fontLink);
        }
        if (!document.getElementById("lumen-font-style")) {
          const styleTag = document.createElement("style");
          styleTag.id = "lumen-font-style";
          styleTag.textContent = `
            html, body, #root, button, input, select, textarea, body [class*="css-text"] {
              font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Inter', 'SF Pro Display', Roboto, 'Segoe UI', Helvetica, Arial, sans-serif;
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
      if (!mounted) return;
      if (IS_WEB && typeof window !== "undefined") {
        try {
          const currentUrlParams = window.location.hash || window.location.search || "";
          if (
            window.history?.replaceState &&
            (currentUrlParams.includes("access_token") ||
              currentUrlParams.includes("code=") ||
              currentUrlParams.includes("error="))
          ) {
            window.history.replaceState({}, document.title, window.location.pathname);
          }
          if (calConn) {
            window.dispatchEvent(new CustomEvent("lumenCalendarConnected", { detail: calConn }));
          }
        } catch {}
      }
      router.replace("/(tabs)/calendar" as any);
    };

    const handleNativeRedirect = (e: any) => {
      handleCalendarCallbackUrl(e?.detail);
    };

    if (IS_WEB && typeof window !== "undefined") {
      const pendingNative = consumePendingNativeOAuthUrl();
      if (pendingNative && isCalendarOAuthUrl(pendingNative)) {
        handleCalendarCallbackUrl(pendingNative);
      }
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
      <ObsidianFeedbackHost />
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
