/**
 * LUMEN HEALTH OS — GOOGLE APPS SCRIPT WEB APP
 * Unified Telemetry Logger + Real Email OTP Mailer + Persistent Google Calendar OAuth Vault
 *
 * Setup Instructions:
 * 1. Open your "Lumen User Telemetry" Google Sheet -> Extensions -> Apps Script.
 * 2. Replace the entire Code.gs content with this file and click Save.
 * 3. Open Project Settings (gear icon) -> Script Properties -> Add script property:
 *      Property: GOOGLE_CLIENT_SECRET
 *      Value:    <your GOCSPX-... Client Secret from Google Cloud Console>
 *    (Optional: GOOGLE_CLIENT_ID — defaults to Lumen OS Web Client ID below)
 * 4. In the Editor toolbar, select `testEmailPermission` and click Run to authorize
 *    MailApp, Spreadsheets, and UrlFetchApp permissions.
 * 5. Click Deploy -> Manage Deployments -> Edit (pencil) -> Version: New version -> Deploy
 *    (keeps the same Web App URL active immediately).
 */

var OTP_TTL_SECONDS = 300;           // 5 minutes validity
var RESEND_COOLDOWN_MS = 60 * 1000;  // 60 seconds between resends
var MAX_VERIFY_ATTEMPTS = 5;         // Max wrong tries before invalidation
var RATE_LIMIT_WINDOW_SEC = 900;     // 15 minutes rate-limit window
var RATE_LIMIT_MAX_REQUESTS = 6;     // Max 6 OTP requests per 15 mins

var DEFAULT_GOOGLE_CLIENT_ID = "949098534684-o0kfrlmr8coj9jjcc7m17rkgu5lkach5.apps.googleusercontent.com";
var GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
var GOOGLE_REVOKE_ENDPOINT = "https://oauth2.googleapis.com/revoke";
var GOOGLE_USERINFO_ENDPOINT = "https://www.googleapis.com/oauth2/v3/userinfo";
var GCAL_VAULT_SHEET_NAME = "GCal_Refresh_Vault";

var ALLOWED_REDIRECT_URIS = {
  "https://lumen-os-4e785.web.app/auth-callback.html": true,
  "https://lumen-os-4e785.web.app": true,
  "https://lumen-os-4e785.firebaseapp.com/auth-callback.html": true,
  "https://lumen-os-4e785.firebaseapp.com": true,
  "https://lumen-wellness-app.onrender.com": true,
  "http://localhost:8081": true,
  "http://127.0.0.1:8081": true
};

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function bytesToHex(bytes) {
  return bytes
    .map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? "0" + v : v;
    })
    .join("");
}

function sha256Hex(input) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);
  return bytesToHex(bytes);
}

function hmacSha256Hex(message, secret) {
  var sig = Utilities.computeHmacSha256Signature(message, secret, Utilities.Charset.UTF_8);
  return bytesToHex(sig);
}

function constantTimeEquals(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function testEmailPermission() {
  var quota = MailApp.getRemainingDailyQuota();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetName = ss.getName();
  // Touch UrlFetchApp with a harmless check & verify Script Properties
  var props = PropertiesService.getScriptProperties();
  var hasSecret = Boolean(String(props.getProperty("GOOGLE_CLIENT_SECRET") || "").trim());
  try {
    UrlFetchApp.fetch("https://oauth2.googleapis.com/.well-known/openid-configuration", { muteHttpExceptions: true });
  } catch (e) {}
  Logger.log(
    "Permissions OK! Sheet: " + sheetName +
    " | Email quota: " + quota +
    " | GOOGLE_CLIENT_SECRET configured: " + hasSecret
  );
  return {
    ok: true,
    sheet: sheetName,
    remainingDailyEmailQuota: quota,
    gcalSecretConfigured: hasSecret
  };
}

function doGet(e) {
  var hasSecret = Boolean(String(PropertiesService.getScriptProperties().getProperty("GOOGLE_CLIENT_SECRET") || "").trim());
  return jsonResponse({
    status: "ok",
    service: "Lumen Health OS Telemetry, OTP & GCal Auth",
    otpEnabled: true,
    gcalOAuthEnabled: hasSecret,
    timestamp: new Date().toISOString()
  });
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    var data = JSON.parse(raw);

    if (data.action === "send_otp") {
      return handleSendOtp(data);
    }

    if (data.action === "verify_otp") {
      return handleVerifyOtp(data);
    }

    if (data.action === "gcal_exchange") {
      return handleGcalExchange(data);
    }

    if (data.action === "gcal_refresh") {
      return handleGcalRefresh(data);
    }

    if (data.action === "gcal_revoke") {
      return handleGcalRevoke(data);
    }

    // Default behavior: append row to Telemetry Google Sheet
    return handleTelemetryLog(data);
  } catch (err) {
    return jsonResponse({
      success: false,
      status: "error",
      error: "Server processing error: " + err.toString()
    });
  }
}

// ============================================================================
// EMAIL OTP HANDLERS
// ============================================================================

function handleSendOtp(data) {
  var email = String(data.email || "").trim().toLowerCase();
  var purpose = data.purpose === "signin" ? "signin" : "signup";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({
      success: false,
      error: "Please enter a valid email address."
    });
  }

  var lock = LockService.getScriptLock();
  lock.tryLock(5000);

  try {
    var cache = CacheService.getScriptCache();
    var emailHash = sha256Hex(email).slice(0, 32);
    var otpKey = "otp_" + emailHash;
    var rateKey = "rl_" + emailHash;
    var now = Date.now();

    // 1. Rate-limit check (max 6 per 15 mins per email)
    var rawRate = cache.get(rateKey);
    var rateCount = rawRate ? parseInt(rawRate, 10) : 0;
    if (rateCount >= RATE_LIMIT_MAX_REQUESTS) {
      return jsonResponse({
        success: false,
        error: "Too many verification requests. Please wait 15 minutes and try again."
      });
    }

    // 2. Resend cooldown check (60 seconds)
    var existingRaw = cache.get(otpKey);
    if (existingRaw) {
      var existing = JSON.parse(existingRaw);
      if (existing.lastSentAt && now - existing.lastSentAt < RESEND_COOLDOWN_MS) {
        var waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
        return jsonResponse({
          success: false,
          error: "Please wait " + waitSeconds + " seconds before requesting another code.",
          cooldownRemainingSeconds: waitSeconds
        });
      }
    }

    // 3. Generate secure 6-digit OTP & send real HTML email via MailApp first
    var rawOtp = String(Math.floor(100000 + Math.random() * 900000));
    var salt = Utilities.getUuid();
    var hashedOtp = sha256Hex(rawOtp + ":" + salt + ":lumen-os-otp-v1");

    var subject = purpose === "signup"
      ? "Welcome to Lumen OS — Your Verification Code"
      : "Lumen OS — Your Login Verification Code";
    var actionText = purpose === "signup"
      ? "complete your account verification"
      : "sign in to your Lumen OS account";

    var plainBody =
      "Lumen Health OS Verification Code: " + rawOtp + "\n\n" +
      "Use this 6-digit code to " + actionText + " for " + email + ".\n" +
      "This code expires in 5 minutes and can only be used once.\n\n" +
      "If you did not request this code, you can safely ignore this email.";

    var htmlBody =
      '<div style="margin:0;padding:32px 16px;background-color:#050b08;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;color:#f8fafc;">' +
        '<div style="max-width:500px;margin:0 auto;background-color:#0b1410;border-radius:20px;border:1px solid rgba(16,185,129,0.3);padding:32px;">' +
          '<div style="text-align:center;margin-bottom:24px;">' +
            '<h1 style="margin:0;font-size:22px;font-weight:800;color:#10b981;">Lumen Health OS</h1>' +
            '<p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">Bio-Intelligence &amp; Personal Health Platform</p>' +
          '</div>' +
          '<p style="font-size:14px;line-height:22px;color:#cbd5e1;margin:0 0 18px;">' +
            'Use the one-time security code below to ' + actionText + ' for <strong style="color:#ffffff;">' + email + '</strong>:' +
          '</p>' +
          '<div style="background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.35);border-radius:14px;padding:22px;text-align:center;margin:20px 0;">' +
            '<div style="font-size:10px;letter-spacing:1.6px;color:#10b981;font-weight:700;text-transform:uppercase;">ONE-TIME VERIFICATION CODE</div>' +
            '<div style="font-size:36px;font-weight:900;letter-spacing:8px;color:#10b981;font-family:monospace;margin:10px 0 6px;">' + rawOtp + '</div>' +
            '<div style="font-size:12px;color:#94a3b8;">Valid for 5 minutes • Single-use only</div>' +
          '</div>' +
          '<p style="font-size:12px;line-height:18px;color:#64748b;margin:20px 0 0;text-align:center;">' +
            'If you did not request this verification code, please ignore this email.' +
          '</p>' +
        '</div>' +
      '</div>';

    MailApp.sendEmail(email, subject, plainBody, {
      name: "Lumen Health OS",
      htmlBody: htmlBody
    });

    // 4. Store salted SHA-256 hash in CacheService only after MailApp succeeds
    var record = {
      email: email,
      hashedOtp: hashedOtp,
      salt: salt,
      attempts: 0,
      lastSentAt: now,
      expiresAt: now + OTP_TTL_SECONDS * 1000,
      purpose: purpose
    };

    cache.put(otpKey, JSON.stringify(record), OTP_TTL_SECONDS);
    cache.put(rateKey, String(rateCount + 1), RATE_LIMIT_WINDOW_SEC);

    return jsonResponse({
      success: true,
      otpDispatched: true,
      provider: "apps_script_mailer",
      message: "Verification code sent to " + email,
      expiresInSeconds: OTP_TTL_SECONDS
    });
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function handleVerifyOtp(data) {
  var email = String(data.email || "").trim().toLowerCase();
  var otp = String(data.otp || "").trim();

  if (!/^\d{6}$/.test(otp)) {
    return jsonResponse({
      success: false,
      error: "Please enter a valid 6-digit verification code."
    });
  }

  var lock = LockService.getScriptLock();
  lock.tryLock(5000);

  try {
    var cache = CacheService.getScriptCache();
    var emailHash = sha256Hex(email).slice(0, 32);
    var otpKey = "otp_" + emailHash;
    var rawRecord = cache.get(otpKey);

    if (!rawRecord) {
      return jsonResponse({
        success: false,
        error: "Verification code expired or not found. Please request a new code."
      });
    }

    var record = JSON.parse(rawRecord);
    var now = Date.now();

    if (now > record.expiresAt) {
      cache.remove(otpKey);
      return jsonResponse({
        success: false,
        error: "Verification code has expired. Please request a new code."
      });
    }

    if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
      cache.remove(otpKey);
      return jsonResponse({
        success: false,
        error: "Maximum failed attempts exceeded. Please request a new code."
      });
    }

    var candidateHash = sha256Hex(otp + ":" + record.salt + ":lumen-os-otp-v1");
    if (candidateHash !== record.hashedOtp) {
      record.attempts = (record.attempts || 0) + 1;
      var remaining = MAX_VERIFY_ATTEMPTS - record.attempts;

      if (remaining <= 0) {
        cache.remove(otpKey);
        return jsonResponse({
          success: false,
          error: "Maximum failed attempts exceeded. Please request a new code.",
          remainingAttempts: 0
        });
      }

      var remainingSec = Math.max(10, Math.ceil((record.expiresAt - now) / 1000));
      cache.put(otpKey, JSON.stringify(record), remainingSec);

      return jsonResponse({
        success: false,
        error: "Incorrect verification code. " + remaining + " attempt" + (remaining === 1 ? "" : "s") + " remaining.",
        remainingAttempts: remaining
      });
    }

    // Verified! Delete OTP immediately so it cannot be reused
    cache.remove(otpKey);
    var sessionToken = Utilities.getUuid() + "-" + sha256Hex(email + ":" + now).slice(0, 24);

    return jsonResponse({
      success: true,
      verified: true,
      message: "Email address verified successfully.",
      token: sessionToken,
      email: email,
      verifiedAt: new Date().toISOString()
    });
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

// ============================================================================
// PERSISTENT GOOGLE CALENDAR OAUTH EXCHANGE, VAULT & SILENT REFRESH
// ============================================================================

function getGcalOAuthConfig() {
  var props = PropertiesService.getScriptProperties();
  var clientId = String(props.getProperty("GOOGLE_CLIENT_ID") || DEFAULT_GOOGLE_CLIENT_ID).trim();
  var clientSecret = String(props.getProperty("GOOGLE_CLIENT_SECRET") || "").trim();
  var explicitSigningKey = String(props.getProperty("GCAL_SIGNING_KEY") || "").trim();

  if (!clientSecret) {
    return {
      ok: false,
      error: "GOOGLE_CLIENT_SECRET is missing in Apps Script Project Settings -> Script Properties."
    };
  }

  var signingKey = explicitSigningKey || sha256Hex("lumen-gcal-hmac-v1:" + clientSecret);
  return {
    ok: true,
    clientId: clientId,
    clientSecret: clientSecret,
    signingKey: signingKey
  };
}

function getOrCreateVaultSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(GCAL_VAULT_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(GCAL_VAULT_SHEET_NAME);
    sheet.appendRow(["session_id", "email", "refresh_token", "updated_at"]);
    try { sheet.hideSheet(); } catch (e) {}
  }
  return sheet;
}

function signSessionId(sessionId, signingKey) {
  var sig = hmacSha256Hex("gcal-sess-v1:" + sessionId, signingKey);
  return sessionId + "." + sig;
}

function verifyAndExtractSessionId(signedToken, signingKey) {
  if (!signedToken || typeof signedToken !== "string") return null;
  var dotIdx = signedToken.indexOf(".");
  if (dotIdx <= 0) return null;
  var sessionId = signedToken.slice(0, dotIdx).trim();
  var providedSig = signedToken.slice(dotIdx + 1).trim();
  if (!sessionId || !providedSig) return null;
  var expectedSig = hmacSha256Hex("gcal-sess-v1:" + sessionId, signingKey);
  if (!constantTimeEquals(providedSig, expectedSig)) return null;
  return sessionId;
}

function saveRefreshTokenToVault(sessionId, email, refreshToken) {
  var lock = LockService.getScriptLock();
  lock.tryLock(8000);
  try {
    var sheet = getOrCreateVaultSheet();
    var lastRow = sheet.getLastRow();
    var nowIso = new Date().toISOString();

    if (lastRow >= 2) {
      var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) {
        if (String(ids[i][0] || "") === sessionId) {
          sheet.getRange(i + 2, 2, 1, 3).setValues([[email || "", refreshToken, nowIso]]);
          return;
        }
      }
    }
    sheet.appendRow([sessionId, email || "", refreshToken, nowIso]);
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function readRefreshTokenFromVault(sessionId) {
  var lock = LockService.getScriptLock();
  lock.tryLock(8000);
  try {
    var sheet = getOrCreateVaultSheet();
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return null;
    var rows = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || "") === sessionId) {
        return {
          rowIndex: i + 2,
          email: String(rows[i][1] || ""),
          refreshToken: String(rows[i][2] || "")
        };
      }
    }
    return null;
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function deleteRefreshTokenFromVault(sessionId) {
  var lock = LockService.getScriptLock();
  lock.tryLock(8000);
  try {
    var sheet = getOrCreateVaultSheet();
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return;
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = ids.length - 1; i >= 0; i--) {
      if (String(ids[i][0] || "") === sessionId) {
        sheet.deleteRow(i + 2);
      }
    }
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function computeExpiresAt(expiresInRaw) {
  var expiresIn = Math.max(300, Number(expiresInRaw) || 3599);
  var expiresAt = Date.now() + (expiresIn - 60) * 1000;
  return { expiresIn: expiresIn, expiresAt: expiresAt };
}

function fetchGoogleUserEmail(accessToken) {
  if (!accessToken) return "";
  try {
    var res = UrlFetchApp.fetch(GOOGLE_USERINFO_ENDPOINT, {
      method: "get",
      headers: { Authorization: "Bearer " + accessToken },
      muteHttpExceptions: true
    });
    if (res.getResponseCode() >= 200 && res.getResponseCode() < 300) {
      var parsed = JSON.parse(res.getContentText() || "{}");
      return String(parsed.email || "").trim().toLowerCase();
    }
  } catch (e) {}
  return "";
}

function handleGcalExchange(data) {
  var cfg = getGcalOAuthConfig();
  if (!cfg.ok) {
    return jsonResponse({
      success: false,
      error: cfg.error,
      serverMisconfigured: true,
      reconnectRequired: false
    });
  }

  var code = String(data.code || "").trim();
  var redirectUri = String(data.redirectUri || "").trim();
  var codeVerifier = String(data.codeVerifier || "").trim();

  if (!code || !redirectUri || !codeVerifier) {
    return jsonResponse({
      success: false,
      error: "Missing code, redirectUri, or codeVerifier."
    });
  }

  if (!ALLOWED_REDIRECT_URIS[redirectUri]) {
    return jsonResponse({
      success: false,
      error: "Redirect URI is not in allowlist."
    });
  }

  var res = UrlFetchApp.fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "post",
    muteHttpExceptions: true,
    payload: {
      grant_type: "authorization_code",
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      code: code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier
    }
  });

  var status = res.getResponseCode();
  var tokenJson = {};
  try { tokenJson = JSON.parse(res.getContentText() || "{}"); } catch (e) {}

  if (status < 200 || status >= 300 || !tokenJson.access_token) {
    return jsonResponse({
      success: false,
      error: tokenJson.error || "token_exchange_failed",
      errorDescription: tokenJson.error_description || "Failed to exchange Google Calendar code."
    });
  }

  var expiry = computeExpiresAt(tokenJson.expires_in);
  var refreshSessionToken = "";

  if (tokenJson.refresh_token) {
    var sessionId = Utilities.getUuid();
    var email = fetchGoogleUserEmail(tokenJson.access_token);
    saveRefreshTokenToVault(sessionId, email, String(tokenJson.refresh_token));
    refreshSessionToken = signSessionId(sessionId, cfg.signingKey);
  }

  return jsonResponse({
    success: true,
    gcalOAuthEnabled: true,
    accessToken: tokenJson.access_token,
    expiresAt: expiry.expiresAt,
    expiresIn: expiry.expiresIn,
    scope: tokenJson.scope || "",
    refreshSessionToken: refreshSessionToken || undefined
  });
}

function handleGcalRefresh(data) {
  var cfg = getGcalOAuthConfig();
  if (!cfg.ok) {
    return jsonResponse({
      success: false,
      error: cfg.error,
      serverMisconfigured: true,
      reconnectRequired: false
    });
  }

  var signedToken = String(data.refreshSessionToken || data.encryptedRefreshToken || "").trim();
  var sessionId = verifyAndExtractSessionId(signedToken, cfg.signingKey);
  if (!sessionId) {
    return jsonResponse({
      success: false,
      error: "invalid_session_signature",
      errorDescription: "Calendar session signature is invalid or expired.",
      reconnectRequired: true
    });
  }

  var vaultEntry = readRefreshTokenFromVault(sessionId);
  if (!vaultEntry || !vaultEntry.refreshToken) {
    return jsonResponse({
      success: false,
      error: "session_not_found",
      errorDescription: "Saved Google Calendar session was cleared. Tap Reconnect to authorize again.",
      reconnectRequired: true
    });
  }

  var res = UrlFetchApp.fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "post",
    muteHttpExceptions: true,
    payload: {
      grant_type: "refresh_token",
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: vaultEntry.refreshToken
    }
  });

  var status = res.getResponseCode();
  var tokenJson = {};
  try { tokenJson = JSON.parse(res.getContentText() || "{}"); } catch (e) {}

  if (status < 200 || status >= 300 || !tokenJson.access_token) {
    var oauthErr = tokenJson.error || "refresh_failed";
    var errDesc = tokenJson.error_description || "Failed to refresh Google Calendar token.";

    if (oauthErr === "invalid_grant") {
      deleteRefreshTokenFromVault(sessionId);
      return jsonResponse({
        success: false,
        error: "invalid_grant",
        errorDescription: errDesc,
        reconnectRequired: true
      });
    }

    return jsonResponse({
      success: false,
      error: oauthErr,
      errorDescription: errDesc,
      reconnectRequired: false
    });
  }

  if (tokenJson.refresh_token && tokenJson.refresh_token !== vaultEntry.refreshToken) {
    saveRefreshTokenToVault(sessionId, vaultEntry.email, String(tokenJson.refresh_token));
  }

  var expiry = computeExpiresAt(tokenJson.expires_in);
  return jsonResponse({
    success: true,
    accessToken: tokenJson.access_token,
    expiresAt: expiry.expiresAt,
    expiresIn: expiry.expiresIn,
    scope: tokenJson.scope || ""
  });
}

function handleGcalRevoke(data) {
  var cfg = getGcalOAuthConfig();
  var signedToken = String(data.refreshSessionToken || data.encryptedRefreshToken || "").trim();
  var accessToken = String(data.accessToken || "").trim();
  var tokenToRevoke = accessToken;

  if (cfg.ok && signedToken) {
    var sessionId = verifyAndExtractSessionId(signedToken, cfg.signingKey);
    if (sessionId) {
      var entry = readRefreshTokenFromVault(sessionId);
      if (entry && entry.refreshToken) {
        tokenToRevoke = entry.refreshToken;
      }
      deleteRefreshTokenFromVault(sessionId);
    }
  }

  if (!tokenToRevoke) {
    return jsonResponse({ success: true, revoked: false });
  }

  try {
    var revRes = UrlFetchApp.fetch(GOOGLE_REVOKE_ENDPOINT, {
      method: "post",
      muteHttpExceptions: true,
      payload: { token: tokenToRevoke }
    });
    var code = revRes.getResponseCode();
    return jsonResponse({ success: true, revoked: code >= 200 && code < 300 });
  } catch (e) {
    return jsonResponse({ success: true, revoked: false });
  }
}

// ============================================================================
// TELEMETRY LOGGER
// ============================================================================

function handleTelemetryLog(data) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("User_Registration_Log")
           || SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];

  sheet.appendRow([
    data.timestamp || new Date().toLocaleString(),
    data.name || "User",
    data.email || "N/A",
    data.event || "General",
    data.platform || "N/A",
    data.healthMode || "N/A",
    data.calorieTarget || "N/A",
    data.sleepTarget || "N/A",
    data.stepsTarget || "N/A",
    data.appVersion || "1.0.0",
    data.location || "N/A",
    data.city || "N/A",
    data.country || "N/A",
    data.coordinates || "N/A"
  ]);

  return jsonResponse({ status: "success", success: true });
}
