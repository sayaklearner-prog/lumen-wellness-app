import {
  getMeals,
  getWorkouts,
  getLatestSleep,
  getScreenTimeToday,
  getHydrationToday,
  getCoachMemories,
  saveCoachMemory,
  getProfileState,
  getPlannerTasksForRange,
  getCachedGcalEventsForRange,
  formatDateKey,
  CoachMemoryRecord,
  PlannerTaskRecord,
  CachedGcalEventRecord,
  MealRecord,
  WorkoutRecord,
  SleepRecord,
  ScreenTimeRecord,
  ProfileRecord,
} from "./db";
import { ClinicalProfile, getStoredClinicalProfile } from "./clinicalProfile";
import { fitnessWatchSensor } from "./fitnessWatchSensor";
import { getCalendarConnection, hasPersistentCalendarSession } from "./googleAuth";
import { addDaysToDateKey } from "./googleCalendarService";

export interface ScheduleTimelineItem {
  id: string;
  source: "google_calendar" | "holiday" | "lumen_planner";
  title: string;
  dateKey: string;
  startTime?: string;
  endTime?: string;
  isAllDay: boolean;
  category: string;
  priority?: string;
  completed?: boolean;
  calendarName?: string;
  location?: string;
  notes?: string;
  startMinutes?: number;
  endMinutes?: number;
}

export interface PlannerScheduleContext {
  currentDateKey: string;
  currentTimeStr: string;
  currentTime24: string;
  dayOfWeek: string;
  timeZone: string;
  googleConnected: boolean;
  googleEmail?: string;
  lastSyncAt?: string;
  happeningNow: ScheduleTimelineItem[];
  laterToday: ScheduleTimelineItem[];
  anytimeToday: ScheduleTimelineItem[];
  earlierToday: ScheduleTimelineItem[];
  todayHolidays: ScheduleTimelineItem[];
  upcomingDays: ScheduleTimelineItem[];
  freeWindowsToday: Array<{ startTime: string; endTime: string; minutes: number }>;
  summaryText: string;
}

export interface HealthContextModel {
  profile: {
    name: string;
    mode: string;
    calorieTarget: number;
    proteinTarget: number;
    sleepTarget: number;
    stepsTarget: number;
    clinical?: ClinicalProfile;
  };
  nutrition: {
    totalCalories: number;
    calorieTarget: number;
    calorieRemaining: number;
    totalProtein: number;
    proteinTarget: number;
    totalCarbs: number;
    totalFat: number;
    mealsCount: number;
    mealsList: Array<{ name: string; calories: number; mealType: string; protein: number }>;
  };
  activity: {
    steps: number;
    stepsTarget: number;
    stepsPercent: number;
    activeCaloriesBurned: number;
    workoutsCount: number;
    workoutsList: Array<{ type: string; duration: number; calories: number; intensity?: string }>;
  };
  sleep: {
    durationHours: number;
    targetHours: number;
    quality: string;
    deepSleepStr: string;
    remSleepStr: string;
    status: string;
  };
  screenTime: {
    screenMinutes: number;
    hoursStr: string;
    limitMinutes: number;
    limitHoursStr: string;
    status: string;
    focusMode: boolean;
    categories: {
      productivity: number;
      social: number;
      media: number;
      wellbeing: number;
    };
  };
  hydration: {
    cups: number;
    targetCups: number;
    ml: number;
  };
  planner: PlannerScheduleContext;
  memories: CoachMemoryRecord[];
  compiledTelemetrySnapshot: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function minsToTime24(mins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

function minsToTime12(mins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  const h24 = Math.floor(clamped / 60);
  const m = clamped % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${pad2(m)} ${suffix}`;
}

function formatIsoTime12(hhmm?: string): string {
  if (!hhmm) return "";
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  return minsToTime12(h * 60 + m);
}

function formatDayHeading(dateKey: string, todayKey: string): string {
  if (dateKey === todayKey) return "Today";
  if (dateKey === addDaysToDateKey(todayKey, 1)) return "Tomorrow";
  try {
    const [y, m, d] = dateKey.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  } catch {
    return dateKey;
  }
}

function formatScheduleItemLine(item: ScheduleTimelineItem): string {
  const timePart = item.isAllDay
    ? "All Day"
    : item.startTime && item.endTime
      ? `${formatIsoTime12(item.startTime)}–${formatIsoTime12(item.endTime)}`
      : item.startTime
        ? formatIsoTime12(item.startTime)
        : "Anytime";
  const tags: string[] = [];
  if (item.source === "holiday") tags.push("Holiday");
  else if (item.source === "google_calendar") tags.push(item.calendarName || "Google Calendar");
  else tags.push(`Planner • ${item.category}`);
  if (item.completed) tags.push("DONE");
  if (item.priority && item.priority !== "normal" && item.source === "lumen_planner") {
    tags.push(`${item.priority.toUpperCase()} priority`);
  }
  const loc = item.location ? ` @ ${item.location}` : "";
  return `• [${timePart}] ${item.title}${loc} (${tags.join(" | ")})`;
}

async function buildPlannerScheduleContext(now: Date): Promise<PlannerScheduleContext> {
  const todayKey = formatDateKey(now);
  const endKey = addDaysToDateKey(todayKey, 7);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const currentTime24 = minsToTime24(nowMinutes);
  const currentTimeStr = minsToTime12(nowMinutes);

  let dayOfWeek = "";
  let timeZone = "Local";
  try {
    dayOfWeek = now.toLocaleDateString("en-US", { weekday: "long" });
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local";
  } catch {}

  const [tasks, gcalEvents, conn] = await Promise.all([
    getPlannerTasksForRange(todayKey, endKey, false).catch(() => [] as PlannerTaskRecord[]),
    getCachedGcalEventsForRange(todayKey, endKey).catch(() => [] as CachedGcalEventRecord[]),
    getCalendarConnection().catch(() => null),
  ]);

  const googleConnected = Boolean(conn && hasPersistentCalendarSession(conn));

  const linkedTaskIds = new Set<string>();
  const gcalById = new Map<string, CachedGcalEventRecord>();
  for (const ev of gcalEvents) {
    if (ev.id) gcalById.set(ev.id, ev);
    if (ev.lumenTaskId) linkedTaskIds.add(ev.lumenTaskId);
  }

  const merged: ScheduleTimelineItem[] = [];

  for (const task of tasks) {
    let startMin: number | undefined;
    let endMin: number | undefined;
    let endTimeStr: string | undefined;

    if (task.startTime) {
      const [hh, mm] = task.startTime.split(":").map(Number);
      if (!Number.isNaN(hh) && !Number.isNaN(mm)) {
        startMin = hh * 60 + mm;
        endMin = startMin + Math.max(10, task.durationMinutes || 30);
        endTimeStr = minsToTime24(endMin);
      }
    }

    const linkedEv = task.gcalEventId ? gcalById.get(task.gcalEventId) : undefined;
    merged.push({
      id: task.id,
      source: "lumen_planner",
      title: task.title,
      dateKey: task.scheduledDate,
      startTime: task.startTime,
      endTime: endTimeStr,
      isAllDay: false,
      category: task.category,
      priority: task.priority,
      completed: task.completed,
      calendarName: linkedEv?.calendarName,
      notes: task.notes,
      startMinutes: startMin,
      endMinutes: endMin,
    });
  }

  for (const ev of gcalEvents) {
    if (ev.isLumenDigest) continue;
    if (ev.lumenTaskId && tasks.some((t) => t.id === ev.lumenTaskId)) continue;
    if (tasks.some((t) => t.gcalEventId && t.gcalEventId === ev.id)) continue;

    let startMin: number | undefined;
    let endMin: number | undefined;
    let startTimeStr: string | undefined;
    let endTimeStr: string | undefined;

    if (!ev.isAllDay && ev.startIso) {
      const sDt = new Date(ev.startIso);
      if (!Number.isNaN(sDt.getTime())) {
        startMin = sDt.getHours() * 60 + sDt.getMinutes();
        startTimeStr = minsToTime24(startMin);
        if (ev.endIso) {
          const eDt = new Date(ev.endIso);
          if (!Number.isNaN(eDt.getTime())) {
            const rawDiff = Math.round((eDt.getTime() - sDt.getTime()) / 60000);
            endMin = startMin + Math.max(15, Math.min(720, rawDiff || 30));
            endTimeStr = minsToTime24(endMin);
          }
        }
        if (endMin === undefined) {
          endMin = startMin + 30;
          endTimeStr = minsToTime24(endMin);
        }
      }
    }

    merged.push({
      id: ev.id,
      source: ev.isHoliday ? "holiday" : "google_calendar",
      title: ev.summary,
      dateKey: ev.dateKey,
      startTime: startTimeStr,
      endTime: endTimeStr,
      isAllDay: ev.isAllDay,
      category: ev.isHoliday ? "holiday" : ev.isLumenHealth ? "health" : "calendar",
      calendarName: ev.calendarName,
      location: ev.location,
      notes: ev.description,
      startMinutes: startMin,
      endMinutes: endMin,
    });
  }

  merged.sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
    if (a.isAllDay !== b.isAllDay) return a.isAllDay ? -1 : 1;
    const am = a.startMinutes ?? 24 * 60 + 1;
    const bm = b.startMinutes ?? 24 * 60 + 1;
    return am - bm;
  });

  const happeningNow: ScheduleTimelineItem[] = [];
  const laterToday: ScheduleTimelineItem[] = [];
  const anytimeToday: ScheduleTimelineItem[] = [];
  const earlierToday: ScheduleTimelineItem[] = [];
  const todayHolidays: ScheduleTimelineItem[] = [];
  const upcomingDays: ScheduleTimelineItem[] = [];

  for (const item of merged) {
    if (item.dateKey !== todayKey) {
      if (item.dateKey > todayKey) {
        upcomingDays.push(item);
      }
      continue;
    }

    if (item.source === "holiday") {
      todayHolidays.push(item);
      continue;
    }

    if (item.isAllDay || item.startMinutes === undefined) {
      if (item.completed) earlierToday.push(item);
      else anytimeToday.push(item);
      continue;
    }

    const endM = item.endMinutes ?? item.startMinutes + 30;
    if (item.completed) {
      earlierToday.push(item);
    } else if (item.startMinutes <= nowMinutes && nowMinutes < endM) {
      happeningNow.push(item);
    } else if (item.startMinutes > nowMinutes) {
      laterToday.push(item);
    } else {
      earlierToday.push(item);
    }
  }

  // Compute remaining free time blocks today (>= 20 min) from now through 23:00
  const freeWindowsToday: Array<{ startTime: string; endTime: string; minutes: number }> = [];
  const dayEndMin = 23 * 60;
  let cursor = Math.max(nowMinutes, 6 * 60);

  if (cursor < dayEndMin) {
    const busy = [...happeningNow, ...laterToday]
      .filter((i) => i.startMinutes !== undefined && i.endMinutes !== undefined)
      .map((i) => ({
        start: Math.max(cursor, i.startMinutes!),
        end: Math.min(dayEndMin, i.endMinutes!),
      }))
      .filter((b) => b.end > b.start)
      .sort((a, b) => a.start - b.start);

    for (const block of busy) {
      if (block.start - cursor >= 20) {
        freeWindowsToday.push({
          startTime: minsToTime12(cursor),
          endTime: minsToTime12(block.start),
          minutes: block.start - cursor,
        });
      }
      cursor = Math.max(cursor, block.end);
    }
    if (dayEndMin - cursor >= 20) {
      freeWindowsToday.push({
        startTime: minsToTime12(cursor),
        endTime: minsToTime12(dayEndMin),
        minutes: dayEndMin - cursor,
      });
    }
  }

  const upcomingLines = upcomingDays
    .slice(0, 28)
    .map((item) => `• ${formatDayHeading(item.dateKey, todayKey)} — ${formatScheduleItemLine(item).slice(2)}`);

  const summaryText = `CURRENT TIME: ${dayOfWeek}, ${todayKey} at ${currentTimeStr} (${timeZone})
GOOGLE CALENDAR SYNC: ${googleConnected ? `CONNECTED (${conn?.connectedEmail || "Account linked"}${conn?.lastSyncAt ? `, synced ${new Date(conn.lastSyncAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""})` : "NOT CONNECTED (showing local Lumen Planner tasks & cached events)"}
${todayHolidays.length > 0 ? `HOLIDAYS TODAY:\n${todayHolidays.map(formatScheduleItemLine).join("\n")}\n` : ""}
HAPPENING RIGHT NOW:
${happeningNow.length > 0 ? happeningNow.map(formatScheduleItemLine).join("\n") : "• Nothing active at this exact minute."}

UP NEXT / LATER TODAY:
${laterToday.length > 0 ? laterToday.map(formatScheduleItemLine).join("\n") : "• No remaining timed events/tasks later today."}

ALL-DAY / FLEXIBLE TASKS TODAY:
${anytimeToday.length > 0 ? anytimeToday.map(formatScheduleItemLine).join("\n") : "• None"}

FREE TIME WINDOWS REMAINING TODAY:
${freeWindowsToday.length > 0 ? freeWindowsToday.slice(0, 4).map((w) => `• ${w.startTime} – ${w.endTime} (${w.minutes}m open)`).join("\n") : "• Day schedule is nearly wrapped up / late night."}

EARLIER TODAY / COMPLETED:
${earlierToday.length > 0 ? earlierToday.slice(-6).map(formatScheduleItemLine).join("\n") : "• None"}

UPCOMING PLANS (NEXT 7 DAYS):
${upcomingLines.length > 0 ? upcomingLines.join("\n") : "• No upcoming events or tasks scheduled in the next 7 days."}`;

  return {
    currentDateKey: todayKey,
    currentTimeStr,
    currentTime24,
    dayOfWeek,
    timeZone,
    googleConnected,
    googleEmail: conn?.connectedEmail,
    lastSyncAt: conn?.lastSyncAt,
    happeningNow,
    laterToday,
    anytimeToday,
    earlierToday,
    todayHolidays,
    upcomingDays,
    freeWindowsToday,
    summaryText,
  };
}

/**
 * Builds the comprehensive, real-time Health Context Model
 * by aggregating data from all SQLite master database tables and Google Planner.
 */
export async function buildFullHealthContextModel(): Promise<HealthContextModel> {
  const now = new Date();
  const todayStr = formatDateKey(now);
  const [
    profileState,
    meals,
    workouts,
    latestSleep,
    screenTime,
    hydrationCups,
    memories,
    clinicalProfile,
    planner,
  ] = await Promise.all([
    getProfileState(),
    getMeals(todayStr),
    getWorkouts(todayStr),
    getLatestSleep(),
    getScreenTimeToday(),
    getHydrationToday(),
    getCoachMemories(),
    getStoredClinicalProfile(),
    buildPlannerScheduleContext(now),
  ]);

  // 1. Profile
  const profile = {
    name: profileState?.name || "User",
    mode: profileState?.mode || "standard",
    calorieTarget: profileState?.dailyCalorieTarget || 2100,
    proteinTarget: profileState?.dailyProteinTarget || 110,
    sleepTarget: profileState?.dailySleepTargetHours || 8.0,
    stepsTarget: profileState?.dailyStepsTarget || 9000,
    clinical: clinicalProfile,
  };

  // 2. Nutrition (already local-date filtered by getMeals)
  const totalCalories = meals.reduce((acc, m) => acc + (m.calories || 0), 0);
  const totalProtein = meals.reduce((acc, m) => acc + (m.proteinGrams || 0), 0);
  const totalCarbs = meals.reduce((acc, m) => acc + (m.carbsGrams || 0), 0);
  const totalFat = meals.reduce((acc, m) => acc + (m.fatGrams || 0), 0);

  const nutrition = {
    totalCalories: totalCalories,
    calorieTarget: profile.calorieTarget,
    calorieRemaining: Math.max(0, profile.calorieTarget - totalCalories),
    totalProtein: totalProtein,
    proteinTarget: profile.proteinTarget,
    totalCarbs: totalCarbs,
    totalFat: totalFat,
    mealsCount: meals.length,
    mealsList: meals.map((m) => ({
      name: m.name,
      calories: m.calories,
      mealType: m.mealType,
      protein: m.proteinGrams,
    })),
  };

  // 3. Activity
  const workoutBurn = workouts.reduce((acc, w) => acc + (w.caloriesBurned || 0), 0);
  const sensorSnap = fitnessWatchSensor.getSnapshot();
  const steps = Math.max(0, sensorSnap.dailySteps || 0);
  const stepsBurn = sensorSnap.dailyActiveCalories > 0 ? sensorSnap.dailyActiveCalories : Math.round(steps * 0.045);
  const totalActiveBurn = workoutBurn + stepsBurn;

  const activity = {
    steps,
    stepsTarget: profile.stepsTarget,
    stepsPercent: Math.min(100, Math.round((steps / profile.stepsTarget) * 100)),
    activeCaloriesBurned: totalActiveBurn,
    workoutsCount: workouts.length,
    workoutsList: workouts.map((w) => ({
      type: w.type,
      duration: w.durationMinutes,
      calories: w.caloriesBurned,
      intensity: w.intensity,
    })),
  };

  // 4. Sleep
  const sleepHours = latestSleep?.durationHours || 0;
  const sleepQuality = latestSleep?.quality || "Not logged";
  const sleep = {
    durationHours: sleepHours,
    targetHours: profile.sleepTarget,
    quality: sleepQuality,
    deepSleepStr: sleepHours > 0 ? `${Math.round(sleepHours * 0.22 * 10) / 10}h (22%)` : "0h",
    remSleepStr: sleepHours > 0 ? `${Math.round(sleepHours * 0.25 * 10) / 10}h (25%)` : "0h",
    status: sleepHours >= 7.5 ? "Optimal Rest" : sleepHours > 0 ? "Sleep Deficit" : "Not logged",
  };

  // 5. Screen Time & Digital Wellbeing
  const screenMins = screenTime?.screenMinutes || 0;
  const limitMins = screenTime?.limitMinutes || 240;
  const screenHours = Math.floor(screenMins / 60);
  const screenRemMins = screenMins % 60;

  const screen = {
    screenMinutes: screenMins,
    hoursStr: `${screenHours}h ${screenRemMins}m`,
    limitMinutes: limitMins,
    limitHoursStr: `${Math.floor(limitMins / 60)}h 00m`,
    status: screenMins <= limitMins ? "Balanced Usage" : "High Screen Strain",
    focusMode: screenTime?.focusMode || false,
    categories: {
      productivity: screenTime?.productivityMinutes || 0,
      social: screenTime?.socialMinutes || 0,
      media: screenTime?.mediaMinutes || 0,
      wellbeing: screenTime?.wellbeingMinutes || 0,
    },
  };

  // 6. Hydration
  const hydration = {
    cups: hydrationCups || 0,
    targetCups: 8,
    ml: (hydrationCups || 0) * 250,
  };

  // 7. Compile Human-Readable & Prompt Telemetry Snapshot
  const mealItemsSummary = nutrition.mealsList
    .map((m) => `• ${m.name} (${m.calories} kcal, ${m.protein}g protein, ${m.mealType})`)
    .join("\n");

  const workoutItemsSummary = activity.workoutsList
    .map((w) => `• ${w.type} (${w.duration} mins, ${w.calories} kcal)`)
    .join("\n");

  const memoryFactsSummary = memories
    .map((m) => `[${m.category.toUpperCase()}] ${m.keyFact}`)
    .join("\n");

  const compiledTelemetrySnapshot = `
--- LUMEN BIO-INTELLIGENCE TELEMETRY SNAPSHOT ---
User Profile: ${profile.name} | Active Health Mode: ${profile.mode.toUpperCase()}
Daily Calorie Target: ${profile.calorieTarget} kcal | Protein Target: ${profile.proteinTarget}g

1. NUTRITION TODAY:
- Consumed: ${nutrition.totalCalories} / ${nutrition.calorieTarget} kcal (${nutrition.calorieRemaining} kcal remaining)
- Macronutrients: Protein: ${nutrition.totalProtein}g (Goal: ${nutrition.proteinTarget}g), Carbs: ${nutrition.totalCarbs}g, Fat: ${nutrition.totalFat}g
- Logged Meals (${nutrition.mealsCount}):
${mealItemsSummary || "None logged yet."}

2. ACTIVITY & EXERCISE:
- Steps: ${activity.steps.toLocaleString()} / ${activity.stepsTarget.toLocaleString()} steps (${activity.stepsPercent}% of goal)
- Total Active Burn: ${activity.activeCaloriesBurned} kcal
- Completed Workouts:
${workoutItemsSummary || "None logged yet."}

3. SLEEP & RECOVERY:
- Last Sleep Duration: ${sleep.durationHours}h (Target: ${sleep.targetHours}h) - ${sleep.quality} (${sleep.status})
- Sleep Architecture: Deep: ${sleep.deepSleepStr}, REM: ${sleep.remSleepStr}

4. DIGITAL WELLBEING & SCREEN TIME:
- Total Phone Screen Time: ${screen.hoursStr} (Limit: ${screen.limitHoursStr} - ${screen.status})
- Focus Mode Active: ${screen.focusMode ? "YES" : "NO"}
- Categories: Productivity: ${screen.categories.productivity}m, Social: ${screen.categories.social}m, Media: ${screen.categories.media}m

5. HYDRATION:
- Water: ${hydration.cups} / ${hydration.targetCups} cups (${hydration.ml} ml)

6. GOOGLE CALENDAR & HEALTH PLANNER SCHEDULE:
${planner.summaryText}

7. PERSISTENT LONG-TERM MEMORIES & PREFERENCES:
${memoryFactsSummary || "None recorded yet."}
-------------------------------------------------`;

  return {
    profile,
    nutrition,
    activity,
    sleep,
    screenTime: screen,
    hydration,
    planner,
    memories,
    compiledTelemetrySnapshot,
  };
}

/**
 * Memory Extraction Engine
 * Inspects incoming user messages and automatically registers key dietary,
 * physical, scheduling, or medical preferences into the long-term memory store.
 */
export async function extractAndStoreMemories(
  userText: string,
  context: HealthContextModel
): Promise<CoachMemoryRecord | null> {
  const text = userText.toLowerCase();

  let detectedCategory: CoachMemoryRecord["category"] | null = null;
  let detectedFact: string | null = null;

  // 1. Dietary detection
  if (text.includes("i love") || text.includes("i prefer") || text.includes("i eat") || text.includes("i don't eat") || text.includes("allergic to") || text.includes("vegan") || text.includes("keto") || text.includes("fasting")) {
    detectedCategory = "nutrition";
    detectedFact = `User note: "${userText.trim()}"`;
  }
  // 2. Physical & injury detection
  else if (text.includes("my knee") || text.includes("my shoulder") || text.includes("my back") || text.includes("hurts") || text.includes("injury") || text.includes("sore")) {
    detectedCategory = "fitness";
    detectedFact = `Physical condition note: "${userText.trim()}"`;
  }
  // 3. Training & sports habits
  else if (text.includes("training for") || text.includes("marathon") || text.includes("gym") || text.includes("lifting") || text.includes("run every") || text.includes("rest day")) {
    detectedCategory = "fitness";
    detectedFact = `Fitness routine preference: "${userText.trim()}"`;
  }
  // 4. Sleep habits
  else if (text.includes("i wake up at") || text.includes("bedtime") || text.includes("trouble sleeping") || text.includes("insomnia")) {
    detectedCategory = "sleep";
    detectedFact = `Circadian rhythm preference: "${userText.trim()}"`;
  }
  // 5. Goals
  else if (text.includes("my goal is") || text.includes("want to lose") || text.includes("want to gain") || text.includes("target")) {
    detectedCategory = "goal";
    detectedFact = `Explicit health goal: "${userText.trim()}"`;
  }

  if (detectedCategory && detectedFact) {
    const newMemory: CoachMemoryRecord = {
      id: `mem-${Date.now()}`,
      category: detectedCategory,
      keyFact: detectedFact,
      source: "user_chat",
      confidence: 0.94,
      createdAt: new Date().toISOString(),
    };
    await saveCoachMemory(newMemory);
    return newMemory;
  }

  return null;
}

/**
 * Local Neural-Heuristic Context Model (Offline AI Engine)
 * Synthesizes hyper-personalized clinical wellness answers referencing
 * the exact telemetry figures across Nutrition, Sleep, Activity, and Screen Time.
 */
export function generateLocalCoachResponse(
  userMessage: string,
  context: HealthContextModel,
  history: Array<{ role: string; content: string }>
): string {
  const query = userMessage.toLowerCase();
  const p = context.profile;
  const n = context.nutrition;
  const a = context.activity;
  const s = context.sleep;
  const scr = context.screenTime;
  const hyd = context.hydration;
  const pl = context.planner;

  // 0. GOOGLE PLANNER & SCHEDULE ("NOW", "NEXT", "LATER", "CALENDAR", "PLANS")
  if (
    query.includes("schedule") ||
    query.includes("calendar") ||
    query.includes("planner") ||
    query.includes("plan") ||
    query.includes("upcoming") ||
    query.includes("later") ||
    query.includes("next") ||
    query.includes("right now") ||
    query.includes("what do i have") ||
    query.includes("agenda") ||
    query.includes("meeting") ||
    query.includes("holiday") ||
    query.includes("tomorrow") ||
    query.includes("this week") ||
    query.includes("free time") ||
    query.includes("task") ||
    query.includes("event")
  ) {
    const nowBlock =
      pl.happeningNow.length > 0
        ? pl.happeningNow.map(formatScheduleItemLine).join("\n")
        : "• Nothing active right now.";
    const laterBlock =
      pl.laterToday.length > 0
        ? pl.laterToday.map(formatScheduleItemLine).join("\n")
        : "• No timed plans left later today.";
    const anytimeBlock =
      pl.anytimeToday.length > 0
        ? `\n\n📌 **Flexible / All-Day Today**:\n${pl.anytimeToday.map(formatScheduleItemLine).join("\n")}`
        : "";
    const holidayBlock =
      pl.todayHolidays.length > 0
        ? `\n\n🎉 **Holidays Today**:\n${pl.todayHolidays.map(formatScheduleItemLine).join("\n")}`
        : "";
    const upcomingBlock =
      pl.upcomingDays.length > 0
        ? pl.upcomingDays
            .slice(0, 8)
            .map((item) => `• **${formatDayHeading(item.dateKey, pl.currentDateKey)}** — ${formatScheduleItemLine(item).slice(2)}`)
            .join("\n")
        : "• No upcoming events or tasks scheduled in the next 7 days.";
    const openWindowHint =
      pl.freeWindowsToday.length > 0
        ? `Best remaining open block today: **${pl.freeWindowsToday[0].startTime} – ${pl.freeWindowsToday[0].endTime}** (${pl.freeWindowsToday[0].minutes}m open) — ideal for a focused workout, meal prep, or wind-down.`
        : "Your timed blocks for today are nearly complete — prioritize sleep recovery tonight.";

    return (
      `Here is your live **Google Calendar & Health Planner Schedule** as of **${pl.currentTimeStr}** (${pl.dayOfWeek}):\n\n` +
      `⏱️ **Happening Right Now**:\n${nowBlock}\n\n` +
      `⏭️ **Up Next / Later Today**:\n${laterBlock}` +
      `${anytimeBlock}${holidayBlock}\n\n` +
      `📅 **Upcoming (Next 7 Days)**:\n${upcomingBlock}\n\n` +
      `💡 **Coach Scheduling Insight**:\n${openWindowHint}`
    );
  }

  // 1. NUTRITION & CALORIE / PROTEIN INQUIRIES
  if (
    query.includes("nutrition") ||
    query.includes("calorie") ||
    query.includes("protein") ||
    query.includes("eat") ||
    query.includes("meal") ||
    query.includes("food") ||
    query.includes("diet") ||
    query.includes("hungry") ||
    query.includes("carb")
  ) {
    const proteinDelta = Math.max(0, p.proteinTarget - n.totalProtein);
    const mealListPreview = n.mealsList.map((m) => `• **${m.name}** (${m.calories} kcal, ${m.protein}g protein)`).join("\n");

    let advice = "";
    if (proteinDelta > 20) {
      advice = `You are currently **${proteinDelta}g under** your protein target (${n.totalProtein}g of ${p.proteinTarget}g). To protect lean muscle synthesis, consider adding a Greek yogurt with berries or a grilled chicken breast for your next meal.`;
    } else {
      advice = `Your protein intake is in a prime range (${n.totalProtein}g / ${p.proteinTarget}g). Great job maintaining amino acid availability!`;
    }

    return (
      `Here is your **Nutrition Telemetry Analysis** for today, ${p.name}:\n\n` +
      `• **Total Intake**: **${n.totalCalories} kcal** / ${n.calorieTarget} kcal target\n` +
      `• **Remaining Caloric Budget**: **${n.calorieRemaining} kcal**\n` +
      `• **Macronutrients**: **${n.totalProtein}g** Protein | **${n.totalCarbs}g** Carbs | **${n.totalFat}g** Fat\n\n` +
      `**Logged Meals Today**:\n${mealListPreview}\n\n` +
      `💡 **Clinical Recommendation (${p.mode.toUpperCase()} Mode)**:\n${advice}`
    );
  }

  // 2. SLEEP & RECOVERY INQUIRIES
  if (
    query.includes("sleep") ||
    query.includes("tired") ||
    query.includes("rest") ||
    query.includes("recovery") ||
    query.includes("nap") ||
    query.includes("wake") ||
    query.includes("bed") ||
    query.includes("circadian")
  ) {
    const screenWarning =
      scr.screenMinutes > 180
        ? `Note: You have accumulated **${scr.hoursStr}** of screen time today. I recommend setting your device to Night Shift or activating **Focus Mode** at least 45 minutes prior to sleep.`
        : `Your screen time is well-controlled today at **${scr.hoursStr}**, which bodes well for natural melatonin release.`;

    return (
      `Here is your **Sleep & Recovery Report**, ${p.name}:\n\n` +
      `• **Last Sleep Duration**: **${s.durationHours} hours** (${s.quality} Quality)\n` +
      `• **Sleep Target**: ${s.targetHours} hours (${s.status})\n` +
      `• **Architecture**: Deep Sleep: **${s.deepSleepStr}** | REM Sleep: **${s.remSleepStr}**\n\n` +
      `🌙 **Circadian Guidance**:\n` +
      `${screenWarning}\n\n` +
      `To optimize your recovery tonight, aim for bedtime around **22:30** and keep your room temperature cool (around 18-20°C / 65-68°F).`
    );
  }

  // 3. WORKOUT & ACTIVITY INQUIRIES
  if (
    query.includes("workout") ||
    query.includes("exercise") ||
    query.includes("activity") ||
    query.includes("step") ||
    query.includes("run") ||
    query.includes("gym") ||
    query.includes("burn") ||
    query.includes("train")
  ) {
    const stepsRemaining = Math.max(0, a.stepsTarget - a.steps);
    const workoutSummary = a.workoutsList.map((w) => `• **${w.type}** (${w.duration} min, **${w.calories} kcal** burned)`).join("\n");

    return (
      `Here is your **Movement & Activity Telemetry**, ${p.name}:\n\n` +
      `• **Step Count**: **${a.steps.toLocaleString()}** / ${a.stepsTarget.toLocaleString()} steps (**${a.stepsPercent}%**)\n` +
      `• **Total Active Burn**: **${a.activeCaloriesBurned} kcal**\n` +
      `• **Completed Workouts** (${a.workoutsCount}):\n${workoutSummary}\n\n` +
      `⚡ **Training Recommendation**:\n` +
      (stepsRemaining > 0
        ? `You have **${stepsRemaining.toLocaleString()} steps** remaining to hit your 9,000 baseline. A brisk 20-minute post-dinner walk will lock in your streak and aid postprandial glucose uptake.`
        : `You have surpassed your daily step goal! Maintain hydration (${hyd.cups}/8 cups so far) and perform gentle stretching before bed.`)
    );
  }

  // 4. SCREEN TIME & DIGITAL WELLBEING INQUIRIES
  if (
    query.includes("screen") ||
    query.includes("phone") ||
    query.includes("digital wellbeing") ||
    query.includes("focus") ||
    query.includes("notification") ||
    query.includes("distraction")
  ) {
    return (
      `Here is your **Digital Wellbeing Telemetry**, ${p.name}:\n\n` +
      `• **Today's Screen Time**: **${scr.hoursStr}** (Daily Limit: ${scr.limitHoursStr})\n` +
      `• **Status**: **${scr.status}**\n` +
      `• **Focus Mode**: ${scr.focusMode ? "🟢 Active" : "⚪ Off"}\n\n` +
      `📊 **App Category Telemetry**:\n` +
      `• 💼 Productivity: **${scr.categories.productivity}m**\n` +
      `• 💬 Social & Messaging: **${scr.categories.social}m**\n` +
      `• 🎬 Media & Streaming: **${scr.categories.media}m**\n` +
      `• ⚡ Lumen Health: **${scr.categories.wellbeing}m**\n\n` +
      `💡 **Focus Prescription**:\n` +
      `Keep high-stimulus social feeds limited during your peak afternoon deep-work blocks to prevent dopamine fatigue.`
    );
  }

  // 5. HYDRATION INQUIRIES
  if (query.includes("water") || query.includes("hydrat") || query.includes("drink")) {
    const cupsLeft = Math.max(0, hyd.targetCups - hyd.cups);
    return (
      `💧 **Hydration Status**:\n\n` +
      `• Logged today: **${hyd.cups} cups** (${hyd.ml} ml)\n` +
      `• Daily target: **${hyd.targetCups} cups** (2,000 ml)\n\n` +
      (cupsLeft > 0
        ? `You have **${cupsLeft} cups** left to hit optimal cellular hydration today. Drink a full glass right now with a pinch of electrolytes!`
        : `You have achieved your hydration goal for today! Excellent work keeping blood volume and digestion optimal.`)
    );
  }

  // 6. GENERAL BIO-INTELLIGENCE SUMMARY / CHECK-IN / OVERVIEW
  if (
    query.includes("summary") ||
    query.includes("how am i doing") ||
    query.includes("overview") ||
    query.includes("score") ||
    query.includes("hello") ||
    query.includes("hi") ||
    query.includes("hey") ||
    query.includes("check in")
  ) {
    const nextPlanLine =
      pl.happeningNow.length > 0
        ? `⏱️ **Now**: **${pl.happeningNow[0].title}** (until ${formatIsoTime12(pl.happeningNow[0].endTime) || "done"})`
        : pl.laterToday.length > 0
          ? `📅 **Next Up**: **${pl.laterToday[0].title}** at ${formatIsoTime12(pl.laterToday[0].startTime)}`
          : `📅 **Schedule**: ${pl.anytimeToday.length > 0 ? `${pl.anytimeToday.length} flexible task(s) today` : "No timed events remaining today"}`;

    return (
      `Hello ${p.name}! Here is your unified **Lumen Bio-Intelligence Overview**:\n\n` +
      `🥗 **Nutrition**: **${n.totalCalories}** / ${n.calorieTarget} kcal (${n.totalProtein}g protein)\n` +
      `🏃 **Activity**: **${a.steps.toLocaleString()}** steps • **${a.activeCaloriesBurned} kcal** active burn\n` +
      `🌙 **Sleep**: **${s.durationHours}h** (${s.quality} restoration)\n` +
      `📱 **Screen**: **${scr.hoursStr}** (${scr.status})\n` +
      `💧 **Water**: **${hyd.cups}** / 8 cups\n` +
      `${nextPlanLine}\n\n` +
      `🎯 **Coach Insight**:\n` +
      `Your physical momentum is steady today. Focus on closing your hydration target and organizing your next blocks smoothly in ${p.mode.toUpperCase()} mode!`
    );
  }

  // 7. DEFAULT PERSONALIZED ADVICE (Referencing Memories & Goals)
  const memoryReference =
    context.memories.length > 0
      ? `\n\n🧠 *Referenced Memory Vector: ${context.memories[0].keyFact}*`
      : "";

  return (
    `I hear you, ${p.name}. Based on your current health telemetry (**${n.totalCalories} kcal consumed**, **${a.steps.toLocaleString()} steps taken**, and **${s.durationHours}h sleep**):\n\n` +
    `Every health metric you log feeds directly into my Memory Engine so we can calibrate your routine. What specific area would you like to optimize right now — nutrition, workout progression, or wind-down recovery?` +
    memoryReference
  );
}
