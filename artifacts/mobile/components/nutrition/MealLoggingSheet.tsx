import React from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  Image,
  ActivityIndicator,
  Platform,
} from "react-native";
import {
  Camera,
  Image as ImageIcon,
  Sparkles,
  Plus,
  X,
  Check,
  Sliders,
  AlertCircle,
  RotateCw,
  Clock,
} from "lucide-react-native";
import { SkeletonCard } from "@/components/motion/SkeletonCard";
import { PressableScale } from "@/components/motion/PressableScale";
import { MealRecord } from "@/services/db";

export type LoggingSheetMode = "photo" | "ai_text" | "manual";
export type MealSlotType = "breakfast" | "lunch" | "dinner" | "snack";

export interface NutritionPrediction {
  name: string;
  mealType: string;
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  vitamins: string;
  items?: Array<{
    name: string;
    quantity?: string;
    portion?: string;
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
  }>;
  notes?: string;
  confidence?: number;
}

interface MealLoggingSheetProps {
  visible: boolean;
  mode: LoggingSheetMode;
  onChangeMode: (mode: LoggingSheetMode) => void;
  onClose: () => void;

  // Shared slot & quick re-log
  mealType: MealSlotType;
  onChangeMealType: (slot: MealSlotType) => void;
  recentMeals: MealRecord[];
  onQuickRelog: (meal: MealRecord) => void;

  // Photo scan
  isScanning: boolean;
  selectedImageUri: string | null;
  scanResult: NutritionPrediction | null;
  scanError: string | null;
  onTakePhoto: () => void;
  onPickGallery: () => void;
  onRetryScan: (uri: string) => void;
  onCommitScan: () => void;
  onCustomizeScan: () => void;

  // AI text estimator
  aiFoodQuery: string;
  onChangeAiFoodQuery: (val: string) => void;
  isEstimatingAi: boolean;
  aiEstimateResult: NutritionPrediction | null;
  aiEstimateError: string | null;
  onEstimateText: (override?: string) => void;
  onCommitAiEstimate: () => void;
  onCustomizeAiEstimate: () => void;

  // Manual entry
  foodName: string;
  onChangeFoodName: (val: string) => void;
  calories: string;
  onChangeCalories: (val: string) => void;
  protein: string;
  onChangeProtein: (val: string) => void;
  carbs: string;
  onChangeCarbs: (val: string) => void;
  fat: string;
  onChangeFat: (val: string) => void;
  vitamins: string;
  onChangeVitamins: (val: string) => void;
  isAutoFillingManual: boolean;
  onAutoFillManual: () => void;
  isSaving: boolean;
  onSaveManual: () => void;
}

const PRESET_CHIPS = [
  "2 Boiled Eggs & Toast",
  "Grilled Chicken & Rice",
  "Salmon with Quinoa",
  "Oatmeal & Berries",
  "Protein Shake",
  "Paneer Salad",
];

const MEAL_SLOTS: MealSlotType[] = ["breakfast", "lunch", "dinner", "snack"];

export function MealLoggingSheet({
  visible,
  mode,
  onChangeMode,
  onClose,
  mealType,
  onChangeMealType,
  recentMeals,
  onQuickRelog,
  isScanning,
  selectedImageUri,
  scanResult,
  scanError,
  onTakePhoto,
  onPickGallery,
  onRetryScan,
  onCommitScan,
  onCustomizeScan,
  aiFoodQuery,
  onChangeAiFoodQuery,
  isEstimatingAi,
  aiEstimateResult,
  aiEstimateError,
  onEstimateText,
  onCommitAiEstimate,
  onCustomizeAiEstimate,
  foodName,
  onChangeFoodName,
  calories,
  onChangeCalories,
  protein,
  onChangeProtein,
  carbs,
  onChangeCarbs,
  fat,
  onChangeFat,
  vitamins,
  onChangeVitamins,
  isAutoFillingManual,
  onAutoFillManual,
  isSaving,
  onSaveManual,
}: MealLoggingSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.handleBar} />

          {/* Header */}
          <View style={styles.sheetHeader}>
            <View>
              <Text style={styles.sheetKicker}>LUMEN NUTRITION INPUT</Text>
              <Text style={styles.sheetTitle}>Log Meal Fuel</Text>
            </View>
            <PressableScale scaleTo={0.92} haptic="light" style={styles.closeBtn} onPress={onClose}>
              <X size={18} color="#94a3b8" />
            </PressableScale>
          </View>

          {/* Segmented Input Mode Tabs */}
          <View style={styles.modeTabBar}>
            <PressableScale
              scaleTo={0.97}
              haptic="selection"
              style={[styles.modeTab, mode === "photo" && styles.modeTabPhotoActive]}
              onPress={() => onChangeMode("photo")}
            >
              <Camera size={13.5} color={mode === "photo" ? "#050b08" : "#94a3b8"} />
              <Text style={[styles.modeTabText, mode === "photo" && styles.modeTabTextDark]}>
                Photo Scan
              </Text>
            </PressableScale>

            <PressableScale
              scaleTo={0.97}
              haptic="selection"
              style={[styles.modeTab, mode === "ai_text" && styles.modeTabAiActive]}
              onPress={() => onChangeMode("ai_text")}
            >
              <Sparkles size={13.5} color={mode === "ai_text" ? "#050b08" : "#94a3b8"} />
              <Text style={[styles.modeTabText, mode === "ai_text" && styles.modeTabTextDark]}>
                AI Type
              </Text>
            </PressableScale>

            <PressableScale
              scaleTo={0.97}
              haptic="selection"
              style={[styles.modeTab, mode === "manual" && styles.modeTabManualActive]}
              onPress={() => onChangeMode("manual")}
            >
              <Plus size={13.5} color={mode === "manual" ? "#f8fafc" : "#94a3b8"} />
              <Text style={[styles.modeTabText, mode === "manual" && styles.modeTabTextLight]}>
                Manual
              </Text>
            </PressableScale>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.sheetBody}
          >
            {/* Slot Selector Row */}
            <View style={styles.slotStrip}>
              {MEAL_SLOTS.map((slot) => {
                const selected = mealType === slot;
                return (
                  <PressableScale
                    key={slot}
                    scaleTo={0.96}
                    haptic="selection"
                    style={[styles.slotChip, selected && styles.slotChipActive]}
                    onPress={() => onChangeMealType(slot)}
                  >
                    <Text style={[styles.slotChipText, selected && styles.slotChipTextActive]}>
                      {slot}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>

            {/* Quick Re-Log Row */}
            {recentMeals.length > 0 && (
              <View style={styles.recentSection}>
                <View style={styles.recentHeaderRow}>
                  <Clock size={11.5} color="#34d399" />
                  <Text style={styles.recentKicker}>QUICK RE-LOG RECENT</Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.recentScroll}
                >
                  {recentMeals.map((m) => (
                    <PressableScale
                      key={m.id}
                      scaleTo={0.96}
                      haptic="light"
                      style={styles.recentChip}
                      onPress={() => onQuickRelog(m)}
                    >
                      <Text numberOfLines={1} style={styles.recentChipName}>
                        {m.name}
                      </Text>
                      <Text style={styles.recentChipKcal}>{m.calories} kcal</Text>
                    </PressableScale>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* =============================================================== */}
            {/* MODE 1: AI CAMERA / GALLERY PHOTO SCAN                          */}
            {/* =============================================================== */}
            {mode === "photo" && (
              <View style={styles.modeContent}>
                <Text style={styles.helperDesc}>
                  Capture your plate or upload a meal photo. Gemini Vision identifies ingredients, portions, macros, and key micronutrients.
                </Text>

                <View style={styles.actionSplitRow}>
                  <PressableScale
                    scaleTo={0.97}
                    haptic="medium"
                    style={styles.primaryEmeraldBtn}
                    onPress={onTakePhoto}
                    disabled={isScanning}
                  >
                    <Camera size={16} color="#050b08" strokeWidth={2.4} />
                    <Text style={styles.primaryEmeraldBtnText}>Camera Capture</Text>
                  </PressableScale>

                  <PressableScale
                    scaleTo={0.97}
                    haptic="light"
                    style={styles.secondaryGlassBtn}
                    onPress={onPickGallery}
                    disabled={isScanning}
                  >
                    <ImageIcon size={16} color="#34d399" />
                    <Text style={styles.secondaryGlassBtnText}>Gallery</Text>
                  </PressableScale>
                </View>

                {selectedImageUri && (
                  <View style={styles.previewWrap}>
                    <Image source={{ uri: selectedImageUri }} style={styles.previewImg} resizeMode="cover" />
                    {isScanning && (
                      <View style={styles.scanningOverlay}>
                        <ActivityIndicator size="large" color="#10b981" />
                        <Text style={styles.scanningTitle}>Analyzing composition & density...</Text>
                        <Text style={styles.scanningSub}>Estimating calories, macros & vitamins</Text>
                      </View>
                    )}
                  </View>
                )}

                {isScanning && <SkeletonCard height={86} lines={2} />}

                {selectedImageUri && !isScanning && !scanResult && (
                  <View style={styles.retryCard}>
                    {scanError ? (
                      <View style={styles.errorBox}>
                        <AlertCircle size={16} color="#f87171" />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.errorTitle}>Scan Notice</Text>
                          <Text style={styles.errorDesc}>{scanError}</Text>
                        </View>
                      </View>
                    ) : null}

                    <PressableScale
                      scaleTo={0.97}
                      haptic="medium"
                      style={styles.primaryEmeraldBtn}
                      onPress={() => onRetryScan(selectedImageUri)}
                    >
                      <RotateCw size={15} color="#050b08" strokeWidth={2.4} />
                      <Text style={styles.primaryEmeraldBtnText}>
                        {scanError ? "Retry Vision Analysis" : "Analyze with Gemini Vision"}
                      </Text>
                    </PressableScale>
                  </View>
                )}

                {scanResult && !isScanning && (
                  <PredictionResultCard
                    result={scanResult}
                    accent="#10b981"
                    onCommit={onCommitScan}
                    onCustomize={onCustomizeScan}
                  />
                )}
              </View>
            )}

            {/* =============================================================== */}
            {/* MODE 2: AI NATURAL-LANGUAGE MACRO ESTIMATOR                     */}
            {/* =============================================================== */}
            {mode === "ai_text" && (
              <View style={styles.modeContent}>
                <Text style={styles.helperDesc}>
                  Describe any meal, brand, or portion naturally to calculate calories, macronutrients, and micronutrients.
                </Text>

                <View style={styles.searchRow}>
                  <TextInput
                    style={styles.searchInput}
                    placeholder="e.g. 2 boiled eggs and sourdough toast"
                    placeholderTextColor="#64748b"
                    value={aiFoodQuery}
                    onChangeText={onChangeAiFoodQuery}
                    onSubmitEditing={() => onEstimateText()}
                    returnKeyType="search"
                  />
                  <PressableScale
                    scaleTo={0.96}
                    haptic="medium"
                    style={[styles.estimateSubmitBtn, isEstimatingAi && { opacity: 0.7 }]}
                    onPress={() => onEstimateText()}
                    disabled={isEstimatingAi}
                  >
                    {isEstimatingAi ? (
                      <ActivityIndicator size="small" color="#050b08" />
                    ) : (
                      <>
                        <Sparkles size={14} color="#050b08" strokeWidth={2.5} />
                        <Text style={styles.estimateSubmitText}>Estimate</Text>
                      </>
                    )}
                  </PressableScale>
                </View>

                <View style={styles.chipsWrap}>
                  {PRESET_CHIPS.map((chip) => (
                    <PressableScale
                      key={chip}
                      scaleTo={0.96}
                      haptic="light"
                      style={styles.presetChip}
                      onPress={() => {
                        onChangeAiFoodQuery(chip);
                        onEstimateText(chip);
                      }}
                    >
                      <Text style={styles.presetChipText}>{chip}</Text>
                    </PressableScale>
                  ))}
                </View>

                {isEstimatingAi && <SkeletonCard height={90} lines={3} />}

                {aiEstimateError && (
                  <View style={styles.errorBox}>
                    <AlertCircle size={16} color="#f87171" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.errorTitle}>Estimation Notice</Text>
                      <Text style={styles.errorDesc}>{aiEstimateError}</Text>
                    </View>
                  </View>
                )}

                {aiEstimateResult && !isEstimatingAi && (
                  <PredictionResultCard
                    result={aiEstimateResult}
                    accent="#38bdf8"
                    onCommit={onCommitAiEstimate}
                    onCustomize={onCustomizeAiEstimate}
                  />
                )}
              </View>
            )}

            {/* =============================================================== */}
            {/* MODE 3: MANUAL ENTRY + AI AUTO-FILL                             */}
            {/* =============================================================== */}
            {mode === "manual" && (
              <View style={styles.modeContent}>
                <View style={styles.inputFieldWrap}>
                  <View style={styles.labelActionRow}>
                    <Text style={styles.inputLabel}>DISH OR FOOD NAME *</Text>
                    <PressableScale
                      scaleTo={0.96}
                      haptic="light"
                      style={styles.autoFillPill}
                      onPress={onAutoFillManual}
                      disabled={isAutoFillingManual}
                    >
                      {isAutoFillingManual ? (
                        <ActivityIndicator size="small" color="#38bdf8" />
                      ) : (
                        <>
                          <Sparkles size={11} color="#38bdf8" />
                          <Text style={styles.autoFillText}>AI Auto-Fill</Text>
                        </>
                      )}
                    </PressableScale>
                  </View>
                  <TextInput
                    style={styles.darkInput}
                    value={foodName}
                    onChangeText={onChangeFoodName}
                    placeholder="e.g. Grilled Salmon & Quinoa"
                    placeholderTextColor="#64748b"
                  />
                </View>

                <View style={styles.gridRow}>
                  <View style={styles.gridCell}>
                    <Text style={styles.inputLabel}>CALORIES (KCAL) *</Text>
                    <TextInput
                      style={styles.darkInput}
                      keyboardType="numeric"
                      value={calories}
                      onChangeText={onChangeCalories}
                      placeholder="0"
                      placeholderTextColor="#64748b"
                    />
                  </View>
                  <View style={styles.gridCell}>
                    <Text style={[styles.inputLabel, { color: "#7dd3fc" }]}>PROTEIN (G)</Text>
                    <TextInput
                      style={styles.darkInput}
                      keyboardType="numeric"
                      value={protein}
                      onChangeText={onChangeProtein}
                      placeholder="0"
                      placeholderTextColor="#64748b"
                    />
                  </View>
                </View>

                <View style={styles.gridRow}>
                  <View style={styles.gridCell}>
                    <Text style={[styles.inputLabel, { color: "#c4b5fd" }]}>CARBS (G)</Text>
                    <TextInput
                      style={styles.darkInput}
                      keyboardType="numeric"
                      value={carbs}
                      onChangeText={onChangeCarbs}
                      placeholder="0"
                      placeholderTextColor="#64748b"
                    />
                  </View>
                  <View style={styles.gridCell}>
                    <Text style={[styles.inputLabel, { color: "#fcd34d" }]}>FATS (G)</Text>
                    <TextInput
                      style={styles.darkInput}
                      keyboardType="numeric"
                      value={fat}
                      onChangeText={onChangeFat}
                      placeholder="0"
                      placeholderTextColor="#64748b"
                    />
                  </View>
                </View>

                <View style={styles.inputFieldWrap}>
                  <Text style={styles.inputLabel}>MICRONUTRIENTS (OPTIONAL)</Text>
                  <TextInput
                    style={styles.darkInput}
                    value={vitamins}
                    onChangeText={onChangeVitamins}
                    placeholder="e.g. Vitamin C, Iron, Fiber"
                    placeholderTextColor="#64748b"
                  />
                </View>

                <PressableScale
                  scaleTo={0.97}
                  haptic="medium"
                  style={[styles.saveManualBtn, isSaving && { opacity: 0.7 }]}
                  onPress={onSaveManual}
                  disabled={isSaving}
                >
                  {isSaving ? (
                    <ActivityIndicator size="small" color="#050b08" />
                  ) : (
                    <>
                      <Check size={16} color="#050b08" strokeWidth={2.6} />
                      <Text style={styles.saveManualBtnText}>Save Entry to Log</Text>
                    </>
                  )}
                </PressableScale>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function PredictionResultCard({
  result,
  accent,
  onCommit,
  onCustomize,
}: {
  result: NutritionPrediction;
  accent: string;
  onCommit: () => void;
  onCustomize: () => void;
}) {
  return (
    <View style={[styles.resultCard, { borderColor: `${accent}44` }]}>
      <View style={styles.resultTopRow}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.resultDishName}>{result.name}</Text>
          <View style={styles.badgeRow}>
            {result.confidence ? (
              <View style={[styles.metaBadge, { backgroundColor: `${accent}20` }]}>
                <Sparkles size={10.5} color={accent} />
                <Text style={[styles.metaBadgeText, { color: accent }]}>
                  {Math.round(result.confidence * 100)}% AI Match
                </Text>
              </View>
            ) : null}
            <View style={styles.slotBadge}>
              <Text style={styles.slotBadgeText}>{result.mealType.toUpperCase()}</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.macroGrid}>
        <MacroResultCell label="Calories" val={`${result.calories}`} accent="#34d399" />
        <MacroResultCell label="Protein" val={`${result.proteinGrams}g`} accent="#38bdf8" />
        <MacroResultCell label="Carbs" val={`${result.carbsGrams}g`} accent="#a78bfa" />
        <MacroResultCell label="Fat" val={`${result.fatGrams}g`} accent="#f59e0b" />
      </View>

      {result.vitamins ? (
        <View style={styles.microBox}>
          <Text style={styles.microLabel}>MICRONUTRIENTS</Text>
          <Text style={styles.microText}>{result.vitamins}</Text>
        </View>
      ) : null}

      {result.items && result.items.length > 0 && (
        <View style={styles.ingredientsBox}>
          <Text style={styles.microLabel}>DETECTED INGREDIENTS</Text>
          {result.items.map((item, idx) => (
            <View key={idx} style={styles.ingredientRow}>
              <Text numberOfLines={1} style={styles.ingredientName}>
                {item.name} ({item.portion || item.quantity || "1 serving"})
              </Text>
              <Text style={styles.ingredientCal}>{item.calories} kcal</Text>
            </View>
          ))}
        </View>
      )}

      {result.notes ? <Text style={styles.resultNotes}>{result.notes}</Text> : null}

      <View style={styles.resultActions}>
        <PressableScale scaleTo={0.97} haptic="medium" style={styles.commitBtn} onPress={onCommit}>
          <Check size={15} color="#050b08" strokeWidth={2.8} />
          <Text style={styles.commitBtnText}>1-Tap Log Meal</Text>
        </PressableScale>

        <PressableScale scaleTo={0.97} haptic="light" style={styles.customizeBtn} onPress={onCustomize}>
          <Sliders size={14} color="#e2e8f0" />
          <Text style={styles.customizeBtnText}>Edit</Text>
        </PressableScale>
      </View>
    </View>
  );
}

function MacroResultCell({ label, val, accent }: { label: string; val: string; accent: string }) {
  return (
    <View style={styles.macroCell}>
      <Text style={[styles.macroCellVal, { color: accent }]}>{val}</Text>
      <Text style={styles.macroCellLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(3, 9, 7, 0.82)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "90%",
    backgroundColor: "#08130f",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: Platform.OS === "ios" ? 30 : 20,
    gap: 12,
  },
  handleBar: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(148, 163, 184, 0.35)",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sheetKicker: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#34d399",
    letterSpacing: 1.5,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#f8fafc",
    letterSpacing: -0.4,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
    alignItems: "center",
    justifyContent: "center",
  },
  modeTabBar: {
    flexDirection: "row",
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
  },
  modeTabPhotoActive: {
    backgroundColor: "#10b981",
  },
  modeTabAiActive: {
    backgroundColor: "#38bdf8",
  },
  modeTabManualActive: {
    backgroundColor: "rgba(167, 139, 250, 0.25)",
    borderWidth: 1,
    borderColor: "rgba(167, 139, 250, 0.45)",
  },
  modeTabText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#94a3b8",
  },
  modeTabTextDark: {
    color: "#050b08",
  },
  modeTabTextLight: {
    color: "#f8fafc",
  },
  sheetBody: {
    gap: 14,
    paddingBottom: 12,
  },
  slotStrip: {
    flexDirection: "row",
    gap: 6,
  },
  slotChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  slotChipActive: {
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    borderColor: "rgba(52, 211, 153, 0.45)",
  },
  slotChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94a3b8",
    textTransform: "capitalize",
  },
  slotChipTextActive: {
    color: "#34d399",
    fontWeight: "800",
  },
  recentSection: {
    gap: 6,
  },
  recentHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  recentKicker: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#64748b",
    letterSpacing: 1,
  },
  recentScroll: {
    gap: 8,
  },
  recentChip: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.10)",
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 7,
    maxWidth: 165,
    gap: 2,
  },
  recentChipName: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#f8fafc",
  },
  recentChipKcal: {
    fontSize: 10,
    fontWeight: "700",
    color: "#34d399",
  },
  modeContent: {
    gap: 12,
  },
  helperDesc: {
    fontSize: 12,
    color: "#94a3b8",
    lineHeight: 17,
  },
  actionSplitRow: {
    flexDirection: "row",
    gap: 10,
  },
  primaryEmeraldBtn: {
    flex: 1.35,
    height: 46,
    borderRadius: 14,
    backgroundColor: "#10b981",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryEmeraldBtnText: {
    fontSize: 13,
    fontWeight: "900",
    color: "#050b08",
  },
  secondaryGlassBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.35)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  secondaryGlassBtnText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#34d399",
  },
  previewWrap: {
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
    position: "relative",
  },
  previewImg: {
    width: "100%",
    height: 190,
  },
  scanningOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(5, 11, 8, 0.84)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    gap: 6,
  },
  scanningTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#f8fafc",
    textAlign: "center",
  },
  scanningSub: {
    fontSize: 11,
    color: "#34d399",
    textAlign: "center",
  },
  retryCard: {
    gap: 10,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "rgba(239, 68, 68, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(248, 113, 113, 0.30)",
    borderRadius: 12,
    padding: 10,
  },
  errorTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#fca5a5",
  },
  errorDesc: {
    fontSize: 11,
    color: "#cbd5e1",
    lineHeight: 15,
    marginTop: 2,
  },
  searchRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  searchInput: {
    flex: 1,
    height: 44,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.32)",
    borderRadius: 13,
    paddingHorizontal: 13,
    fontSize: 13,
    color: "#f8fafc",
    ...Platform.select({
      web: { outlineStyle: "none" } as any,
    }),
  },
  estimateSubmitBtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 13,
    backgroundColor: "#38bdf8",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  estimateSubmitText: {
    fontSize: 12.5,
    fontWeight: "900",
    color: "#050b08",
  },
  chipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
  },
  presetChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#cbd5e1",
  },
  inputFieldWrap: {
    gap: 5,
  },
  labelActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  inputLabel: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#94a3b8",
    letterSpacing: 0.7,
  },
  autoFillPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(56, 189, 248, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.35)",
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 8,
  },
  autoFillText: {
    fontSize: 10.5,
    fontWeight: "800",
    color: "#7dd3fc",
  },
  darkInput: {
    height: 43,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.11)",
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 13,
    color: "#f8fafc",
    ...Platform.select({
      web: { outlineStyle: "none" } as any,
    }),
  },
  gridRow: {
    flexDirection: "row",
    gap: 10,
  },
  gridCell: {
    flex: 1,
    gap: 5,
  },
  saveManualBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: "#10b981",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    marginTop: 4,
  },
  saveManualBtnText: {
    fontSize: 13.5,
    fontWeight: "900",
    color: "#050b08",
  },
  resultCard: {
    backgroundColor: "rgba(12, 26, 21, 0.96)",
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
  resultTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  resultDishName: {
    fontSize: 15.5,
    fontWeight: "900",
    color: "#f8fafc",
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  metaBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  metaBadgeText: {
    fontSize: 10,
    fontWeight: "800",
  },
  slotBadge: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  slotBadgeText: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#cbd5e1",
  },
  macroGrid: {
    flexDirection: "row",
    gap: 7,
  },
  macroCell: {
    flex: 1,
    backgroundColor: "rgba(5, 11, 8, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.07)",
    borderRadius: 11,
    paddingVertical: 8,
    alignItems: "center",
  },
  macroCellVal: {
    fontSize: 14,
    fontWeight: "900",
  },
  macroCellLabel: {
    fontSize: 9.5,
    fontWeight: "700",
    color: "#94a3b8",
    marginTop: 2,
  },
  microBox: {
    backgroundColor: "rgba(16, 185, 129, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.22)",
    borderRadius: 11,
    padding: 9,
    gap: 3,
  },
  microLabel: {
    fontSize: 9,
    fontWeight: "800",
    color: "#34d399",
    letterSpacing: 0.7,
  },
  microText: {
    fontSize: 11.5,
    color: "#e2e8f0",
  },
  ingredientsBox: {
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderRadius: 11,
    padding: 9,
    gap: 4,
  },
  ingredientRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  ingredientName: {
    flex: 1,
    fontSize: 11,
    color: "#cbd5e1",
  },
  ingredientCal: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#94a3b8",
  },
  resultNotes: {
    fontSize: 11,
    color: "#94a3b8",
    lineHeight: 16,
  },
  resultActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
  },
  commitBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#10b981",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  commitBtnText: {
    fontSize: 12.5,
    fontWeight: "900",
    color: "#050b08",
  },
  customizeBtn: {
    paddingHorizontal: 15,
    height: 42,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  customizeBtnText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#f8fafc",
  },
});
