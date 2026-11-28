import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View, Text, Image } from "react-native";
import { Stack, Slot, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useGetMyProfile, getGetMyProfileQueryKey, setBaseUrl } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { storage } from "@/services/storage";
import "@/services/backNavigation";

// Resolve backend API URL
function getBaseApiUrl() {
  if (typeof window !== "undefined") {
    // browser environments
    if (process.env.EXPO_PUBLIC_API_URL) {
      return process.env.EXPO_PUBLIC_API_URL;
    }
    // When running on Render web service directly, use window.location.origin
    if (window.location.hostname.includes("onrender.com")) {
      return window.location.origin;
    }
    // When running on Vercel, localhost, or any other web host, connect to Render backend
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

const SPLASH_DOT_COUNT = 3;
const SPLASH_USE_NATIVE_DRIVER = Platform.OS !== "web";

/** Custom 3-dot staggered pulsing emerald loader for the Lumen OS splash overlay. */
function SplashPulsingDots() {
  const dots = useRef(
    Array.from({ length: SPLASH_DOT_COUNT }, () => new Animated.Value(0))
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
              useNativeDriver: SPLASH_USE_NATIVE_DRIVER,
            }),
            Animated.timing(progress, {
              toValue: 0,
              duration: 420,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: SPLASH_USE_NATIVE_DRIVER,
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

function AuthGate() {
  const segments = useSegments();
  const router = useRouter();
  const qc = useQueryClient();
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Synchronize and verify auth state from storage
  const verifyAuth = async (): Promise<boolean> => {
    try {
      const token = await storage.getItem("lumen_auth_token");
      const webAuth = Platform.OS === "web" && typeof localStorage !== "undefined" && localStorage.getItem("lumen_authenticated") === "true";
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
    }
  });

  // Run on initial mount (with offline sync setup and font initialization)
  useEffect(() => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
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

    if (Platform.OS !== "web") {
      try {
        const { setupOfflineSync } = require("@/services/sync");
        setupOfflineSync(() => {
          qc.invalidateQueries();
        });
      } catch {}
    }
    verifyAuth();
  }, []);

  // Run navigation evaluation whenever route segments or profile change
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

      // If user is actively inside the onboarding flow to enter personal details, NEVER kick them out!
      if (inOnboarding) {
        return;
      }

      // If user initiated entering personal details from cover page or profile settings
      const inOnboardingProcess =
        (Platform.OS === "web" && typeof localStorage !== "undefined" && localStorage.getItem("lumen_in_onboarding") === "true") ||
        (await storage.getItem("lumen_in_onboarding")) === "true";

      if (inOnboardingProcess) {
        router.replace("/(auth)/onboarding");
        return;
      }

      const localOnboardingDone =
        (Platform.OS === "web" && typeof localStorage !== "undefined" && localStorage.getItem("lumen_onboarding_completed") === "true") ||
        (await storage.getItem("lumen_onboarding_completed")) === "true";

      const onboardingComplete = (profile as any)?.onboardingComplete ?? localOnboardingDone;

      if (!onboardingComplete && !localOnboardingDone) {
        router.replace("/(auth)/onboarding");
      } else {
        // Only redirect to tabs if user is on the welcome cover page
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
        useNativeDriver: SPLASH_USE_NATIVE_DRIVER,
      }),
      Animated.timing(splashScale, {
        toValue: 1.03,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: SPLASH_USE_NATIVE_DRIVER,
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

  return (
    <View style={{ flex: 1, backgroundColor: "#050b08" }}>
      <Slot />
      {splashMounted && (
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
            <View style={{
              shadowColor: "#10b981",
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.35,
              shadowRadius: 24,
              elevation: 8,
            }}>
              <Image
                source={require("../assets/icon.png")}
                style={{ width: 72, height: 72, borderRadius: 20, marginBottom: 16 }}
                resizeMode="cover"
              />
            </View>
            <Text style={{ color: "#f8fafc", fontSize: 24, fontWeight: "900", letterSpacing: 2.0, marginBottom: 5 }}>
              LUMEN OS
            </Text>
            <Text style={{ color: "#10b981", fontSize: 10, fontWeight: "700", letterSpacing: 1.8, marginBottom: 24, textTransform: "uppercase" }}>
              Bio-Intelligence Platform
            </Text>
            <SplashPulsingDots />
          </Animated.View>
        </Animated.View>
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
