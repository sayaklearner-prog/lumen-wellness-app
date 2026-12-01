package com.meshmind.lumen;

import android.app.Activity;
import android.app.AppOpsManager;
import android.app.KeyguardManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.Process;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;
import android.view.inputmethod.InputMethodInfo;
import android.view.inputmethod.InputMethodManager;

import androidx.core.app.NotificationCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Lumen Digital Wellbeing & Screen Time Native Plugin
 * 
 * Ported & adapted from Mindful Architecture (https://github.com/akaMrNagar/Mindful):
 * - Checks & requests Android Usage Access (PACKAGE_USAGE_STATS) via AppOpsManager
 * - Queries UsageStatsManager.queryEvents for precise start/resume/pause timestamps
 * - Tracks screen unlocks (KEYGUARD_HIDDEN / SCREEN_INTERACTIVE)
 * - Classifies device apps into Productivity, Social, Entertainment, Gaming, Other
 * - Provides live app icons encoded as Base64 PNGs
 * - Handles Do Not Disturb (DND) interruption filters and Focus Session notifications
 */
@CapacitorPlugin(name = "DigitalWellbeing")
@SuppressWarnings("deprecation")
public class DigitalWellbeingPlugin extends Plugin {

    private static final String TAG = "DigitalWellbeingPlugin";
    private static final String FOCUS_CHANNEL_ID = "lumen_focus_channel";
    private static final int FOCUS_NOTIFICATION_ID = 4040;

    // Standard Android UsageEvents constants across API 22-34
    private static final int EVENT_ACTIVITY_RESUMED = 1;       // MOVE_TO_FOREGROUND
    private static final int EVENT_ACTIVITY_PAUSED = 2;        // MOVE_TO_BACKGROUND
    private static final int EVENT_SCREEN_INTERACTIVE = 15;
    private static final int EVENT_SCREEN_NON_INTERACTIVE = 16;
    private static final int EVENT_KEYGUARD_SHOWN = 17;
    private static final int EVENT_KEYGUARD_HIDDEN = 18;
    private static final int EVENT_ACTIVITY_STOPPED = 23;
    private static final int EVENT_DEVICE_SHUTDOWN = 26;
    private static final int EVENT_DEVICE_STARTUP = 27;

    private static final Set<String> SOCIAL_PACKAGES = new HashSet<>();
    private static final Set<String> ENTERTAINMENT_PACKAGES = new HashSet<>();
    private static final Set<String> PRODUCTIVITY_PACKAGES = new HashSet<>();

    static {
        // Common Social Packages
        SOCIAL_PACKAGES.add("com.instagram.android");
        SOCIAL_PACKAGES.add("com.whatsapp");
        SOCIAL_PACKAGES.add("com.facebook.katana");
        SOCIAL_PACKAGES.add("com.facebook.orca");
        SOCIAL_PACKAGES.add("com.twitter.android");
        SOCIAL_PACKAGES.add("com.zhiliaoapp.musically");
        SOCIAL_PACKAGES.add("com.ss.android.ugc.trill");
        SOCIAL_PACKAGES.add("com.snapchat.android");
        SOCIAL_PACKAGES.add("com.reddit.frontpage");
        SOCIAL_PACKAGES.add("org.telegram.messenger");
        SOCIAL_PACKAGES.add("com.linkedin.android");
        SOCIAL_PACKAGES.add("com.discord");
        SOCIAL_PACKAGES.add("com.pinterest");

        // Common Entertainment / Video / Audio Packages
        ENTERTAINMENT_PACKAGES.add("com.google.android.youtube");
        ENTERTAINMENT_PACKAGES.add("com.netflix.mediaclient");
        ENTERTAINMENT_PACKAGES.add("com.spotify.music");
        ENTERTAINMENT_PACKAGES.add("com.amazon.avod.thirdpartyclient");
        ENTERTAINMENT_PACKAGES.add("tv.twitch.android.app");
        ENTERTAINMENT_PACKAGES.add("com.disney.disneyplus");
        ENTERTAINMENT_PACKAGES.add("com.hotstar.android");
        ENTERTAINMENT_PACKAGES.add("com.hbo.hbonow");
        ENTERTAINMENT_PACKAGES.add("com.apple.android.music");

        // Common Productivity Packages
        PRODUCTIVITY_PACKAGES.add("com.google.android.gm");
        PRODUCTIVITY_PACKAGES.add("com.android.chrome");
        PRODUCTIVITY_PACKAGES.add("com.google.android.apps.docs");
        PRODUCTIVITY_PACKAGES.add("com.google.android.keep");
        PRODUCTIVITY_PACKAGES.add("com.google.android.calendar");
        PRODUCTIVITY_PACKAGES.add("com.slack");
        PRODUCTIVITY_PACKAGES.add("notion.id");
        PRODUCTIVITY_PACKAGES.add("com.microsoft.office.outlook");
        PRODUCTIVITY_PACKAGES.add("com.microsoft.teams");
        PRODUCTIVITY_PACKAGES.add("com.todoist");
        PRODUCTIVITY_PACKAGES.add("com.ticktick.task");
    }

    /**
     * Checks if Usage Access permission is granted
     */
    @PluginMethod
    public void checkUsagePermission(PluginCall call) {
        boolean granted = isUsageAccessGranted();
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        ret.put("apiLevel", Build.VERSION.SDK_INT);
        call.resolve(ret);
    }

    private void openSettingsScreen(PluginCall call, String action, boolean withPackageUri) {
        Context ctx = getContext();
        Activity activity = getActivity();
        if (ctx == null && activity == null) {
            call.reject("Context is null");
            return;
        }
        String pkgName = ctx != null ? ctx.getPackageName() : activity.getPackageName();

        try {
            Intent intent = new Intent(action);
            if (withPackageUri) {
                intent.setData(Uri.parse("package:" + pkgName));
            }
            if (activity != null) {
                activity.startActivity(intent);
            } else {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            }
            JSObject ret = new JSObject();
            ret.put("requested", true);
            call.resolve(ret);
        } catch (Exception e) {
            if (withPackageUri) {
                try {
                    Intent fallback = new Intent(action);
                    if (activity != null) {
                        activity.startActivity(fallback);
                    } else {
                        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        ctx.startActivity(fallback);
                    }
                    JSObject ret = new JSObject();
                    ret.put("requested", true);
                    call.resolve(ret);
                    return;
                } catch (Exception ex) {
                    call.reject("Could not open Settings: " + ex.getMessage());
                    return;
                }
            }
            call.reject("Could not open Settings: " + e.getMessage());
        }
    }

    /**
     * Requests Usage Access permission by opening Android Settings
     */
    @PluginMethod
    public void requestUsagePermission(PluginCall call) {
        openSettingsScreen(call, Settings.ACTION_USAGE_ACCESS_SETTINGS, true);
    }

    /**
     * Opens App Info screen (needed on Android 13+ to tap ⋮ -> Allow restricted settings if Usage Access is greyed out)
     */
    @PluginMethod
    public void openAppInfoSettings(PluginCall call) {
        openSettingsScreen(call, Settings.ACTION_APPLICATION_DETAILS_SETTINGS, true);
    }

    /**
     * Checks if DND (Notification Policy Access) is granted
     */
    @PluginMethod
    public void checkDndPermission(PluginCall call) {
        Context ctx = getContext();
        boolean granted = false;
        if (ctx != null) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                granted = nm.isNotificationPolicyAccessGranted();
            }
        }
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    /**
     * Requests DND permission by opening system Notification Policy settings
     */
    @PluginMethod
    public void requestDndPermission(PluginCall call) {
        openSettingsScreen(call, Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS, false);
    }

    /**
     * Set DND interruption filter (Do Not Disturb toggle)
     */
    @PluginMethod
    public void setDndMode(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", false);
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context is null");
            return;
        }

        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.isNotificationPolicyAccessGranted()) {
                if (enabled) {
                    nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY);
                } else {
                    nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL);
                }
                JSObject ret = new JSObject();
                ret.put("success", true);
                ret.put("enabled", enabled);
                call.resolve(ret);
                return;
            }
            call.reject("DND permission not granted");
        } catch (Exception e) {
            call.reject("Failed to set DND filter: " + e.getMessage());
        }
    }

    /**
     * Queries Android UsageStatsManager to get real today's screen time, unlocks, and app usage breakdown.
     */
    @PluginMethod
    public void getTodayScreenTime(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context is null");
            return;
        }

        if (!isUsageAccessGranted()) {
            JSObject ret = new JSObject();
            ret.put("permissionGranted", false);
            ret.put("totalScreenSeconds", 0);
            ret.put("totalScreenMinutes", 0);
            ret.put("unlockCount", 0);
            ret.put("categories", createEmptyCategories());
            ret.put("apps", new JSArray());
            call.resolve(ret);
            return;
        }

        new Thread(() -> {
            try {
                Calendar cal = Calendar.getInstance();
                cal.set(Calendar.HOUR_OF_DAY, 0);
                cal.set(Calendar.MINUTE, 0);
                cal.set(Calendar.SECOND, 0);
                cal.set(Calendar.MILLISECOND, 0);
                long start = cal.getTimeInMillis();
                long end = System.currentTimeMillis();

                UsageStatsManager usm = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
                if (usm == null) {
                    call.reject("UsageStatsManager not available");
                    return;
                }

                PackageManager pm = ctx.getPackageManager();
                String selfPkg = ctx.getPackageName();

                // Explicitly ignore Android internal background, system UI, overlay, & installer packages
                Set<String> systemIgnored = new HashSet<>();
                systemIgnored.add("android");
                systemIgnored.add("com.android.systemui");
                systemIgnored.add("com.google.android.gms");
                systemIgnored.add("com.google.android.gsf");
                systemIgnored.add("com.google.android.inputmethod.latin");
                systemIgnored.add("com.android.keyguard");
                systemIgnored.add("com.android.permissioncontroller");
                systemIgnored.add("com.google.android.permissioncontroller");
                systemIgnored.add("com.android.packageinstaller");
                systemIgnored.add("com.google.android.packageinstaller");
                systemIgnored.add("com.android.intentresolver");

                // Ignore ALL home screen launchers so desktop idle time never counts as app screen time
                try {
                    Intent homeIntent = new Intent(Intent.ACTION_MAIN);
                    homeIntent.addCategory(Intent.CATEGORY_HOME);
                    List<ResolveInfo> launchers = pm.queryIntentActivities(homeIntent, PackageManager.MATCH_DEFAULT_ONLY);
                    if (launchers != null) {
                        for (ResolveInfo ri : launchers) {
                            if (ri.activityInfo != null && ri.activityInfo.packageName != null) {
                                systemIgnored.add(ri.activityInfo.packageName);
                            }
                        }
                    }
                    ResolveInfo defaultLauncher = pm.resolveActivity(homeIntent, PackageManager.MATCH_DEFAULT_ONLY);
                    if (defaultLauncher != null && defaultLauncher.activityInfo != null && defaultLauncher.activityInfo.packageName != null) {
                        systemIgnored.add(defaultLauncher.activityInfo.packageName);
                    }
                } catch (Exception ignored) {}

                // Ignore ALL enabled keyboards / IMEs
                try {
                    InputMethodManager imm = (InputMethodManager) ctx.getSystemService(Context.INPUT_METHOD_SERVICE);
                    if (imm != null) {
                        List<InputMethodInfo> imes = imm.getEnabledInputMethodList();
                        if (imes != null) {
                            for (InputMethodInfo imi : imes) {
                                if (imi != null && imi.getPackageName() != null) {
                                    systemIgnored.add(imi.getPackageName());
                                }
                            }
                        }
                    }
                } catch (Exception ignored) {}

                // Ensure Lumen OS itself is always counted to match Android Digital Wellbeing 1:1
                if (selfPkg != null) {
                    systemIgnored.remove(selfPkg);
                }

                // Build launchable map for icons and quick name lookup
                Map<String, ResolveInfo> launchableMap = new HashMap<>();
                try {
                    Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
                    mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
                    List<ResolveInfo> launchables = pm.queryIntentActivities(mainIntent, 0);
                    if (launchables != null) {
                        for (ResolveInfo ri : launchables) {
                            if (ri.activityInfo != null && ri.activityInfo.packageName != null) {
                                launchableMap.put(ri.activityInfo.packageName, ri);
                            }
                        }
                    }
                } catch (Exception ignored) {}

                // Authoritative Chronological UsageEvents Session Reconstruction
                // Look back 12h before local midnight so overnight continuous sessions clamp accurately at 00:00:00
                long lookbackStart = start - (12L * 3600L * 1000L);
                Map<String, Long> usageMap = new HashMap<>();
                int keyguardHiddenCount = 0;
                int screenWakeCount = 0;
                long lastScreenWakeTs = 0L;

                String activePkg = null;
                String activeClass = null;
                long activeStartTs = 0L;
                boolean screenCurrentlyOn = true;

                try {
                    UsageEvents events = usm.queryEvents(lookbackStart, end);
                    if (events != null) {
                        UsageEvents.Event event = new UsageEvents.Event();
                        while (events.hasNextEvent()) {
                            events.getNextEvent(event);
                            long ts = event.getTimeStamp();
                            if (ts > end) continue;

                            int type = event.getEventType();
                            String pkg = event.getPackageName();
                            String cls = event.getClassName();

                            if (type == EVENT_SCREEN_INTERACTIVE) {
                                screenCurrentlyOn = true;
                                if (ts >= start && (ts - lastScreenWakeTs) >= 3000L) {
                                    screenWakeCount++;
                                    lastScreenWakeTs = ts;
                                }
                                continue;
                            }

                            if (type == EVENT_KEYGUARD_HIDDEN) {
                                screenCurrentlyOn = true;
                                if (ts >= start) {
                                    keyguardHiddenCount++;
                                }
                                continue;
                            }

                            if (type == EVENT_DEVICE_STARTUP) {
                                screenCurrentlyOn = false;
                                activePkg = null;
                                activeClass = null;
                                activeStartTs = 0L;
                                continue;
                            }

                            if (type == EVENT_SCREEN_NON_INTERACTIVE || type == EVENT_KEYGUARD_SHOWN || type == EVENT_DEVICE_SHUTDOWN) {
                                screenCurrentlyOn = false;
                                if (activePkg != null && activeStartTs > 0L) {
                                    addClampedUsage(usageMap, systemIgnored, activePkg, activeStartTs, ts, start, end);
                                    activePkg = null;
                                    activeClass = null;
                                    activeStartTs = 0L;
                                }
                                continue;
                            }

                            if (type == EVENT_ACTIVITY_RESUMED) {
                                if (pkg == null) continue;
                                // If same package resumes a different activity seamlessly, preserve continuous start
                                if (pkg.equals(activePkg) && activeStartTs > 0L) {
                                    activeClass = cls;
                                    continue;
                                }
                                // Flush previous foreground app cleanly before switching
                                if (activePkg != null && activeStartTs > 0L) {
                                    addClampedUsage(usageMap, systemIgnored, activePkg, activeStartTs, ts, start, end);
                                }
                                if (systemIgnored.contains(pkg)) {
                                    activePkg = null;
                                    activeClass = null;
                                    activeStartTs = 0L;
                                } else {
                                    activePkg = pkg;
                                    activeClass = cls;
                                    activeStartTs = ts;
                                    screenCurrentlyOn = true;
                                }
                            } else if (type == EVENT_ACTIVITY_PAUSED || type == EVENT_ACTIVITY_STOPPED) {
                                if (pkg != null && pkg.equals(activePkg) && activeStartTs > 0L) {
                                    // Only close if matching the active activity (prevents A1's delayed pause from killing A2)
                                    boolean classMatches = (activeClass == null || cls == null || activeClass.equals(cls));
                                    if (classMatches || type == EVENT_ACTIVITY_STOPPED) {
                                        addClampedUsage(usageMap, systemIgnored, activePkg, activeStartTs, ts, start, end);
                                        activePkg = null;
                                        activeClass = null;
                                        activeStartTs = 0L;
                                    }
                                }
                            }
                        }
                    }
                } catch (Exception e) {
                    Log.w(TAG, "Error reconstructing chronological UsageEvents: " + e.getMessage());
                }

                // Close any currently open foreground app at `end` if screen is interactive & unlocked
                if (activePkg != null && activeStartTs > 0L && screenCurrentlyOn && isDeviceInteractiveAndUnlocked(ctx)) {
                    addClampedUsage(usageMap, systemIgnored, activePkg, activeStartTs, end, start, end);
                }

                // Fallback for OEMs where queryEvents buffer returned empty despite permission granted
                if (usageMap.isEmpty()) {
                    try {
                        List<UsageStats> dailyStats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, end);
                        if (dailyStats != null) {
                            for (UsageStats stat : dailyStats) {
                                if (stat == null) continue;
                                String pkg = stat.getPackageName();
                                long fgMs = stat.getTotalTimeInForeground();
                                if (pkg == null || systemIgnored.contains(pkg) || fgMs <= 0L) continue;
                                if (stat.getLastTimeStamp() >= start) {
                                    long prev = usageMap.containsKey(pkg) ? usageMap.get(pkg) : 0L;
                                    usageMap.put(pkg, Math.max(prev, Math.min(fgMs, end - start)));
                                }
                            }
                        }
                    } catch (Exception ignored) {}
                }

                int unlockCount = keyguardHiddenCount > 0 ? keyguardHiddenCount : screenWakeCount;

                // 4. Build user-facing app items list and aggregate category times
                List<AppUsageItem> appItems = new ArrayList<>();
                long totalScreenMs = 0;
                long socialMs = 0;
                long entertainmentMs = 0;
                long productivityMs = 0;
                long gamingMs = 0;
                long otherMs = 0;

                for (Map.Entry<String, Long> entry : usageMap.entrySet()) {
                    String pkg = entry.getKey();
                    long timeMs = entry.getValue();

                    // Filter out sub-1 second transient glitches and internal system daemons
                    if (timeMs < 1000) continue;
                    if (systemIgnored.contains(pkg)) continue;

                    String appName = pkg;
                    ResolveInfo ri = launchableMap.get(pkg);
                    ApplicationInfo ai = null;
                    try {
                        ai = pm.getApplicationInfo(pkg, 0);
                    } catch (Exception ignored) {}

                    boolean isSelf = (selfPkg != null && selfPkg.equals(pkg));
                    // Filter out headless system daemons without user UI
                    if (ri == null && !isSelf) {
                        if (ai != null) {
                            CharSequence label = pm.getApplicationLabel(ai);
                            if (label != null && label.length() > 0) {
                                appName = label.toString();
                            }
                            if ((ai.flags & ApplicationInfo.FLAG_SYSTEM) != 0 &&
                                !SOCIAL_PACKAGES.contains(pkg) &&
                                !ENTERTAINMENT_PACKAGES.contains(pkg) &&
                                !PRODUCTIVITY_PACKAGES.contains(pkg) &&
                                (appName == null || appName.equals(pkg) || pkg.startsWith("com.android.providers."))) {
                                continue;
                            }
                        } else {
                            continue;
                        }
                    } else if (ri != null) {
                        try {
                            CharSequence label = ri.loadLabel(pm);
                            if (label != null && label.length() > 0) {
                                appName = label.toString();
                            }
                        } catch (Exception ignored) {}
                    } else if (ai != null) {
                        try {
                            CharSequence label = pm.getApplicationLabel(ai);
                            if (label != null && label.length() > 0) {
                                appName = label.toString();
                            }
                        } catch (Exception ignored) {}
                    }

                    String category = classifyAppCategory(pkg, pm);

                    totalScreenMs += timeMs;

                    if ("social".equals(category)) socialMs += timeMs;
                    else if ("entertainment".equals(category)) entertainmentMs += timeMs;
                    else if ("productivity".equals(category)) productivityMs += timeMs;
                    else if ("gaming".equals(category)) gamingMs += timeMs;
                    else otherMs += timeMs;

                    appItems.add(new AppUsageItem(pkg, appName, timeMs, category, ri));
                }

                // Sort descending by usage time
                Collections.sort(appItems, (a, b) -> Long.compare(b.timeMs, a.timeMs));

                JSArray appsArray = new JSArray();
                int iconCount = 0;
                for (AppUsageItem item : appItems) {
                    JSObject appObj = new JSObject();
                    appObj.put("packageName", item.packageName);
                    appObj.put("appName", item.appName);
                    appObj.put("screenSeconds", Math.round(item.timeMs / 1000.0));
                    appObj.put("screenMinutes", Math.round(item.timeMs / 60000.0));
                    appObj.put("category", item.category);

                    // Encode icon for top 20 apps
                    if (iconCount < 20) {
                        try {
                            Drawable drawable = null;
                            if (item.resolveInfo != null) {
                                drawable = item.resolveInfo.loadIcon(pm);
                            } else {
                                drawable = pm.getApplicationIcon(item.packageName);
                            }
                            if (drawable != null) {
                                String base64Icon = encodeDrawableToBase64(drawable);
                                appObj.put("icon", "data:image/png;base64," + base64Icon);
                                iconCount++;
                            }
                        } catch (Exception ignored) {}
                    }
                    appsArray.put(appObj);
                }

                long totalSeconds = Math.round(totalScreenMs / 1000.0);
                long totalMinutes = Math.round(totalScreenMs / 60000.0);

                JSObject categoriesObj = new JSObject();
                categoriesObj.put("productivity", makeCategoryObj(productivityMs, totalScreenMs));
                categoriesObj.put("social", makeCategoryObj(socialMs, totalScreenMs));
                categoriesObj.put("entertainment", makeCategoryObj(entertainmentMs, totalScreenMs));
                categoriesObj.put("gaming", makeCategoryObj(gamingMs, totalScreenMs));
                categoriesObj.put("other", makeCategoryObj(otherMs, totalScreenMs));

                JSObject ret = new JSObject();
                ret.put("permissionGranted", true);
                ret.put("totalScreenSeconds", totalSeconds);
                ret.put("totalScreenMinutes", totalMinutes);
                ret.put("unlockCount", unlockCount);
                ret.put("categories", categoriesObj);
                ret.put("apps", appsArray);

                call.resolve(ret);
            } catch (Exception e) {
                Log.e(TAG, "Error calculating screen time: " + e.getMessage(), e);
                call.reject("Failed to query screen usage: " + e.getMessage());
            }
        }).start();
    }

    /**
     * Get list of all launchable device applications (for focus mode blocklist selection)
     */
    @PluginMethod
    public void getInstalledApps(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context is null");
            return;
        }

        new Thread(() -> {
            try {
                PackageManager pm = ctx.getPackageManager();
                Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
                mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
                List<ResolveInfo> launchables = pm.queryIntentActivities(mainIntent, 0);

                JSArray appsArray = new JSArray();
                for (ResolveInfo ri : launchables) {
                    if (ri.activityInfo != null && ri.activityInfo.packageName != null) {
                        String pkg = ri.activityInfo.packageName;
                        if (pkg.equals(ctx.getPackageName())) continue; // Skip self

                        String label = ri.loadLabel(pm).toString();
                        String category = classifyAppCategory(pkg, pm);

                        JSObject obj = new JSObject();
                        obj.put("packageName", pkg);
                        obj.put("appName", label);
                        obj.put("category", category);
                        appsArray.put(obj);
                    }
                }

                JSObject ret = new JSObject();
                ret.put("apps", appsArray);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to list installed apps: " + e.getMessage());
            }
        }).start();
    }

    /**
     * Start a native Focus Session with persistent notification and DND shield
     */
    @PluginMethod
    public void startFocusSession(PluginCall call) {
        String sessionType = call.getString("sessionType", "pomodoro");
        int minutes = call.getInt("minutes", 25);
        boolean enableDnd = call.getBoolean("enableDnd", true);

        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context is null");
            return;
        }

        try {
            // Setup Notification Channel
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(
                    FOCUS_CHANNEL_ID,
                    "Lumen Focus Mode",
                    NotificationManager.IMPORTANCE_LOW
                );
                channel.setDescription("Ongoing focus mode session notifications");
                nm.createNotificationChannel(channel);
            }

            // Trigger DND if permitted
            if (enableDnd && nm != null && nm.isNotificationPolicyAccessGranted()) {
                nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY);
            }

            // Post ongoing notification
            if (nm != null) {
                NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, FOCUS_CHANNEL_ID)
                    .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                    .setContentTitle("🛡️ Lumen Focus Shield Active")
                    .setContentText(sessionType.toUpperCase() + " • " + minutes + "m session in progress")
                    .setOngoing(true)
                    .setPriority(NotificationCompat.PRIORITY_LOW);

                nm.notify(FOCUS_NOTIFICATION_ID, builder.build());
            }

            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("minutes", minutes);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to start focus session: " + e.getMessage());
        }
    }

    /**
     * Stop native Focus Session and clear ongoing notifications and DND
     */
    @PluginMethod
    public void stopFocusSession(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context is null");
            return;
        }

        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(FOCUS_NOTIFICATION_ID);
                if (nm.isNotificationPolicyAccessGranted()) {
                    nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL);
                }
            }

            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to stop focus session: " + e.getMessage());
        }
    }

    // ========================================================================
    // HELPER METHODS
    // ========================================================================

    private boolean isUsageAccessGranted() {
        Context ctx = getContext();
        if (ctx == null) return false;
        try {
            AppOpsManager appOps = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
            if (appOps != null) {
                int mode;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    mode = appOps.unsafeCheckOpNoThrow(
                        AppOpsManager.OPSTR_GET_USAGE_STATS,
                        Process.myUid(),
                        ctx.getPackageName()
                    );
                } else {
                    mode = appOps.checkOpNoThrow(
                        AppOpsManager.OPSTR_GET_USAGE_STATS,
                        Process.myUid(),
                        ctx.getPackageName()
                    );
                }
                if (mode == AppOpsManager.MODE_ALLOWED) return true;
                if (mode == AppOpsManager.MODE_DEFAULT) {
                    return ctx.checkCallingOrSelfPermission("android.permission.PACKAGE_USAGE_STATS")
                        == PackageManager.PERMISSION_GRANTED;
                }
                return false;
            }
        } catch (Exception e) {
            Log.e(TAG, "Error checking usage permission: " + e.getMessage());
        }
        return false;
    }

    private void addClampedUsage(
        Map<String, Long> usageMap,
        Set<String> systemIgnored,
        String pkg,
        long rawStart,
        long rawEnd,
        long dayStart,
        long dayEnd
    ) {
        if (pkg == null || systemIgnored.contains(pkg)) return;
        long s = Math.max(dayStart, rawStart);
        long e = Math.min(dayEnd, rawEnd);
        if (e > s) {
            long delta = e - s;
            // Safety guard against corrupted single intervals exceeding 24h
            if (delta <= 86400000L) {
                long prev = usageMap.containsKey(pkg) ? usageMap.get(pkg) : 0L;
                usageMap.put(pkg, prev + delta);
            }
        }
    }

    private boolean isDeviceInteractiveAndUnlocked(Context ctx) {
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isInteractive()) return false;
            KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null && km.isKeyguardLocked()) return false;
        } catch (Exception ignored) {}
        return true;
    }

    private String classifyAppCategory(String pkg, PackageManager pm) {
        if (SOCIAL_PACKAGES.contains(pkg)) return "social";
        if (ENTERTAINMENT_PACKAGES.contains(pkg)) return "entertainment";
        if (PRODUCTIVITY_PACKAGES.contains(pkg)) return "productivity";

        try {
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                int cat = ai.category;
                if (cat == ApplicationInfo.CATEGORY_SOCIAL) return "social";
                if (cat == ApplicationInfo.CATEGORY_VIDEO || cat == ApplicationInfo.CATEGORY_AUDIO) return "entertainment";
                if (cat == ApplicationInfo.CATEGORY_PRODUCTIVITY) return "productivity";
                if (cat == ApplicationInfo.CATEGORY_GAME) return "gaming";
            }
            if ((ai.flags & ApplicationInfo.FLAG_IS_GAME) != 0) {
                return "gaming";
            }
        } catch (Exception ignored) {}

        if (pkg.contains("game") || pkg.contains("arcade")) return "gaming";
        if (pkg.contains("video") || pkg.contains("music") || pkg.contains("play")) return "entertainment";
        if (pkg.contains("chat") || pkg.contains("message") || pkg.contains("social")) return "social";
        if (pkg.contains("mail") || pkg.contains("doc") || pkg.contains("calc") || pkg.contains("note")) return "productivity";

        return "other";
    }

    private String encodeDrawableToBase64(Drawable drawable) {
        int width = drawable.getIntrinsicWidth() > 0 ? Math.min(drawable.getIntrinsicWidth(), 96) : 64;
        int height = drawable.getIntrinsicHeight() > 0 ? Math.min(drawable.getIntrinsicHeight(), 96) : 64;

        Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        drawable.setBounds(0, 0, canvas.getWidth(), canvas.getHeight());
        drawable.draw(canvas);

        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        bitmap.compress(Bitmap.CompressFormat.PNG, 85, baos);
        return Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
    }

    private JSObject makeCategoryObj(long categoryMs, long totalScreenMs) {
        JSObject obj = new JSObject();
        long seconds = Math.round(categoryMs / 1000.0);
        long minutes = Math.round(categoryMs / 60000.0);
        obj.put("seconds", seconds);
        obj.put("minutes", minutes);
        int pct = totalScreenMs > 0 ? (int) Math.round(((double) categoryMs / totalScreenMs) * 100.0) : 0;
        obj.put("percentage", pct);
        return obj;
    }

    private JSObject createEmptyCategories() {
        JSObject obj = new JSObject();
        obj.put("productivity", makeCategoryObj(0, 0));
        obj.put("social", makeCategoryObj(0, 0));
        obj.put("entertainment", makeCategoryObj(0, 0));
        obj.put("gaming", makeCategoryObj(0, 0));
        obj.put("other", makeCategoryObj(0, 0));
        return obj;
    }

    private static class AppUsageItem {
        final String packageName;
        final String appName;
        final long timeMs;
        final String category;
        final ResolveInfo resolveInfo;

        AppUsageItem(String packageName, String appName, long timeMs, String category, ResolveInfo resolveInfo) {
            this.packageName = packageName;
            this.appName = appName;
            this.timeMs = timeMs;
            this.category = category;
            this.resolveInfo = resolveInfo;
        }
    }
}
