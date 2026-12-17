package com.dompetq.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.util.HashMap;
import java.util.Map;

/**
 * Widget layar utama DompetQ.
 *
 * Data dibaca dari snapshot yang disinkronkan JS lewat
 * AndroidBridge.syncNotificationData (field "widget") ke SharedPreferences.
 * Setiap sinkronisasi memicu updateAll(), jadi widget selalu mengikuti
 * perubahan transaksi/budget/target/pengaturan. updatePeriodMillis di
 * metadata hanya penyegar berkala (mis. pergantian bulan).
 *
 * Ukuran: kecil sekitar 2x2 (saldo + masuk/keluar + tombol cepat),
 * sedang sekitar 4x2 (+ surplus + budget terdekat habis), besar sekitar
 * 4x4 (+ total sisa budget + target tabungan terdekat). Layout dipilih
 * dari ukuran widget saat ini dan diganti saat widget di-resize.
 */
public class DompetQWidgetProvider extends AppWidgetProvider {

    private static final int SIZE_SMALL = 0;
    private static final int SIZE_MEDIUM = 1;
    private static final int SIZE_LARGE = 2;

    private static final int COLOR_TEXT_LIGHT = 0xFF14201A;
    private static final int COLOR_MUTED_LIGHT = 0xFF42564A;
    private static final int COLOR_TEXT_DARK = 0xFFF0F6F1;
    private static final int COLOR_MUTED_DARK = 0xFFB3C4B8;
    private static final int COLOR_INCOME = 0xFF0A6B50;
    private static final int COLOR_INCOME_DARK = 0xFF3ECF97;
    private static final int COLOR_EXPENSE = 0xFFB42318;
    private static final int COLOR_EXPENSE_DARK = 0xFFFFA08F;

    /** Panggil setelah snapshot baru tersimpan agar semua widget mutakhir. */
    static void updateAll(Context context) {
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(
                    new ComponentName(context, DompetQWidgetProvider.class));
            for (int id : ids) {
                updateWidget(context, manager, id);
            }
        } catch (Exception ignored) {
            // Widget tidak boleh membuat aplikasi utama gagal.
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateWidget(context, manager, id);
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager,
                                          int appWidgetId, Bundle newOptions) {
        updateWidget(context, manager, appWidgetId);
    }

    private static int sizeFor(Bundle options) {
        int minWidth = options != null
                ? options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250) : 250;
        int minHeight = options != null
                ? options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110) : 110;
        if (minWidth < 200) {
            return SIZE_SMALL;
        }
        return minHeight < 200 ? SIZE_MEDIUM : SIZE_LARGE;
    }

    private static JSONObject widgetSnapshot(Context context) {
        String raw = NotificationHelper.prefs(context)
                .getString(NotificationHelper.KEY_SNAPSHOT, "");
        if (raw == null || raw.isEmpty()) {
            return null;
        }
        try {
            JSONObject snap = new JSONObject(raw);
            JSONObject widget = snap.optJSONObject("widget");
            if (widget == null) {
                return null;
            }
            if (!widget.has("language")) {
                widget.put("language", snap.optString("language", "id"));
            }
            return widget;
        } catch (Exception e) {
            return null;
        }
    }

    private static String resolvedTheme(Context context, JSONObject widget) {
        String resolved = widget != null ? widget.optString("themeResolved", "") : "";
        if (!resolved.isEmpty()) {
            return resolved;
        }
        String theme = widget != null ? widget.optString("theme", "system") : "system";
        if ("dark".equals(theme) || "light".equals(theme)) {
            return theme;
        }
        if (!"system".equals(theme)) {
            return theme;
        }
        int night = context.getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK;
        return night == Configuration.UI_MODE_NIGHT_YES ? "dark" : "light";
    }

    private static boolean resolveDark(Context context, JSONObject widget) {
        JSONObject colors = widget != null ? widget.optJSONObject("themeColors") : null;
        if (colors != null && colors.has("dark")) {
            return colors.optBoolean("dark", false);
        }
        String resolved = resolvedTheme(context, widget);
        return "dark".equals(resolved) || "cyberpunk".equals(resolved)
                || "galaxy".equals(resolved);
    }

    private static int parseColor(JSONObject colors, String key, int fallback) {
        if (colors == null) {
            return fallback;
        }
        try {
            return Color.parseColor(colors.optString(key, ""));
        } catch (Exception e) {
            return fallback;
        }
    }

    private static int bgDrawableFor(String resolved) {
        switch (resolved) {
            case "dark": return R.drawable.widget_bg_dark;
            case "anime": return R.drawable.widget_bg_anime;
            case "sakura": return R.drawable.widget_bg_sakura;
            case "cyberpunk": return R.drawable.widget_bg_cyberpunk;
            case "ocean": return R.drawable.widget_bg_ocean;
            case "forest": return R.drawable.widget_bg_forest;
            case "sunset": return R.drawable.widget_bg_sunset;
            case "galaxy": return R.drawable.widget_bg_galaxy;
            default: return R.drawable.widget_bg;
        }
    }

    private static int neutralDrawableFor(String resolved) {
        switch (resolved) {
            case "dark": return R.drawable.widget_button_neutral_dark;
            case "anime": return R.drawable.widget_button_neutral_anime;
            case "sakura": return R.drawable.widget_button_neutral_sakura;
            case "cyberpunk": return R.drawable.widget_button_neutral_cyberpunk;
            case "ocean": return R.drawable.widget_button_neutral_ocean;
            case "forest": return R.drawable.widget_button_neutral_forest;
            case "sunset": return R.drawable.widget_button_neutral_sunset;
            case "galaxy": return R.drawable.widget_button_neutral_galaxy;
            default: return R.drawable.widget_button_neutral;
        }
    }

    /** Ikon header widget mengikuti tema terpilih (vektor orisinal per tema). */
    private static int iconDrawableFor(String resolved) {
        switch (resolved) {
            case "dark": return R.drawable.widget_icon_dark;
            case "anime": return R.drawable.widget_icon_anime;
            case "sakura": return R.drawable.widget_icon_sakura;
            case "cyberpunk": return R.drawable.widget_icon_cyberpunk;
            case "ocean": return R.drawable.widget_icon_ocean;
            case "forest": return R.drawable.widget_icon_forest;
            case "sunset": return R.drawable.widget_icon_sunset;
            case "galaxy": return R.drawable.widget_icon_galaxy;
            default: return R.drawable.widget_icon_light;
        }
    }

    /** Ornamen badge tema dari payload sync; fallback dari tema terpilih. */
    private static String ornamentFor(Context context, JSONObject widget) {
        String ornament = widget != null ? widget.optString("iconOrnament", "") : "";
        if (!ornament.isEmpty()) {
            return ornament;
        }
        switch (resolvedTheme(context, widget)) {
            case "dark": return "\u263e";
            case "anime": return "\u2605";
            case "sakura": return "\u273f";
            case "cyberpunk": return "\u2301";
            case "ocean": return "\u2248";
            case "forest": return "\u2767";
            case "sunset": return "\u2600";
            case "galaxy": return "\u2726";
            default: return "\u25cb";
        }
    }

    private static PendingIntent actionIntent(Context context, String action, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setData(Uri.parse("dompetq://widget/" + action));
        intent.putExtra("launch_action", action);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, requestCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void updateWidget(Context context, AppWidgetManager manager, int widgetId) {
        Bundle options = manager.getAppWidgetOptions(widgetId);
        int size = sizeFor(options);
        int layout = size == SIZE_SMALL ? R.layout.widget_small
                : size == SIZE_LARGE ? R.layout.widget_large
                : R.layout.widget_medium;
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        JSONObject w = widgetSnapshot(context);
        String lang = w != null ? w.optString("language", "id") : "id";
        if (!TEXTS.containsKey(lang)) {
            lang = "id";
        }
        boolean dark = resolveDark(context, w);
        applyTheme(context, views, w, dark, size);

        // Aksi cepat selalu tersedia, termasuk saat data kosong.
        views.setOnClickPendingIntent(R.id.widget_header,
                actionIntent(context, "ringkasan", 2001));
        views.setOnClickPendingIntent(R.id.widget_balance_section,
                actionIntent(context, "ringkasan", 2002));
        views.setOnClickPendingIntent(R.id.widget_btn_income,
                actionIntent(context, "add_income", 2003));
        views.setOnClickPendingIntent(R.id.widget_btn_expense,
                actionIntent(context, "add_expense", 2004));
        if (size != SIZE_SMALL) {
            views.setOnClickPendingIntent(R.id.widget_btn_open,
                    actionIntent(context, "ringkasan", 2005));
            views.setOnClickPendingIntent(R.id.widget_budget_section,
                    actionIntent(context, "budget", 2006));
        }
        if (size == SIZE_LARGE) {
            views.setOnClickPendingIntent(R.id.widget_goal_section,
                    actionIntent(context, "tabungan", 2007));
        }

        String ornament = ornamentFor(context, w);
        views.setTextViewText(R.id.widget_title, "DompetQ " + ornament);
        views.setTextViewText(R.id.widget_btn_income,
                text(lang, "add_income") + " " + ornament);
        views.setTextViewText(R.id.widget_btn_expense,
                text(lang, "add_expense") + " " + ornament);
        if (size != SIZE_SMALL) {
            views.setTextViewText(R.id.widget_btn_open,
                    text(lang, "open") + " " + ornament);
        }

        if (w == null) {
            // Aplikasi belum pernah dibuka setelah install/update.
            views.setViewVisibility(R.id.widget_content, View.GONE);
            views.setViewVisibility(R.id.widget_empty, View.VISIBLE);
            views.setTextViewText(R.id.widget_empty, text(lang, "empty"));
            views.setTextViewText(R.id.widget_month, "");
            manager.updateAppWidget(widgetId, views);
            return;
        }

        views.setViewVisibility(R.id.widget_content, View.VISIBLE);
        views.setViewVisibility(R.id.widget_empty, View.GONE);
        int month = Math.max(0, Math.min(11, w.optInt("month", 0)));
        views.setTextViewText(R.id.widget_month,
                MONTHS.get(lang)[month] + " " + w.optInt("year", 0));

        views.setTextViewText(R.id.widget_balance_label, text(lang, "balance"));
        views.setTextViewText(R.id.widget_balance, w.optString("balanceText", "Rp0"));
        views.setTextViewText(R.id.widget_income_label, text(lang, "income"));
        views.setTextViewText(R.id.widget_income, w.optString("incomeText", "Rp0"));
        views.setTextViewText(R.id.widget_expense_label, text(lang, "expense"));
        views.setTextViewText(R.id.widget_expense, w.optString("expenseText", "Rp0"));

        if (size != SIZE_SMALL) {
            boolean positive = w.optBoolean("surplusPositive", true);
            views.setTextViewText(R.id.widget_surplus_label,
                    text(lang, positive ? "surplus" : "deficit"));
            views.setTextViewText(R.id.widget_surplus, w.optString("surplusText", "Rp0"));
            JSONObject tc = w.optJSONObject("themeColors");
            views.setTextColor(R.id.widget_surplus, positive
                    ? parseColor(tc, "income", dark ? COLOR_INCOME_DARK : COLOR_INCOME)
                    : parseColor(tc, "expense", dark ? COLOR_EXPENSE_DARK : COLOR_EXPENSE));
            fillBudget(views, lang, w.optJSONObject("budget"), size == SIZE_LARGE, ornament);
        }
        if (size == SIZE_LARGE) {
            fillGoal(views, lang, w.optJSONObject("goal"), ornament);
        }
        manager.updateAppWidget(widgetId, views);
    }

    private static void fillBudget(RemoteViews views, String lang,
                                   JSONObject budget, boolean large, String ornament) {
        views.setTextViewText(R.id.widget_budget_label,
                ornament + " " + text(lang, "budget"));
        if (budget == null || !budget.optBoolean("has", false)) {
            views.setTextViewText(R.id.widget_budget_category, text(lang, "no_budget"));
            views.setTextViewText(R.id.widget_budget_remaining, "");
            views.setProgressBar(R.id.widget_budget_progress, 100, 0, false);
            if (large) {
                views.setTextViewText(R.id.widget_budget_total, "");
            }
            return;
        }
        int percent = Math.max(0, budget.optInt("percent", 0));
        String category = budget.optString("categoryIcon", "") + " "
                + budget.optString("categoryName", "");
        views.setTextViewText(R.id.widget_budget_category,
                category.trim() + " · " + percent + "%");
        views.setTextViewText(R.id.widget_budget_remaining,
                text(lang, "remaining") + " " + budget.optString("remainingText", ""));
        views.setProgressBar(R.id.widget_budget_progress, 100,
                Math.min(percent, 100), false);
        if (large) {
            views.setTextViewText(R.id.widget_budget_total,
                    text(lang, "total_remaining") + " "
                            + budget.optString("totalRemainingText", "")
                            + " · " + budget.optInt("totalPercent", 0) + "%");
        }
    }

    private static void fillGoal(RemoteViews views, String lang, JSONObject goal,
                                 String ornament) {
        views.setTextViewText(R.id.widget_goal_label,
                ornament + " " + text(lang, "goal"));
        if (goal == null || !goal.optBoolean("has", false)) {
            views.setTextViewText(R.id.widget_goal_name, text(lang, "no_goal"));
            views.setTextViewText(R.id.widget_goal_amounts, "");
            views.setProgressBar(R.id.widget_goal_progress, 100, 0, false);
            return;
        }
        int percent = Math.max(0, Math.min(100, goal.optInt("percent", 0)));
        String name = goal.optString("icon", "") + " " + goal.optString("name", "");
        views.setTextViewText(R.id.widget_goal_name, name.trim() + " · " + percent + "%");
        views.setTextViewText(R.id.widget_goal_amounts,
                goal.optString("collectedText", "") + " / "
                        + goal.optString("targetText", "")
                        + " · " + text(lang, "remaining") + " "
                        + goal.optString("remainingText", ""));
        views.setProgressBar(R.id.widget_goal_progress, 100, percent, false);
    }

    private static void applyTheme(Context context, RemoteViews views,
                                   JSONObject widget, boolean dark, int size) {
        String resolved = resolvedTheme(context, widget);
        JSONObject colors = widget != null ? widget.optJSONObject("themeColors") : null;
        views.setInt(R.id.widget_root, "setBackgroundResource", bgDrawableFor(resolved));
        views.setImageViewResource(R.id.widget_theme_icon, iconDrawableFor(resolved));
        int text = parseColor(colors, "text", dark ? COLOR_TEXT_DARK : COLOR_TEXT_LIGHT);
        int muted = parseColor(colors, "muted", dark ? COLOR_MUTED_DARK : COLOR_MUTED_LIGHT);
        int income = parseColor(colors, "income", dark ? COLOR_INCOME_DARK : COLOR_INCOME);
        int expense = parseColor(colors, "expense", dark ? COLOR_EXPENSE_DARK : COLOR_EXPENSE);
        int primary = parseColor(colors, "primary", COLOR_INCOME);
        int primaryStrong = parseColor(colors, "primaryStrong", primary);
        int onPrimary = parseColor(colors, "onPrimary", 0xFFFFFFFF);
        int onIncome = parseColor(colors, "onIncome", onPrimary);
        int onExpense = parseColor(colors, "onExpense", onPrimary);
        int progress = parseColor(colors, "progress", primary);
        int track = parseColor(colors, "track", dark ? 0xFF334239 : 0xFFC8D8CE);
        int warn = parseColor(colors, "warn", 0xFF8F4706);
        int[] textIds = {
                R.id.widget_title, R.id.widget_balance, R.id.widget_income,
                R.id.widget_expense, R.id.widget_empty
        };
        for (int id : textIds) {
            views.setTextColor(id, text);
        }
        int[] mutedIds = {
                R.id.widget_month, R.id.widget_balance_label,
                R.id.widget_income_label, R.id.widget_expense_label
        };
        for (int id : mutedIds) {
            views.setTextColor(id, muted);
        }
        views.setTextColor(R.id.widget_income, income);
        views.setTextColor(R.id.widget_expense, expense);
        views.setTextColor(R.id.widget_btn_income, onIncome);
        views.setTextColor(R.id.widget_btn_expense, onExpense);
        if (size != SIZE_SMALL) {
            views.setInt(R.id.widget_btn_open, "setBackgroundResource",
                    neutralDrawableFor(resolved));
            views.setTextColor(R.id.widget_btn_open, primaryStrong);
        }
        if (Build.VERSION.SDK_INT >= 31) {
            // Tint tombol & progress mengikuti aksen tema (API 31+;
            // di bawah itu drawable bawaan tetap dipakai).
            try {
                views.setColorStateList(R.id.widget_btn_income,
                        "setBackgroundTintList", ColorStateList.valueOf(income));
                views.setColorStateList(R.id.widget_btn_expense,
                        "setBackgroundTintList", ColorStateList.valueOf(expense));
                if (size != SIZE_SMALL) {
                    views.setColorStateList(R.id.widget_budget_progress,
                            "setProgressTintList", ColorStateList.valueOf(warn));
                    views.setColorStateList(R.id.widget_budget_progress,
                            "setProgressBackgroundTintList", ColorStateList.valueOf(track));
                }
                if (size == SIZE_LARGE) {
                    views.setColorStateList(R.id.widget_goal_progress,
                            "setProgressTintList", ColorStateList.valueOf(progress));
                    views.setColorStateList(R.id.widget_goal_progress,
                            "setProgressBackgroundTintList", ColorStateList.valueOf(track));
                }
            } catch (Exception ignored) {
            }
        }
        if (size != SIZE_SMALL) {
            int[] moreText = {R.id.widget_budget_category, R.id.widget_budget_remaining};
            for (int id : moreText) {
                views.setTextColor(id, text);
            }
            int[] moreMuted = {R.id.widget_surplus_label, R.id.widget_budget_label};
            for (int id : moreMuted) {
                views.setTextColor(id, muted);
            }
        }
        if (size == SIZE_LARGE) {
            views.setTextColor(R.id.widget_goal_name, text);
            views.setTextColor(R.id.widget_goal_amounts, text);
            views.setTextColor(R.id.widget_goal_label, muted);
            views.setTextColor(R.id.widget_budget_total, muted);
        }
    }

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
    private static final Map<String, String[]> MONTHS = new HashMap<>();

    static {
        TEXTS.put("id", texts(
                "balance", "Saldo saat ini",
                "income", "Pemasukan",
                "expense", "Pengeluaran",
                "surplus", "Surplus bulan ini",
                "deficit", "Defisit bulan ini",
                "budget", "Budget terdekat habis",
                "remaining", "Sisa",
                "total_remaining", "Total sisa budget",
                "no_budget", "Belum ada budget bulan ini",
                "goal", "Target tabungan terdekat",
                "no_goal", "Belum ada target tabungan",
                "add_income", "+ Masuk",
                "add_expense", "+ Keluar",
                "open", "Buka",
                "empty", "Buka DompetQ untuk mulai mencatat keuanganmu."));
        TEXTS.put("en", texts(
                "balance", "Current balance",
                "income", "Income",
                "expense", "Expenses",
                "surplus", "Surplus this month",
                "deficit", "Deficit this month",
                "budget", "Budget closest to limit",
                "remaining", "Remaining",
                "total_remaining", "Total budget remaining",
                "no_budget", "No budget this month",
                "goal", "Nearest savings goal",
                "no_goal", "No savings goal yet",
                "add_income", "+ Income",
                "add_expense", "+ Expense",
                "open", "Open",
                "empty", "Open DompetQ to start tracking your money."));
        TEXTS.put("ms", texts(
                "balance", "Baki semasa",
                "income", "Pendapatan",
                "expense", "Perbelanjaan",
                "surplus", "Lebihan bulan ini",
                "deficit", "Defisit bulan ini",
                "budget", "Belanjawan paling hampir habis",
                "remaining", "Baki",
                "total_remaining", "Jumlah baki belanjawan",
                "no_budget", "Tiada belanjawan bulan ini",
                "goal", "Matlamat simpanan terdekat",
                "no_goal", "Tiada matlamat simpanan",
                "add_income", "+ Masuk",
                "add_expense", "+ Keluar",
                "open", "Buka",
                "empty", "Buka DompetQ untuk mula merekod kewangan anda."));
        TEXTS.put("es", texts(
                "balance", "Saldo actual",
                "income", "Ingresos",
                "expense", "Gastos",
                "surplus", "Superávit de este mes",
                "deficit", "Déficit de este mes",
                "budget", "Presupuesto más cercano al límite",
                "remaining", "Restante",
                "total_remaining", "Presupuesto restante total",
                "no_budget", "Sin presupuesto este mes",
                "goal", "Meta de ahorro más cercana",
                "no_goal", "Aún no hay meta de ahorro",
                "add_income", "+ Ingreso",
                "add_expense", "+ Gasto",
                "open", "Abrir",
                "empty", "Abre DompetQ para empezar a registrar tu dinero."));
        TEXTS.put("zh", texts(
                "balance", "当前余额",
                "income", "收入",
                "expense", "支出",
                "surplus", "本月盈余",
                "deficit", "本月赤字",
                "budget", "最接近上限的预算",
                "remaining", "剩余",
                "total_remaining", "预算总剩余",
                "no_budget", "本月暂无预算",
                "goal", "最近的储蓄目标",
                "no_goal", "暂无储蓄目标",
                "add_income", "+ 收入",
                "add_expense", "+ 支出",
                "open", "打开",
                "empty", "打开 DompetQ 开始记录你的财务。"));
        TEXTS.put("ja", texts(
                "balance", "現在の残高",
                "income", "収入",
                "expense", "支出",
                "surplus", "今月の黒字",
                "deficit", "今月の赤字",
                "budget", "上限に最も近い予算",
                "remaining", "残り",
                "total_remaining", "予算の残り合計",
                "no_budget", "今月の予算は未設定です",
                "goal", "最も近い貯金目標",
                "no_goal", "貯金目標はまだありません",
                "add_income", "+ 収入",
                "add_expense", "+ 支出",
                "open", "開く",
                "empty", "DompetQを開いて家計の記録を始めましょう。"));

        MONTHS.put("id", new String[]{"Januari", "Februari", "Maret", "April", "Mei", "Juni",
                "Juli", "Agustus", "September", "Oktober", "November", "Desember"});
        MONTHS.put("en", new String[]{"January", "February", "March", "April", "May", "June",
                "July", "August", "September", "October", "November", "December"});
        MONTHS.put("ms", new String[]{"Januari", "Februari", "Mac", "April", "Mei", "Jun",
                "Julai", "Ogos", "September", "Oktober", "November", "Disember"});
        MONTHS.put("es", new String[]{"Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
                "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"});
        MONTHS.put("zh", new String[]{"1月", "2月", "3月", "4月", "5月", "6月",
                "7月", "8月", "9月", "10月", "11月", "12月"});
        MONTHS.put("ja", new String[]{"1月", "2月", "3月", "4月", "5月", "6月",
                "7月", "8月", "9月", "10月", "11月", "12月"});
    }
}
