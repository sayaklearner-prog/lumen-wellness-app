import React from "react";
import { Platform, View, StyleSheet } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import THEME from "@/constants/theme";

const IS_WEB = Platform.OS === "web";

interface AmbientAtmosphereProps {
  /** Mode: "editorial" (cover page warm champagne) or "dashboard" (eucalyptus + warm aura) */
  variant?: "editorial" | "dashboard";
}

/**
 * Full-screen atmospheric gradient backdrop.
 * On Web/Capacitor: uses native CSS multi-radial gradients (cached once on GPU,
 * avoids 4 full-viewport SVG trees & gradient ID collisions across tabs).
 * On Native: renders vector SVG radial gradients.
 */
export function AmbientAtmosphere({ variant = "dashboard" }: AmbientAtmosphereProps) {
  const isEditorial = variant === "editorial";

  if (IS_WEB) {
    const backgroundImage = isEditorial
      ? [
          "radial-gradient(60% 30% at 30% 85%, rgba(143, 117, 96, 0.15) 0%, rgba(0, 0, 0, 0) 100%)",
          "radial-gradient(50% 35% at 75% 60%, rgba(184, 122, 76, 0.22) 0%, rgba(0, 0, 0, 0) 100%)",
          "radial-gradient(85% 45% at 50% 22%, rgba(207, 185, 165, 0.45) 0%, rgba(158, 130, 108, 0.25) 50%, rgba(30, 23, 19, 0) 100%)",
        ].join(", ")
      : [
          "radial-gradient(60% 30% at 30% 85%, rgba(16, 185, 129, 0.10) 0%, rgba(0, 0, 0, 0) 100%)",
          "radial-gradient(50% 35% at 85% 45%, rgba(249, 115, 22, 0.12) 0%, rgba(0, 0, 0, 0) 100%)",
          "radial-gradient(75% 35% at 50% 12%, rgba(67, 106, 91, 0.55) 0%, rgba(36, 62, 53, 0.30) 50%, rgba(17, 30, 25, 0) 100%)",
        ].join(", ");

    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          backgroundColor: isEditorial ? "#201814" : THEME.colors.bgSolid,
          backgroundImage,
        }}
      />
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient
            id="ambientTopAura"
            cx="50%"
            cy={isEditorial ? "22%" : "12%"}
            rx={isEditorial ? "85%" : "75%"}
            ry={isEditorial ? "45%" : "35%"}
            fx="50%"
            fy={isEditorial ? "20%" : "10%"}
            gradientUnits="userSpaceOnUse"
          >
            <Stop
              offset="0%"
              stopColor={isEditorial ? "#cfb9a5" : "#436a5b"}
              stopOpacity={isEditorial ? "0.45" : "0.55"}
            />
            <Stop
              offset="50%"
              stopColor={isEditorial ? "#9e826c" : "#243e35"}
              stopOpacity={isEditorial ? "0.25" : "0.30"}
            />
            <Stop
              offset="100%"
              stopColor={isEditorial ? "#1e1713" : "#111e19"}
              stopOpacity="0"
            />
          </RadialGradient>

          <RadialGradient
            id="ambientWarmOrb"
            cx={isEditorial ? "75%" : "85%"}
            cy={isEditorial ? "60%" : "45%"}
            rx="50%"
            ry="35%"
            gradientUnits="userSpaceOnUse"
          >
            <Stop
              offset="0%"
              stopColor={isEditorial ? "#b87a4c" : "#f97316"}
              stopOpacity={isEditorial ? "0.22" : "0.12"}
            />
            <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </RadialGradient>

          <RadialGradient
            id="ambientBottomAura"
            cx="30%"
            cy="85%"
            rx="60%"
            ry="30%"
            gradientUnits="userSpaceOnUse"
          >
            <Stop
              offset="0%"
              stopColor={isEditorial ? "#8f7560" : "#10b981"}
              stopOpacity={isEditorial ? "0.15" : "0.10"}
            />
            <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        <Rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill={isEditorial ? "#201814" : THEME.colors.bgSolid}
        />

        <Rect x="0" y="0" width="100%" height="100%" fill="url(#ambientTopAura)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#ambientWarmOrb)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#ambientBottomAura)" />
      </Svg>
    </View>
  );
}
