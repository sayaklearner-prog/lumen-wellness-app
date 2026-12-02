import React from "react";
import { View, Text, StyleSheet } from "react-native";
import Svg, { Defs, RadialGradient, Stop, Rect, Circle } from "react-native-svg";
import { Sliders } from "lucide-react-native";
import { AnimatedProgressCircle } from "@/components/HealthRings";
import { PressableScale } from "@/components/motion/PressableScale";

interface MetabolicHeroCardProps {
  totalCalories: number;
  calorieTarget: number;
  totalProtein: number;
  proteinTarget: number;
  totalCarbs: number;
  totalFat: number;
  vitaminTokens: string[];
  replayKey: string;
  onEditTargets: () => void;
}

export function MetabolicHeroCard({
  totalCalories,
  calorieTarget,
  totalProtein,
  proteinTarget,
  totalCarbs,
  totalFat,
  vitaminTokens,
  replayKey,
  onEditTargets,
}: MetabolicHeroCardProps) {
  const safeCalTarget = Math.max(800, calorieTarget || 2000);
  const safeProTarget = Math.max(40, proteinTarget || 130);

  // Dynamic Carbs & Fats targets scaled from remaining calorie budget after protein
  const proteinCalBudget = Math.min(safeCalTarget * 0.6, safeProTarget * 4);
  const remainingMacroCal = Math.max(400, safeCalTarget - proteinCalBudget);
  const carbsTarget = Math.max(80, Math.round((remainingMacroCal * 0.55) / 4));
  const fatTarget = Math.max(35, Math.round((remainingMacroCal * 0.45) / 9));

  const calPercent = Math.min(100, Math.max(0, Math.round((totalCalories / safeCalTarget) * 100)));
  const proPercent = Math.min(100, Math.max(0, Math.round((totalProtein / safeProTarget) * 100)));
  const carbPercent = Math.min(100, Math.max(0, Math.round((totalCarbs / carbsTarget) * 100)));
  const fatPercent = Math.min(100, Math.max(0, Math.round((totalFat / fatTarget) * 100)));

  const calDiff = safeCalTarget - totalCalories;
  const isOverBudget = calDiff < 0;

  // Macro caloric shares for continuous proportional energy bar
  const pKcal = totalProtein * 4;
  const cKcal = totalCarbs * 4;
  const fKcal = totalFat * 9;
  const macroKcalSum = pKcal + cKcal + fKcal;
  const scaleDenom = Math.max(macroKcalSum, safeCalTarget, 1);

  const pSegPct = Math.min(100, Math.round((pKcal / scaleDenom) * 100));
  const cSegPct = Math.min(100 - pSegPct, Math.round((cKcal / scaleDenom) * 100));
  const fSegPct = Math.min(100 - pSegPct - cSegPct, Math.round((fKcal / scaleDenom) * 100));

  const pShareOfLogged = macroKcalSum > 0 ? Math.round((pKcal / macroKcalSum) * 100) : 0;
  const cShareOfLogged = macroKcalSum > 0 ? Math.round((cKcal / macroKcalSum) * 100) : 0;
  const fShareOfLogged = macroKcalSum > 0 ? Math.max(0, 100 - pShareOfLogged - cShareOfLogged) : 0;

  const dialSize = 122;
  const center = dialSize / 2;
  const outerR = 52;
  const innerR = 40;

  return (
    <View style={styles.card}>
      {/* Subtle Obsidian ambient radial glow */}
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFillObject} pointerEvents="none">
        <Defs>
          <RadialGradient id="nutriHeroGlow" cx="15%" cy="15%" r="72%">
            <Stop offset="0%" stopColor="#10b981" stopOpacity="0.14" />
            <Stop offset="65%" stopColor="#38bdf8" stopOpacity="0.04" />
            <Stop offset="100%" stopColor="#091410" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" rx="24" fill="url(#nutriHeroGlow)" />
      </Svg>

      {/* Top 1px specular rim */}
      <View style={styles.specularRim} pointerEvents="none" />

      {/* Header Row */}
      <View style={styles.topRow}>
        <View style={styles.titleLockup}>
          <View style={styles.liveDot} />
          <Text style={styles.kickerTitle}>METABOLIC TELEMETRY</Text>
        </View>

        <PressableScale scaleTo={0.96} haptic="light" style={styles.adjustBtn} onPress={onEditTargets}>
          <Sliders size={11.5} color="#34d399" />
          <Text style={styles.adjustBtnText}>Adjust Goals</Text>
        </PressableScale>
      </View>

      {/* Split Watch Dial + Energy Ledger */}
      <View style={styles.splitRow}>
        {/* Left: Compact Animated 2-Ring Dial */}
        <View style={{ width: dialSize, height: dialSize, alignItems: "center", justifyContent: "center" }}>
          <Svg width={dialSize} height={dialSize}>
            <Circle
              cx={center}
              cy={center}
              r={outerR}
              stroke="rgba(16, 185, 129, 0.14)"
              strokeWidth={8}
              fill="none"
            />
            <AnimatedProgressCircle
              cx={center}
              cy={center}
              r={outerR}
              stroke={isOverBudget ? "#f59e0b" : "#10b981"}
              strokeWidth={8}
              percentage={calPercent}
              duration={760}
              replayKey={replayKey}
            />
            <Circle
              cx={center}
              cy={center}
              r={innerR}
              stroke="rgba(56, 189, 248, 0.14)"
              strokeWidth={6.5}
              fill="none"
            />
            <AnimatedProgressCircle
              cx={center}
              cy={center}
              r={innerR}
              stroke="#38bdf8"
              strokeWidth={6.5}
              percentage={proPercent}
              delay={120}
              duration={780}
              replayKey={replayKey}
            />
          </Svg>

          <View style={styles.dialCenter}>
            <Text style={styles.dialKcalNum} numberOfLines={1}>
              {totalCalories}
            </Text>
            <Text style={styles.dialKcalUnit}>KCAL</Text>
          </View>
        </View>

        {/* Right: Ledger + Continuous Macro Caloric Share Bar */}
        <View style={styles.rightTelemetryCol}>
          <View style={styles.ledgerRow}>
            <View style={styles.ledgerStat}>
              <Text style={styles.ledgerLabel}>CONSUMED</Text>
              <Text style={[styles.ledgerVal, { color: "#34d399" }]}>{calPercent}%</Text>
            </View>
            <View style={styles.ledgerDivider} />
            <View style={styles.ledgerStat}>
              <Text style={styles.ledgerLabel}>{isOverBudget ? "OVER" : "LEFT"}</Text>
              <Text style={[styles.ledgerVal, isOverBudget && { color: "#fbbf24" }]}>
                {Math.abs(calDiff)}
              </Text>
            </View>
            <View style={styles.ledgerDivider} />
            <View style={styles.ledgerStat}>
              <Text style={styles.ledgerLabel}>GOAL</Text>
              <Text style={styles.ledgerVal}>{safeCalTarget}</Text>
            </View>
          </View>

          <View style={styles.ratioSection}>
            <View style={styles.ratioHeader}>
              <Text style={styles.ratioTitle}>Caloric Mix</Text>
              <Text style={styles.ratioSummary}>
                {macroKcalSum > 0
                  ? `P ${pShareOfLogged}% · C ${cShareOfLogged}% · F ${fShareOfLogged}%`
                  : "Awaiting fuel log"}
              </Text>
            </View>

            <View style={styles.ratioTrack}>
              {pSegPct > 0 && (
                <View style={[styles.ratioSegment, { width: `${pSegPct}%`, backgroundColor: "#38bdf8" }]} />
              )}
              {cSegPct > 0 && (
                <View style={[styles.ratioSegment, { width: `${cSegPct}%`, backgroundColor: "#a78bfa" }]} />
              )}
              {fSegPct > 0 && (
                <View style={[styles.ratioSegment, { width: `${fSegPct}%`, backgroundColor: "#f59e0b" }]} />
              )}
            </View>
          </View>
        </View>
      </View>

      {/* Bottom 3-Macro Precision Pods */}
      <View style={styles.macroRow}>
        <MacroPod
          label="PROTEIN"
          grams={totalProtein}
          target={safeProTarget}
          percent={proPercent}
          accent="#38bdf8"
        />
        <MacroPod
          label="CARBS"
          grams={totalCarbs}
          target={carbsTarget}
          percent={carbPercent}
          accent="#a78bfa"
        />
        <MacroPod
          label="FATS"
          grams={totalFat}
          target={fatTarget}
          percent={fatPercent}
          accent="#f59e0b"
        />
      </View>

      {/* Consolidated Daily Micronutrient Strip */}
      {vitaminTokens.length > 0 && (
        <View style={styles.microWrap}>
          <Text style={styles.microKicker}>MICRONUTRIENTS DETECTED TODAY</Text>
          <View style={styles.microChipRow}>
            {vitaminTokens.slice(0, 8).map((token) => (
              <View key={token} style={styles.microChip}>
                <Text style={styles.microChipText}>{token}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

function MacroPod({
  label,
  grams,
  target,
  percent,
  accent,
}: {
  label: string;
  grams: number;
  target: number;
  percent: number;
  accent: string;
}) {
  return (
    <View style={styles.macroPod}>
      <View style={styles.macroPodTop}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <View style={[styles.macroDot, { backgroundColor: accent }]} />
          <Text style={styles.macroLabel}>{label}</Text>
        </View>
        <Text style={[styles.macroPct, { color: accent }]}>{percent}%</Text>
      </View>

      <View style={styles.macroValRow}>
        <Text style={styles.macroGrams}>{grams}g</Text>
        <Text style={styles.macroTarget}>/ {target}g</Text>
      </View>

      <View style={styles.macroTrack}>
        <View style={[styles.macroFill, { width: `${percent}%`, backgroundColor: accent }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    backgroundColor: "rgba(9, 20, 16, 0.92)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
    padding: 16,
    gap: 14,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.42,
    shadowRadius: 18,
    elevation: 8,
  },
  specularRim: {
    position: "absolute",
    top: 0,
    left: 24,
    right: 24,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  titleLockup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#10b981",
  },
  kickerTitle: {
    fontSize: 10,
    fontWeight: "800",
    color: "#94a3b8",
    letterSpacing: 1.4,
  },
  adjustBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(16, 185, 129, 0.10)",
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.28)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  adjustBtnText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#34d399",
  },
  splitRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  dialCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  dialKcalNum: {
    fontSize: 23,
    fontWeight: "900",
    color: "#f8fafc",
    letterSpacing: -0.7,
    lineHeight: 26,
  },
  dialKcalUnit: {
    fontSize: 8.5,
    fontWeight: "800",
    color: "#34d399",
    letterSpacing: 1.2,
    marginTop: 1,
  },
  rightTelemetryCol: {
    flex: 1,
    gap: 12,
  },
  ledgerRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(6, 15, 12, 0.72)",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  ledgerStat: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  ledgerDivider: {
    width: 1,
    height: 22,
    backgroundColor: "rgba(255, 255, 255, 0.07)",
  },
  ledgerLabel: {
    fontSize: 8.5,
    fontWeight: "800",
    color: "#64748b",
    letterSpacing: 0.6,
  },
  ledgerVal: {
    fontSize: 13.5,
    fontWeight: "900",
    color: "#f8fafc",
  },
  ratioSection: {
    gap: 6,
  },
  ratioHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  ratioTitle: {
    fontSize: 10,
    fontWeight: "700",
    color: "#94a3b8",
  },
  ratioSummary: {
    fontSize: 10,
    fontWeight: "700",
    color: "#cbd5e1",
  },
  ratioTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255, 255, 255, 0.07)",
    flexDirection: "row",
    overflow: "hidden",
    gap: 1.5,
  },
  ratioSegment: {
    height: "100%",
  },
  macroRow: {
    flexDirection: "row",
    gap: 8,
  },
  macroPod: {
    flex: 1,
    backgroundColor: "rgba(6, 15, 12, 0.76)",
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 6,
  },
  macroPodTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  macroDot: {
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
  },
  macroLabel: {
    fontSize: 9,
    fontWeight: "800",
    color: "#94a3b8",
    letterSpacing: 0.5,
  },
  macroPct: {
    fontSize: 9.5,
    fontWeight: "800",
  },
  macroValRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 3,
  },
  macroGrams: {
    fontSize: 16,
    fontWeight: "900",
    color: "#f8fafc",
    letterSpacing: -0.3,
  },
  macroTarget: {
    fontSize: 10,
    fontWeight: "600",
    color: "#64748b",
  },
  macroTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.07)",
    overflow: "hidden",
  },
  macroFill: {
    height: "100%",
    borderRadius: 2,
  },
  microWrap: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.07)",
    paddingTop: 10,
    gap: 7,
  },
  microKicker: {
    fontSize: 9,
    fontWeight: "800",
    color: "#64748b",
    letterSpacing: 1,
  },
  microChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  microChip: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 8,
    backgroundColor: "rgba(16, 185, 129, 0.09)",
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.22)",
  },
  microChipText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#a7f3d0",
  },
});
