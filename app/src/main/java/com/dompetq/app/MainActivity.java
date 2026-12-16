package com.dompetq.app;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

public class MainActivity extends Activity {

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private static final int FILE_CHOOSER_REQUEST = 1001;
    private static final int NOTIFICATION_PERMISSION_REQUEST = 1002;
    private String pendingOpenView = null;
    private String pendingLaunchAction = null;
    private boolean pageLoaded = false;
    private static final String UPDATE_API_URL =
            "https://api.github.com/repos/armpxz/DompetQ/releases/latest";
    private static final String UPDATE_DOWNLOAD_PREFIX =
            "/armpxz/DompetQ/releases/download/";

    private volatile boolean checkingUpdate = false;
    private volatile boolean downloadingUpdate = false;

    public class Bridge {
        @JavascriptInterface
        public void shareText(String filename, String content, String mime) {
            runOnUiThread(() -> {
                // Bagikan sebagai FILE sungguhan (bukan EXTRA_TEXT) supaya
                // nama file backup/CSV tampil benar di aplikasi penerima.
                String safeName = sanitizeFilename(filename);
                File dir = ShareFileProvider.sharedDir(getCacheDir());
                File file = new File(dir, safeName);
                try {
                    if (!dir.exists() && !dir.mkdirs()) {
                        throw new java.io.IOException("folder cache tidak bisa dibuat");
                    }
                    try (FileOutputStream out = new FileOutputStream(file)) {
                        out.write((content != null ? content : "")
                                .getBytes(StandardCharsets.UTF_8));
                    }
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this,
                            "Gagal membuat file " + safeName,
                            Toast.LENGTH_LONG).show();
                    return;
                }
                Uri uri = sharedFileUri(safeName);
                Intent intent = new Intent(Intent.ACTION_SEND);
                intent.setType(mime != null && !mime.isEmpty() ? mime
                        : (safeName.endsWith(".json") ? "application/json" : "text/plain"));
                intent.putExtra(Intent.EXTRA_STREAM, uri);
                intent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                intent.setClipData(ClipData.newRawUri(safeName, uri));
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try {
                    startActivity(Intent.createChooser(intent, "Bagikan / simpan " + safeName));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this,
                            "Tidak ada aplikasi untuk membagikan file ini",
                            Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void openUrl(String url) {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this,
                            "Tidak bisa membuka tautan",
                            Toast.LENGTH_LONG).show();
                }
            });
        }


        /** Sinkronkan ringkasan budget/tabungan/pengaturan notifikasi ke native. */
        @JavascriptInterface
        public void syncNotificationData(String json) {
            NotificationHelper.saveSnapshot(MainActivity.this, json);
            DompetQWidgetProvider.updateAll(MainActivity.this);
            NotificationHelper.scheduleJobs(MainActivity.this);
            new Thread(() -> NotificationHelper.evaluateLocal(MainActivity.this),
                    "dompetq-notification-sync").start();
        }

        /** "granted" | "not_asked" | "denied" */
        @JavascriptInterface
        public String notificationPermissionStatus() {
            return NotificationHelper.permissionStatus(MainActivity.this);
        }

        /** Minta izin POST_NOTIFICATIONS (Android 13+); hasil via JS callback. */
        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT < 33
                        || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                                == PackageManager.PERMISSION_GRANTED) {
                    sendNotificationPermissionResult();
                    return;
                }
                NotificationHelper.prefs(MainActivity.this).edit()
                        .putBoolean(NotificationHelper.KEY_PERMISSION_ASKED, true)
                        .apply();
                requestPermissions(
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        NOTIFICATION_PERMISSION_REQUEST);
            });
        }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:" + getPackageName()));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this,
                            "Tidak bisa membuka pengaturan aplikasi",
                            Toast.LENGTH_LONG).show();
                }
            });
        }

        /**
         * Cek release terbaru DompetQ di GitHub. Hasil dikirim ke JS lewat
         * window.onUpdateCheckResult(jsonString).
         */
        @JavascriptInterface
        public void checkForUpdate() {
            if (checkingUpdate) {
                return;
            }
            checkingUpdate = true;
            new Thread(() -> {
                try {
                    if (!isNetworkAvailable()) {
                        sendUpdateCheckResult(errorResult(
                                "Tidak ada koneksi internet. Periksa koneksimu lalu coba lagi."));
                        return;
                    }
                    String body = httpGetString(UPDATE_API_URL);
                    JSONObject release = new JSONObject(body);
                    String tag = release.optString("tag_name", "").trim();
                    String latestVersion = tag.startsWith("v") || tag.startsWith("V")
                            ? tag.substring(1) : tag;
                    if (latestVersion.isEmpty()) {
                        sendUpdateCheckResult(errorResult(
                                "Respons GitHub tidak memuat versi release."));
                        return;
                    }

                    String downloadUrl = "";
                    long size = 0;
                    JSONArray assets = release.optJSONArray("assets");
                    if (assets != null) {
                        for (int i = 0; i < assets.length(); i++) {
                            JSONObject asset = assets.optJSONObject(i);
                            if (asset != null
                                    && "DompetQ.apk".equals(asset.optString("name"))) {
                                downloadUrl = asset.optString("browser_download_url", "");
                                size = asset.optLong("size", 0);
                                break;
                            }
                        }
                    }
                    if (!isAllowedDownloadUrl(downloadUrl)) {
                        sendUpdateCheckResult(errorResult(
                                "File DompetQ.apk tidak ditemukan di release terbaru."));
                        return;
                    }

                    String currentVersion = currentVersionName();
                    JSONObject result = new JSONObject();
                    result.put("status",
                            compareVersions(latestVersion, currentVersion) > 0
                                    ? "update_available" : "up_to_date");
                    result.put("currentVersion", currentVersion);
                    result.put("latestVersion", latestVersion);
                    result.put("releaseName", release.optString("name", ""));
                    result.put("notes", release.optString("body", ""));
                    result.put("size", size);
                    result.put("downloadUrl", downloadUrl);
                    sendUpdateCheckResult(result);
                } catch (Exception e) {
                    sendUpdateCheckResult(errorResult(friendlyNetworkError(e)));
                } finally {
                    checkingUpdate = false;
                }
            }, "dompetq-check-update").start();
        }

        /**
         * Unduh APK update lalu buka installer paket Android.
         * Progres: window.onUpdateDownloadProgress(persen).
         * Error: window.onUpdateDownloadError(pesan).
         */
        @JavascriptInterface
        public void downloadAndInstallUpdate(String url, String version, long expectedSize) {
            if (downloadingUpdate) {
                return;
            }
            if (!isAllowedDownloadUrl(url)) {
                sendDownloadError("URL unduhan tidak diizinkan.");
                return;
            }
            String safeVersion = version != null
                    ? version.replaceAll("[^0-9.]", "") : "";
            if (safeVersion.isEmpty()) {
                safeVersion = "latest";
            }
            final String fileName = "DompetQ-" + safeVersion + ".apk";
            downloadingUpdate = true;
            new Thread(() -> {
                try {
                    File dir = ShareFileProvider.sharedDir(getCacheDir());
                    if (!dir.exists() && !dir.mkdirs()) {
                        throw new java.io.IOException("folder cache tidak bisa dibuat");
                    }
                    File target = new File(dir, fileName);
                    if (expectedSize > 0 && target.isFile()
                            && target.length() == expectedSize) {
                        // Sudah terunduh utuh sebelumnya (mis. setelah memberi
                        // izin install), langsung install tanpa unduh ulang.
                        sendDownloadProgress(100);
                    } else {
                        if (!isNetworkAvailable()) {
                            throw new java.io.IOException(
                                    "Tidak ada koneksi internet. Periksa koneksimu lalu coba lagi.");
                        }
                        downloadApk(url, target, expectedSize);
                        sendDownloadProgress(100);
                    }
                    runOnUiThread(() -> installApk(target));
                } catch (Exception e) {
                    sendDownloadError(friendlyNetworkError(e));
                } finally {
                    downloadingUpdate = false;
                }
            }, "dompetq-download-update").start();
        }
    }

    // ---------- update: jaringan ----------

    private boolean isNetworkAvailable() {
        try {
            ConnectivityManager cm = (ConnectivityManager)
                    getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) {
                return false;
            }
            Network network = cm.getActiveNetwork();
            if (network == null) {
                return false;
            }
            NetworkCapabilities caps = cm.getNetworkCapabilities(network);
            return caps != null
                    && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception e) {
            return false;
        }
    }

    private HttpURLConnection openConnection(String url) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        conn.setRequestProperty("User-Agent", "DompetQ-Android");
        conn.setRequestProperty("Accept", "application/vnd.github+json");
        conn.setInstanceFollowRedirects(false);
        return conn;
    }

    private String httpGetString(String url) throws Exception {
        HttpURLConnection conn = openConnection(url);
        try {
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new java.io.IOException("GitHub membalas HTTP " + code + ".");
            }
            StringBuilder sb = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                    conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    sb.append(line).append('\n');
                }
            }
            return sb.toString();
        } finally {
            conn.disconnect();
        }
    }

    private void downloadApk(String startUrl, File target, long expectedSize)
            throws Exception {
        String url = startUrl;
        HttpURLConnection conn = null;
        for (int redirect = 0; redirect <= 5; redirect++) {
            conn = openConnection(url);
            conn.setReadTimeout(60000);
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307 || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || !isAllowedRedirectUrl(location)) {
                    throw new java.io.IOException("Redirect unduhan tidak diizinkan.");
                }
                url = location;
                continue;
            }
            if (code < 200 || code >= 300) {
                conn.disconnect();
                throw new java.io.IOException("Unduhan gagal, GitHub membalas HTTP "
                        + code + ".");
            }
            break;
        }
        if (conn == null) {
            throw new java.io.IOException("Unduhan gagal.");
        }

        File part = new File(target.getParentFile(), target.getName() + ".part");
        try {
            long total = expectedSize > 0 ? expectedSize : conn.getContentLengthLong();
            long downloaded = 0;
            int lastPercent = -1;
            byte[] buffer = new byte[16384];
            try (InputStream in = conn.getInputStream();
                 FileOutputStream out = new FileOutputStream(part)) {
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                    downloaded += read;
                    if (total > 0) {
                        int percent = (int) Math.min(100, downloaded * 100 / total);
                        if (percent != lastPercent) {
                            lastPercent = percent;
                            sendDownloadProgress(percent);
                        }
                    }
                }
            }
            if (expectedSize > 0 && part.length() != expectedSize) {
                throw new java.io.IOException("Ukuran file unduhan tidak cocok ("
                        + part.length() + " dari " + expectedSize
                        + " byte). Coba unduh lagi.");
            }
            if (target.exists() && !target.delete()) {
                throw new java.io.IOException("File update lama tidak bisa diganti.");
            }
            if (!part.renameTo(target)) {
                throw new java.io.IOException("File update tidak bisa disiapkan.");
            }
        } catch (Exception e) {
            //noinspection ResultOfMethodCallIgnored
            part.delete();
            throw e;
        } finally {
            conn.disconnect();
        }
    }

    private boolean isAllowedDownloadUrl(String url) {
        if (url == null) {
            return false;
        }
        try {
            URL parsed = new URL(url);
            return "https".equalsIgnoreCase(parsed.getProtocol())
                    && "github.com".equalsIgnoreCase(parsed.getHost())
                    && parsed.getPath() != null
                    && parsed.getPath().startsWith(UPDATE_DOWNLOAD_PREFIX)
                    && parsed.getPath().endsWith("/DompetQ.apk");
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isAllowedRedirectUrl(String url) {
        try {
            URL parsed = new URL(url);
            if (!"https".equalsIgnoreCase(parsed.getProtocol())) {
                return false;
            }
            String host = parsed.getHost() != null
                    ? parsed.getHost().toLowerCase(Locale.ROOT) : "";
            return host.equals("github.com")
                    || host.equals("objects.githubusercontent.com")
                    || host.equals("release-assets.githubusercontent.com");
        } catch (Exception e) {
            return false;
        }
    }

    private String friendlyNetworkError(Exception e) {
        String msg = e != null ? e.getMessage() : null;
        if (msg == null || msg.isEmpty()) {
            return "Terjadi kesalahan jaringan. Coba lagi.";
        }
        return msg;
    }

    // ---------- update: versi & install ----------

    private String currentVersionName() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (info.versionName != null && !info.versionName.isEmpty()) {
                return info.versionName;
            }
        } catch (Exception ignored) {
            // jatuh ke fallback di bawah
        }
        return "0";
    }

    /** Bandingkan versi numerik per komponen, mis. 1.10.0 > 1.9.9. */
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

    private void installApk(File apk) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !getPackageManager().canRequestPackageInstalls()) {
            Toast.makeText(this,
                    "Izinkan DompetQ menginstall aplikasi, lalu ketuk Unduh & install lagi.",
                    Toast.LENGTH_LONG).show();
            evalJs("window.onUpdateInstallPermissionRequired"
                    + " && window.onUpdateInstallPermissionRequired();");
            try {
                Intent settings = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName()));
                settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(settings);
            } catch (Exception e) {
                sendDownloadError("Tidak bisa membuka pengaturan izin install.");
            }
            return;
        }
        Uri uri = sharedFileUri(apk.getName());
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_ACTIVITY_NEW_TASK);
        intent.setClipData(ClipData.newRawUri(apk.getName(), uri));
        try {
            startActivity(intent);
            evalJs("window.onUpdateInstallStarted"
                    + " && window.onUpdateInstallStarted();");
        } catch (Exception e) {
            sendDownloadError("Tidak bisa membuka installer Android.");
        }
    }

    private Uri sharedFileUri(String fileName) {
        return new Uri.Builder()
                .scheme("content")
                .authority(ShareFileProvider.AUTHORITY)
                .appendPath("shared")
                .appendPath(fileName)
                .build();
    }

    private String sanitizeFilename(String filename) {
        String name = filename != null ? new File(filename).getName() : "";
        name = name.replaceAll("[^A-Za-z0-9._-]", "_");
        if (name.isEmpty() || name.equals(".") || name.equals("..")) {
            name = "dompetq-backup.json";
        }
        return name;
    }

    // ---------- update: callback ke JS ----------

    private JSONObject errorResult(String message) {
        JSONObject result = new JSONObject();
        try {
            result.put("status", "error");
            result.put("currentVersion", currentVersionName());
            result.put("message", message);
        } catch (Exception ignored) {
            // JSONObject.put dengan String tidak melempar di praktiknya
        }
        return result;
    }

    private void sendUpdateCheckResult(JSONObject result) {
        evalJs("window.onUpdateCheckResult && window.onUpdateCheckResult("
                + JSONObject.quote(result.toString()) + ");");
    }

    private void sendDownloadProgress(int percent) {
        int safe = Math.max(0, Math.min(100, percent));
        evalJs("window.onUpdateDownloadProgress"
                + " && window.onUpdateDownloadProgress(" + safe + ");");
    }

    private void sendDownloadError(String message) {
        evalJs("window.onUpdateDownloadError && window.onUpdateDownloadError("
                + JSONObject.quote(message != null ? message : "Terjadi kesalahan.")
                + ");");
    }

    private void evalJs(final String script) {
        runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(script, null);
            }
        });
    }


    private void sendNotificationPermissionResult() {
        evalJs("window.onNotificationPermissionResult"
                + " && window.onNotificationPermissionResult("
                + JSONObject.quote(NotificationHelper.permissionStatus(this)) + ");");
    }

    private void handleOpenViewIntent(Intent intent) {
        if (intent == null) {
            return;
        }
        String view = intent.getStringExtra("open_view");
        if (view != null && !view.isEmpty()) {
            pendingOpenView = view;
        }
        String action = intent.getStringExtra("launch_action");
        if (action != null && !action.isEmpty()) {
            pendingLaunchAction = action;
        }
        if (pageLoaded) {
            deliverPendingOpenView();
        }
    }

    private void deliverPendingOpenView() {
        if (pendingOpenView != null) {
            String view = pendingOpenView;
            pendingOpenView = null;
            evalJs("window.openFromNotification && window.openFromNotification("
                    + JSONObject.quote(view) + ");");
        }
        if (pendingLaunchAction != null) {
            String action = pendingLaunchAction;
            pendingLaunchAction = null;
            evalJs("window.handleLaunchAction && window.handleLaunchAction("
                    + JSONObject.quote(action) + ");");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleOpenViewIntent(intent);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                           int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == NOTIFICATION_PERMISSION_REQUEST) {
            sendNotificationPermissionResult();
            NotificationHelper.scheduleJobs(this);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportZoom(false);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
                deliverPendingOpenView();
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view,
                    ValueCallback<Uri[]> filePathCallback,
                    FileChooserParams fileChooserParams) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                try {
                    startActivityForResult(
                            Intent.createChooser(intent, "Pilih file backup JSON"),
                            FILE_CHOOSER_REQUEST);
                } catch (Exception e) {
                    MainActivity.this.filePathCallback = null;
                    return false;
                }
                return true;
            }
        });
        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        setContentView(webView);
        NotificationHelper.scheduleJobs(this);
        handleOpenViewIntent(getIntent());
        webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQUEST && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                results = new Uri[]{data.getData()};
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        if (pageLoaded) sendNotificationPermissionResult();
    }
}
