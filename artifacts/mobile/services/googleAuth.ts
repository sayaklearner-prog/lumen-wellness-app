import { Platform } from "react-native";
import { LUMEN_APPS_SCRIPT_URL } from "@/services/sheetsTelemetryService";
import { storage } from "@/services/storage";
import { getProfileState, saveProfileState, setKV, getKV } from "@/services/db";

export interface GoogleUser {
  id: string; // Google user sub ID
  email: string;
  name: string;
  givenName?: string;
  familyName?: string;
  photoUrl?: string;
  provider: "google";
  signedInAt: string;
}

// User's Official Google Cloud OAuth Client ID
export const GOOGLE_CLIENT_ID = "949098534684-o0kfrlmr8coj9jjcc7m17rkgu5lkach5.apps.googleusercontent.com";

// Hosted Auth Bridge URL on verified Firebase project
export const OAUTH_HOSTED_REDIRECT_URI = "https://lumen-os-4e785.web.app/auth-callback.html";

export const CALENDAR_OAUTH_STATE = "calendar_connect";
export const GOOGLE_CALENDAR_SCOPE = "openid email https://www.googleapis.com/auth/calendar";

export interface GoogleCalendarConnection {
  accessToken: string;
  expiresAt: number; // Epoch milliseconds
  encryptedRefreshToken?: string;
  needsReconnect?: boolean;
  connectedEmail: string;
  connectedName?: string;
  healthCalendarId?: string;
  autoSyncDigest: boolean;
  connectedAt: string;
  lastSyncAt?: string;
}

const GCAL_CONNECTION_STORAGE_KEY = "lumen_gcal_connection_v1";
const GCAL_PKCE_STATE_STORAGE_KEY = "lumen_gcal_pkce_state_v1";
const GCAL_AUTH_TIMEOUT_MS = 25000;

function getGcalAuthWebhookUrl(): string {
  return process.env.EXPO_PUBLIC_GCAL_AUTH_URL || LUMEN_APPS_SCRIPT_URL;
}

interface StoredPkceState {
  codeVerifier: string;
  redirectUri: string;
  createdAt: number;
}

export class GcalRefreshRevokedError extends Error {
  constructor(message = "Google Calendar access was revoked or expired. Please reconnect.") {
    super(message);
    this.name = "GcalRefreshRevokedError";
  }
}

export class GcalTransientRefreshError extends Error {
  constructor(message = "Could not reach Lumen server to refresh Google Calendar session.") {
    super(message);
    this.name = "GcalTransientRefreshError";
  }
}

let inFlightRefreshPromise: Promise<GoogleCalendarConnection | null> | null = null;
const inFlightCodeExchanges = new Map<string, Promise<GoogleCalendarConnection | null>>();
const completedCodeExchanges = new Map<string, GoogleCalendarConnection>();

const BASE64_URL_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function encodeBase64Url(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!;
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1]! : 0;
    const b2 = hasB2 ? bytes[i + 2]! : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;

    out += BASE64_URL_CHARS[(triplet >>> 18) & 0x3f];
    out += BASE64_URL_CHARS[(triplet >>> 12) & 0x3f];
    if (hasB1) out += BASE64_URL_CHARS[(triplet >>> 6) & 0x3f];
    if (hasB2) out += BASE64_URL_CHARS[triplet & 0x3f];
  }
  return out;
}

function getRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof globalThis !== "undefined" && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
  }
  for (let i = 0; i < length; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

function asciiToBytes(input: string): Uint8Array {
  const bytes = new Uint8Array(input.length);
  for (let i = 0; i < input.length; i++) {
    bytes[i] = input.charCodeAt(i) & 0xff;
  }
  return bytes;
}

// Pure-JS RFC 6234 SHA-256 fallback so PKCE S256 works reliably even on HTTP Capacitor WebViews
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Sync(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (n: number, bits: number) => (n >>> bits) | (n << (32 - bits));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e!, 6) ^ rotr(e!, 11) ^ rotr(e!, 25);
      const ch = (e! & f!) ^ (~e! & g!);
      const temp1 = (hh! + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a!, 2) ^ rotr(a!, 13) ^ rotr(a!, 22);
      const maj = (a! & b!) ^ (a! & c!) ^ (b! & c!);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d! + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0]! + a!) >>> 0;
    h[1] = (h[1]! + b!) >>> 0;
    h[2] = (h[2]! + c!) >>> 0;
    h[3] = (h[3]! + d!) >>> 0;
    h[4] = (h[4]! + e!) >>> 0;
    h[5] = (h[5]! + f!) >>> 0;
    h[6] = (h[6]! + g!) >>> 0;
    h[7] = (h[7]! + hh!) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) {
    outView.setUint32(i * 4, h[i]!, false);
  }
  return out;
}

async function computePkceChallenge(codeVerifier: string): Promise<string> {
  const bytes = asciiToBytes(codeVerifier);
  try {
    if (typeof globalThis !== "undefined" && globalThis.crypto?.subtle?.digest) {
      const digestBuffer = await globalThis.crypto.subtle.digest("SHA-256", bytes.buffer as ArrayBuffer);
      return encodeBase64Url(new Uint8Array(digestBuffer));
    }
  } catch {
    // Fall back to deterministic pure-JS SHA-256 when WebCrypto is restricted (e.g. non-HTTPS origin)
  }
  return encodeBase64Url(sha256Sync(bytes));
}

async function savePkceState(pkce: StoredPkceState): Promise<void> {
  const raw = JSON.stringify(pkce);
  try {
    await storage.setItem(GCAL_PKCE_STATE_STORAGE_KEY, raw);
  } catch {}
  try {
    await setKV(GCAL_PKCE_STATE_STORAGE_KEY, raw);
  } catch {}
  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(GCAL_PKCE_STATE_STORAGE_KEY, raw);
    } catch {}
  }
}

async function consumePkceState(): Promise<StoredPkceState | null> {
  let raw: string | null = null;
  try {
    raw = await storage.getItem(GCAL_PKCE_STATE_STORAGE_KEY);
  } catch {}
  if (!raw) {
    try {
      raw = await getKV(GCAL_PKCE_STATE_STORAGE_KEY);
    } catch {}
  }
  if (!raw && Platform.OS === "web" && typeof localStorage !== "undefined") {
    try {
      raw = localStorage.getItem(GCAL_PKCE_STATE_STORAGE_KEY);
    } catch {}
  }

  try {
    await storage.removeItem(GCAL_PKCE_STATE_STORAGE_KEY);
  } catch {}
  try {
    await setKV(GCAL_PKCE_STATE_STORAGE_KEY, "");
  } catch {}
  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    try {
      localStorage.removeItem(GCAL_PKCE_STATE_STORAGE_KEY);
    } catch {}
  }

  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredPkceState;
    if (parsed?.codeVerifier && parsed?.redirectUri) {
      return parsed;
    }
  } catch {}
  return null;
}

async function postAppsScriptGcalJson<T = any>(
  action: "gcal_exchange" | "gcal_refresh" | "gcal_revoke",
  payload: Record<string, unknown>,
  timeoutMs: number = GCAL_AUTH_TIMEOUT_MS
): Promise<{ ok: boolean; data: T }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(getGcalAuthWebhookUrl(), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, ...payload }),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as any;
    const ok = Boolean(res.ok && data?.success === true);
    return { ok, data: data as T };
  } finally {
    clearTimeout(timer);
  }
}

function emitCalendarSessionUpdated(conn: GoogleCalendarConnection | null): void {
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent("lumenCalendarSessionUpdated", { detail: conn }));
    } catch {}
  }
}

function emitCalendarAuthError(message: string): void {
  if (typeof window !== "undefined") {
    try {
      (window as any).__lumenPendingCalendarError = message;
      window.dispatchEvent(new CustomEvent("lumenCalendarAuthError", { detail: message }));
    } catch {}
  }
}

export function consumePendingCalendarAuthError(): string | null {
  if (typeof window === "undefined") return null;
  const msg = (window as any).__lumenPendingCalendarError;
  if (typeof msg === "string" && msg.length > 0) {
    delete (window as any).__lumenPendingCalendarError;
    return msg;
  }
  return null;
}

export function consumePendingNativeOAuthUrl(): string | null {
  if (typeof window === "undefined") return null;
  const url = (window as any).__lumenPendingOAuthUrl;
  if (typeof url === "string" && url.length > 0) {
    delete (window as any).__lumenPendingOAuthUrl;
    return url;
  }
  return null;
}

/**
 * Returns the configured redirect URI based on current runtime
 */
export function getGoogleRedirectUri(): string {
  if (Platform.OS === "web" && typeof window !== "undefined" && window.location?.origin) {
    const origin = window.location.origin.replace(/\/+$/, "");
    // If running in development web server or live hosted web (not Capacitor Android webview)
    if (
      origin.includes("localhost:8081") ||
      origin.includes("127.0.0.1:8081") ||
      origin.includes("lumen-os-4e785")
    ) {
      return origin;
    }
  }
  // Mobile app (Android / Capacitor localhost): redirect through hosted Firebase auth bridge
  return OAUTH_HOSTED_REDIRECT_URI;
}

/**
 * Builds the official Google OAuth 2.0 authorization URL
 * pointing directly to accounts.google.com in the browser
 */
export function buildGoogleOAuthUrl(customRedirectUri?: string): string {
  const redirectUri = customRedirectUri || getGoogleRedirectUri();
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "token id_token",
    scope: "openid profile email",
    nonce: String(Date.now()),
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

function splitQueryAndHashParams(urlOrHash: string): {
  queryParams: URLSearchParams;
  hashParams: URLSearchParams;
} {
  let queryStr = "";
  let hashStr = "";
  const qIdx = urlOrHash.indexOf("?");
  const hIdx = urlOrHash.indexOf("#");

  if (qIdx !== -1) {
    queryStr =
      hIdx !== -1 && hIdx > qIdx
        ? urlOrHash.substring(qIdx + 1, hIdx)
        : urlOrHash.substring(qIdx + 1);
  }
  if (hIdx !== -1) {
    hashStr = urlOrHash.substring(hIdx + 1);
  }
  if (qIdx === -1 && hIdx === -1) {
    queryStr = urlOrHash;
  }

  return {
    queryParams: new URLSearchParams(queryStr),
    hashParams: new URLSearchParams(hashStr),
  };
}

/**
 * Checks whether an OAuth redirect URL/hash belongs to Google Calendar linking
 * (as opposed to full app sign-in/sign-up).
 */
export function isCalendarOAuthUrl(urlOrHash: string): boolean {
  if (!urlOrHash) return false;
  try {
    const { queryParams, hashParams } = splitQueryAndHashParams(urlOrHash);
    return (
      queryParams.get("state") === CALENDAR_OAUTH_STATE ||
      hashParams.get("state") === CALENDAR_OAUTH_STATE
    );
  } catch {
    return false;
  }
}

/**
 * Builds a Google OAuth 2.0 Authorization Code + PKCE S256 URL requesting offline
 * Google Calendar access without overwriting the active Lumen login session.
 */
export async function buildGoogleCalendarOAuthUrl(
  loginHint?: string,
  customRedirectUri?: string
): Promise<string> {
  const redirectUri = customRedirectUri || getGoogleRedirectUri();
  const codeVerifier = encodeBase64Url(getRandomBytes(48));
  const codeChallenge = await computePkceChallenge(codeVerifier);

  await savePkceState({
    codeVerifier,
    redirectUri,
    createdAt: Date.now(),
  });

  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    scope: GOOGLE_CALENDAR_SCOPE,
    state: CALENDAR_OAUTH_STATE,
    include_granted_scopes: "true",
    prompt: loginHint ? "consent" : "consent select_account",
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });
  if (loginHint && loginHint.includes("@")) {
    params.set("login_hint", loginHint.trim());
  }
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function isEligibleForGoogleCalendar(): Promise<{
  eligible: boolean;
  provider: "google" | "email_otp" | "guest";
}> {
  try {
    let provider = await storage.getItem("lumen_auth_provider");
    if (!provider && Platform.OS === "web" && typeof localStorage !== "undefined") {
      provider = localStorage.getItem("lumen_auth_provider");
    }

    if (provider === "google") {
      return { eligible: true, provider: "google" };
    }
    if (provider === "email_otp") {
      return { eligible: true, provider: "email_otp" };
    }
    if (provider === "guest") {
      return { eligible: false, provider: "guest" };
    }

    // Legacy fallback for previously authenticated Email OTP / Google users
    const googleUser = await getStoredGoogleUser();
    if (googleUser?.email) {
      return { eligible: true, provider: "google" };
    }
    let verifiedEmail = await storage.getItem("lumen_verified_email");
    if (!verifiedEmail && Platform.OS === "web" && typeof localStorage !== "undefined") {
      verifiedEmail = localStorage.getItem("lumen_verified_email");
    }
    if (verifiedEmail && verifiedEmail.includes("@")) {
      return { eligible: true, provider: "email_otp" };
    }
  } catch {}
  return { eligible: false, provider: "guest" };
}

function extractCallbackParams(urlOrHash: string): URLSearchParams {
  const { queryParams, hashParams } = splitQueryAndHashParams(urlOrHash);
  if (queryParams.get("code") || queryParams.get("access_token") || queryParams.get("error")) {
    return queryParams;
  }
  if (hashParams.get("code") || hashParams.get("access_token") || hashParams.get("error")) {
    return hashParams;
  }
  return queryParams;
}

async function finalizeCalendarConnection(options: {
  accessToken: string;
  expiresAt: number;
  encryptedRefreshToken?: string;
}): Promise<GoogleCalendarConnection> {
  const existing = await getCalendarConnection();
  const profile = await fetchGoogleProfile(options.accessToken);
  const storedGoogle = await getStoredGoogleUser();

  const connectedEmail = (
    profile?.email ||
    existing?.connectedEmail ||
    storedGoogle?.email ||
    "Google Calendar"
  ).toLowerCase();

  const sameAccount = Boolean(existing && existing.connectedEmail === connectedEmail);
  const resolvedRefreshEnvelope =
    options.encryptedRefreshToken ||
    (sameAccount ? existing?.encryptedRefreshToken : undefined);

  const connection: GoogleCalendarConnection = {
    accessToken: options.accessToken,
    expiresAt: options.expiresAt,
    encryptedRefreshToken: resolvedRefreshEnvelope,
    needsReconnect: false,
    connectedEmail,
    connectedName: profile?.name || existing?.connectedName || storedGoogle?.name,
    healthCalendarId: sameAccount ? existing?.healthCalendarId : undefined,
    autoSyncDigest: existing?.autoSyncDigest ?? true,
    connectedAt: existing?.connectedAt || new Date().toISOString(),
    lastSyncAt: existing?.lastSyncAt,
  };

  await saveCalendarConnection(connection);
  emitCalendarSessionUpdated(connection);
  return connection;
}

/**
 * Parses a Calendar OAuth callback (?code=...&state=calendar_connect or legacy #access_token=...)
 * and exchanges authorization code via backend PKCE flow without touching app login state.
 */
export async function parseGoogleCalendarRedirect(
  urlOrHash: string
): Promise<GoogleCalendarConnection | null> {
  try {
    if (!isCalendarOAuthUrl(urlOrHash)) return null;

    const eligibility = await isEligibleForGoogleCalendar();
    if (!eligibility.eligible) {
      emitCalendarAuthError("Please sign in with Email OTP or Google first before linking Calendar.");
      return null;
    }

    const params = extractCallbackParams(urlOrHash);
    const oauthErr = params.get("error");
    if (oauthErr) {
      const desc = params.get("error_description") || oauthErr;
      console.warn("Google Calendar OAuth denied/error:", desc);
      emitCalendarAuthError(`Google Calendar authorization failed: ${desc}`);
      return null;
    }

    const code = params.get("code");
    if (code) {
      const completed = completedCodeExchanges.get(code);
      if (completed) return completed;

      const existingFlight = inFlightCodeExchanges.get(code);
      if (existingFlight) return existingFlight;

      const exchangeTask = (async (): Promise<GoogleCalendarConnection | null> => {
        try {
          const pkce = await consumePkceState();
          if (!pkce?.codeVerifier) {
            const msg = "Calendar OAuth session expired (missing PKCE verifier). Please tap Connect Google Calendar again.";
            console.warn(msg);
            emitCalendarAuthError(msg);
            return null;
          }

          const res = await postAppsScriptGcalJson<{
            success?: boolean;
            status?: string;
            serverMisconfigured?: boolean;
            accessToken?: string;
            expiresAt?: number;
            refreshSessionToken?: string;
            encryptedRefreshToken?: string;
            error?: string;
            errorDescription?: string;
          }>("gcal_exchange", {
            code,
            redirectUri: pkce.redirectUri || getGoogleRedirectUri(),
            codeVerifier: pkce.codeVerifier,
          });

          if (!res.ok || !res.data?.accessToken) {
            let reason =
              res.data?.errorDescription ||
              res.data?.error ||
              "Could not exchange Google Calendar authorization code.";
            if (res.data?.status === "success" && !res.data?.accessToken) {
              reason =
                "Apps Script backend is still running the old version. Paste updated Code.gs, add GOOGLE_CLIENT_SECRET, and deploy a New version.";
            }
            console.warn("Apps Script Google Calendar exchange failed:", reason);
            emitCalendarAuthError(reason);
            return null;
          }

          const expiresAt =
            typeof res.data.expiresAt === "number" && res.data.expiresAt > Date.now()
              ? res.data.expiresAt
              : Date.now() + 3539 * 1000;

          const connection = await finalizeCalendarConnection({
            accessToken: res.data.accessToken,
            expiresAt,
            encryptedRefreshToken:
              res.data.refreshSessionToken || res.data.encryptedRefreshToken,
          });

          completedCodeExchanges.set(code, connection);
          return connection;
        } catch (netErr: any) {
          const reason =
            netErr?.name === "AbortError"
              ? "Timed out contacting Lumen Apps Script server. Please try again."
              : netErr?.message || "Network error completing Google Calendar connection.";
          console.warn("Google Calendar code exchange exception:", reason);
          emitCalendarAuthError(reason);
          return null;
        } finally {
          inFlightCodeExchanges.delete(code);
        }
      })();

      inFlightCodeExchanges.set(code, exchangeTask);
      return exchangeTask;
    }

    // Legacy implicit token fallback
    const accessToken = params.get("access_token");
    if (!accessToken) return null;

    const expiresInSec = Math.max(300, parseInt(params.get("expires_in") || "3599", 10) || 3599);
    const expiresAt = Date.now() + (expiresInSec - 60) * 1000;

    return finalizeCalendarConnection({
      accessToken,
      expiresAt,
    });
  } catch (err) {
    console.warn("parseGoogleCalendarRedirect error:", err);
    return null;
  }
}

export async function saveCalendarConnection(conn: GoogleCalendarConnection): Promise<void> {
  const raw = JSON.stringify(conn);
  try {
    await storage.setItem(GCAL_CONNECTION_STORAGE_KEY, raw);
  } catch {}
  try {
    await setKV(GCAL_CONNECTION_STORAGE_KEY, raw);
  } catch {}
  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(GCAL_CONNECTION_STORAGE_KEY, raw);
    } catch {}
  }
}

export async function getCalendarConnection(): Promise<GoogleCalendarConnection | null> {
  try {
    const raw = await storage.getItem(GCAL_CONNECTION_STORAGE_KEY);
    if (raw) return JSON.parse(raw);

    const kvRaw = await getKV(GCAL_CONNECTION_STORAGE_KEY);
    if (kvRaw) return JSON.parse(kvRaw);

    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      const webRaw = localStorage.getItem(GCAL_CONNECTION_STORAGE_KEY);
      if (webRaw) return JSON.parse(webRaw);
    }
  } catch {}
  return null;
}

export async function disconnectGoogleCalendar(): Promise<void> {
  const existing = await getCalendarConnection();
  if (existing?.encryptedRefreshToken || existing?.accessToken) {
    postAppsScriptGcalJson(
      "gcal_revoke",
      {
        refreshSessionToken: existing.encryptedRefreshToken,
        accessToken: existing.accessToken,
      },
      6000
    ).catch(() => {});
  }

  try {
    await storage.removeItem(GCAL_CONNECTION_STORAGE_KEY);
    await storage.removeItem(GCAL_PKCE_STATE_STORAGE_KEY);
  } catch {}
  try {
    await setKV(GCAL_CONNECTION_STORAGE_KEY, "");
    await setKV(GCAL_PKCE_STATE_STORAGE_KEY, "");
  } catch {}
  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    try {
      localStorage.removeItem(GCAL_CONNECTION_STORAGE_KEY);
      localStorage.removeItem(GCAL_PKCE_STATE_STORAGE_KEY);
    } catch {}
  }
  emitCalendarSessionUpdated(null);
}

/**
 * Checks whether the current short-lived access_token is still unexpired right now.
 */
export function isCalendarTokenValid(conn: GoogleCalendarConnection | null): boolean {
  if (!conn || !conn.accessToken || conn.needsReconnect) return false;
  return Date.now() < conn.expiresAt;
}

/**
 * Checks whether Google Calendar is actively connected — either via a valid access_token
 * or via an encrypted offline refresh_token that will silently mint fresh tokens on demand.
 */
export function hasPersistentCalendarSession(conn: GoogleCalendarConnection | null): boolean {
  if (!conn || conn.needsReconnect) return false;
  if (isCalendarTokenValid(conn)) return true;
  return Boolean(conn.encryptedRefreshToken);
}

/**
 * Returns an active GoogleCalendarConnection with an unexpired accessToken,
 * silently refreshing through `/api/gcal/refresh` with single-flight locking when needed.
 *
 * Throws `GcalRefreshRevokedError` if Google revoked the refresh token (`invalid_grant`),
 * or `GcalTransientRefreshError` if Render/network is temporarily unreachable.
 */
export async function ensureValidCalendarConnection(
  forceRefresh: boolean = false
): Promise<GoogleCalendarConnection | null> {
  const conn = await getCalendarConnection();
  if (!conn || conn.needsReconnect) {
    return null;
  }

  if (!forceRefresh && isCalendarTokenValid(conn)) {
    return conn;
  }

  if (!conn.encryptedRefreshToken) {
    return null;
  }

  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  const refreshTask = (async (): Promise<GoogleCalendarConnection | null> => {
    try {
      const latestConn = (await getCalendarConnection()) || conn;
      if (!forceRefresh && isCalendarTokenValid(latestConn)) {
        return latestConn;
      }
      if (!latestConn.encryptedRefreshToken || latestConn.needsReconnect) {
        return null;
      }

      const res = await postAppsScriptGcalJson<{
        success?: boolean;
        accessToken?: string;
        expiresAt?: number;
        refreshSessionToken?: string;
        encryptedRefreshToken?: string;
        reconnectRequired?: boolean;
        error?: string;
        errorDescription?: string;
      }>("gcal_refresh", {
        refreshSessionToken: latestConn.encryptedRefreshToken,
      });

      if (res.data?.reconnectRequired) {
        const revokedConn: GoogleCalendarConnection = {
          ...latestConn,
          accessToken: "",
          expiresAt: 0,
          encryptedRefreshToken: undefined,
          needsReconnect: true,
        };
        await saveCalendarConnection(revokedConn);
        emitCalendarSessionUpdated(revokedConn);
        throw new GcalRefreshRevokedError(
          res.data?.errorDescription ||
            "Google Calendar permission was revoked. Tap Reconnect to authorize again."
        );
      }

      if (!res.ok || !res.data?.accessToken) {
        throw new GcalTransientRefreshError(
          res.data?.errorDescription ||
            res.data?.error ||
            "Google Calendar token refresh failed temporarily."
        );
      }

      const updated: GoogleCalendarConnection = {
        ...latestConn,
        accessToken: res.data.accessToken,
        expiresAt:
          typeof res.data.expiresAt === "number" && res.data.expiresAt > Date.now()
            ? res.data.expiresAt
            : Date.now() + 3539 * 1000,
        encryptedRefreshToken:
          res.data.refreshSessionToken ||
          res.data.encryptedRefreshToken ||
          latestConn.encryptedRefreshToken,
        needsReconnect: false,
      };
      await saveCalendarConnection(updated);
      emitCalendarSessionUpdated(updated);
      return updated;
    } catch (err) {
      if (err instanceof GcalRefreshRevokedError || err instanceof GcalTransientRefreshError) {
        throw err;
      }
      throw new GcalTransientRefreshError(
        err instanceof Error
          ? err.message
          : "Network error refreshing Google Calendar authorization."
      );
    } finally {
      inFlightRefreshPromise = null;
    }
  })();

  inFlightRefreshPromise = refreshTask;
  return refreshTask;
}

/**
 * Decodes a JWT token without external libraries
 */
export function decodeJwtPayload(jwt: string): any {
  try {
    const parts = jwt.split(".");
    if (parts.length < 2) return null;
    let base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4) {
      base64 += "=";
    }
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch (err) {
    console.warn("Failed to decode JWT:", err);
    return null;
  }
}

/**
 * Fetches user profile from Google UserInfo API using access_token
 */
export async function fetchGoogleProfile(accessToken: string): Promise<Partial<GoogleUser> | null> {
  try {
    const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      id: data.sub || `google-${Date.now()}`,
      email: data.email,
      name: data.name || data.email?.split("@")[0],
      givenName: data.given_name,
      familyName: data.family_name,
      photoUrl: data.picture,
    };
  } catch (err) {
    console.warn("fetchGoogleProfile error:", err);
    return null;
  }
}

/**
 * Parses Google OAuth redirect URL or hash string (#access_token=...&id_token=...)
 */
export async function parseGoogleAuthRedirect(urlOrHash: string): Promise<GoogleUser | null> {
  try {
    let hashOrQuery = "";
    if (urlOrHash.includes("#")) {
      hashOrQuery = urlOrHash.substring(urlOrHash.indexOf("#") + 1);
    } else if (urlOrHash.includes("?")) {
      hashOrQuery = urlOrHash.substring(urlOrHash.indexOf("?") + 1);
    } else {
      hashOrQuery = urlOrHash;
    }

    const params = new URLSearchParams(hashOrQuery);
    const accessToken = params.get("access_token");
    const idToken = params.get("id_token");

    if (!accessToken && !idToken) return null;

    let userEmail = "";
    let userName = "";
    let userId = "";
    let userPicture = "";

    // 1. Try decoding id_token JWT
    if (idToken) {
      const decoded = decodeJwtPayload(idToken);
      if (decoded) {
        userEmail = decoded.email || "";
        userName = decoded.name || "";
        userId = decoded.sub || "";
        userPicture = decoded.picture || "";
      }
    }

    // 2. Fetch fresh userinfo from Google API if accessToken available
    if (accessToken) {
      const liveInfo = await fetchGoogleProfile(accessToken);
      if (liveInfo) {
        if (liveInfo.email) userEmail = liveInfo.email;
        if (liveInfo.name) userName = liveInfo.name;
        if (liveInfo.id) userId = liveInfo.id;
        if (liveInfo.photoUrl) userPicture = liveInfo.photoUrl;
      }
    }

    if (!userEmail) return null;

    const formattedName =
      userName ||
      userEmail.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

    const user: GoogleUser = {
      id: userId || `google-${Date.now()}`,
      email: userEmail.toLowerCase(),
      name: formattedName,
      photoUrl: userPicture,
      provider: "google",
      signedInAt: new Date().toISOString(),
    };

    return user;
  } catch (err) {
    console.warn("parseGoogleAuthRedirect error:", err);
    return null;
  }
}

/**
 * Persists Google Authentication Session into Master SQLite Database & Storage
 */
export async function saveGoogleUserSession(
  user: GoogleUser,
  isSignUp: boolean = true
): Promise<void> {
  const userJson = JSON.stringify(user);

  // 1. Storage persistence
  await storage.setItem("lumen_auth_token", "authenticated");
  await storage.setItem("lumen_google_user", userJson);
  if (user.email) {
    await storage.setItem("lumen_verified_email", user.email);
  }
  await storage.setItem("lumen_auth_provider", "google");

  // 2. Synchronize with master SQLite database
  try {
    await setKV("lumen_google_user", userJson);
    if (user.email) {
      await setKV("lumen_verified_email", user.email);
    }
    await setKV("lumen_auth_provider", "google");

    // Update Profile state in DB with real Google User name
    const existing = await getProfileState();
    if (existing) {
      await saveProfileState({
        ...existing,
        name: user.name || existing.name,
        updatedAt: new Date().toISOString(),
      });
    } else {
      await saveProfileState({
        id: "primary",
        name: user.name || "User",
        mode: "standard",
        dailyCalorieTarget: 2100,
        dailyProteinTarget: 110,
        dailySleepTargetHours: 8,
        dailyStepsTarget: 9000,
        updatedAt: new Date().toISOString(),
      });
    }
  } catch (err) {
    console.warn("Error saving Google profile to master DB:", err);
  }

  // 3. Web localStorage mirrors
  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    localStorage.setItem("lumen_authenticated", "true");
    localStorage.setItem("lumen_google_user", userJson);
    if (user.email) {
      localStorage.setItem("lumen_verified_email", user.email);
    }
    localStorage.setItem("lumen_auth_provider", "google");
  }

  // 4. Onboarding route control
  if (isSignUp) {
    await storage.setItem("lumen_in_onboarding", "true");
    await storage.removeItem("lumen_onboarding_completed");
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.setItem("lumen_in_onboarding", "true");
      localStorage.removeItem("lumen_onboarding_completed");
    }
  } else {
    await storage.removeItem("lumen_in_onboarding");
    await storage.setItem("lumen_onboarding_completed", "true");
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.removeItem("lumen_in_onboarding");
      localStorage.setItem("lumen_onboarding_completed", "true");
    }
  }
}

/**
 * Retrieves the currently saved Google User from storage/DB
 */
export async function getStoredGoogleUser(): Promise<GoogleUser | null> {
  try {
    const raw = await storage.getItem("lumen_google_user");
    if (raw) return JSON.parse(raw);

    const kvRaw = await getKV("lumen_google_user");
    if (kvRaw) return JSON.parse(kvRaw);

    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      const webRaw = localStorage.getItem("lumen_google_user");
      if (webRaw) return JSON.parse(webRaw);
    }
  } catch {}
  return null;
}

/**
 * Clears Google Authentication Session
 */
export async function signOutGoogleUser(): Promise<void> {
  await storage.removeItem("lumen_google_user");
  await storage.removeItem("lumen_auth_token");
  await storage.removeItem("lumen_auth_provider");
  await storage.removeItem("lumen_in_onboarding");
  await storage.removeItem("lumen_onboarding_completed");

  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    localStorage.removeItem("lumen_google_user");
    localStorage.removeItem("lumen_authenticated");
    localStorage.removeItem("lumen_auth_provider");
    localStorage.removeItem("lumen_in_onboarding");
    localStorage.removeItem("lumen_onboarding_completed");
  }
}
