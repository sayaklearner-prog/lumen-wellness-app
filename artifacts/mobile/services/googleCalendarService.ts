import {
  CachedGcalEventRecord,
  PlannerTaskRecord,
  deletePlannerTask,
  formatDateKey,
  getPendingSyncPlannerTasks,
  getPlannerTasksForRange,
  getProfileState,
  savePlannerTask,
  replaceCachedGcalEventsForRange,
} from "./db";
import { computeAndSaveDailySnapshot } from "./dailyHealthMetrics";
import {
  GcalRefreshRevokedError,
  GoogleCalendarConnection,
  ensureValidCalendarConnection,
  isCalendarTokenValid,
  saveCalendarConnection,
} from "./googleAuth";

// ============================================================================
// GOOGLE CALENDAR REST v3 TWO-WAY SYNC & DEDICATED 'LUMEN HEALTH' DIGEST
// ============================================================================

const GCAL_API_BASE = "https://www.googleapis.com/calendar/v3";
export const LUMEN_HEALTH_CALENDAR_NAME = "Lumen Health";

export class GcalAuthExpiredError extends Error {
  constructor(message = "Google Calendar authorization expired. Please reconnect.") {
    super(message);
    this.name = "GcalAuthExpiredError";
  }
}

export interface GcalSyncSummary {
  pulledEvents: number;
  pushedTasks: number;
  reconciledTasks: number;
  syncedDigest: boolean;
  tokenExpired: boolean;
  error?: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getLocalTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    if (/^(UTC|[A-Za-z_]+\/[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+)?)$/.test(tz)) {
      return tz;
    }
    return "UTC";
  } catch {
    return "UTC";
  }
}

export function normalizeDateKey(rawDate?: string | null): string {
  const raw = String(rawDate || "").trim();
  const ymdMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T|\s)/);
  if (ymdMatch) {
    const y = Number(ymdMatch[1]);
    const m = Number(ymdMatch[2]);
    const d = Number(ymdMatch[3]);
    if (y >= 1970 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const check = new Date(y, m - 1, d);
      if (check.getFullYear() === y && check.getMonth() === m - 1 && check.getDate() === d) {
        return `${y}-${pad2(m)}-${pad2(d)}`;
      }
    }
    return formatDateKey(new Date());
  }
  if (raw) {
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      return formatDateKey(parsed);
    }
  }
  return formatDateKey(new Date());
}

export function normalizeStartTime(rawTime?: string | null): string | undefined {
  const raw = String(rawTime || "").trim();
  if (!raw) return undefined;

  const amPmMatch = raw.match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i);
  if (amPmMatch) {
    let hh = Number(amPmMatch[1]);
    const mm = Math.min(59, Math.max(0, Number(amPmMatch[2])));
    const meridiem = amPmMatch[3]!.toLowerCase();
    if (hh === 12) hh = 0;
    if (meridiem === "pm") hh += 12;
    hh = Math.min(23, Math.max(0, hh));
    return `${pad2(hh)}:${pad2(mm)}`;
  }

  const hhmmMatch = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (hhmmMatch) {
    const hh = Math.min(23, Math.max(0, Number(hhmmMatch[1])));
    const mm = Math.min(59, Math.max(0, Number(hhmmMatch[2])));
    return `${pad2(hh)}:${pad2(mm)}`;
  }

  return undefined;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const safeKey = normalizeDateKey(dateKey);
  const [y, m, d] = safeKey.split("-").map(Number);
  const dt = new Date(y!, m! - 1, d! + deltaDays);
  return formatDateKey(dt);
}

function toLocalRfc3339(date: Date): string {
  const safe = isNaN(date.getTime()) ? new Date() : date;
  const tzOffsetMin = -safe.getTimezoneOffset();
  const sign = tzOffsetMin >= 0 ? "+" : "-";
  const absMin = Math.abs(tzOffsetMin);
  const offH = pad2(Math.floor(absMin / 60));
  const offM = pad2(absMin % 60);
  return `${safe.getFullYear()}-${pad2(safe.getMonth() + 1)}-${pad2(safe.getDate())}T${pad2(safe.getHours())}:${pad2(safe.getMinutes())}:00${sign}${offH}:${offM}`;
}

function parseTaskDateTimeBounds(
  dateKey: string,
  startTime: string,
  durationMinutes: number
): { startDateTime: string; endDateTime: string; timeZone: string } {
  const safeDate = normalizeDateKey(dateKey);
  const safeTime = normalizeStartTime(startTime) || "09:00";
  const [y, m, d] = safeDate.split("-").map(Number);
  const [hh, mm] = safeTime.split(":").map(Number);
  const parsedDur = Number(durationMinutes);
  const safeDur =
    Number.isFinite(parsedDur) && parsedDur > 0
      ? Math.min(720, Math.max(10, Math.round(parsedDur)))
      : 30;

  let start = new Date(y!, m! - 1, d!, Number.isFinite(hh) ? hh! : 9, Number.isFinite(mm) ? mm! : 0, 0);
  if (isNaN(start.getTime())) {
    start = new Date();
  }
  const end = new Date(start.getTime() + safeDur * 60000);
  return {
    startDateTime: toLocalRfc3339(start),
    endDateTime: toLocalRfc3339(end),
    timeZone: getLocalTimeZone(),
  };
}

async function gcalFetchRaw(
  accessToken: string,
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    return await fetch(`${GCAL_API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function gcalRequest<T = any>(
  conn: GoogleCalendarConnection,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  let res = await gcalFetchRaw(conn.accessToken, path, init);

  // If Google rejected the 1h token early (clock skew / early revocation), silently refresh once and retry
  if (res.status === 401 && conn.encryptedRefreshToken) {
    const refreshed = await requireValidConnection(true);
    conn.accessToken = refreshed.accessToken;
    conn.expiresAt = refreshed.expiresAt;
    if (refreshed.encryptedRefreshToken) {
      conn.encryptedRefreshToken = refreshed.encryptedRefreshToken;
    }
    res = await gcalFetchRaw(conn.accessToken, path, init);
  }

  if (res.status === 401 || res.status === 403) {
    let msg = "Google Calendar authorization expired or insufficient permissions.";
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) msg = errBody.error.message;
    } catch {}
    throw new GcalAuthExpiredError(msg);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = body?.error?.message || detail;
    } catch {}
    const err: any = new Error(`Google Calendar API error: ${detail}`);
    err.status = res.status;
    throw err;
  }

  return (await res.json()) as T;
}

async function requireValidConnection(
  forceRefresh: boolean = false
): Promise<GoogleCalendarConnection> {
  let conn: GoogleCalendarConnection | null = null;
  try {
    conn = await ensureValidCalendarConnection(forceRefresh);
  } catch (err: any) {
    if (err instanceof GcalRefreshRevokedError || err?.name === "GcalRefreshRevokedError") {
      throw new GcalAuthExpiredError(err.message);
    }
    throw err;
  }
  if (!conn) {
    throw new GcalAuthExpiredError();
  }
  return conn;
}

async function resolveConnection(
  connInput?: GoogleCalendarConnection
): Promise<GoogleCalendarConnection> {
  if (connInput && isCalendarTokenValid(connInput)) {
    return connInput;
  }
  return requireValidConnection();
}

/**
 * Ensures the dedicated emerald "Lumen Health" secondary Google Calendar exists
 * for this Google account and caches its calendarId locally.
 */
export async function ensureLumenHealthCalendar(
  connInput?: GoogleCalendarConnection
): Promise<{ calendarId: string; connection: GoogleCalendarConnection; allCalendars: any[] }> {
  const conn = await resolveConnection(connInput);

  // Fetch ALL calendars without minAccessRole filter so read-only Holiday & subscribed calendars appear too
  const listData = await gcalRequest<{ items?: any[] }>(
    conn,
    "/users/me/calendarList"
  );
  const items = Array.isArray(listData?.items) ? listData.items : [];

  const isWritable = (c: any) => c.accessRole === "owner" || c.accessRole === "writer";
  const existing =
    (conn.healthCalendarId && items.find((c) => c.id === conn.healthCalendarId && isWritable(c))) ||
    items.find(
      (c) =>
        isWritable(c) &&
        (c.summary || "").trim().toLowerCase() === LUMEN_HEALTH_CALENDAR_NAME.toLowerCase()
    );

  if (existing?.id) {
    if (conn.healthCalendarId !== existing.id) {
      const updated = { ...conn, healthCalendarId: existing.id };
      await saveCalendarConnection(updated);
      return { calendarId: existing.id, connection: updated, allCalendars: items };
    }
    return { calendarId: existing.id, connection: conn, allCalendars: items };
  }

  const created = await gcalRequest<{ id: string }>(conn, "/calendars", {
    method: "POST",
    body: JSON.stringify({
      summary: LUMEN_HEALTH_CALENDAR_NAME,
      description:
        "Automated daily Wellness Score, Steps, Nutrition Score & Sleep digests from Lumen Health OS.",
      timeZone: getLocalTimeZone(),
    }),
  });

  // Apply Lumen emerald color styling in user's calendar list (best effort)
  try {
    await gcalRequest(
      conn,
      `/users/me/calendarList/${encodeURIComponent(created.id)}?colorRgbFormat=true`,
      {
        method: "PATCH",
        body: JSON.stringify({
          backgroundColor: "#10b981",
          foregroundColor: "#ffffff",
          selected: true,
        }),
      }
    );
  } catch (err) {
    console.warn("Could not set emerald color on Lumen Health calendar:", err);
  }

  const updated = { ...conn, healthCalendarId: created.id };
  await saveCalendarConnection(updated);
  return {
    calendarId: created.id,
    connection: updated,
    allCalendars: [
      ...items,
      {
        id: created.id,
        summary: LUMEN_HEALTH_CALENDAR_NAME,
        accessRole: "owner",
        selected: true,
        backgroundColor: "#10b981",
      },
    ],
  };
}

function buildTaskEventBody(task: PlannerTaskRecord, isPatch: boolean = false) {
  const titlePrefix = task.completed ? "✓ " : "";
  const categoryLabel = task.category.charAt(0).toUpperCase() + task.category.slice(1);
  const notesParts = [
    task.notes?.trim(),
    `Lumen Category: ${categoryLabel} • Priority: ${task.priority.toUpperCase()}`,
    task.completed ? "Status: Completed" : "Status: Scheduled",
  ].filter(Boolean);

  const safeDate = normalizeDateKey(task.scheduledDate);
  const safeTime = normalizeStartTime(task.startTime);

  const base: Record<string, any> = {
    summary: `${titlePrefix}${task.title}`,
    description: notesParts.join("\n"),
    extendedProperties: {
      private: {
        lumenTaskId: task.id,
        lumenCategory: task.category,
        lumenPriority: task.priority,
        lumenCompleted: task.completed ? "1" : "0",
      },
    },
  };

  if (safeTime) {
    const { startDateTime, endDateTime, timeZone } = parseTaskDateTimeBounds(
      safeDate,
      safeTime,
      task.durationMinutes
    );
    // Explicitly null out `date` on PATCH so switching all-day -> timed never leaves both fields set
    base.start = isPatch
      ? { dateTime: startDateTime, timeZone, date: null }
      : { dateTime: startDateTime, timeZone };
    base.end = isPatch
      ? { dateTime: endDateTime, timeZone, date: null }
      : { dateTime: endDateTime, timeZone };
  } else {
    const nextDay = addDaysToDateKey(safeDate, 1);
    base.start = isPatch
      ? { date: safeDate, dateTime: null, timeZone: null }
      : { date: safeDate };
    base.end = isPatch
      ? { date: nextDay, dateTime: null, timeZone: null }
      : { date: nextDay };
  }

  return base;
}

/**
 * Creates or updates a single task in Google Calendar (Primary or Lumen Health).
 */
export async function pushTaskToGoogleCalendar(
  task: PlannerTaskRecord,
  connInput?: GoogleCalendarConnection
): Promise<PlannerTaskRecord> {
  if (!task.syncToGcal) return task;
  const conn = await resolveConnection(connInput);

  const isHealthDomain =
    task.category === "fitness" ||
    task.category === "nutrition" ||
    task.category === "mindfulness" ||
    task.category === "health";

  let targetCalId = task.gcalCalendarId || "primary";
  if (isHealthDomain && conn.healthCalendarId) {
    targetCalId = task.gcalCalendarId || conn.healthCalendarId;
  }

  const postBody = buildTaskEventBody(task, false);
  let remote: any;

  if (task.gcalEventId) {
    const patchBody = buildTaskEventBody(task, true);
    try {
      remote = await gcalRequest(
        conn,
        `/calendars/${encodeURIComponent(targetCalId)}/events/${encodeURIComponent(task.gcalEventId)}`,
        {
          method: "PATCH",
          body: JSON.stringify(patchBody),
        }
      );
    } catch (err: any) {
      if (err?.status === 400 || err?.status === 404 || err?.status === 410) {
        remote = await gcalRequest(
          conn,
          `/calendars/${encodeURIComponent(targetCalId)}/events`,
          {
            method: "POST",
            body: JSON.stringify(postBody),
          }
        );
      } else {
        throw err;
      }
    }
  } else {
    remote = await gcalRequest(
      conn,
      `/calendars/${encodeURIComponent(targetCalId)}/events`,
      {
        method: "POST",
        body: JSON.stringify(postBody),
      }
    );
  }

  const syncedTask: PlannerTaskRecord = {
    ...task,
    gcalEventId: remote?.id || task.gcalEventId,
    gcalCalendarId: targetCalId,
    syncStatus: "synced",
    updatedAt: remote?.updated || new Date().toISOString(),
  };
  await savePlannerTask(syncedTask);
  return syncedTask;
}

/**
 * Deletes a previously synced task event from Google Calendar (gracefully ignores 404/410).
 */
export async function deleteTaskFromGoogleCalendar(
  task: PlannerTaskRecord,
  connInput?: GoogleCalendarConnection
): Promise<void> {
  if (!task.gcalEventId) return;
  const conn = await resolveConnection(connInput);
  const calId = task.gcalCalendarId || "primary";

  try {
    await gcalRequest(
      conn,
      `/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(task.gcalEventId)}`,
      { method: "DELETE" }
    );
  } catch (err: any) {
    if (err?.status !== 404 && err?.status !== 410) {
      throw err;
    }
  }
}

/**
 * Builds and upserts one clean all-day Daily Health Digest event onto the
 * dedicated 'Lumen Health' secondary Google Calendar for `dateKey`.
 */
export async function syncDailyHealthDigestToGcal(
  dateKey: string = formatDateKey(),
  connInput?: GoogleCalendarConnection
): Promise<boolean> {
  const safeDateKey = normalizeDateKey(dateKey);
  const baseConn = await resolveConnection(connInput);
  const { calendarId: healthCalId, connection } = await ensureLumenHealthCalendar(baseConn);

  const [snapshot, profile] = await Promise.all([
    computeAndSaveDailySnapshot(safeDateKey),
    getProfileState(),
  ]);

  const stepTarget = profile?.dailyStepsTarget || 9000;
  const calTarget = profile?.dailyCalorieTarget || 2100;
  const proTarget = profile?.dailyProteinTarget || 110;
  const sleepTarget = profile?.dailySleepTargetHours || 8.0;

  const scoreStr = snapshot.overallScore > 0 ? `${snapshot.overallScore.toFixed(1)}/10` : "--";
  const stepsStr = snapshot.steps.toLocaleString();
  const sleepStr = snapshot.sleepHours > 0 ? `${snapshot.sleepHours.toFixed(1)}h` : "--";
  const nutritionScoreStr =
    snapshot.nutritionScore > 0 ? `${snapshot.nutritionScore.toFixed(1)}/10` : "--";

  const summary = `Lumen Health: ${scoreStr} • ${stepsStr} Steps • ${sleepStr} Sleep`;
  const description = [
    `LUMEN HEALTH OS — DAILY BIOMETRIC DIGEST (${safeDateKey})`,
    `────────────────────────────────────────`,
    `• Wellness Score:   ${scoreStr}`,
    `• Daily Steps:      ${stepsStr} / ${stepTarget.toLocaleString()} steps (${snapshot.distanceKm.toFixed(2)} km • ${Math.round(snapshot.activeCalories)} kcal active)`,
    `• Nutrition Score:  ${nutritionScoreStr} (${Math.round(snapshot.caloriesConsumed)}/${calTarget} kcal • P: ${Math.round(snapshot.proteinGrams)}/${proTarget}g | C: ${Math.round(snapshot.carbsGrams)}g | F: ${Math.round(snapshot.fatGrams)}g)`,
    `• Sleep Recovery:   ${sleepStr} / ${sleepTarget}h (Score: ${snapshot.sleepScore > 0 ? `${snapshot.sleepScore.toFixed(1)}/10` : "--"} • ${snapshot.sleepQuality || "Normal"})`,
    `• Hydration:        ${snapshot.hydrationMl} ml (${snapshot.hydrationCups} cups • Score: ${snapshot.hydrationScore > 0 ? `${snapshot.hydrationScore.toFixed(1)}/10` : "--"})`,
    snapshot.screenMinutes > 0
      ? `• Screen Wellbeing: ${snapshot.screenMinutes} min (Score: ${snapshot.screenScore.toFixed(1)}/10)`
      : null,
    ``,
    `Synced automatically to your dedicated Lumen Health calendar.`,
  ]
    .filter((line) => line !== null)
    .join("\n");

  const nextDayKey = addDaysToDateKey(safeDateKey, 1);
  const buildDigestPayload = (isPatch: boolean) => ({
    summary,
    description,
    start: isPatch
      ? { date: safeDateKey, dateTime: null, timeZone: null }
      : { date: safeDateKey },
    end: isPatch
      ? { date: nextDayKey, dateTime: null, timeZone: null }
      : { date: nextDayKey },
    transparency: "transparent",
    extendedProperties: {
      private: {
        lumenDigestDate: safeDateKey,
      },
    },
  });

  // Lookup existing digest event for this exact date (idempotent update, no spam)
  const search = await gcalRequest<{ items?: any[] }>(
    connection,
    `/calendars/${encodeURIComponent(healthCalId)}/events?privateExtendedProperty=${encodeURIComponent(`lumenDigestDate=${safeDateKey}`)}&singleEvents=true`
  );
  const existing = Array.isArray(search?.items)
    ? search.items.find((it) => it.status !== "cancelled")
    : null;

  if (existing?.id) {
    try {
      await gcalRequest(
        connection,
        `/calendars/${encodeURIComponent(healthCalId)}/events/${encodeURIComponent(existing.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify(buildDigestPayload(true)),
        }
      );
    } catch (err: any) {
      if (err?.status === 400 || err?.status === 404 || err?.status === 410) {
        await gcalRequest(
          connection,
          `/calendars/${encodeURIComponent(healthCalId)}/events`,
          {
            method: "POST",
            body: JSON.stringify(buildDigestPayload(false)),
          }
        );
      } else {
        throw err;
      }
    }
  } else {
    await gcalRequest(
      connection,
      `/calendars/${encodeURIComponent(healthCalId)}/events`,
      {
        method: "POST",
        body: JSON.stringify(buildDigestPayload(false)),
      }
    );
  }

  return true;
}

function mapRawGcalEvent(
  ev: any,
  calendarId: string,
  calendarName: string,
  isLumenHealth: boolean,
  isHoliday: boolean = false,
  calendarColor?: string
): CachedGcalEventRecord | null {
  if (!ev || !ev.id || ev.status === "cancelled") return null;

  const isAllDay = Boolean(ev.start?.date && !ev.start?.dateTime);
  const startIso = ev.start?.dateTime || (ev.start?.date ? `${ev.start.date}T00:00:00` : "");
  const endIso = ev.end?.dateTime || (ev.end?.date ? `${ev.end.date}T23:59:59` : startIso);

  let dateKey = ev.start?.date ? normalizeDateKey(ev.start.date) : "";
  if (!dateKey && ev.start?.dateTime) {
    const dt = new Date(ev.start.dateTime);
    if (!isNaN(dt.getTime())) {
      dateKey = formatDateKey(dt);
    }
  }
  if (!dateKey) return null;

  const priv = ev.extendedProperties?.private || {};

  return {
    id: `${calendarId}::${ev.id}`,
    calendarId,
    calendarName,
    isLumenHealth,
    isLumenDigest: Boolean(priv.lumenDigestDate),
    isHoliday,
    calendarColor,
    lumenTaskId: priv.lumenTaskId || undefined,
    summary: ev.summary || "(Untitled Event)",
    description: ev.description || undefined,
    location: ev.location || undefined,
    dateKey,
    startIso,
    endIso,
    isAllDay,
    htmlLink: ev.htmlLink || undefined,
    updatedAt: ev.updated || new Date().toISOString(),
  };
}

/**
 * Pulls events for [startDateKey, endDateKey] from Primary, Lumen Health,
 * subscribed Regional Holidays, and selected calendars, caches them offline,
 * and performs two-way reconciliation with local `planner_tasks`.
 */
export async function pullAndReconcileGoogleCalendar(
  startDateKey: string,
  endDateKey: string,
  connInput?: GoogleCalendarConnection
): Promise<{ pulledCount: number; reconciledCount: number; connection: GoogleCalendarConnection }> {
  const baseConn = await resolveConnection(connInput);
  const { calendarId: healthCalId, connection, allCalendars } =
    await ensureLumenHealthCalendar(baseConn);

  const safeRangeStart = normalizeDateKey(startDateKey);
  let safeRangeEnd = normalizeDateKey(endDateKey);
  if (safeRangeEnd < safeRangeStart) {
    safeRangeEnd = addDaysToDateKey(safeRangeStart, 35);
  }

  const [sy, sm, sd] = safeRangeStart.split("-").map(Number);
  const [ey, em, ed] = safeRangeEnd.split("-").map(Number);
  const startBoundsDt = new Date(sy!, sm! - 1, sd!, 0, 0, 0);
  const endBoundsDt = new Date(ey!, em! - 1, ed!, 23, 59, 59);
  const timeMin = encodeURIComponent(startBoundsDt.toISOString());
  const timeMax = encodeURIComponent(endBoundsDt.toISOString());

  interface TargetCalendar {
    id: string;
    name: string;
    isHealth: boolean;
    isHoliday: boolean;
    isWritable: boolean;
    color?: string;
  }

  const targetsById = new Map<string, TargetCalendar>();
  targetsById.set("primary", {
    id: "primary",
    name: "Primary Calendar",
    isHealth: false,
    isHoliday: false,
    isWritable: true,
    color: "#3b82f6",
  });

  if (healthCalId && healthCalId !== "primary") {
    targetsById.set(healthCalId, {
      id: healthCalId,
      name: LUMEN_HEALTH_CALENDAR_NAME,
      isHealth: true,
      isHoliday: false,
      isWritable: true,
      color: "#10b981",
    });
  }

  for (const cal of allCalendars) {
    if (!cal?.id) continue;
    const calIdLower = String(cal.id).toLowerCase();
    const summary = String(cal.summary || "Calendar");
    const isPrimary = Boolean(cal.primary);
    const isHolidayCal =
      calIdLower.includes("#holiday@group.v.calendar.google.com") ||
      summary.toLowerCase().includes("holiday");
    const isHealth = cal.id === healthCalId;

    if (isPrimary) {
      // Keep "primary" alias key, just enrich color if available
      const existingPrimary = targetsById.get("primary");
      if (existingPrimary && cal.backgroundColor) {
        existingPrimary.color = cal.backgroundColor;
      }
      continue;
    }

    if (cal.selected !== false || isHolidayCal || isHealth) {
      targetsById.set(cal.id, {
        id: cal.id,
        name: isHolidayCal ? summary : cal.summaryOverride || summary,
        isHealth,
        isHoliday: isHolidayCal,
        isWritable: cal.accessRole === "owner" || cal.accessRole === "writer",
        color: cal.backgroundColor || (isHolidayCal ? "#f59e0b" : undefined),
      });
    }
  }

  const fetchCal = async (target: TargetCalendar) => {
    const data = await gcalRequest<{ items?: any[] }>(
      connection,
      `/calendars/${encodeURIComponent(target.id)}/events?timeMin=${timeMin}&timeMax=${timeMax}&singleEvents=true&orderBy=startTime&maxResults=250`
    );
    const items = Array.isArray(data?.items) ? data.items : [];
    const mapped: CachedGcalEventRecord[] = [];
    for (const ev of items) {
      const rec = mapRawGcalEvent(
        ev,
        target.id,
        target.name,
        target.isHealth,
        target.isHoliday,
        target.color
      );
      if (rec) mapped.push(rec);
    }
    return { mapped, rawItems: target.isWritable ? items : [] };
  };

  const results = await Promise.allSettled(
    Array.from(targetsById.values()).map((target) => fetchCal(target))
  );

  const combinedCached: CachedGcalEventRecord[] = [];
  const writableRawItems: any[] = [];
  let authError: GcalAuthExpiredError | null = null;

  for (const res of results) {
    if (res.status === "fulfilled") {
      combinedCached.push(...res.value.mapped);
      writableRawItems.push(...res.value.rawItems);
    } else if (res.reason instanceof GcalAuthExpiredError) {
      authError = res.reason;
    }
  }

  if (combinedCached.length === 0 && authError) {
    throw authError;
  }

  await replaceCachedGcalEventsForRange(safeRangeStart, safeRangeEnd, combinedCached);

  // Two-way reconciliation for local synced tasks inside the pulled window
  const rawByEventId = new Map<string, any>();
  for (const ev of writableRawItems) {
    if (ev?.id) rawByEventId.set(ev.id, ev);
  }

  const localTasks = await getPlannerTasksForRange(safeRangeStart, safeRangeEnd, false);
  let reconciledCount = 0;

  for (const task of localTasks) {
    if (!task.syncToGcal || task.syncStatus !== "synced" || !task.gcalEventId) continue;

    const remote = rawByEventId.get(task.gcalEventId);
    if (!remote) {
      // Check if deleted or moved outside current window before taking action
      try {
        const calId = task.gcalCalendarId || "primary";
        const direct = await gcalRequest<any>(
          connection,
          `/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(task.gcalEventId)}`
        );
        if (direct?.status === "cancelled") {
          await deletePlannerTask(task.id);
          reconciledCount++;
        } else if (direct?.id) {
          // Moved outside window — reconcile updated fields
          rawByEventId.set(direct.id, direct);
        }
      } catch (err: any) {
        if (err?.status === 404 || err?.status === 410) {
          await deletePlannerTask(task.id);
          reconciledCount++;
        }
      }
      continue;
    }

    if (remote.status === "cancelled") {
      await deletePlannerTask(task.id);
      reconciledCount++;
      continue;
    }

    const remoteUpdatedMs = remote.updated ? new Date(remote.updated).getTime() : 0;
    const localUpdatedMs = task.updatedAt ? new Date(task.updatedAt).getTime() : 0;

    if (remoteUpdatedMs > localUpdatedMs + 2000) {
      const rawTitle = String(remote.summary || task.title).trim();
      const completedFromTitle = rawTitle.startsWith("✓ ");
      const cleanedTitle = completedFromTitle ? rawTitle.slice(2).trim() : rawTitle;
      const privDone = remote.extendedProperties?.private?.lumenCompleted;
      const completed = privDone !== undefined ? privDone === "1" : completedFromTitle || task.completed;

      let scheduledDate = task.scheduledDate;
      let startTime = task.startTime;
      let durationMinutes = task.durationMinutes;

      if (remote.start?.dateTime) {
        const sDt = new Date(remote.start.dateTime);
        if (!isNaN(sDt.getTime())) {
          scheduledDate = formatDateKey(sDt);
          startTime = `${pad2(sDt.getHours())}:${pad2(sDt.getMinutes())}`;
          if (remote.end?.dateTime) {
            const eDt = new Date(remote.end.dateTime);
            if (!isNaN(eDt.getTime())) {
              const diffMin = Math.round((eDt.getTime() - sDt.getTime()) / 60000);
              if (diffMin >= 5 && diffMin <= 720) durationMinutes = diffMin;
            }
          }
        }
      } else if (remote.start?.date) {
        scheduledDate = normalizeDateKey(remote.start.date);
        startTime = undefined;
      }

      await savePlannerTask({
        ...task,
        title: cleanedTitle || task.title,
        completed,
        scheduledDate,
        startTime,
        durationMinutes,
        updatedAt: remote.updated || new Date().toISOString(),
      });
      reconciledCount++;
    }
  }

  return {
    pulledCount: combinedCached.length,
    reconciledCount,
    connection,
  };
}

/**
 * Full two-way sync orchestrator:
 * 1. Push local pending creates/updates/deletes to Google Calendar
 * 2. Pull remote events & reconcile edits back into Lumen
 * 3. Upsert today / active-date biometric Daily Health Digest in 'Lumen Health'
 */
export async function runFullCalendarSync(
  startDateKey: string,
  endDateKey: string,
  digestDateKey: string = formatDateKey()
): Promise<GcalSyncSummary> {
  try {
    const conn = await requireValidConnection();
    const { connection } = await ensureLumenHealthCalendar(conn);

    // 1. Flush pending local task deletions & pushes
    const pending = await getPendingSyncPlannerTasks();
    let pushedTasks = 0;
    let firstTaskError: string | undefined;

    for (const task of pending) {
      try {
        if (task.syncStatus === "pending_delete") {
          await deleteTaskFromGoogleCalendar(task, connection);
          await deletePlannerTask(task.id);
          pushedTasks++;
        } else if (task.syncStatus === "pending_push" && task.syncToGcal) {
          await pushTaskToGoogleCalendar(task, connection);
          pushedTasks++;
        }
      } catch (taskErr: any) {
        if (
          taskErr instanceof GcalAuthExpiredError ||
          taskErr?.name === "GcalAuthExpiredError" ||
          taskErr?.name === "GcalTransientRefreshError"
        ) {
          throw taskErr;
        }
        console.warn("Task sync error:", task.id, taskErr?.message);
        if (!firstTaskError) {
          firstTaskError = taskErr?.message || "A task could not sync to Google Calendar.";
        }
      }
    }

    // 2. Upsert Daily Health Digest on 'Lumen Health' sub-calendar first so pull captures it
    const syncedDigest = await syncDailyHealthDigestToGcal(
      digestDateKey,
      connection
    );

    // 3. Pull remote events & reconcile two-way edits
    const pullRes = await pullAndReconcileGoogleCalendar(
      startDateKey,
      endDateKey,
      connection
    );

    await saveCalendarConnection({
      ...pullRes.connection,
      lastSyncAt: new Date().toISOString(),
    });

    return {
      pulledEvents: pullRes.pulledCount,
      pushedTasks,
      reconciledTasks: pullRes.reconciledCount,
      syncedDigest,
      tokenExpired: false,
      ...(firstTaskError ? { error: firstTaskError } : {}),
    };
  } catch (err: any) {
    if (err instanceof GcalAuthExpiredError || err?.name === "GcalAuthExpiredError") {
      return {
        pulledEvents: 0,
        pushedTasks: 0,
        reconciledTasks: 0,
        syncedDigest: false,
        tokenExpired: true,
        error: err.message,
      };
    }
    return {
      pulledEvents: 0,
      pushedTasks: 0,
      reconciledTasks: 0,
      syncedDigest: false,
      tokenExpired: false,
      error: err?.message || "Failed syncing with Google Calendar.",
    };
  }
}
