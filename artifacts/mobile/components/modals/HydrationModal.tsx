import React, { useState, memo } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  ScrollView,
  Platform,
} from "react-native";
import * as Haptics from "expo-haptics";
import {
  Droplet,
  X,
  Bell,
  Zap,
  Sliders,
  Clock,
  Trash2,
  Info,
  Coffee,
  ChevronRight,
  Sparkles,
} from "lucide-react-native";
import THEME from "@/constants/theme";
import { HydrationState } from "@/services/hydrationService";
import { showToast } from "@/services/appFeedback";

const triggerHaptic = (style?: string) => {
  if (Platform.OS === "web") return;
  try {
    if (style === "success") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {}
};

function renderBeverageIcon(bevId: string, color: string, size = 16) {
  if (bevId === "coffee" || bevId === "tea" || bevId === "matcha") {
    return <Coffee size={size} color={color} />;
  }
  if (bevId === "electrolyte" || bevId === "sports") {
    return <Zap size={size} color={color} />;
  }
  return <Droplet size={size} color={color} />;
}

export interface HydrationModalProps {
  visible: boolean;
  onClose: () => void;
  hydration: HydrationState;
  selectedBeverage: string;
  setSelectedBeverage: (bev: string) => void;
  logDrink: (amountMl: number, beverageType?: string) => Promise<any>;
  decrementWater: () => Promise<any>;
  removeEntry: (id: string) => Promise<any>;
  toggleReminders: (enabled: boolean) => Promise<any>;
  setIntervalHours: (hours: number) => Promise<any>;
  sendTestPrompt: () => Promise<any>;
  hydrationPresets: any[];
  hydrationBeverageTypes: Record<string, any>;
  hydrationSchedule: any[];
}

export const HydrationModal = memo(function HydrationModal({
  visible,
  onClose,
  hydration,
  selectedBeverage,
  setSelectedBeverage,
  logDrink,
  decrementWater,
  removeEntry,
  toggleReminders,
  setIntervalHours,
  sendTestPrompt,
  hydrationPresets,
  hydrationBeverageTypes,
  hydrationSchedule,
}: HydrationModalProps) {
  const [hydrationModalTab, setHydrationModalTab] = useState<"overview" | "roadmap" | "urine">("overview");

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />
        <View style={[styles.modalPanel, { maxHeight: "90%" }]}>
          <View style={styles.specularRim} pointerEvents="none" />
          <View style={styles.grabberBar} />

          {/* Modal Header */}
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={styles.hydrationHeaderIcon}>
                  <Droplet size={18} color="#38bdf8" />
                </View>
                <Text style={styles.modalTitle}>Cellular Hydration Hub</Text>
              </View>
              <Text style={styles.modalSub}>
                Dynamic Target: {hydration.targetMl.toLocaleString()} ml • {hydration.targetCups} cups
              </Text>
            </View>
            <Pressable
              style={styles.modalCloseBtn}
              onPress={() => {
                triggerHaptic();
                onClose();
              }}
              hitSlop={8}
            >
              <X size={17} color="#94a3b8" />
            </Pressable>
          </View>

          {/* Segmented Navigation Tabs */}
          <View style={styles.hydrationTabsRow}>
            <Pressable
              style={[
                styles.hydrationTabBtn,
                hydrationModalTab === "overview" && styles.hydrationTabBtnActive,
              ]}
              onPress={() => {
                triggerHaptic();
                setHydrationModalTab("overview");
              }}
            >
              <Text
                style={[
                  styles.hydrationTabBtnText,
                  hydrationModalTab === "overview" && styles.hydrationTabBtnTextActive,
                ]}
              >
                Overview & Log
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.hydrationTabBtn,
                hydrationModalTab === "roadmap" && styles.hydrationTabBtnActive,
              ]}
              onPress={() => {
                triggerHaptic();
                setHydrationModalTab("roadmap");
              }}
            >
              <Text
                style={[
                  styles.hydrationTabBtnText,
                  hydrationModalTab === "roadmap" && styles.hydrationTabBtnTextActive,
                ]}
              >
                Hourly Roadmap
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.hydrationTabBtn,
                hydrationModalTab === "urine" && styles.hydrationTabBtnActive,
              ]}
              onPress={() => {
                triggerHaptic();
                setHydrationModalTab("urine");
              }}
            >
              <Text
                style={[
                  styles.hydrationTabBtnText,
                  hydrationModalTab === "urine" && styles.hydrationTabBtnTextActive,
                ]}
              >
                Clinical Guide
              </Text>
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 30 }}>
            {/* TAB 1: OVERVIEW & QUICK LOG */}
            {hydrationModalTab === "overview" && (
              <View style={{ gap: 16 }}>
                {/* HERO RESERVOIR CARD */}
                <View style={styles.reservoirHeroCard}>
                  <View style={styles.reservoirRow}>
                    <View style={styles.reservoirLeftCol}>
                      <Text style={styles.reservoirPercent}>{hydration.percentUsed}%</Text>
                      <Text style={styles.reservoirSubtitle}>OF DAILY TARGET</Text>
                      <View
                        style={[
                          styles.reservoirBadgePill,
                          {
                            backgroundColor: `${hydration.statusBadgeColor}22`,
                            borderColor: `${hydration.statusBadgeColor}55`,
                          },
                        ]}
                      >
                        <Text style={[styles.reservoirBadgeText, { color: hydration.statusBadgeColor }]}>
                          {hydration.statusLabel}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.reservoirRightCol}>
                      <Text style={styles.reservoirBigMl}>
                        {hydration.todayMl.toLocaleString()}
                        <Text style={styles.reservoirMlUnit}> ml</Text>
                      </Text>
                      <Text style={styles.reservoirCupsCount}>
                        {hydration.todayCups.toFixed(1)} / {hydration.targetCups} cups logged
                      </Text>
                      <View style={styles.reservoirMetaBox}>
                        <Sparkles size={12} color="#06b6d4" />
                        <Text style={styles.reservoirMetaText}>
                          Base 2,000ml + {Math.max(0, hydration.targetMl - 2000)}ml active burn
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Fluid Gauge Bar */}
                  <View style={styles.reservoirGaugeTrack}>
                    <View
                      style={[
                        styles.reservoirGaugeFill,
                        {
                          width: `${Math.min(100, (hydration.todayMl / (hydration.targetMl || 2000)) * 100)}%`,
                        },
                      ]}
                    />
                  </View>
                </View>

                {/* Quick Reminder Strip */}
                <Pressable
                  style={styles.hydrationQuickStrip}
                  onPress={() => {
                    triggerHaptic();
                    setHydrationModalTab("roadmap");
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Bell size={14} color={hydration.remindersEnabled ? "#0891b2" : "#94a3b8"} />
                    <Text style={styles.hydrationQuickStripText}>
                      {hydration.remindersEnabled
                        ? `Hydration Nudges: ${hydration.nextPromptTimeStr || `Every ${hydration.reminderIntervalHours}h`}`
                        : "Hydration Nudges: Disabled"}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Text style={styles.hydrationQuickStripAction}>Adjust</Text>
                    <ChevronRight size={13} color="#38bdf8" />
                  </View>
                </Pressable>

                {/* ACTIVE BEVERAGE TYPE SELECTOR */}
                <View style={styles.hydrationSectionBox}>
                  <View style={styles.hydrationSectionHeader}>
                    <Droplet size={14} color="#38bdf8" />
                    <Text style={styles.hydrationSectionTitle}>Selected Beverage Type</Text>
                  </View>
                  <View style={styles.beverageChipsRow}>
                    {Object.values(hydrationBeverageTypes).map((bev: any) => {
                      const isSelected = selectedBeverage === bev.id;
                      const chipColor = bev.color || "#38bdf8";
                      return (
                        <Pressable
                          key={bev.id}
                          style={[
                            styles.beverageChip,
                            isSelected && {
                              borderColor: chipColor,
                              backgroundColor: `${chipColor}1a`,
                            },
                          ]}
                          onPress={() => {
                            triggerHaptic();
                            setSelectedBeverage(bev.id);
                          }}
                        >
                          <View style={[styles.bevIconWrap, { backgroundColor: `${chipColor}18` }]}>
                            {renderBeverageIcon(bev.id, chipColor, 15)}
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[
                                styles.beverageChipName,
                                isSelected && { color: chipColor, fontWeight: "800" },
                              ]}
                            >
                              {bev.name}
                            </Text>
                            <Text style={styles.beverageChipFactor}>
                              {bev.hydrationFactor}x factor
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* QUICK CONTAINER PRESETS (6 TILES) */}
                <View style={styles.hydrationSectionBox}>
                  <View style={styles.hydrationSectionHeader}>
                    <Zap size={14} color="#10b981" />
                    <Text style={styles.hydrationSectionTitle}>Quick Container Presets</Text>
                  </View>
                  <View style={styles.containerPresetsGrid}>
                    {hydrationPresets.map((preset: any) => {
                      const color = preset.color || "#38bdf8";
                      return (
                        <Pressable
                          key={preset.id}
                          style={styles.containerPresetCard}
                          onPress={() => {
                            logDrink(preset.amountMl, selectedBeverage);
                          }}
                        >
                          <View style={[styles.presetIconWrap, { backgroundColor: `${color}18` }]}>
                            <Droplet size={15} color={color} />
                          </View>
                          <Text style={styles.presetLabel} numberOfLines={1}>
                            {preset.label}
                          </Text>
                          <View
                            style={[
                              styles.presetBadge,
                              { backgroundColor: `${color}20`, borderColor: `${color}45` },
                            ]}
                          >
                            <Text style={[styles.presetBadgeText, { color }]}>
                              +{preset.amountMl} ml
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* INTERACTIVE 10-CUP MATRIX */}
                <View style={styles.hydrationSectionBox}>
                  <View style={styles.hydrationSectionHeader}>
                    <Droplet size={14} color="#38bdf8" />
                    <Text style={styles.hydrationSectionTitle}>Interactive Cups Matrix</Text>
                    <Text style={styles.cupMatrixCount}>
                      ({Math.round(hydration.todayCups)} / 10 cups)
                    </Text>
                  </View>
                  <View style={styles.cupsMatrixGrid}>
                    {Array.from({ length: 10 }).map((_, idx) => {
                      const isFilled = idx < Math.floor(hydration.todayCups);
                      return (
                        <Pressable
                          key={idx}
                          style={[
                            styles.cupMatrixItem,
                            isFilled && styles.cupMatrixItemFilled,
                          ]}
                          onPress={() => {
                            if (isFilled && idx === Math.floor(hydration.todayCups) - 1) {
                              decrementWater();
                            } else {
                              logDrink(250, selectedBeverage);
                            }
                          }}
                        >
                          <Droplet
                            size={20}
                            color={isFilled ? "#06b6d4" : "#334155"}
                            fill={isFilled ? "#06b6d4" : "transparent"}
                          />
                          <Text
                            style={[
                              styles.cupMatrixIndex,
                              isFilled && { color: "#06b6d4", fontWeight: "800" },
                            ]}
                          >
                            {idx + 1}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* CUSTOM INTAKE VOLUME LOGGER */}
                <View style={styles.hydrationSectionBox}>
                  <View style={styles.hydrationSectionHeader}>
                    <Sliders size={14} color="#f59e0b" />
                    <Text style={styles.hydrationSectionTitle}>Custom Volume Intake</Text>
                  </View>
                  <View style={styles.customIntakeRow}>
                    {[100, 200, 300, 500].map((vol) => (
                      <Pressable
                        key={vol}
                        style={styles.customVolChip}
                        onPress={() => logDrink(vol, selectedBeverage)}
                      >
                        <Text style={styles.customVolText}>+{vol} ml</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                {/* TODAY'S INTAKE HISTORY LOG */}
                <View style={styles.hydrationSectionBox}>
                  <View style={styles.hydrationSectionHeader}>
                    <Clock size={14} color="#a855f7" />
                    <Text style={styles.hydrationSectionTitle}>Today's Logged Intakes</Text>
                    <Text style={styles.cupMatrixCount}>
                      ({hydration.entries.length} entries)
                    </Text>
                  </View>

                  {hydration.entries.length === 0 ? (
                    <View style={styles.hydrationEmptyBox}>
                      <Text style={styles.hydrationEmptyText}>
                        No entries logged yet today. Tap any container or cup above to start!
                      </Text>
                    </View>
                  ) : (
                    <View style={{ gap: 8 }}>
                      {hydration.entries.slice().reverse().map((entry: any) => {
                        const bev = hydrationBeverageTypes[entry.beverageType || "water"] || {
                          name: "Water",
                          icon: "💧",
                          color: "#06b6d4",
                        };
                        const timeStr = entry.loggedAt
                          ? new Date(entry.loggedAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "Just now";

                        return (
                          <View key={entry.id} style={styles.hydrationEntryRow}>
                            <View style={styles.hydrationEntryLeft}>
                              <View style={[styles.bevIconWrap, { backgroundColor: `${bev.color || "#38bdf8"}18` }]}>
                                {renderBeverageIcon(entry.beverageType || "water", bev.color || "#38bdf8", 14)}
                              </View>
                              <View>
                                <Text style={styles.hydrationEntryName}>{bev.name}</Text>
                                <Text style={styles.hydrationEntryTime}>{timeStr}</Text>
                              </View>
                            </View>

                            <View style={styles.hydrationEntryRight}>
                              <Text style={styles.hydrationEntryAmount}>
                                +{entry.amountMl} ml
                              </Text>
                              <Pressable
                                style={styles.hydrationDeleteBtn}
                                onPress={() => removeEntry(entry.id)}
                              >
                                <Trash2 size={14} color="#ef4444" />
                              </Pressable>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* TAB 2: HOURLY ROADMAP */}
            {hydrationModalTab === "roadmap" && (
              <View style={{ gap: 12 }}>
                <View style={styles.roadmapIntroBox}>
                  <Info size={16} color="#38bdf8" />
                  <Text style={styles.roadmapIntroText}>
                    Circadian fluid intake sustains cognitive peak without midnight sleep interruptions.
                  </Text>
                </View>

                {/* HYDRATION SMART PROMPTS CONTROL CENTER */}
                <View style={styles.hydrationStationCard}>
                  <View style={styles.hydrationStationHeader}>
                    <View style={styles.hydrationStationIconBox}>
                      <Droplet size={18} color="#0891b2" />
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text style={styles.hydrationStationTitle}>Smart Daytime Reminders</Text>
                        <View
                          style={[
                            styles.hydrationStationBadge,
                            {
                              backgroundColor: hydration.remindersEnabled
                                ? "rgba(8, 145, 178, 0.15)"
                                : "rgba(100, 116, 139, 0.15)",
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.hydrationStationBadgeText,
                              {
                                color: hydration.remindersEnabled ? "#0891b2" : "#64748b",
                              },
                            ]}
                          >
                            {hydration.remindersEnabled ? "ACTIVE (AUTO)" : "OFF"}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.hydrationStationSub}>
                        Gentle periodic nudges calculated for optimal cellular absorption
                      </Text>
                    </View>

                    <Pressable
                      style={styles.hydrationStationToggle}
                      onPress={() => toggleReminders(!hydration.remindersEnabled)}
                    >
                      <View
                        style={[
                          styles.togglePill,
                          hydration.remindersEnabled && styles.togglePillActive,
                        ]}
                      >
                        <View
                          style={[
                            styles.toggleKnob,
                            hydration.remindersEnabled && styles.toggleKnobActive,
                          ]}
                        />
                      </View>
                    </Pressable>
                  </View>

                  {/* Frequency Selector */}
                  {hydration.remindersEnabled && (
                    <View style={styles.hydrationStationBody}>
                      <Text style={styles.hydrationStationLabel}>NUDGE INTERVAL FREQUENCY</Text>
                      <View style={styles.hydrationStationIntervalRow}>
                        {[
                          { label: "Every 1h", val: 1 },
                          { label: "Every 1.5h", val: 1.5 },
                          { label: "Every 2h", val: 2 },
                          { label: "Every 3h", val: 3 },
                        ].map((chip) => {
                          const isSelected = hydration.reminderIntervalHours === chip.val;
                          return (
                            <Pressable
                              key={chip.val}
                              style={[
                                styles.hydrationStationChip,
                                isSelected && styles.hydrationStationChipActive,
                              ]}
                              onPress={() => setIntervalHours(chip.val)}
                            >
                              <Text
                                style={[
                                  styles.hydrationStationChipText,
                                  isSelected && styles.hydrationStationChipTextActive,
                                ]}
                              >
                                {chip.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      <View style={styles.hydrationStationFooter}>
                        <Text style={styles.hydrationStationSyncNotice}>
                          Synced with Reminders &amp; System Notifications
                        </Text>
                        <Pressable
                          style={styles.hydrationStationTestBtn}
                          onPress={async () => {
                            await sendTestPrompt();
                            showToast("Test Prompt Sent", "Check your device notifications tray.", "info");
                          }}
                        >
                          <Bell size={12} color="#38bdf8" />
                          <Text style={styles.hydrationStationTestBtnText}>Test Nudge</Text>
                        </Pressable>
                      </View>
                    </View>
                  )}
                </View>

                {hydrationSchedule.map((slot: any, sIdx: number) => (
                  <View key={sIdx} style={styles.roadmapSlotCard}>
                    <View style={styles.roadmapSlotHeader}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Clock size={14} color="#06b6d4" />
                        <Text style={styles.roadmapTime}>{slot.timeWindow}</Text>
                      </View>
                      <View style={styles.roadmapMlBadge}>
                        <Text style={styles.roadmapMlText}>{slot.recommendedMl} ml</Text>
                      </View>
                    </View>
                    <Text style={styles.roadmapPeriodName}>{slot.periodName}</Text>
                    <Text style={styles.roadmapPurpose}>{slot.purpose}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* TAB 3: CLINICAL URINE GUIDE */}
            {hydrationModalTab === "urine" && (
              <View style={{ gap: 12 }}>
                <View style={styles.roadmapIntroBox}>
                  <Info size={16} color="#10b981" />
                  <Text style={styles.roadmapIntroText}>
                    Clinical hydration monitoring scale based on metabolic solute concentration.
                  </Text>
                </View>

                {[
                  {
                    level: "Level 1: Pale Straw / Lemon",
                    color: "#fef08a",
                    badge: "Optimal",
                    badgeColor: "#34d399",
                    description: "Ideal intracellular hydration equilibrium. Maintain normal sipping pace.",
                  },
                  {
                    level: "Level 2: Completely Clear",
                    color: "#e2e8f0",
                    badge: "High Hydration",
                    badgeColor: "#38bdf8",
                    description: "High fluid volume. Supplement with electrolytes to prevent sodium flushing.",
                  },
                  {
                    level: "Level 3: Light Golden Yellow",
                    color: "#fde047",
                    badge: "Good",
                    badgeColor: "#a3e635",
                    description: "Healthy range. Drink 1 glass (250 ml) within the next hour.",
                  },
                  {
                    level: "Level 4: Dark Amber / Honey",
                    color: "#eab308",
                    badge: "Dehydrated",
                    badgeColor: "#fbbf24",
                    description: "Cellular deficit. Drink 500 ml immediately and reduce caffeine intake.",
                  },
                  {
                    level: "Level 5: Tea Brown / Dark Copper",
                    color: "#b45309",
                    badge: "Critical Deficit",
                    badgeColor: "#f87171",
                    description: "Severe dehydration or high sweat loss. Rehydrate with electrolytes urgently.",
                  },
                ].map((guide, gIdx) => (
                  <View key={gIdx} style={styles.urineGuideCard}>
                    <View style={styles.urineGuideTop}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                        <View
                          style={[
                            styles.urineColorSwatch,
                            { backgroundColor: guide.color },
                          ]}
                        />
                        <Text style={styles.urineGuideTitle}>{guide.level}</Text>
                      </View>
                      <View
                        style={[
                          styles.urineStatusBadge,
                          { backgroundColor: `${guide.badgeColor}20`, borderColor: `${guide.badgeColor}40` },
                        ]}
                      >
                        <Text style={[styles.urineStatusText, { color: guide.badgeColor }]}>
                          {guide.badge}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.urineGuideDesc}>{guide.description}</Text>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(3, 9, 7, 0.84)",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  modalPanel: {
    width: "100%",
    maxWidth: 520,
    backgroundColor: THEME.colors.cardBgSolid,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: THEME.colors.cardBorder,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: Platform.OS === "ios" ? 38 : 26,
    overflow: "hidden",
  },
  specularRim: {
    position: "absolute",
    top: 0,
    left: 28,
    right: 28,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  grabberBar: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(148, 163, 184, 0.35)",
    marginBottom: 14,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: THEME.colors.cardTextPrimary,
  },
  modalSub: {
    fontSize: 11,
    color: THEME.colors.cardTextSecondary,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
  },
  hydrationHeaderIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: "rgba(56, 189, 248, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  hydrationTabsRow: {
    flexDirection: "row",
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 13,
    padding: 4,
    marginBottom: 14,
    gap: 4,
  },
  hydrationTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  hydrationTabBtnActive: {
    backgroundColor: "#10b981",
  },
  hydrationTabBtnText: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "700",
  },
  hydrationTabBtnTextActive: {
    color: "#050b08",
    fontWeight: "900",
  },
  reservoirHeroCard: {
    backgroundColor: "rgba(6, 15, 12, 0.78)",
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.colors.cardBorder,
  },
  reservoirRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  reservoirLeftCol: {
    flex: 1,
  },
  reservoirPercent: {
    fontSize: 34,
    fontWeight: "900",
    color: THEME.colors.cardTextPrimary,
  },
  reservoirSubtitle: {
    fontSize: 10,
    fontWeight: "800",
    color: THEME.colors.cardTextSecondary,
    letterSpacing: 0.5,
    marginTop: 2,
    marginBottom: 6,
  },
  reservoirBadgePill: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  reservoirBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  reservoirRightCol: {
    alignItems: "flex-end",
  },
  reservoirBigMl: {
    fontSize: 26,
    fontWeight: "900",
    color: THEME.colors.cardTextPrimary,
  },
  reservoirMlUnit: {
    fontSize: 14,
    color: THEME.colors.cardTextSecondary,
    fontWeight: "700",
  },
  reservoirCupsCount: {
    fontSize: 12,
    color: THEME.colors.cardTextSecondary,
    fontWeight: "600",
    marginTop: 2,
  },
  reservoirMetaBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
  },
  reservoirMetaText: {
    fontSize: 10,
    color: THEME.colors.cardTextSecondary,
  },
  reservoirGaugeTrack: {
    height: 7,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 4,
    overflow: "hidden",
  },
  reservoirGaugeFill: {
    height: 7,
    backgroundColor: "#38bdf8",
    borderRadius: 4,
  },
  hydrationQuickStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(56, 189, 248, 0.09)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.24)",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 2,
    marginBottom: 4,
  },
  hydrationQuickStripText: {
    color: "#7dd3fc",
    fontSize: 12,
    fontWeight: "700",
  },
  hydrationQuickStripAction: {
    color: "#38bdf8",
    fontSize: 11.5,
    fontWeight: "800",
  },
  hydrationSectionBox: {
    backgroundColor: "rgba(6, 15, 12, 0.72)",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.07)",
  },
  hydrationSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 12,
  },
  hydrationSectionTitle: {
    color: THEME.colors.cardTextPrimary,
    fontSize: 13,
    fontWeight: "800",
  },
  beverageChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  beverageChip: {
    flex: 1,
    minWidth: "47%",
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
  },
  bevIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  beverageChipName: {
    color: THEME.colors.cardTextPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  beverageChipFactor: {
    color: THEME.colors.cardTextSecondary,
    fontSize: 10,
    fontWeight: "600",
  },
  containerPresetsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  containerPresetCard: {
    width: "31%",
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderRadius: 14,
    padding: 10,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  presetIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  presetLabel: {
    color: THEME.colors.cardTextPrimary,
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  presetBadge: {
    marginTop: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
  },
  presetBadgeText: {
    fontSize: 10,
    fontWeight: "800",
  },
  cupMatrixCount: {
    color: THEME.colors.cardTextSecondary,
    fontSize: 11,
    fontWeight: "700",
    marginLeft: "auto",
  },
  cupsMatrixGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "space-between",
  },
  cupMatrixItem: {
    width: "18%",
    aspectRatio: 1,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  cupMatrixItemFilled: {
    backgroundColor: "rgba(56, 189, 248, 0.14)",
    borderColor: "rgba(56, 189, 248, 0.40)",
  },
  cupMatrixIndex: {
    color: THEME.colors.cardTextSecondary,
    fontSize: 10,
    fontWeight: "700",
    marginTop: 2,
  },
  customIntakeRow: {
    flexDirection: "row",
    gap: 8,
  },
  customVolChip: {
    flex: 1,
    backgroundColor: "rgba(245, 158, 11, 0.10)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.28)",
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  customVolText: {
    color: "#fbbf24",
    fontSize: 12,
    fontWeight: "800",
  },
  hydrationEmptyBox: {
    padding: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  hydrationEmptyText: {
    color: THEME.colors.cardTextSecondary,
    fontSize: 12,
    textAlign: "center",
    fontWeight: "600",
  },
  hydrationEntryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  hydrationEntryLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  hydrationEntryName: {
    color: THEME.colors.cardTextPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  hydrationEntryTime: {
    color: THEME.colors.cardTextSecondary,
    fontSize: 10,
    marginTop: 1,
    fontWeight: "600",
  },
  hydrationEntryRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  hydrationEntryAmount: {
    color: "#38bdf8",
    fontSize: 13,
    fontWeight: "800",
  },
  hydrationDeleteBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: "rgba(239, 68, 68, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  hydrationStationCard: {
    backgroundColor: "rgba(6, 15, 12, 0.78)",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.25)",
    padding: 16,
    marginBottom: 6,
  },
  hydrationStationHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  hydrationStationIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(56, 189, 248, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  hydrationStationTitle: {
    color: THEME.colors.cardTextPrimary,
    fontSize: 14,
    fontWeight: "800",
  },
  hydrationStationBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  hydrationStationBadgeText: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  hydrationStationSub: {
    color: THEME.colors.cardTextSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  hydrationStationToggle: {
    padding: 4,
  },
  togglePill: {
    width: 44,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    padding: 2,
    justifyContent: "center",
  },
  togglePillActive: {
    backgroundColor: "#10b981",
  },
  toggleKnob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#ffffff",
  },
  toggleKnobActive: {
    alignSelf: "flex-end",
  },
  hydrationStationBody: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.08)",
  },
  hydrationStationLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: THEME.colors.cardTextSecondary,
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  hydrationStationIntervalRow: {
    flexDirection: "row",
    gap: 8,
  },
  hydrationStationChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    alignItems: "center",
    justifyContent: "center",
  },
  hydrationStationChipActive: {
    backgroundColor: "#38bdf8",
    borderColor: "#38bdf8",
  },
  hydrationStationChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: THEME.colors.cardTextSecondary,
  },
  hydrationStationChipTextActive: {
    color: "#050b08",
    fontWeight: "900",
  },
  hydrationStationFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    gap: 8,
  },
  hydrationStationSyncNotice: {
    flex: 1,
    fontSize: 10,
    fontWeight: "600",
    color: THEME.colors.cardTextSecondary,
  },
  hydrationStationTestBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(56, 189, 248, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.30)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  hydrationStationTestBtnText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#7dd3fc",
  },
  roadmapIntroBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(56, 189, 248, 0.10)",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.25)",
    marginBottom: 4,
  },
  roadmapIntroText: {
    flex: 1,
    color: THEME.colors.cardTextSecondary,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "600",
  },
  roadmapSlotCard: {
    backgroundColor: "rgba(6, 15, 12, 0.72)",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  roadmapSlotHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  roadmapTime: {
    color: "#38bdf8",
    fontSize: 12,
    fontWeight: "800",
  },
  roadmapMlBadge: {
    backgroundColor: "rgba(56, 189, 248, 0.14)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.28)",
  },
  roadmapMlText: {
    color: "#7dd3fc",
    fontSize: 11,
    fontWeight: "800",
  },
  roadmapPeriodName: {
    color: THEME.colors.cardTextPrimary,
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 2,
  },
  roadmapPurpose: {
    color: THEME.colors.cardTextSecondary,
    fontSize: 11,
    lineHeight: 15,
  },
  urineGuideCard: {
    backgroundColor: "rgba(6, 15, 12, 0.72)",
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  urineGuideTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  urineColorSwatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: "rgba(148, 163, 184, 0.45)",
  },
  urineGuideTitle: {
    color: THEME.colors.cardTextPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  urineStatusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
  },
  urineStatusText: {
    fontSize: 10,
    fontWeight: "800",
  },
  urineGuideDesc: {
    color: THEME.colors.cardTextSecondary,
    fontSize: 11,
    lineHeight: 15,
  },
});
