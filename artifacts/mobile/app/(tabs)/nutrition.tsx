import { useEffect, useState, useRef, useMemo, useCallback } from "react";
import {
  Platform,
  TextInput,
  Modal,
} from "react-native";
import { View, Text, StyleSheet, ScrollView, Pressable } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { FadeGlideView } from "@/components/motion/FadeGlideView";
import { PressableScale } from "@/components/motion/PressableScale";
import {
  useListMeals,
  useCreateMeal,
  useDeleteMeal,
  useGetProfile,
  useUpdateProfile,
  getListMealsQueryKey,
  getGetTodayDashboardQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { registerBackHandler } from "@/services/backNavigation";
import {
  Plus,
  Camera,
  Sparkles,
  Check,
  X,
  Target,
  Menu,
} from "lucide-react-native";
import {
  queueOfflineLog,
  getMeals,
  saveMeal,
  deleteMeal,
  MealRecord,
  formatDateKey,
} from "@/services/db";
import {
  isMealLoggedOnDate,
  notifyNutritionChanges,
  subscribeNutritionChanges,
} from "@/services/nutritionSync";
import { storage } from "@/services/storage";
import { dailyRolloverService } from "@/services/dailyRolloverService";
import { addDaysToDateKey } from "@/services/googleCalendarService";
import { useSlideMenu } from "@/context/SlideMenuContext";
import THEME from "@/constants/theme";
import { AmbientAtmosphere } from "@/components/AmbientAtmosphere";
import {
  analyzeFoodImageWithGemini,
  compressImageDataUrl,
  estimateNutritionFromFoodDescription,
  getGeminiApiKey,
  isValidGeminiApiKey,
} from "@/services/geminiAi";
import { showAlert } from "@/services/appFeedback";
import { NutritionWeekStrip } from "@/components/nutrition/NutritionWeekStrip";
import { MetabolicHeroCard } from "@/components/nutrition/MetabolicHeroCard";
import { MetabolicContextStrip } from "@/components/nutrition/MetabolicContextStrip";
import {
  MealLoggingSheet,
  LoggingSheetMode,
  MealSlotType,
  NutritionPrediction,
} from "@/components/nutrition/MealLoggingSheet";
import { MealTimelineSection } from "@/components/nutrition/MealTimelineSection";

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const sanitizeMealsForStorageMirror = (list: MealRecord[]): MealRecord[] =>
  list.map((m) =>
    m.photoUrl?.startsWith("data:") ? { ...m, photoUrl: undefined } : m
  );

const triggerHaptic = (style: "light" | "medium" | "heavy" | "success" = "light") => {
  if (Platform.OS === "web") return;
  try {
    if (style === "success") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (style === "heavy") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } else if (style === "medium") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {}
};

function isMockMeal(m: any): boolean {
  return Boolean(
    m &&
      (m.name === "Avocado Sourdough Toast & Poached Egg" ||
        m.name === "Avocado Toast & Poached Egg" ||
        m.name === "Grilled Chicken & Brown Rice Bowl" ||
        m.name === "Wild Atlantic Salmon & Quinoa" ||
        m.name === "Whey Protein Super Smoothie" ||
        m.id === "meal-scan-mock")
  );
}

function formatHumanShortDate(dateKey: string): string {
  const parts = dateKey.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateKey;
  return `${MONTH_SHORT[(parts[1] || 1) - 1] || ""} ${parts[2]}`;
}

export default function NutritionScreen() {
  const qc = useQueryClient();
  const { openLeftMenu } = useSlideMenu();
  const { data: profile } = useGetProfile();
  const updateProfileMutation = useUpdateProfile();

  // Nutrient Targets
  const [calorieTarget, setCalorieTarget] = useState<number>(2000);
  const [proteinTarget, setProteinTarget] = useState<number>(130);
  const [showTargetModal, setShowTargetModal] = useState<boolean>(false);
  const [tempCalTarget, setTempCalTarget] = useState<string>("2000");
  const [tempProTarget, setTempProTarget] = useState<string>("130");

  // Date Navigation & Midnight Rollover
  const initialTodayKey = formatDateKey(new Date());
  const [activeTodayKey, setActiveTodayKey] = useState<string>(initialTodayKey);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(initialTodayKey);

  useEffect(() => {
    const unsub = dailyRolloverService.subscribe((newKey) => {
      setActiveTodayKey(newKey);
      setSelectedDateKey(newKey);
    });
    return unsub;
  }, []);

  // Stored Meals State
  const [localMeals, setLocalMeals] = useState<Array<MealRecord>>([]);
  const [isSaving, setIsSaving] = useState(false);

  // Unified Logging Sheet State
  const [showLoggingSheet, setShowLoggingSheet] = useState(false);
  const [loggingMode, setLoggingMode] = useState<LoggingSheetMode>("photo");
  const [mealType, setMealType] = useState<MealSlotType>("breakfast");

  // Non-blocking Confirmation Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Manual Form States
  const [foodName, setFoodName] = useState("");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [vitamins, setVitamins] = useState("");
  const [isAutoFillingManual, setIsAutoFillingManual] = useState(false);

  // AI Food Vision Scanner States
  const [isScanning, setIsScanning] = useState(false);
  const [selectedImageUri, setSelectedImageUri] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<NutritionPrediction | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  // AI Food Text Estimator States
  const [aiFoodQuery, setAiFoodQuery] = useState("");
  const [isEstimatingAi, setIsEstimatingAi] = useState(false);
  const [aiEstimateResult, setAiEstimateResult] = useState<NutritionPrediction | null>(null);
  const [aiEstimateError, setAiEstimateError] = useState<string | null>(null);

  const cameraInputRef = useRef<any>(null);
  const galleryInputRef = useRef<any>(null);
  const { data: meals } = useListMeals();
  const createMealMutation = useCreateMeal();
  const deleteMealMutation = useDeleteMeal();

  // Hardware back navigation for Obsidian sheets & target modal
  useEffect(() => {
    if (!showLoggingSheet && !showTargetModal) return;

    return registerBackHandler("nutrition-sheets", 90, () => {
      if (showTargetModal) {
        setShowTargetModal(false);
        return true;
      }
      if (showLoggingSheet) {
        setShowLoggingSheet(false);
        return true;
      }
      return false;
    });
  }, [showLoggingSheet, showTargetModal]);

  // Load custom targets from storage / profile
  useEffect(() => {
    async function initTargets() {
      try {
        const storedCal = await storage.getItem("lumen_calorie_target");
        const storedPro = await storage.getItem("lumen_protein_target");

        if (storedCal) {
          const val = parseInt(storedCal, 10);
          if (val > 0) setCalorieTarget(val);
        } else if (profile?.dailyCalorieTarget && profile.dailyCalorieTarget > 0) {
          setCalorieTarget(profile.dailyCalorieTarget);
        }

        if (storedPro) {
          const val = parseInt(storedPro, 10);
          if (val > 0) setProteinTarget(val);
        } else if (profile?.dailyProteinTarget && profile.dailyProteinTarget > 0) {
          setProteinTarget(profile.dailyProteinTarget);
        }
      } catch (err) {
        console.warn("Could not load nutrient targets:", err);
      }
    }
    initTargets();
  }, [profile]);

  const loadCachedMeals = useCallback(async () => {
    try {
      const dbMeals = await getMeals();
      if (dbMeals && dbMeals.length > 0) {
        const cleaned = dbMeals.filter((m) => !isMockMeal(m));
        setLocalMeals(cleaned);
        if (cleaned.length !== dbMeals.length) {
          await storage.setItem("lumen_local_meals", JSON.stringify(cleaned));
        }
        return;
      }

      const raw = await storage.getItem("lumen_local_meals");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter((m) => !isMockMeal(m));
          setLocalMeals(cleaned);
          if (cleaned.length !== parsed.length) {
            await storage.setItem("lumen_local_meals", JSON.stringify(cleaned));
          }
        }
      }
    } catch (err) {
      console.warn("Could not load cached meals:", err);
    }
  }, []);

  useEffect(() => {
    loadCachedMeals();
    const unsubSync = subscribeNutritionChanges(() => {
      loadCachedMeals();
    });
    return unsubSync;
  }, [loadCachedMeals]);

  const handleOpenTargetsModal = () => {
    triggerHaptic("light");
    setTempCalTarget(String(calorieTarget));
    setTempProTarget(String(proteinTarget));
    setShowTargetModal(true);
  };

  const handleSaveTargets = async () => {
    const newCal = Math.max(800, parseInt(tempCalTarget, 10) || 2000);
    const newPro = Math.max(40, parseInt(tempProTarget, 10) || 130);
    setCalorieTarget(newCal);
    setProteinTarget(newPro);
    setShowTargetModal(false);
    triggerHaptic("success");
    showToast(`Targets updated · ${newCal} kcal / ${newPro}g P`);

    try {
      await storage.setItem("lumen_calorie_target", String(newCal));
      await storage.setItem("lumen_protein_target", String(newPro));
      await updateProfileMutation.mutateAsync({
        data: {
          dailyCalorieTarget: newCal,
          dailyProteinTarget: newPro,
        } as any,
      });
      qc.invalidateQueries({ queryKey: getGetTodayDashboardQueryKey() });
    } catch (err) {
      console.warn("Saved goals locally:", err);
    }
  };

  const getTargetLoggedAtIso = (): string => {
    if (selectedDateKey === activeTodayKey) {
      return new Date().toISOString();
    }
    const parts = selectedDateKey.split("-").map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0).toISOString();
    }
    return new Date().toISOString();
  };

  // Unified persistence pipeline for Photo, AI Text, Manual & Quick Re-Log
  const persistNewMeal = async (mealToSave: MealRecord) => {
    await saveMeal(mealToSave);
    const updatedLocal = [mealToSave, ...localMeals];
    setLocalMeals(updatedLocal);
    try {
      await storage.setItem(
        "lumen_local_meals",
        JSON.stringify(sanitizeMealsForStorageMirror(updatedLocal))
      );
    } catch (e) {
      console.warn("Storage save error:", e);
    }

    qc.setQueryData(getListMealsQueryKey(), (old: any) => [
      mealToSave,
      ...(Array.isArray(old) ? old : []),
    ]);

    if (selectedDateKey === activeTodayKey) {
      qc.setQueryData(getGetTodayDashboardQueryKey(), (old: any) => {
        if (!old) return old;
        return {
          ...old,
          todayTotals: {
            ...old.todayTotals,
            caloriesIn: (old.todayTotals?.caloriesIn || 0) + mealToSave.calories,
            proteinGrams: (old.todayTotals?.proteinGrams || 0) + mealToSave.proteinGrams,
            carbsGrams: (old.todayTotals?.carbsGrams || 0) + mealToSave.carbsGrams,
            fatGrams: (old.todayTotals?.fatGrams || 0) + mealToSave.fatGrams,
          },
        };
      });
    }

    notifyNutritionChanges();

    try {
      await createMealMutation.mutateAsync({
        data: {
          name: mealToSave.name,
          mealType: mealToSave.mealType,
          calories: mealToSave.calories,
          proteinGrams: mealToSave.proteinGrams,
          carbsGrams: mealToSave.carbsGrams,
          fatGrams: mealToSave.fatGrams,
          vitamins: mealToSave.vitamins,
          items: mealToSave.items || [],
          photoUrl: mealToSave.photoUrl,
          source: mealToSave.source,
        } as any,
      });
      qc.invalidateQueries({ queryKey: getListMealsQueryKey() });
      qc.invalidateQueries({ queryKey: getGetTodayDashboardQueryKey() });
      showToast(`Logged ${mealToSave.name} · ${mealToSave.calories} kcal`);
    } catch {
      const queuePayload = mealToSave.photoUrl?.startsWith("data:")
        ? { ...mealToSave, photoUrl: undefined }
        : mealToSave;
      await queueOfflineLog("meal", "/api/meals", queuePayload);
      showToast(`Saved locally · ${mealToSave.name} (${mealToSave.calories} kcal)`);
    }
  };

  // AI Vision Photo Processing
  const processImageForNutrition = async (uri: string, base64?: string | null) => {
    setSelectedImageUri(uri);
    setIsScanning(true);
    setScanResult(null);
    setScanError(null);

    const payload = base64 || uri;

    try {
      const geminiKey = await getGeminiApiKey();
      if (!geminiKey || !isValidGeminiApiKey(geminiKey)) {
        throw new Error(
          "No Google Gemini API key configured. Please enter your key in Coach settings."
        );
      }

      const directResult = await analyzeFoodImageWithGemini(payload, "healthy meal analysis");
      if (directResult && directResult.name) {
        setScanResult(directResult);
        setScanError(null);
        triggerHaptic("success");
        return;
      }
      throw new Error("Gemini Vision could not identify clear food items in this photo.");
    } catch (err: any) {
      console.warn("Food scan recognition error:", err);
      setScanError(
        err?.message || "Failed to analyze food photo. Please check your lighting or internet connection."
      );
      setScanResult(null);
    } finally {
      setIsScanning(false);
    }
  };

  const handleTakePhoto = async () => {
    if (Platform.OS === "web") {
      cameraInputRef.current?.click();
      return;
    }
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== "granted") {
        showAlert("Permission Required", "Camera permission is required to photograph your meal.");
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.55,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        await processImageForNutrition(asset.uri, asset.base64);
      }
    } catch (err: any) {
      showAlert("Camera Error", err?.message || "Could not open camera");
    }
  };

  const handlePickFromGallery = async () => {
    if (Platform.OS === "web") {
      galleryInputRef.current?.click();
      return;
    }
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        showAlert("Permission Required", "Gallery permission is required to select food photos.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.55,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        await processImageForNutrition(asset.uri, asset.base64);
      }
    } catch (err: any) {
      showAlert("Gallery Error", err?.message || "Could not open photo gallery");
    }
  };

  const handleWebFileChange = (e: any) => {
    const file = e.target?.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const rawDataUrl = reader.result as string;
        const compressed = await compressImageDataUrl(rawDataUrl, 480, 0.6);
        const safeUri = compressed.dataUrl || rawDataUrl;
        processImageForNutrition(safeUri, safeUri);
      };
      reader.readAsDataURL(file);
    }
    setTimeout(() => {
      try {
        if (e.target) e.target.value = "";
      } catch {}
    }, 500);
  };

  const handleCommitScannedMeal = async () => {
    if (!scanResult) return;
    triggerHaptic("success");
    const scannedMeal: MealRecord = {
      id: `meal-scan-${Date.now()}`,
      name: scanResult.name,
      mealType: (scanResult.mealType as MealSlotType) || mealType,
      calories: scanResult.calories,
      proteinGrams: scanResult.proteinGrams,
      carbsGrams: scanResult.carbsGrams,
      fatGrams: scanResult.fatGrams,
      vitamins: scanResult.vitamins,
      items: scanResult.items || [],
      photoUrl: selectedImageUri || undefined,
      source: "ai_camera",
      loggedAt: getTargetLoggedAtIso(),
    };
    setShowLoggingSheet(false);
    setSelectedImageUri(null);
    setScanResult(null);
    await persistNewMeal(scannedMeal);
  };

  const handleCustomizeScannedMeal = () => {
    if (!scanResult) return;
    triggerHaptic("light");
    setFoodName(scanResult.name);
    setMealType((scanResult.mealType as MealSlotType) || mealType);
    setCalories(String(scanResult.calories));
    setProtein(String(scanResult.proteinGrams));
    setCarbs(String(scanResult.carbsGrams));
    setFat(String(scanResult.fatGrams));
    setVitamins(scanResult.vitamins || "");
    setLoggingMode("manual");
  };

  // AI Text Estimation
  const handleEstimateFoodNutrition = async (queryParam?: string) => {
    const textToAnalyze = (queryParam || aiFoodQuery).trim();
    if (!textToAnalyze) {
      showAlert(
        "Food Name Required",
        "Please enter a food or meal name to estimate (e.g. '2 boiled eggs & toast')."
      );
      return;
    }
    triggerHaptic("medium");
    setIsEstimatingAi(true);
    setAiEstimateError(null);
    setAiEstimateResult(null);

    try {
      const result = await estimateNutritionFromFoodDescription(textToAnalyze);
      setAiEstimateResult(result);
      setAiEstimateError(null);
      triggerHaptic("success");
    } catch (err: any) {
      console.warn("AI Food estimation error:", err);
      setAiEstimateError(err?.message || "Failed to estimate nutrition for this food.");
    } finally {
      setIsEstimatingAi(false);
    }
  };

  const handleCommitAiEstimatedMeal = async () => {
    if (!aiEstimateResult) return;
    triggerHaptic("success");
    const mealToSave: MealRecord = {
      id: `meal-ai-${Date.now()}`,
      name: aiEstimateResult.name,
      mealType: (aiEstimateResult.mealType as MealSlotType) || mealType,
      calories: aiEstimateResult.calories,
      proteinGrams: aiEstimateResult.proteinGrams,
      carbsGrams: aiEstimateResult.carbsGrams,
      fatGrams: aiEstimateResult.fatGrams,
      vitamins: aiEstimateResult.vitamins,
      items: aiEstimateResult.items || [],
      source: "ai_text",
      loggedAt: getTargetLoggedAtIso(),
    };
    setShowLoggingSheet(false);
    setAiEstimateResult(null);
    setAiFoodQuery("");
    await persistNewMeal(mealToSave);
  };

  const handleCustomizeAiEstimatedMeal = () => {
    if (!aiEstimateResult) return;
    triggerHaptic("light");
    setFoodName(aiEstimateResult.name);
    setMealType((aiEstimateResult.mealType as MealSlotType) || mealType);
    setCalories(String(aiEstimateResult.calories));
    setProtein(String(aiEstimateResult.proteinGrams));
    setCarbs(String(aiEstimateResult.carbsGrams));
    setFat(String(aiEstimateResult.fatGrams));
    setVitamins(aiEstimateResult.vitamins || "");
    setLoggingMode("manual");
  };

  const handleAutoFillManualFromAi = async () => {
    const textToAnalyze = foodName.trim();
    if (!textToAnalyze) {
      showAlert(
        "Name Required",
        "Please type a food name first (e.g. '2 boiled eggs and toast' or 'Grilled salmon bowl')."
      );
      return;
    }
    triggerHaptic("medium");
    setIsAutoFillingManual(true);
    try {
      const res = await estimateNutritionFromFoodDescription(textToAnalyze);
      setCalories(String(res.calories));
      setProtein(String(res.proteinGrams));
      setCarbs(String(res.carbsGrams));
      setFat(String(res.fatGrams));
      if (res.vitamins) setVitamins(res.vitamins);
      if (res.mealType) setMealType(res.mealType as MealSlotType);
      triggerHaptic("success");
    } catch (e: any) {
      showAlert("Auto-Fill Note", e?.message || "Could not estimate macros for this item.");
    } finally {
      setIsAutoFillingManual(false);
    }
  };

  const handleLogMeal = async () => {
    const nameToSave =
      foodName.trim() || `${mealType.charAt(0).toUpperCase() + mealType.slice(1)} Meal`;
    setIsSaving(true);
    triggerHaptic("success");

    const newMeal: MealRecord = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: nameToSave,
      mealType,
      calories: parseInt(calories, 10) || 0,
      proteinGrams: parseInt(protein, 10) || 0,
      carbsGrams: parseInt(carbs, 10) || 0,
      fatGrams: parseInt(fat, 10) || 0,
      vitamins: vitamins.trim() || undefined,
      items: [],
      source: "manual",
      loggedAt: getTargetLoggedAtIso(),
    };

    try {
      setShowLoggingSheet(false);
      setFoodName("");
      setCalories("");
      setProtein("");
      setCarbs("");
      setFat("");
      setVitamins("");
      await persistNewMeal(newMeal);
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickRelog = async (template: MealRecord) => {
    triggerHaptic("success");
    const clonedMeal: MealRecord = {
      id: `local-relog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: template.name,
      mealType,
      calories: template.calories || 0,
      proteinGrams: template.proteinGrams ?? (template as any).protein_grams ?? 0,
      carbsGrams: template.carbsGrams ?? (template as any).carbs_grams ?? 0,
      fatGrams: template.fatGrams ?? (template as any).fat_grams ?? 0,
      vitamins: template.vitamins,
      items: template.items || [],
      photoUrl: template.photoUrl,
      source: template.source || "manual",
      loggedAt: getTargetLoggedAtIso(),
    };
    setShowLoggingSheet(false);
    await persistNewMeal(clonedMeal);
  };

  const handleDeleteMeal = (id: string, name: string) => {
    showAlert("Remove Meal", `Remove "${name}" from your nutrition log?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          triggerHaptic("medium");
          await deleteMeal(id);
          const remainingLocal = localMeals.filter((m) => String(m.id) !== String(id));
          setLocalMeals(remainingLocal);
          try {
            await storage.setItem(
              "lumen_local_meals",
              JSON.stringify(sanitizeMealsForStorageMirror(remainingLocal))
            );
          } catch {}

          qc.setQueryData(getListMealsQueryKey(), (old: any) =>
            Array.isArray(old) ? old.filter((m: any) => String(m.id) !== String(id)) : []
          );
          notifyNutritionChanges();
          showToast(`Removed ${name}`);

          if (!String(id).startsWith("local-") && !String(id).startsWith("meal-")) {
            try {
              await deleteMealMutation.mutateAsync({ mealId: id });
              qc.invalidateQueries({ queryKey: getListMealsQueryKey() });
              qc.invalidateQueries({ queryKey: getGetTodayDashboardQueryKey() });
            } catch (err) {
              console.warn("Delete server error:", err);
            }
          }
        },
      },
    ]);
  };

  // Merge server meals + local meals cleanly
  const allMeals = useMemo(() => {
    const serverMeals = Array.isArray(meals) ? meals : [];
    const merged: Array<any> = [...serverMeals];
    for (const lm of localMeals) {
      if (
        !merged.some(
          (m) =>
            String(m.id) === String(lm.id) ||
            (m.name === lm.name &&
              (m.mealType || m.meal_type) === (lm.mealType || (lm as any).meal_type) &&
              (m.loggedAt || m.logged_at || "").slice(0, 10) === (lm.loggedAt || "").slice(0, 10))
        )
      ) {
        merged.push(lm);
      }
    }
    return merged.filter((m) => !isMockMeal(m));
  }, [meals, localMeals]);

  // Logged dates & Archive list
  const { loggedDateSet, olderDates } = useMemo(() => {
    const weekStartKey = addDaysToDateKey(activeTodayKey, -6);
    const set = new Set<string>();
    for (const m of allMeals) {
      const raw = m.loggedAt || m.logged_at;
      if (!raw) continue;
      try {
        const dt = new Date(raw);
        if (!isNaN(dt.getTime())) {
          set.add(formatDateKey(dt));
        } else if (raw.length >= 10) {
          set.add(raw.slice(0, 10));
        }
      } catch {}
    }
    const older = Array.from(set)
      .filter((d) => d < weekStartKey)
      .sort((a, b) => b.localeCompare(a));
    return { loggedDateSet: set, olderDates: older };
  }, [allMeals, activeTodayKey]);

  const displayedMeals = useMemo(
    () =>
      allMeals.filter((m) =>
        isMealLoggedOnDate(m.loggedAt || m.logged_at, selectedDateKey)
      ),
    [allMeals, selectedDateKey]
  );

  // Quick Re-Log recent unique meals
  const recentMeals = useMemo(() => {
    const seen = new Set<string>();
    const out: MealRecord[] = [];
    const sorted = [...allMeals].sort((a, b) =>
      String(b.loggedAt || b.logged_at || "").localeCompare(
        String(a.loggedAt || a.logged_at || "")
      )
    );
    for (const m of sorted) {
      const key = String(m.name || "").trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(m);
      if (out.length >= 6) break;
    }
    return out;
  }, [allMeals]);

  // Totals & Consolidated Micronutrient Tokens
  const totalCalories = displayedMeals.reduce((acc, m) => acc + (m.calories || 0), 0);
  const totalProtein = displayedMeals.reduce(
    (acc, m) => acc + (m.proteinGrams ?? m.protein_grams ?? 0),
    0
  );
  const totalCarbs = displayedMeals.reduce(
    (acc, m) => acc + (m.carbsGrams ?? m.carbs_grams ?? 0),
    0
  );
  const totalFat = displayedMeals.reduce(
    (acc, m) => acc + (m.fatGrams ?? m.fat_grams ?? 0),
    0
  );

  const vitaminTokens = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const m of displayedMeals) {
      if (!m.vitamins) continue;
      const parts = String(m.vitamins)
        .split(/[,;&]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 1 && s.length <= 28);
      for (const token of parts) {
        const lower = token.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          list.push(token);
        }
      }
    }
    return list;
  }, [displayedMeals]);

  const openLoggingModal = (mode: LoggingSheetMode, slot?: MealSlotType) => {
    triggerHaptic("medium");
    if (slot) setMealType(slot);
    setLoggingMode(mode);
    setShowLoggingSheet(true);
  };

  const isViewingToday = selectedDateKey === activeTodayKey;

  return (
    <View style={styles.container}>
      <AmbientAtmosphere variant="dashboard" />

      {/* Top Obsidian Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <PressableScale
            scaleTo={0.94}
            haptic="light"
            onPress={openLeftMenu}
            style={styles.menuBtn}
            accessibilityLabel="Open Menu"
          >
            <Menu size={20} color="#f8fafc" />
          </PressableScale>

          <View style={styles.headerCenter}>
            <Text style={styles.headerSub} numberOfLines={1}>
              METABOLIC &amp; NUTRITION ENGINE
            </Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Nutrition &amp; Fuel
            </Text>
          </View>

          <PressableScale
            scaleTo={0.95}
            haptic="light"
            style={styles.targetBadgeBtn}
            onPress={handleOpenTargetsModal}
          >
            <Target size={13} color="#34d399" />
            <Text style={styles.targetBadgeText} numberOfLines={1}>
              {calorieTarget} kcal
            </Text>
          </PressableScale>
        </View>
      </View>

      {/* Hidden File Inputs for Web / Capacitor Android WebView */}
      {Platform.OS === "web" && (
        <>
          <input
            type="file"
            ref={cameraInputRef}
            accept="image/*"
            capture="environment"
            style={{ display: "none" }}
            onChange={handleWebFileChange}
          />
          <input
            type="file"
            ref={galleryInputRef}
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleWebFileChange}
          />
        </>
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Compact 7-Day Week Strip */}
        <NutritionWeekStrip
          activeTodayKey={activeTodayKey}
          selectedDateKey={selectedDateKey}
          loggedDateSet={loggedDateSet}
          olderDates={olderDates}
          onSelectDate={setSelectedDateKey}
        />

        <FadeGlideView triggerKey={`nutri-date-${selectedDateKey}`} duration={240} distance={8}>
          <View style={styles.mainStack}>
            {/* 2. Split Obsidian Metabolic Hero Card */}
            <MetabolicHeroCard
              totalCalories={totalCalories}
              calorieTarget={calorieTarget}
              totalProtein={totalProtein}
              proteinTarget={proteinTarget}
              totalCarbs={totalCarbs}
              totalFat={totalFat}
              vitaminTokens={vitaminTokens}
              replayKey={`hero-${selectedDateKey}`}
              onEditTargets={handleOpenTargetsModal}
            />

            {/* 3. Bio-Watch Burn & Planner Window Telemetry Strip */}
            <MetabolicContextStrip
              isViewingToday={isViewingToday}
              totalCalories={totalCalories}
              activeDateKey={selectedDateKey}
            />

            {/* 4. Refined Command Bar (Opens Unified Obsidian Slide-Up Sheet) */}
            <View style={styles.commandBar}>
              <PressableScale
                scaleTo={0.97}
                haptic="medium"
                style={styles.cmdPrimaryBtn}
                onPress={() => openLoggingModal("photo")}
              >
                <Camera size={15} color="#050b08" strokeWidth={2.4} />
                <Text style={styles.cmdPrimaryText}>Scan Photo</Text>
              </PressableScale>

              <PressableScale
                scaleTo={0.97}
                haptic="light"
                style={styles.cmdAiBtn}
                onPress={() => openLoggingModal("ai_text")}
              >
                <Sparkles size={14.5} color="#38bdf8" strokeWidth={2.2} />
                <Text style={styles.cmdAiText}>AI Type</Text>
              </PressableScale>

              <PressableScale
                scaleTo={0.97}
                haptic="light"
                style={styles.cmdManualBtn}
                onPress={() => openLoggingModal("manual")}
              >
                <Plus size={15} color="#e2e8f0" strokeWidth={2.4} />
                <Text style={styles.cmdManualText}>Manual</Text>
              </PressableScale>
            </View>

            {/* 5. Smart Collapsible Meal Timeline */}
            <MealTimelineSection
              meals={displayedMeals}
              isViewingToday={isViewingToday}
              dateLabel={formatHumanShortDate(selectedDateKey)}
              totalCalories={totalCalories}
              onAddForSlot={(slot) => openLoggingModal("ai_text", slot)}
              onDeleteMeal={handleDeleteMeal}
            />
          </View>
        </FadeGlideView>
      </ScrollView>

      {/* Non-blocking Confirmation Toast */}
      {toastMessage && (
        <View style={styles.toastWrapper} pointerEvents="none">
          <FadeGlideView triggerKey={toastMessage} duration={200} distance={8}>
            <View style={styles.toastPill}>
              <Check size={14} color="#34d399" strokeWidth={2.8} />
              <Text numberOfLines={1} style={styles.toastText}>
                {toastMessage}
              </Text>
            </View>
          </FadeGlideView>
        </View>
      )}

      {/* Unified Slide-Up Logging Modal */}
      <MealLoggingSheet
        visible={showLoggingSheet}
        mode={loggingMode}
        onChangeMode={setLoggingMode}
        onClose={() => setShowLoggingSheet(false)}
        mealType={mealType}
        onChangeMealType={setMealType}
        recentMeals={recentMeals}
        onQuickRelog={handleQuickRelog}
        isScanning={isScanning}
        selectedImageUri={selectedImageUri}
        scanResult={scanResult}
        scanError={scanError}
        onTakePhoto={handleTakePhoto}
        onPickGallery={handlePickFromGallery}
        onRetryScan={(uri) => processImageForNutrition(uri)}
        onCommitScan={handleCommitScannedMeal}
        onCustomizeScan={handleCustomizeScannedMeal}
        aiFoodQuery={aiFoodQuery}
        onChangeAiFoodQuery={setAiFoodQuery}
        isEstimatingAi={isEstimatingAi}
        aiEstimateResult={aiEstimateResult}
        aiEstimateError={aiEstimateError}
        onEstimateText={handleEstimateFoodNutrition}
        onCommitAiEstimate={handleCommitAiEstimatedMeal}
        onCustomizeAiEstimate={handleCustomizeAiEstimatedMeal}
        foodName={foodName}
        onChangeFoodName={setFoodName}
        calories={calories}
        onChangeCalories={setCalories}
        protein={protein}
        onChangeProtein={setProtein}
        carbs={carbs}
        onChangeCarbs={setCarbs}
        fat={fat}
        onChangeFat={setFat}
        vitamins={vitamins}
        onChangeVitamins={setVitamins}
        isAutoFillingManual={isAutoFillingManual}
        onAutoFillManual={handleAutoFillManualFromAi}
        isSaving={isSaving}
        onSaveManual={handleLogMeal}
      />

      {/* Obsidian Daily Nutrient Target Modal */}
      <Modal
        visible={showTargetModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowTargetModal(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => setShowTargetModal(false)}
          />
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Target size={18} color="#34d399" />
                <Text style={styles.modalTitle}>Daily Nutrient Targets</Text>
              </View>
              <Pressable onPress={() => setShowTargetModal(false)} hitSlop={10}>
                <X size={20} color="#94a3b8" />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ gap: 14, paddingTop: 12 }}>
              <View style={styles.modalFieldGroup}>
                <Text style={styles.modalLabel}>DAILY CALORIE TARGET (KCAL)</Text>
                <TextInput
                  style={styles.modalInput}
                  keyboardType="numeric"
                  value={tempCalTarget}
                  onChangeText={setTempCalTarget}
                  placeholder="2000"
                  placeholderTextColor="#64748b"
                />
              </View>

              <View style={styles.modalFieldGroup}>
                <Text style={styles.modalLabel}>DAILY PROTEIN TARGET (GRAMS)</Text>
                <TextInput
                  style={styles.modalInput}
                  keyboardType="numeric"
                  value={tempProTarget}
                  onChangeText={setTempProTarget}
                  placeholder="130"
                  placeholderTextColor="#64748b"
                />
              </View>

              <Text style={styles.presetSectionLabel}>PRESET METABOLIC PROFILES</Text>

              <View style={{ gap: 8 }}>
                {[
                  { label: "Standard Wellness", cal: "2000", pro: "130" },
                  { label: "Athletic & Muscle Building", cal: "2200", pro: "150" },
                  { label: "Metabolic Lean Cut", cal: "1800", pro: "110" },
                ].map((item) => (
                  <PressableScale
                    key={item.label}
                    scaleTo={0.98}
                    haptic="selection"
                    style={styles.quickProfileBtn}
                    onPress={() => {
                      setTempCalTarget(item.cal);
                      setTempProTarget(item.pro);
                    }}
                  >
                    <Text style={styles.quickProfileLabel}>{item.label}</Text>
                    <Text style={styles.quickProfileVal}>
                      {item.cal} kcal · {item.pro}g Protein
                    </Text>
                  </PressableScale>
                ))}
              </View>

              <PressableScale
                scaleTo={0.97}
                haptic="medium"
                style={styles.saveTargetsBtn}
                onPress={handleSaveTargets}
              >
                <Check size={16} color="#050b08" strokeWidth={3} />
                <Text style={styles.saveTargetsBtnText}>Update Daily Targets</Text>
              </PressableScale>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.bgSolid,
  },
  header: {
    paddingHorizontal: 18,
    paddingTop: Platform.OS === "ios" ? 54 : 36,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.08)",
    backgroundColor: "rgba(5, 11, 8, 0.72)",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  menuBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
    minWidth: 0,
  },
  headerSub: {
    fontSize: 9,
    fontWeight: "800",
    color: "#34d399",
    letterSpacing: 1.3,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#f8fafc",
    letterSpacing: -0.4,
  },
  targetBadgeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.34)",
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 99,
  },
  targetBadgeText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#34d399",
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 112,
    gap: 14,
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
  },
  mainStack: {
    gap: 14,
  },
  commandBar: {
    flexDirection: "row",
    gap: 8,
  },
  cmdPrimaryBtn: {
    flex: 1.2,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#10b981",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    shadowColor: "#10b981",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 5,
  },
  cmdPrimaryText: {
    fontSize: 12.5,
    fontWeight: "900",
    color: "#050b08",
  },
  cmdAiBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(56, 189, 248, 0.11)",
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.32)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  cmdAiText: {
    fontSize: 12.5,
    fontWeight: "800",
    color: "#7dd3fc",
  },
  cmdManualBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  cmdManualText: {
    fontSize: 12.5,
    fontWeight: "800",
    color: "#f8fafc",
  },
  toastWrapper: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 104,
    alignItems: "center",
  },
  toastPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#0a1f18",
    borderWidth: 1,
    borderColor: "rgba(52, 211, 153, 0.45)",
    borderRadius: 99,
    paddingHorizontal: 16,
    paddingVertical: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
  toastText: {
    fontSize: 12.5,
    fontWeight: "800",
    color: "#f8fafc",
  },

  // Obsidian Target Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(3, 9, 7, 0.84)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: "#091511",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    padding: 20,
    width: "100%",
    maxWidth: 400,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.08)",
    paddingBottom: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#f8fafc",
  },
  modalFieldGroup: {
    gap: 6,
  },
  modalLabel: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#94a3b8",
    letterSpacing: 0.8,
  },
  modalInput: {
    height: 44,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 12,
    paddingHorizontal: 13,
    fontSize: 13.5,
    color: "#f8fafc",
    ...Platform.select({
      web: { outlineStyle: "none" } as any,
    }),
  },
  presetSectionLabel: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#64748b",
    letterSpacing: 0.9,
    marginTop: 2,
  },
  quickProfileBtn: {
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
    padding: 11,
    borderRadius: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  quickProfileLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#f8fafc",
  },
  quickProfileVal: {
    fontSize: 11,
    fontWeight: "800",
    color: "#34d399",
  },
  saveTargetsBtn: {
    backgroundColor: "#10b981",
    height: 46,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  saveTargetsBtnText: {
    fontSize: 13.5,
    fontWeight: "900",
    color: "#050b08",
  },
});
