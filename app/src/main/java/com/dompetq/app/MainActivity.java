package com.dompetq.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.webkit.ValueCallback;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private static final int FILE_CHOOSER_REQUEST = 1001;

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
                Uri uri = new Uri.Builder()
                        .scheme("content")
                        .authority(ShareFileProvider.AUTHORITY)
                        .appendPath("shared")
                        .appendPath(safeName)
                        .build();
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

        private String sanitizeFilename(String filename) {
            String name = filename != null ? new File(filename).getName() : "";
            name = name.replaceAll("[^A-Za-z0-9._-]", "_");
            if (name.isEmpty() || name.equals(".") || name.equals("..")) {
                name = "dompetq-backup.json";
            }
            return name;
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
        webView.setWebViewClient(new WebViewClient());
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
    }
}
