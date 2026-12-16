package com.dompetq.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PersistableBundle;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;

/**
 * Notifikasi lokal DompetQ tanpa server push (bukan FCM).
 *
 * Aplikasi memeriksa sendiri secara berkala lewat JobScheduler (12 jam):
 * - job "update": butuh jaringan, memeriksa release terbaru GitHub;
 * - job "local": tanpa jaringan, mengevaluasi snapshot budget & target
 *   tabungan yang disinkronkan JS dari localStorage WebView lewat
 *   AndroidBridge.syncNotificationData(json) ke SharedPreferences.
 *
 * Dedupe disimpan di SharedPreferences: versi update terakhir yang
 * dinotifikasikan, ambang budget per kategori+bulan, dan pengingat
 * tabungan per target+tenggat. Penanda dedupe hanya ditulis bila
 * notifikasi benar-benar ditampilkan (izin diberikan).
 */
final class NotificationHelper {

    static final String PREFS = "dompetq_notifications";
    static final String KEY_SNAPSHOT = "snapshot_json";
    static final String KEY_PERMISSION_ASKED = "permission_asked";
    private static final String KEY_LAST_UPDATE_VERSION = "last_notified_update_version";
    private static final String KEY_BUDGET_DEDUPE = "budget_dedupe";
    private static final String KEY_SAVINGS_DEDUPE = "savings_dedupe";

    private static final String CHANNEL_UPDATE = "dompetq_update";
    private static final String CHANNEL_REMINDERS = "dompetq_reminders";
    private static final int JOB_UPDATE_ID = 1001;
    private static final int JOB_LOCAL_ID = 1002;
    private static final long PERIOD_MS = TimeUnit.HOURS.toMillis(12);
    private static final long FLEX_MS = TimeUnit.HOURS.toMillis(2);
    private static final String UPDATE_API_URL =
            "https://api.github.com/repos/armpxz/DompetQ/releases/latest";

    private NotificationHelper() {
    }

    // ---------- snapshot & pengaturan ----------

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void saveSnapshot(Context context, String json) {
        if (json == null || json.isEmpty()) {
            return;
        }
        try {
            new JSONObject(json); // validasi saja
        } catch (Exception e) {
            return;
        }
        prefs(context).edit().putString(KEY_SNAPSHOT, json).apply();
    }

    private static JSONObject snapshot(Context context) {
        String raw = prefs(context).getString(KEY_SNAPSHOT, "");
        if (raw == null || raw.isEmpty()) {
            return new JSONObject();
        }
        try {
            return new JSONObject(raw);
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private static JSONObject notifSettings(JSONObject snap) {
        JSONObject n = snap.optJSONObject("notifications");
        return n != null ? n : new JSONObject();
    }

    /** Default sopan: saklar aktif, tetapi notifikasi hanya tampil setelah izin diberikan. */
    private static boolean settingOn(JSONObject snap, String key) {
        JSONObject n = notifSettings(snap);
        return !n.has(key) || n.optBoolean(key, true);
    }

    private static String language(JSONObject snap) {
        String lang = snap.optString("language", "id");
        return TEXTS.containsKey(lang) ? lang : "id";
    }

    // ---------- penjadwalan ----------

    static void scheduleJobs(Context context) {
        JobScheduler scheduler =
                (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (scheduler == null) {
            return;
        }
        JSONObject snap = snapshot(context);
        boolean master = settingOn(snap, "master");
        boolean update = master && settingOn(snap, "update");
        boolean local = master && (settingOn(snap, "budget") || settingOn(snap, "savings"));
        if (update) {
            schedule(context, scheduler, JOB_UPDATE_ID, "update", true);
        } else {
            scheduler.cancel(JOB_UPDATE_ID);
        }
        if (local) {
            schedule(context, scheduler, JOB_LOCAL_ID, "local", false);
        } else {
            scheduler.cancel(JOB_LOCAL_ID);
        }
    }

    private static void schedule(Context context, JobScheduler scheduler,
                                 int jobId, String kind, boolean needsNetwork) {
        PersistableBundle extras = new PersistableBundle();
        extras.putString("kind", kind);
        JobInfo.Builder builder = new JobInfo.Builder(jobId,
                new ComponentName(context, NotificationJobService.class))
                .setPeriodic(PERIOD_MS, FLEX_MS)
                .setPersisted(true) // bertahan setelah reboot (RECEIVE_BOOT_COMPLETED)
                .setExtras(extras)
                .setBackoffCriteria(TimeUnit.MINUTES.toMillis(30),
                        JobInfo.BACKOFF_POLICY_EXPONENTIAL);
        if (needsNetwork) {
            builder.setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY);
        }
        try {
            scheduler.schedule(builder.build());
        } catch (Exception ignored) {
            // JobScheduler tidak tersedia di sebagian perangkat; abaikan.
        }
    }

    // ---------- izin ----------

    static boolean hasNotificationPermission(Context context) {
        if (Build.VERSION.SDK_INT >= 33
                && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        NotificationManager nm =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        return nm != null && nm.areNotificationsEnabled();
    }

    /** "granted" | "not_asked" | "denied" untuk ditampilkan di UI pengaturan. */
    static String permissionStatus(Context context) {
        if (hasNotificationPermission(context)) {
            return "granted";
        }
        return prefs(context).getBoolean(KEY_PERMISSION_ASKED, false)
                ? "denied" : "not_asked";
    }

    // ---------- evaluasi ----------

    /** Dipanggil job lokal dan setelah sinkronisasi data dari JS. */
    static void evaluateLocal(Context context) {
        JSONObject snap = snapshot(context);
        if (!settingOn(snap, "master") || !hasNotificationPermission(context)) {
            return;
        }
        if (settingOn(snap, "budget")) {
            evaluateBudgets(context, snap);
        }
        if (settingOn(snap, "savings")) {
            evaluateSavings(context, snap);
        }
    }

    private static void evaluateBudgets(Context context, JSONObject snap) {
        String currentMonth = new SimpleDateFormat("yyyy-MM", Locale.ROOT)
                .format(new Date());
        // Snapshot bulan lalu sudah basi; budget bulan berjalan belum diketahui.
        if (!currentMonth.equals(snap.optString("month", ""))) {
            return;
        }
        JSONArray budgets = snap.optJSONArray("budgets");
        if (budgets == null) {
            return;
        }
        SharedPreferences prefs = prefs(context);
        Set<String> dedupe = new HashSet<>(
                prefs.getStringSet(KEY_BUDGET_DEDUPE, new HashSet<String>()));
        // Buang penanda bulan-bulan lama agar tidak menumpuk.
        dedupe.removeIf(k -> !k.startsWith(currentMonth + "|"));
        boolean changed = false;
        String lang = language(snap);
        for (int i = 0; i < budgets.length(); i++) {
            JSONObject b = budgets.optJSONObject(i);
            if (b == null) {
                continue;
            }
            double limit = b.optDouble("limit", 0);
            double used = b.optDouble("used", 0);
            if (limit <= 0) {
                continue;
            }
            double pct = used / limit * 100.0;
            int threshold = pct >= 100 ? 100 : (pct >= 80 ? 80 : 0);
            if (threshold == 0) {
                continue;
            }
            String key = currentMonth + "|" + b.optString("id", "") + "|" + threshold;
            if (dedupe.contains(key)) {
                continue;
            }
            String name = b.optString("name", "Budget");
            String title = text(lang, threshold >= 100
                    ? "budget_over_title" : "budget_near_title");
            String body = String.format(text(lang, threshold >= 100
                            ? "budget_over_text" : "budget_near_text"),
                    name, Math.round(pct),
                    b.optString("usedText", fmtMoney(used, snap)),
                    b.optString("limitText", fmtMoney(limit, snap)));
            int id = 3000 + Math.abs(key.hashCode() % 10000);
            if (notify(context, CHANNEL_REMINDERS, id, title, body, "budget")) {
                dedupe.add(key);
                // Ambang 80% tidak perlu menyusul bila sudah lewat 100%.
                if (threshold >= 100) {
                    dedupe.add(currentMonth + "|" + b.optString("id", "") + "|80");
                }
                changed = true;
            }
        }
        if (changed) {
            prefs.edit().putStringSet(KEY_BUDGET_DEDUPE, dedupe).apply();
        }
    }

    private static void evaluateSavings(Context context, JSONObject snap) {
        JSONArray goals = snap.optJSONArray("goals");
        if (goals == null) {
            return;
        }
        SharedPreferences prefs = prefs(context);
        Set<String> dedupe = new HashSet<>(
                prefs.getStringSet(KEY_SAVINGS_DEDUPE, new HashSet<String>()));
        boolean changed = false;
        String lang = language(snap);
        long today = startOfDay(new Date());
        for (int i = 0; i < goals.length(); i++) {
            JSONObject g = goals.optJSONObject(i);
            if (g == null) {
                continue;
            }
            double target = g.optDouble("target", 0);
            double collected = g.optDouble("collected", 0);
            String deadline = g.optString("deadline", "");
            if (target <= 0 || collected >= target || deadline.isEmpty()) {
                continue;
            }
            long deadlineMs;
            try {
                Date parsed = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT)
                        .parse(deadline);
                if (parsed == null) {
                    continue;
                }
                deadlineMs = startOfDay(parsed);
            } catch (Exception e) {
                continue;
            }
            long days = (deadlineMs - today) / TimeUnit.DAYS.toMillis(1);
            String kind = days < 0 ? "overdue" : (days <= 7 ? "soon" : "");
            if (kind.isEmpty()) {
                continue;
            }
            String key = g.optString("id", "") + "|" + deadline + "|" + kind;
            if (dedupe.contains(key)) {
                continue;
            }
            String name = g.optString("name", "Target tabungan");
            String remaining = g.optString("remainingText",
                    fmtMoney(target - collected, snap));
            String title;
            String body;
            if ("overdue".equals(kind)) {
                title = text(lang, "savings_overdue_title");
                body = String.format(text(lang, "savings_overdue_text"),
                        name, remaining);
            } else {
                title = text(lang, "savings_soon_title");
                body = String.format(text(lang, "savings_soon_text"),
                        name, days, remaining);
            }
            int id = 20000 + Math.abs(key.hashCode() % 10000);
            if (notify(context, CHANNEL_REMINDERS, id, title, body, "tabungan")) {
                dedupe.add(key);
                changed = true;
            }
        }
        if (changed) {
            prefs.edit().putStringSet(KEY_SAVINGS_DEDUPE, dedupe).apply();
        }
    }

    /** Dipanggil job update (butuh jaringan). */
    static void checkUpdateAndNotify(Context context) {
        JSONObject snap = snapshot(context);
        if (!settingOn(snap, "master") || !settingOn(snap, "update")
                || !hasNotificationPermission(context)) {
            return;
        }
        try {
            HttpURLConnection conn =
                    (HttpURLConnection) new URL(UPDATE_API_URL).openConnection();
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "DompetQ-Android");
            conn.setRequestProperty("Accept", "application/vnd.github+json");
            String body;
            try {
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    return;
                }
                StringBuilder sb = new StringBuilder();
                try (BufferedReader reader = new BufferedReader(
                        new InputStreamReader(conn.getInputStream(),
                                StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = reader.readLine()) != null) {
                        sb.append(line).append('\n');
                    }
                }
                body = sb.toString();
            } finally {
                conn.disconnect();
            }
            JSONObject release = new JSONObject(body);
            String tag = release.optString("tag_name", "").trim();
            String latest = tag.startsWith("v") || tag.startsWith("V")
                    ? tag.substring(1) : tag;
            if (latest.isEmpty()
                    || compareVersions(latest, currentVersionName(context)) <= 0) {
                return;
            }
            SharedPreferences prefs = prefs(context);
            if (latest.equals(prefs.getString(KEY_LAST_UPDATE_VERSION, ""))) {
                return; // versi ini sudah pernah dinotifikasikan
            }
            boolean hasApk = false;
            JSONArray assets = release.optJSONArray("assets");
            if (assets != null) {
                for (int i = 0; i < assets.length(); i++) {
                    JSONObject asset = assets.optJSONObject(i);
                    if (asset != null
                            && "DompetQ.apk".equals(asset.optString("name"))) {
                        hasApk = true;
                        break;
                    }
                }
            }
            if (!hasApk) {
                return;
            }
            String lang = language(snap);
            String title = String.format(text(lang, "update_title"), latest);
            String notes = firstNotesLine(release.optString("body", ""));
            String textBody = notes.isEmpty()
                    ? text(lang, "update_text") : notes;
            if (notify(context, CHANNEL_UPDATE, 2001, title, textBody, "update")) {
                prefs.edit().putString(KEY_LAST_UPDATE_VERSION, latest).apply();
            }
        } catch (Exception ignored) {
            // Offline / GitHub tidak terjangkau: coba lagi pada periode job berikut.
        }
    }

    // ---------- menampilkan notifikasi ----------

    private static boolean notify(Context context, String channelId, int id,
                                  String title, String body, String openView) {
        if (!hasNotificationPermission(context)) {
            return false;
        }
        NotificationManager nm =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return false;
        }
        ensureChannels(context, nm);
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.setData(Uri.parse("dompetq://notification/" + openView));
        intent.putExtra("open_view", openView);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pending = PendingIntent.getActivity(context, id, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(context, channelId)
                : new Notification.Builder(context);
        builder.setSmallIcon(smallIcon(context))
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setContentIntent(pending)
                .setAutoCancel(true);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            builder.setPriority(Notification.PRIORITY_DEFAULT);
        }
        try {
            nm.notify(id, builder.build());
            return true;
        } catch (SecurityException e) {
            return false;
        }
    }

    private static int smallIcon(Context context) {
        int res = context.getResources().getIdentifier(
                "ic_launcher", "drawable", context.getPackageName());
        return res != 0 ? res : android.R.drawable.stat_notify_more;
    }

    private static void ensureChannels(Context context, NotificationManager nm) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        String lang = language(snapshot(context));
        NotificationChannel update = new NotificationChannel(CHANNEL_UPDATE,
                text(lang, "channel_update"), NotificationManager.IMPORTANCE_DEFAULT);
        update.setDescription(text(lang, "channel_update_desc"));
        nm.createNotificationChannel(update);
        NotificationChannel reminders = new NotificationChannel(CHANNEL_REMINDERS,
                text(lang, "channel_reminders"),
                NotificationManager.IMPORTANCE_DEFAULT);
        reminders.setDescription(text(lang, "channel_reminders_desc"));
        nm.createNotificationChannel(reminders);
    }

    // ---------- util ----------

    private static long startOfDay(Date date) {
        Calendar cal = Calendar.getInstance();
        cal.setTime(date);
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis();
    }

    /** Cadangan bila snapshot lama belum membawa teks terformat dari JS:
        simbol/desimal mengikuti mata uang snapshot, pemisah mengikuti
        bahasa. Nominal tidak pernah dikonversi kurs. */
    private static String fmtMoney(double amount, JSONObject snap) {
        String code = snap != null ? snap.optString("currency", "IDR") : "IDR";
        String lang = language(snap);
        String symbol;
        int decimals;
        switch (code) {
            case "USD": symbol = "$"; decimals = 2; break;
            case "EUR": symbol = "\u20ac"; decimals = 2; break;
            case "GBP": symbol = "\u00a3"; decimals = 2; break;
            case "JPY": symbol = "\u00a5"; decimals = 0; break;
            case "SGD": symbol = "S$"; decimals = 2; break;
            case "MYR": symbol = "RM"; decimals = 2; break;
            case "CNY": symbol = "\u00a5"; decimals = 2; break;
            case "AUD": symbol = "A$"; decimals = 2; break;
            default: symbol = "Rp"; decimals = 0; break;
        }
        boolean dotDecimal = "en".equals(lang) || "zh".equals(lang) || "ja".equals(lang);
        char thou = dotDecimal ? ',' : '.';
        char dec = dotDecimal ? '.' : ',';
        String fixed = String.format(java.util.Locale.ROOT, "%." + decimals + "f",
                Math.abs(amount));
        String[] parts = fixed.split("\\.");
        String digits = parts[0];
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < digits.length(); i++) {
            if (i > 0 && (digits.length() - i) % 3 == 0) {
                sb.append(thou);
            }
            sb.append(digits.charAt(i));
        }
        if (decimals > 0 && parts.length > 1) {
            sb.append(dec).append(parts[1]);
        }
        return (amount < 0 ? "-" : "") + symbol + sb;
    }

    private static String firstNotesLine(String notes) {
        if (notes == null) {
            return "";
        }
        for (String line : notes.split("\n")) {
            String cleaned = line.trim()
                    .replaceAll("^#+\\s*", "")
                    .replaceAll("^-\\s*", "")
                    .replace("**", "")
                    .trim();
            if (!cleaned.isEmpty()) {
                return cleaned.length() > 140
                        ? cleaned.substring(0, 140).trim() + "…" : cleaned;
            }
        }
        return "";
    }

    private static String currentVersionName(Context context) {
        try {
            PackageInfo info = context.getPackageManager()
                    .getPackageInfo(context.getPackageName(), 0);
            if (info.versionName != null && !info.versionName.isEmpty()) {
                return info.versionName;
            }
        } catch (Exception ignored) {
            // jatuh ke fallback
        }
        return "0";
    }

    static int compareVersions(String a, String b) {
        int[] pa = parseVersion(a);
        int[] pb = parseVersion(b);
        int len = Math.max(pa.length, pb.length);
        for (int i = 0; i < len; i++) {
            int va = i < pa.length ? pa[i] : 0;
            int vb = i < pb.length ? pb[i] : 0;
            if (va != vb) {
                return va < vb ? -1 : 1;
            }
        }
        return 0;
    }

    private static int[] parseVersion(String version) {
        if (version == null) {
            return new int[0];
        }
        String v = version.trim();
        if (v.startsWith("v") || v.startsWith("V")) {
            v = v.substring(1);
        }
        String[] parts = v.split("\\.");
        int[] out = new int[parts.length];
        for (int i = 0; i < parts.length; i++) {
            String digits = parts[i].replaceAll("[^0-9].*$", "");
            try {
                out[i] = digits.isEmpty() ? 0 : Integer.parseInt(digits);
            } catch (NumberFormatException e) {
                out[i] = 0;
            }
        }
        return out;
    }

    // ---------- teks 6 bahasa ----------

    private static String text(String lang, String key) {
        Map<String, String> map = TEXTS.get(lang);
        if (map == null) {
            map = TEXTS.get("id");
        }
        String value = map.get(key);
        return value != null ? value : key;
    }

    private static Map<String, String> texts(String... pairs) {
        Map<String, String> map = new HashMap<>();
        for (int i = 0; i + 1 < pairs.length; i += 2) {
            map.put(pairs[i], pairs[i + 1]);
        }
        return map;
    }

    private static final Map<String, Map<String, String>> TEXTS = new HashMap<>();

    static {
        TEXTS.put("id", texts(
                "channel_update", "Pembaruan",
                "channel_update_desc", "Versi baru DompetQ tersedia",
                "channel_reminders", "Pengingat",
                "channel_reminders_desc", "Peringatan budget dan tenggat tabungan",
                "update_title", "DompetQ versi %s tersedia",
                "update_text", "Ketuk untuk mengunduh dan menginstall versi terbaru.",
                "budget_near_title", "Budget hampir habis",
                "budget_near_text", "%s sudah terpakai %d%% (%s dari %s).",
                "budget_over_title", "Budget terlampaui",
                "budget_over_text", "%s sudah terpakai %d%% (%s dari %s).",
                "savings_soon_title", "Tenggat tabungan mendekat",
                "savings_soon_text", "%s: %d hari lagi, masih kurang %s.",
                "savings_overdue_title", "Tenggat tabungan sudah lewat",
                "savings_overdue_text", "%s belum tercapai, masih kurang %s."));
        TEXTS.put("en", texts(
                "channel_update", "Updates",
                "channel_update_desc", "A new DompetQ version is available",
                "channel_reminders", "Reminders",
                "channel_reminders_desc", "Budget warnings and savings deadlines",
                "update_title", "DompetQ version %s is available",
                "update_text", "Tap to download and install the latest version.",
                "budget_near_title", "Budget almost used up",
                "budget_near_text", "%s is at %d%% (%s of %s).",
                "budget_over_title", "Budget exceeded",
                "budget_over_text", "%s is at %d%% (%s of %s).",
                "savings_soon_title", "Savings deadline approaching",
                "savings_soon_text", "%s: %d days left, still %s to go.",
                "savings_overdue_title", "Savings deadline has passed",
                "savings_overdue_text", "%s is not reached yet, still %s to go."));
        TEXTS.put("ms", texts(
                "channel_update", "Kemas kini",
                "channel_update_desc", "Versi baharu DompetQ tersedia",
                "channel_reminders", "Peringatan",
                "channel_reminders_desc", "Amaran belanjawan dan tenggat simpanan",
                "update_title", "DompetQ versi %s tersedia",
                "update_text", "Ketik untuk memuat turun dan memasang versi terkini.",
                "budget_near_title", "Belanjawan hampir habis",
                "budget_near_text", "%s sudah digunakan %d%% (%s daripada %s).",
                "budget_over_title", "Belanjawan melebihi had",
                "budget_over_text", "%s sudah digunakan %d%% (%s daripada %s).",
                "savings_soon_title", "Tenggat simpanan semakin dekat",
                "savings_soon_text", "%s: %d hari lagi, masih kurang %s.",
                "savings_overdue_title", "Tenggat simpanan sudah lepas",
                "savings_overdue_text", "%s belum tercapai, masih kurang %s."));
        TEXTS.put("es", texts(
                "channel_update", "Actualizaciones",
                "channel_update_desc", "Hay una nueva versión de DompetQ",
                "channel_reminders", "Recordatorios",
                "channel_reminders_desc", "Avisos de presupuesto y plazos de ahorro",
                "update_title", "DompetQ versión %s disponible",
                "update_text", "Toca para descargar e instalar la última versión.",
                "budget_near_title", "Presupuesto casi agotado",
                "budget_near_text", "%s va al %d%% (%s de %s).",
                "budget_over_title", "Presupuesto superado",
                "budget_over_text", "%s va al %d%% (%s de %s).",
                "savings_soon_title", "Plazo de ahorro cercano",
                "savings_soon_text", "%s: quedan %d días, faltan %s.",
                "savings_overdue_title", "El plazo de ahorro ya pasó",
                "savings_overdue_text", "%s aún no se alcanza, faltan %s."));
        TEXTS.put("zh", texts(
                "channel_update", "更新",
                "channel_update_desc", "DompetQ 有新版本可用",
                "channel_reminders", "提醒",
                "channel_reminders_desc", "预算警告和储蓄期限",
                "update_title", "DompetQ %s 版可用",
                "update_text", "点按下载并安装最新版本。",
                "budget_near_title", "预算即将用完",
                "budget_near_text", "%s 已用 %d%%（%s / %s）。",
                "budget_over_title", "预算已超支",
                "budget_over_text", "%s 已用 %d%%（%s / %s）。",
                "savings_soon_title", "储蓄期限临近",
                "savings_soon_text", "%s：还剩 %d 天，还差 %s。",
                "savings_overdue_title", "储蓄期限已过",
                "savings_overdue_text", "%s 尚未达成，还差 %s。"));
        TEXTS.put("ja", texts(
                "channel_update", "アップデート",
                "channel_update_desc", "DompetQ の新しいバージョンがあります",
                "channel_reminders", "リマインダー",
                "channel_reminders_desc", "予算の警告と貯金の期限",
                "update_title", "DompetQ バージョン %s が利用可能です",
                "update_text", "タップして最新版をダウンロードしてインストール。",
                "budget_near_title", "予算がほぼ上限です",
                "budget_near_text", "%s は %d%% 使用済み（%s / %s）。",
                "budget_over_title", "予算を超過しました",
                "budget_over_text", "%s は %d%% 使用済み（%s / %s）。",
                "savings_soon_title", "貯金の期限が近づいています",
                "savings_soon_text", "%s：あと %d 日、残り %s。",
                "savings_overdue_title", "貯金の期限を過ぎました",
                "savings_overdue_text", "%s は未達成で、残り %s。"));
    }
}
