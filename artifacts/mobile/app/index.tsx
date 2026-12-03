import { useEffect } from "react";
import { View, Text, Image, StyleSheet, Platform } from "react-native";
import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import { SplashDotRing } from "@/components/motion/SplashDotRing";
import { storage } from "@/services/storage";
import {
  isCalendarOAuthUrl,
  parseGoogleAuthRedirect,
  parseGoogleCalendarRedirect,
  saveGoogleUserSession,
} from "@/services/googleAuth";

/**
 * Root Entry Point (app/index.tsx)
 * Controls initial route resolution on app launch:
 * - Google OAuth Callback: intercepts #access_token=... and routes to Onboarding.
 * - First-time user / unauthenticated: Opens Cover Page (/(auth)/welcome) first.
 * - Logged-in user: Opens Dashboard (/(tabs)) first.
 */
export default function RootIndex() {
  const router = useRouter();

  useEffect(() => {
    let isMounted = true;

    // Native Android Capacitor Bridge Event Listener
    const handleNativeOAuthEvent = async (e: any) => {
      const url = e?.detail;
      if (!url) return;
      if (isCalendarOAuthUrl(url) && (url.includes("code=") || url.includes("access_token"))) {
        const calConn = await parseGoogleCalendarRedirect(url);
        if (calConn && isMounted) {
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("lumenCalendarConnected", { detail: calConn }));
          }
          router.replace("/(tabs)/calendar" as any);
        }
        return;
      }
      if ((url.includes("access_token") || url.includes("id_token")) && !isCalendarOAuthUrl(url)) {
        const user = await parseGoogleAuthRedirect(url);
        if (user && isMounted) {
          await saveGoogleUserSession(user, true);
          router.replace("/(auth)/onboarding");
        }
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("googleOAuthRedirect", handleNativeOAuthEvent);
    }

    async function checkInitialRoute() {
      try {
        // 1. Check for incoming Google OAuth Callback (authorization code or access/id token)
        if (Platform.OS === "web" && typeof window !== "undefined") {
          const hash = window.location.hash || "";
          const search = window.location.search || "";
          const rawCallback = hash || search;
          const hasCalendarCode = isCalendarOAuthUrl(rawCallback) && rawCallback.includes("code=");
          if (
            hasCalendarCode ||
            hash.includes("access_token") ||
            hash.includes("id_token") ||
            search.includes("access_token")
          ) {
            if (isCalendarOAuthUrl(rawCallback)) {
              const calConn = await parseGoogleCalendarRedirect(rawCallback);
              if (window.history && window.history.replaceState) {
                window.history.replaceState({}, document.title, window.location.pathname);
              }
              if (calConn && isMounted) {
                window.dispatchEvent(new CustomEvent("lumenCalendarConnected", { detail: calConn }));
                router.replace("/(tabs)/calendar" as any);
                return;
              }
            } else {
              const googleUser = await parseGoogleAuthRedirect(rawCallback);
              if (googleUser && isMounted) {
                await saveGoogleUserSession(googleUser, true);
                if (window.history && window.history.replaceState) {
                  window.history.replaceState({}, document.title, window.location.pathname);
                }
                router.replace("/(auth)/onboarding");
                return;
              }
            }
          }
        } else {
          const initialUrl = await Linking.getInitialURL();
          if (
            initialUrl &&
            ((isCalendarOAuthUrl(initialUrl) && initialUrl.includes("code=")) ||
              initialUrl.includes("access_token") ||
              initialUrl.includes("id_token"))
          ) {
            if (isCalendarOAuthUrl(initialUrl)) {
              const calConn = await parseGoogleCalendarRedirect(initialUrl);
              if (calConn && isMounted) {
                router.replace("/(tabs)/calendar" as any);
                return;
              }
            } else {
              const googleUser = await parseGoogleAuthRedirect(initialUrl);
              if (googleUser && isMounted) {
                await saveGoogleUserSession(googleUser, true);
                router.replace("/(auth)/onboarding");
                return;
              }
            }
          }
        }

        // 2. Check general authentication status
        const token = await storage.getItem("lumen_auth_token");
        const inOnboarding = await storage.getItem("lumen_in_onboarding");
        const webAuth =
          Platform.OS === "web" &&
          typeof localStorage !== "undefined" &&
          localStorage.getItem("lumen_authenticated") === "true";

        const isAuthenticated = token === "authenticated" || webAuth;

        if (!isMounted) return;

        if (isAuthenticated) {
          if (inOnboarding === "true") {
            router.replace("/(auth)/onboarding");
          } else {
            router.replace("/(tabs)");
          }
        } else {
          // First time opening app / logged out -> Open Cover Page first
          router.replace("/(auth)/welcome");
        }
      } catch (err) {
        if (!isMounted) return;
        router.replace("/(auth)/welcome");
      }
    }

    checkInitialRoute();

    return () => {
      isMounted = false;
      if (typeof window !== "undefined") {
        window.removeEventListener("googleOAuthRedirect", handleNativeOAuthEvent);
      }
    };
  }, [router]);

  return (
    <View style={styles.container}>
      <Image
        source={require("../assets/icon-ui.png")}
        style={styles.logo}
        resizeMode="cover"
      />
      <Text style={styles.title}>Lumen OS</Text>
      <Text style={styles.subtitle}>Bio-Intelligence Platform</Text>
      <View style={{ marginTop: 24 }}>
        <SplashDotRing size={36} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#050b08",
    alignItems: "center",
    justifyContent: "center",
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 20,
    marginBottom: 16,
  },
  title: {
    color: "#f8fafc",
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: 1,
  },
  subtitle: {
    color: "#10b981",
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.5,
    marginTop: 4,
  },
});
