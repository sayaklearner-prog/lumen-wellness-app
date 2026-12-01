<div align="center">

# 🌿 Lumen AI OS

### Cross-Platform Health OS • Bio-Intelligence • Clinical Readiness • Smart Calendar & Telemetry

A local-first, cross-platform Health Operating System that unifies daily biometric tracking, adaptive clinical protocols, offline pharmacological safety, BLE wearable & native Android sensor telemetry, two-way Google Calendar scheduling, and Gemini-powered longevity coaching.

[![Platform](https://img.shields.io/badge/Platform-Android%20(Capacitor)%20%7C%20iOS%20%7C%20Web-10b981?style=for-the-badge)](#)
[![Mobile](https://img.shields.io/badge/Mobile-Expo%2052%20%E2%80%A2%20React%20Native-0f172a?style=for-the-badge&logo=expo&logoColor=white)](https://expo.dev/)
[![AI](https://img.shields.io/badge/AI-Google%20Gemini%20%7C%20Claude-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Backend](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Express%205-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

**Evidence-informed wellness. Real-time hardware & clinical intelligence. Local-first resilience.**

</div>

---

> [!IMPORTANT]
> **Medical & Wellness Disclaimer:** Lumen AI OS is a wellness tracking, safety-readiness, and educational tool—**not a medical device**. Its readiness scores, 90-day projections, Time-In-Range calculations, offline drug-interaction alerts, and AI insights do not diagnose, treat, cure, or prevent any disease and are not a substitute for qualified medical care.

---

## 📑 Table of Contents

- [Screenshots](#-screenshots)
- [Overview & Core Philosophy](#-overview--core-philosophy)
- [Authentication, Onboarding & Access Modes](#-authentication-onboarding--access-modes)
- [Complete Feature Breakdown](#-complete-feature-breakdown)
  - [1. Home Bio-Readiness Dashboard](#1-home-bio-readiness-dashboard)
  - [2. AI Coach & Persistent Health Memory](#2-ai-coach--persistent-health-memory)
  - [3. Nutrition & AI Food Scanner](#3-nutrition--ai-food-scanner)
  - [4. Activity, Fitness Watch & BLE Wearables](#4-activity-fitness-watch--ble-wearables)
  - [5. Health Calendar & Planner (Google Calendar v2)](#5-health-calendar--planner-google-calendar-v2)
  - [6. Clinical Analytics & Physician SOAP Briefs](#6-clinical-analytics--physician-soap-briefs)
  - [7. Medical Safety Platform & Offline QR Passport](#7-medical-safety-platform--offline-qr-passport)
  - [8. Alarms, Hydration & Proactive Alerts](#8-alarms-hydration--proactive-alerts)
  - [9. Achievements, XP & Habit Streaks](#9-achievements-xp--habit-streaks)
  - [10. Adaptive Multi-Condition Clinical Protocols](#10-adaptive-multi-condition-clinical-protocols)
  - [11. Health OS Control Center HUD](#11-health-os-control-center-hud)
- [Native Android Plugins & Hardware Services](#-native-android-plugins--hardware-services)
- [Local-First SQLite Schema & Sync Architecture](#-local-first-sqlite-schema--sync-architecture)
- [Monorepo, Backends & Integrations Architecture](#-monorepo-backends--integrations-architecture)
- [Technology Stack](#-technology-stack)
- [Getting Started & Build Guide](#-getting-started--build-guide)
- [Project Structure](#-project-structure)
- [Contributing, Privacy & License](#-contributing-privacy--license)

---

## 📱 Screenshots

<p align="center">
  <img src="assets/screenshots/home-dashboard.jpg" alt="Lumen AI OS Home Dashboard" width="30%" />
  <img src="assets/screenshots/nutrition-dashboard.jpg" alt="Lumen AI OS Nutrition Dashboard" width="30%" />
  <img src="assets/screenshots/achievements-badges.jpg" alt="Lumen AI OS Achievements & Badges" width="30%" />
</p>

---

## ✨ Overview & Core Philosophy

**Lumen AI OS** (`com.meshmind.lumen`) combines everyday wellness habit tracking with clinical-grade utilities, hardware-level Android telemetry, and AI guidance in one unified mobile/web experience:

- **Local-First Master Database**: Uses a dual-engine persistence layer (`expo-sqlite` native SQLite + Web `localStorage` store in `artifacts/mobile/services/db.ts`) backed by 17 local tables and an offline queue (`offline_logs`) so core features work with zero network latency.
- **Honest Hardware Telemetry**: Distinguishes live BLE wearables (Smart Rings, Straps, Smartwatches) from standalone phone pedometer/motion tracking—never fabricating device readings.
- **Zero-Network Clinical Safety**: Performs drug-drug, drug-condition, and drug-allergy cross-checks and renders a scannable First Responder QR Passport completely offline.
- **Hardware-Accelerated Motion**: Uses GPU-composited animations (`FadeGlideView`, `PressableScale`, `SkeletonCard`, `TabSceneTransition`, `HealthRings`, and `LiveBioCore3D`) for fluid 60fps transitions across Android WebView and native runtimes.

---

## 🔐 Authentication, Onboarding & Access Modes

- **Welcome & Auth Gateway (`artifacts/mobile/app/(auth)/welcome.tsx`)**:
  - **Google Sign-In (OAuth 2.0)**: On native Android Capacitor, opens Google OAuth in the system browser/Custom Tab and returns via Firebase Hosting (`artifacts/hosting/auth-callback.html`) to the `lumen://oauth` deep link handled in `MainActivity.java` and `app/_layout.tsx`.
  - **Email OTP Verification (`services/authService.ts`)**: Passwordless 6-digit OTP verification backed by a Google Apps Script `GmailApp` mailer (`scripts/google_apps_script_telemetry_and_otp.gs`) or optional FastAPI SMTP backend fallback. Enforces SHA-256 OTP hashing, 5-minute TTL (`300s`), 60-second resend cooldown, max 5 verification attempts, and per-window rate limiting (`6` requests per `15` minutes).
  - **Guest / Offline Mode**: Lets users enter immediately without external sign-in. Local tasks, native alarms, AI Day Organizer offline, Daily Health Digest, Medical ID, and all wellness logging work locally; Google Calendar OAuth sync is intentionally gated to **Email OTP** and **Google Sign-In** sessions (`isEligibleForGoogleCalendar()`).
  - **Device Biometric Unlock (`services/security.ts`)**: Optional native fingerprint / Face ID / device PIN lock via `expo-local-authentication`.
- **Adaptive Onboarding (`artifacts/mobile/app/(auth)/onboarding.tsx`)**:
  - Captures body metrics (`age`, `gender`, `heightCm`, `weightKg`) and **Clinical Health Modes** (`Standard`, `Diabetes`, `Pregnancy`, `Hypertension`, `Heart Health`, `Weight Loss`).
  - Automatically computes tailored targets using Mifflin-St Jeor BMR/TDEE equations and saves clinical protocols alongside Google Sheets onboarding telemetry (`sheetsTelemetryService.ts`).

---

## 🌟 Complete Feature Breakdown

### Navigation Structure

- **4 Bottom Navigation Tabs** (`artifacts/mobile/app/(tabs)/_layout.tsx`):
  1. **Dashboard** (`index`)
  2. **AI Coach** (`coach`)
  3. **Nutrition** (`nutrition`)
  4. **Activity** (`activity`)
- **Left Slide Menu Drawer (`components/SlideMenuDrawer.tsx`) & Hidden Tab Routes (`href: null`)**:
  - **Health Calendar & Planner** (`calendar`)
  - **Clinical Analytics** (`analytics`)
  - **Medical Safety & SOS** (`safety`)
  - **Alarms & Reminders** (`reminders`)
  - **Achievements & Streaks** (`achievements`)
  - **Clinical Profile & Settings** (`profile`)
- **Priority Android Back Navigation (`services/backNavigation.ts`)**: Centralized LIFO handler stack coordinating system back presses across overlays/modals (priority `80–95`), drawer/screens (priority `40`), and tab root navigation.

---

### 1. Home Bio-Readiness Dashboard

**File:** `artifacts/mobile/app/(tabs)/index.tsx`

- **Live 3D BioCore Hero (`components/LiveBioCore3D.tsx`) & Staggered `HealthRings`**:
  - Continuous animated concentric SVG bio-core and staggered Steps / Sleep / Active Calorie rings (`0ms`, `150ms`, `300ms` cascade).
- **0–10 Bio-Readiness Score (`services/dailyHealthMetrics.ts`)**:
  - Real-time weighted synthesis across 5 daily pillars:
    1. **Activity & Steps** (live pedometer + wearable steps & active kcal)
    2. **Nutrition** (calories consumed vs condition-calibrated macro balance)
    3. **Sleep** (duration & sleep quality)
    4. **Hydration** (intake ml vs goal)
    5. **Digital Wellbeing** (screen time budget adherence)
- **Quick-Log Modals (`components/modals/`)**:
  - `HydrationModal.tsx` — Quick water presets (`250ml`, `500ml`, custom)
  - `SleepModal.tsx` — Sleep hours & quality logging
  - `ScreenTimeModal.tsx` — Manual or Android UsageStats screen-time entry
  - `BreathingModal.tsx` — Guided parasympathetic box-breathing timer
  - `ReflectionModal.tsx` — Daily journal & mental wellness check-in
- **Automated Midnight Rollover (`services/dailyRolloverService.ts`)**:
  - Detects local midnight transitions (`00:00:00`) via timer & `AppState`, archives the closing day's metrics into `daily_health_metrics`, resets active daily counters cleanly, and displays a celebratory `"New Day, Clean Slate"` banner.

---

### 2. AI Coach & Persistent Health Memory

**Files:** `artifacts/mobile/app/(tabs)/coach.tsx`, `services/coachMemory.ts`, `services/geminiAi.ts`, `services/voice.ts`

- **Full Health Context Model & Memory Engine (`coachMemory.ts`)**:
  - Aggregates real-time Nutrition, Sleep, Steps, Hydration, Screen Time, Clinical Conditions, and long-term extracted facts (`coach_memories` table) into a live **Context Radar** inspectable inside the Coach screen.
- **Multi-Provider Resilience**:
  - Primary **Google Gemini** integration (`askGeminiCoach`) with a built-in API key manager modal (`getGeminiApiKey`, `testGeminiApiKey`) and automatic fallback across candidate Gemini endpoints.
  - Optional backend **Anthropic Claude** conversation integration (`@workspace/api-client-react`).
  - **Local Offline Fallback Engine (`generateLocalCoachResponse`)** ensuring coaching remains functional without internet access.
- **Voice Interaction (`voice.ts`)**:
  - Text-to-speech playback (`expo-speech` on mobile, `SpeechSynthesis` on Web) and voice command parsing (`parseVoiceCommand`).

---

### 3. Nutrition & AI Food Scanner

**Files:** `artifacts/mobile/app/(tabs)/nutrition.tsx`, `services/geminiAi.ts`, `services/nutritionSync.ts`

- **Dynamic Macro & Calorie Ring**: Tracks Calories, Protein, Carbohydrates, Fat, and Fiber against clinical profile targets (`calculateClinicalTargets`).
- **AI Meal Photo & Text Recognition**:
  - **Camera / Gallery Photo Scanner (`expo-image-picker` + `analyzeFoodImageWithGemini`)**: Estimates dish breakdown, calories, and macros from food photos.
  - **Natural Language Estimator (`estimateNutritionFromFoodDescription`)**: Estimates macros from typed meal descriptions, backed by an on-device nutrition lookup cache (`lookupFoodNutritionCache`) and offline clinical fallback estimator (`fallbackClinicalNutritionEstimation`).
- **Timeline & Live Sync**: Groups meals by time window (Morning, Afternoon, Evening, Night) and emits `nutritionSync.ts` events so Dashboard scores and Calendar Health Digest update simultaneously.

---

### 4. Activity, Fitness Watch & BLE Wearables

**Files:** `artifacts/mobile/app/(tabs)/activity.tsx`, `services/fitnessWatchSensor.ts`, `services/nativeStepCounter.ts`, `services/wearableSyncService.ts`

- **Multi-Mode Live Fitness Watch (`fitnessWatchSensor.ts` & `hooks/useFitnessWatch.ts`)**:
  - Tracks real-time workout sessions with elapsed timer, live cadence (SPM), distance, pace, active calorie burn, heart-rate zones, and workout modes.
- **Foreground Phone Pedometer (`nativeStepCounter.ts`)**:
  - Bridges Capacitor `StepCounterPlugin` / `StepCounterService` with boot recovery (`StepBootReceiver`) and midnight rollover (`MidnightRolloverReceiver`).
- **OpenStrap BLE Wearable Engine (`wearableSyncService.ts` & `hooks/useWearableSync.ts`)**:
  - Scans, pairs, and decodes vendor-specific and standard SIG Bluetooth Low Energy GATT characteristics (`0x180D` Heart Rate, `0x1814` Running Speed/Cadence, `0x1809` Thermometer, `0x180F` Battery):
    - **Smart Rings**: Oura Ring (Gen 2/3), Colmi Smart Ring (R02/R03), Ultrahuman Ring Air
    - **Fitness Straps**: Whoop (4.0/5.0), Polar (H10 / Verity Sense), Generic BLE HRS
    - **Watches & Bands**: Garmin (GFDI Multi-Link), Xiaomi / Huami Mi Band (2–7), Coros, Pebble
  - Extracts Steps, Active Calories, Sleep stages (Deep / REM / Light), Live Heart Rate (BPM), Resting HR, HRV (RMSSD), SpO₂, and Temperature.
- **Comprehensive MET Workout Catalog**:
  - Pre-configured workouts across **Cardio & Endurance**, **Strength & Hypertrophy**, **HIIT & Athletic**, **Mind-Body & Recovery**, and **Sports**, plus readiness and workout insights charts.

---

### 5. Health Calendar & Planner (Google Calendar v2)

**Files:** `artifacts/mobile/app/(tabs)/calendar.tsx`, `services/googleCalendarService.ts`, `services/googleAuth.ts`, `services/geminiAi.ts`

- **Collapsible Week Strip ↔ Month Biometric Grid**:
  - Visualizes each date with 3 dedicated micro-dot indicators: **Bio-Readiness Score Tier** (`#10b981` / `#f59e0b` / `#94a3b8`), **Scheduled Tasks / Events** (`#3b82f6`), and **Regional Holidays** (`#f59e0b`).
- **Auth-Gated Google Calendar Two-Way Sync**:
  - Available exclusively to **Email OTP** and **Google Sign-In** users (`isEligibleForGoogleCalendar()`).
  - **Guest users** keep full offline access to local task scheduling, native alarms, AI Day Organizer, and Daily Health Digest without requiring Google authorization, with a locked upgrade card to sign in whenever ready (without losing local `planner_tasks`).
  - Creates/maintains a dedicated secondary **`"Lumen Health"`** Google Calendar alongside the user's `primary` calendar.
  - Synchronizes Lumen tasks to Google Calendar events (`pushTaskToGoogleCalendar`, `deleteTaskFromGoogleCalendar`) and reconciles remote updates cleanly (`runFullCalendarSync`, `pullAndReconcileGoogleCalendar`).
- **Google Calendar Holidays Support**:
  - Queries `/users/me/calendarList` including read-only (`reader`) holiday subscriptions (`*#holiday@group.v.calendar.google.com`) and renders amber `#f59e0b` Holiday dots and `"HOLIDAY • ALL DAY"` timeline banners while restricting two-way writes to writable calendars only.
- **Simultaneous Live Daily Health Digest Sync**:
  - Subscribes directly to `fitnessWatchSensor` and `nutritionSync` while matching Home Dashboard formulas in `computeAndSaveDailySnapshot`, displaying live Wellness Score, Steps, Nutrition Score, and Sleep in the `DAILY HEALTH DIGEST` card and auto-pushing debounced updates to `"Lumen Health"` when enabled.
- **Bottom-Sheet Scheduled Task Composer**:
  - Swipeable bottom-sheet UI featuring a grouped Title & Notes card, `-1d / Date / +1d` date switcher, **Timed Block** vs **Flexible Anytime** selector (`12h`/`24h` time editor + quick presets + `15m–90m` durations), **3×2 Category Icon Grid** (`Work`, `Fitness`, `Nutrition`, `Mindfulness`, `Health`, `Personal`), colored **Priority Selector** (`High`, `Medium`, `Low`), **Native Lumen Alarm** binding, and **Google Calendar sync toggle**.
- **AI Day Organizer (`organizeDailyScheduleWithGemini`)**:
  - Inspects open calendar gaps around Google Calendar meetings plus the day's recovery/sleep state to assign optimal time blocks automatically (with local heuristic fallback `buildHeuristicDayPlan`).

---

### 6. Clinical Analytics & Physician SOAP Briefs

**Files:** `artifacts/mobile/app/(tabs)/analytics.tsx`, `services/clinicalAnalyticsEngine.ts`

- **4 Multi-Horizon Telemetry Views**:
  1. **Day Inspector** — 5-pillar biometric breakdown & Three-Pillar AI Insights (`Biometrics & Recovery`, `Hydration & Metabolism`, `Sleep & Circadian`) via Gemini (`synthesizeThreePillarBiometricsWithGemini`).
  2. **7-Day Trend** — Rolling moving averages (steps, active calories, sleep, hydration), Fatigue Index (`1–10`), and Recovery Pacing Status (`Prime`, `Adequate`, `Moderate Strain`, `Overreaching`).
  3. **30-Day Calendar** — Monthly adherence matrix & consistency heatmaps (`getMonthlyHealthSummary`).
  4. **90-Day Projection** — Estimated metabolic HbA1c trajectory, projected VO₂ Max & Cardio Fitness Tier (`Fair` → `Superior`), and Metabolic Stability Score (`0–100`).
- **Clinical Biomarker Calculators**:
  - **ADA Time-In-Range (TIR)**: Calculates `70–180 mg/dL` target percentage, hypoglycemia (`<70`), hyperglycemia (`>180`), Glycemic Variability (`CV%`), and estimated HbA1c (`(meanGlucose + 46.7) / 28.7`).
  - **Blood Pressure Hemodynamics**: Computes Mean Arterial Pressure (`MAP = D + (S - D) / 3`) and AHA classifications (`Normal`, `Elevated`, `Stage 1 HTN`, `Stage 2 HTN`, `Crisis`).
- **Physician SOAP Consultation Brief (`compilePhysicianSoapBrief`)**:
  - Formats Subjective, Objective, Assessment, and Plan notes into a clinician-ready brief shareable via native system Share sheet.

---

### 7. Medical Safety Platform & Offline QR Passport

**Files:** `artifacts/mobile/app/(tabs)/safety.tsx`, `services/clinicalSafetyEngine.ts`, `components/safety/EmergencyQrCodeModal.tsx`, `components/safety/qrEncoder.ts`

- **Offline Rx Safety Shield (`evaluateMedicationSafety`)**:
  - Zero-network pharmacological rule engine screening 6 clinical medication classes: **NSAIDs**, **ACE Inhibitors / ARBs**, **Metformin**, **Beta-Blockers**, **HMG-CoA Reductase Inhibitors (Statins)**, and **Penicillin Antibiotics**.
  - Identifies **Drug–Drug interactions**, **Drug–Condition contraindications** (e.g., Hypertension, Diabetes, Pregnancy, Heart Failure), and **Drug–Allergy cross-reactivity** across severity levels (`critical`, `high`, `moderate`, `safe`).
- **Instant Emergency Dispatch**:
  - 1-tap dialing for Emergency Services (`911` / `112`) and prioritized In-Case-of-Emergency (ICE) contacts, plus pre-populated emergency SOS SMS dispatch.
- **First Responder Medical ID & Offline Optical QR Passport**:
  - Stores Blood Type (`O+` to `AB-`), Code Status (`Full Code`, `DNR`, `DNI`, `Comfort Measures`), Organ Donor status, Allergies, Medications, Conditions, Physician, Hospital, and Insurance policy info.
  - Encodes the passport cleanly on-device via `qrEncoder.ts` into a high-contrast SVG QR code for paramedics without internet access.

---

### 8. Alarms, Hydration & Proactive Alerts

**Files:** `artifacts/mobile/app/(tabs)/reminders.tsx`, `services/notifications.ts`, `services/alarm.ts`, `services/proactiveAlertEngine.ts`, `services/hydrationService.ts`

- **Native Exact Alarms (`notifications.ts` & Android `NotificationAlarmReceiver`)**:
  - Supports custom recurring day schedules, AI-recommended habit reminders (`isAi`), snooze (`snoozeNativeAlarm`), alarm sound synthesis/playback, and synchronized calendar task alarms (`lumen_alarms` notification channel).
- **Proactive Real-Time Biomarker Surveillance (`proactiveAlertEngine.ts`)**:
  - Evaluates live metrics with cooldown throttling to prevent notification fatigue:
    - **Screen Time Warnings**: Alerts at `80%` and `100%` of daily mindful budget (`lumen_screentime`).
    - **Hydration Deficit Check**: Triggers afternoon (`13:00–20:00`) alerts when intake falls behind 50% of daily target (`lumen_hydration`).
    - **Movement & Streak Nudges**: Monitors daily step pacing and streak protection.

---

### 9. Achievements, XP & Habit Streaks

**Files:** `artifacts/mobile/app/(tabs)/achievements.tsx`, `services/achievements.ts`

- **21 Unlockable Badges** across **8 Categories** (`streaks`, `fitness`, `hydration`, `sleep`, `nutrition`, `mindfulness`, `ai`, `safety`) and **4 Tiers** (`bronze`, `silver`, `gold`, `diamond`).
- **7 Progression Levels**: *Level 1: Novice Seeker* (`0 XP`) → *Habit Pioneer* (`200 XP`) → *Vitality Builder* (`500 XP`) → *Bio-Hacker* (`1,000 XP`) → *Circadian Master* (`1,800 XP`) → *Longevity Titan* (`3,000 XP`) → *Level 7: Lumen Elite Champion* (`5,000 XP`).
- **Streak Engine & Celebration Modals**: Tracks consecutive daily active streaks and fires unlock celebrations and notifications.

---

### 10. Adaptive Multi-Condition Clinical Protocols

**Files:** `artifacts/mobile/services/clinicalProfile.ts`, `artifacts/mobile/app/(tabs)/profile.tsx`

- Supports simultaneous clinical modes configured in Onboarding or Profile:
  - **Standard Longevity & Vitality**
  - **Diabetes Management** (`type1`, `type2`, `gestational`, `prediabetes`, fasting/post-meal glucose targets, insulin/medication awareness)
  - **Pregnancy Care** (`trimester_1`, `trimester_2`, `trimester_3`, `postpartum`, gestational week & due date)
  - **Hypertension Management** (configurable sodium intake ceiling, e.g., `1,800 mg`)
  - **Heart Health** & **Weight Loss**
- Automatically calibrates daily Calories, Protein/Carb/Fat splits, Steps, Water intake, Sodium caps, Clinical Guardrail Badges, and AI Coach clinical prompts.

---

### 11. Health OS Control Center HUD

**Files:** `artifacts/mobile/components/controlcenter/HealthOsControlCenterModal.tsx`, `artifacts/mobile/context/ControlCenterContext.tsx`

- Accessible globally from the dashboard avatar beacon:
  - Displays live BLE wearable status & battery vs explicit **Standalone Mode** indicator.
  - **Rapid Clinical Vitals Entry**: 1-tap Blood Glucose logger (with `Fasting`, `Post-Meal`, `Random` tags) and Blood Pressure logger (`Systolic / Diastolic`).
  - Active Clinical Protocol shields, manual telemetry sync (`services/health.ts`), Voice Coach toggle, and direct Medical ID jump.

---

## 🤖 Native Android Plugins & Hardware Services

Located in `android/app/src/main/java/com/meshmind/lumen/`:

| Java Class | Capability |
|---|---|
| `MainActivity.java` | Capacitor host activity, `lumen://` OAuth deep-link dispatch (`googleOAuthRedirect`), hardware acceleration, and WebView lifecycle |
| `StepCounterPlugin.java` / `StepCounterService.java` | Foreground Android step-counter service reading hardware sensor events persistently in background |
| `StepBootReceiver.java` | Restores step-tracking foreground service cleanly after device reboot |
| `MidnightRolloverReceiver.java` | Native midnight broadcast receiver triggering daily counter rollover |
| `WearableBlePlugin.java` | Android 12+ (`BLUETOOTH_SCAN`, `BLUETOOTH_CONNECT`) & legacy BLE scanning, GATT connection, and notification streams |
| `DigitalWellbeingPlugin.java` | Queries Android `UsageStatsManager` & `AppOpsManager` for app usage duration, category breakdown, and unlock counts |
| `LumenNotificationPlugin.java` / `NotificationAlarmReceiver.java` | Exact Android `AlarmManager` scheduling, notification channels, wake locks, and snooze/dismiss actions |

---

## 🗄️ Local-First SQLite Schema & Sync Architecture

Implemented in `artifacts/mobile/services/db.ts` across native `expo-sqlite` (`lumen_os.db`) and Web `localStorage`:

| Table Name | Purpose |
|---|---|
| `kv_store` | Persistent unlimited-size key-value store backing `services/storage.ts` |
| `meals` | Logged meals, macro breakdown, and timestamps |
| `workouts` | Manual & sensor-tracked workout sessions |
| `sleep_sessions` | Sleep hours, quality, stages, and dates |
| `hydration_logs` / `hydration_entries` | Daily totals and individual water intake events |
| `screentime_logs` / `focus_sessions` / `wellbeing_config` | Digital Wellbeing usage, focus blocks, and distraction limits |
| `alarms_reminders` | Native alarms and scheduled task reminders |
| `profile_state` | Cached user profile, clinical modes, and daily targets |
| `coach_messages` / `coach_memories` | Coach chat transcripts and persistent extracted health facts |
| `offline_logs` | Deferred sync queue for offline API resilience |
| `daily_health_metrics` | Daily snapshot archive powering Analytics, Streaks & Calendar Digest |
| `planner_tasks` | Local tasks, categories, priorities, alarms, and two-way GCal sync metadata |
| `gcal_cached_events` | Offline cache of Google Calendar, `'Lumen Health'`, and Regional Holiday events |

Additional telemetry modules:
- **Hybrid Location (`services/locationService.ts`)**: Foreground GPS coordinates + BigDataCloud reverse geocoding (`City`, `Region`, `Country`) with coarse IP fallback & battery-safe caching.
- **Operational Telemetry (`services/sheetsTelemetryService.ts`)**: Pushes anonymized login, onboarding, location, and health sync events to Google Sheets via Apps Script webhook with offline queuing.

---

## 🏗️ Monorepo, Backends & Integrations Architecture

```text
lumen-wellness-app (pnpm monorepo)
├── artifacts/
│   ├── mobile/                 # Expo 52 + React Native (Android/iOS/Web client -> Capacitor webDir)
│   ├── api-server/             # Node.js Express 5 API + Drizzle ORM + static client host
│   └── hosting/                # Firebase Hosting + Google OAuth -> lumen://oauth bridge (auth-callback.html)
├── android/                    # Native Capacitor Android project + 9 custom Java plugins/receivers
├── backend/                    # Python 3.13 Async FastAPI + SQLAlchemy 2.0 + PostgreSQL (pgvector) + Redis/Dramatiq + Claude AI Agents
├── lib/
│   ├── db/                     # Shared Drizzle ORM PostgreSQL schema
│   ├── api-spec/               # OpenAPI spec + Orval client codegen config
│   ├── api-zod/                # Shared Zod validation schemas & generated TypeScript types
│   ├── api-client-react/       # Generated TanStack React Query API hooks
│   └── integrations-anthropic-ai/ # Shared Anthropic AI integration helpers
└── scripts/
    └── google_apps_script_telemetry_and_otp.gs  # Google Apps Script (GmailApp OTP Mailer + Sheets Telemetry)
```

- **Python FastAPI Backend (`backend/`)**: Complete async FastAPI server with 19 API routers (`auth`, `profiles`, `dashboard`, `meals`, `workouts`, `sleep`, `hydration`, `screentime`, `glucose`, `vitals`, `bodymeasurements`, `medications`, `mentalwellness`, `goals`, `planner`, `reminders`, `intelligence`, `wearables`, `anthropic`), Anthropic Claude AI multi-agent orchestration (`Fitness`, `Nutrition`, `Router`), predictive service, Dramatiq + Redis background workers, and OpenTelemetry instrumentation.
- **Express 5 API Server (`artifacts/api-server/`)**: Lightweight TypeScript API server built with `esbuild`, serving `/api/*` endpoints via Drizzle ORM and hosting static client builds (`mobile/dist`).
- **Vercel Deployment Config (`vercel.json`)**: Routes `/api/*` traffic to the backend deployment (`https://lumen-wellness-app.onrender.com/api/:path*`) and falls back SPA routes to `index.html`.

---

## 🛠️ Technology Stack

| Layer | Technologies Used (Verified from Manifests) |
|---|---|
| **Mobile & Web UI** | Expo `~52.0.0`, React Native `0.76.9`, React `18.3.1`, TypeScript `^5.3.3`, Expo Router `~4.0.0`, `react-native-svg`, `lucide-react-native`, `react-native-reanimated` `~3.16.0` |
| **Native Android Runtime** | Capacitor `^6.2.0` (`@capacitor/core`, `@capacitor/android`), Custom Java Plugins (`StepCounter`, `WearableBle`, `DigitalWellbeing`, `LumenNotification`), Android SDK / Gradle |
| **Local Persistence** | `expo-sqlite` `~15.1.4`, custom SQLite + Web `localStorage` abstraction (`storage.ts`, `db.ts`) |
| **Client State & Networking** | `@tanstack/react-query` `^5.62.0`, Orval OpenAPI generated hooks, Zod |
| **AI & Intelligence** | Google Gemini API (Coach, Food Scanner, 3-Pillar Insights, Calendar Organizer), Anthropic Claude (`httpx` / backend AI agents) |
| **Google Cloud & Workspace** | Google OAuth 2.0, Google Calendar REST API v3, Google Apps Script (`GmailApp` OTP & Google Sheets Telemetry), Firebase Hosting |
| **Python Backend (`backend/`)** | Python `>=3.13`, FastAPI `>=0.111.0`, Uvicorn, SQLAlchemy `>=2.0.31`, AsyncPG, Alembic, PostgreSQL + `pgvector`, Redis + Dramatiq + APScheduler, OpenTelemetry |
| **Node API (`artifacts/api-server/`)** | Node.js 20+, Express `^5`, Drizzle ORM `^0.45.2`, Pino logger, `esbuild` |

---

## 🚀 Getting Started & Build Guide

### Prerequisites

- **Node.js 20+** and **pnpm 9+** (`pnpm@9.15.4`)
- **Python 3.13+** (for `backend/` FastAPI service)
- **Android Studio / Android SDK & JDK** (for native Android APK builds via Gradle)

### 1. Clone & Install Workspace Dependencies

```bash
git clone https://github.com/sayaklearner-prog/lumen-wellness-app.git
cd lumen-wellness-app
pnpm install
```

### 2. Configure Mobile Environment Variables

Create `artifacts/mobile/.env` and configure only the services you want enabled:

```env
EXPO_PUBLIC_GEMINI_API_KEY=your_gemini_api_key
EXPO_PUBLIC_API_URL=http://127.0.0.1:8000
EXPO_PUBLIC_SHEETS_WEBHOOK_URL=your_google_apps_script_web_app_url
EXPO_PUBLIC_OTP_WEBHOOK_URL=your_google_apps_script_otp_web_app_url
```

> [!WARNING]
> **Client Bundle Security:** Any variable prefixed with `EXPO_PUBLIC_` is bundled directly into the client application. Never place private admin secrets or database credentials in `EXPO_PUBLIC_` variables—apply API key domain/package restrictions in Google Cloud Console or proxy sensitive requests through your backend.

### 3. Google Cloud & Google Apps Script Setup (Optional Integrations)

- **Google Sign-In & Two-Way Google Calendar Sync**:
  1. In Google Cloud Console, enable the **Google Calendar API** and add the `https://www.googleapis.com/auth/calendar` scope on your OAuth consent screen.
  2. Configure an **OAuth 2.0 Web Client ID** with your Firebase Hosting callback URI (`auth-callback.html` from `artifacts/hosting/`), which forwards the OAuth hash parameters to the Android custom scheme `lumen://oauth`.
  3. Add authorized test users (or publish verification for production) so **Email OTP** and **Google Sign-In** accounts can authorize Google Calendar cleanly.
- **Email OTP & Sheets Telemetry (`scripts/google_apps_script_telemetry_and_otp.gs`)**:
  1. Open your Google Sheet → **Extensions → Apps Script**, paste `scripts/google_apps_script_telemetry_and_otp.gs`, authorize `GmailApp` & `SpreadsheetApp` permissions, and deploy as a **Web App**.
  2. Point `EXPO_PUBLIC_SHEETS_WEBHOOK_URL` / `EXPO_PUBLIC_OTP_WEBHOOK_URL` to your Web App `/exec` URL.

### 4. Run Mobile / Web Development & Typecheck

```bash
cd artifacts/mobile

# TypeScript verification
npx tsc -p tsconfig.json --noEmit

# Start Expo Dev Server (Web / Emulator / Expo Go)
npx expo start

# Export production Web bundle (dist/)
npx expo export --platform web --clear
```

### 5. Sync Assets & Build Android APK (Capacitor + Gradle)

```bash
# 1. Export latest mobile web bundle
cd "/path/to/lumen-wellness-app/artifacts/mobile"
npx tsc -p tsconfig.json --noEmit
npx expo export --platform web --clear

# 2. Sync Capacitor Android project & web assets
cd "/path/to/lumen-wellness-app"
npx cap sync android
rm -rf android/app/src/main/assets/public/*
cp -R artifacts/mobile/dist/* android/app/src/main/assets/public/

# 3. Build Debug APK with Gradle
cd android
./gradlew assembleDebug
```

> [!NOTE]
> Native step tracking, `AlarmManager` alarms, BLE wearable discovery, and Digital Wellbeing `UsageStatsManager` telemetry require real Android hardware and user-granted runtime/special permissions to function fully.

### 6. Run Backend Services (Optional)

**Option A — Python FastAPI Backend (`backend/`):**

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -e ".[dev]"

# Start FastAPI server (port 8000)
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Optional: Start Dramatiq worker (requires Redis)
dramatiq app.core.events
```

**Option B — Express 5 API Server (`artifacts/api-server/`):**

```bash
pnpm --filter @workspace/api-server dev
```

---

## 📁 Project Structure

```text
lumen-wellness-app/
├── android/                            # Native Android Capacitor wrapper & Java plugins
│   └── app/src/main/java/com/meshmind/lumen/
├── artifacts/
│   ├── api-server/                     # Node.js Express 5 API server
│   ├── hosting/                        # Firebase Hosting OAuth -> lumen:// deep-link callback
│   └── mobile/                         # Primary Expo + React Native app
│       ├── app/                        # Expo Router screens ((auth), (tabs), _layout, index)
│       ├── components/                 # LiveBioCore3D, HealthRings, Control Center, Drawer, Motion
│       ├── constants/                  # Design tokens & theme
│       ├── context/                    # SlideMenuContext & ControlCenterContext
│       ├── hooks/                      # useFitnessWatch, useHydration, useScreenTime, useWearableSync
│       └── services/                   # SQLite db, Clinical Engines, Gemini AI, Google Auth/Calendar, BLE, Alarms
├── assets/screenshots/                 # Showcase screenshots
├── backend/                            # Python 3.13 FastAPI + SQLAlchemy 2.0 + AI Agents
├── lib/                                # Shared Drizzle DB, OpenAPI specs, Zod types & React Query client
├── resources/                          # App icons & splash assets
├── scripts/                            # Google Apps Script OTP & Telemetry mailer + workspace scripts
├── capacitor.config.json               # Capacitor configuration (com.meshmind.lumen)
├── firebase.json                       # Firebase Hosting config
├── pnpm-workspace.yaml                 # Monorepo workspace & supply-chain security settings
├── vercel.json                         # Vercel deployment rewrite rules
└── README.md
```

---

## 🤝 Contributing, Privacy & License

### Contributing

1. Fork the repository and create a branch (`git checkout -b feature/your-feature`).
2. Keep changes focused and verify TypeScript (`npx tsc -p tsconfig.json --noEmit`) before committing.
3. Never commit `.env` files, API keys, keystore files, private Apps Script deployment URLs, or personal health records.

### Privacy Notice

Lumen stores personal logs locally via SQLite (`lumen_os.db`) / Web `localStorage`, while connected features (Gemini AI, Anthropic backend, Google Calendar API, Google Apps Script OTP/telemetry, BigDataCloud reverse geocoding) transmit only the payloads required for those opt-in integrations. Review storage, API key restrictions, and telemetry endpoints before production distribution.

### License

Licensed under the **MIT License** — see [`LICENSE`](LICENSE) for full details.

---

<div align="center">

## 👨‍💻 Author

**Sayak Mondal**  
GitHub: [@sayaklearner-prog](https://github.com/sayaklearner-prog) • Repository: [lumen-wellness-app](https://github.com/sayaklearner-prog/lumen-wellness-app)

**Built with 💚 to unify bio-intelligence, daily planning, and everyday clinical readiness.**

</div>
