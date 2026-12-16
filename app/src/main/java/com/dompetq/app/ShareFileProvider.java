package com.dompetq.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.Locale;

/**
 * Provider sederhana (tanpa AndroidX) untuk membagikan file backup JSON,
 * ekspor CSV, dan APK pembaruan dari cacheDir/shared lewat content:// URI,
 * supaya nama file tampil benar di aplikasi penerima dan bukan teks mentah.
 */
public class ShareFileProvider extends ContentProvider {

    public static final String AUTHORITY = "com.dompetq.app.fileprovider";

    public static File sharedDir(File cacheDir) {
        return new File(cacheDir, "shared");
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    private File resolveFile(Uri uri) throws FileNotFoundException {
        String name = uri.getLastPathSegment();
        if (name == null || name.isEmpty()
                || name.contains("/") || name.contains("\\")
                || name.equals(".") || name.equals("..")) {
            throw new FileNotFoundException("Nama file tidak valid: " + uri);
        }
        // Hanya basename yang dilayani; tolak path traversal.
        if (!name.equals(new File(name).getName())) {
            throw new FileNotFoundException("Nama file tidak valid: " + uri);
        }
        try {
            File dir = sharedDir(getContext().getCacheDir()).getCanonicalFile();
            File file = new File(dir, name).getCanonicalFile();
            if (!file.getPath().startsWith(dir.getPath() + File.separator)) {
                throw new FileNotFoundException("Path di luar folder bersama: " + uri);
            }
            return file;
        } catch (FileNotFoundException e) {
            throw e;
        } catch (Exception e) {
            throw new FileNotFoundException("Tidak bisa membuka file: " + uri);
        }
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection,
                        String[] selectionArgs, String sortOrder) {
        File file;
        try {
            file = resolveFile(uri);
        } catch (FileNotFoundException e) {
            return null;
        }
        String[] columns = projection != null ? projection
                : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(columns);
        Object[] row = new Object[columns.length];
        for (int i = 0; i < columns.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(columns[i])) {
                row[i] = file.getName();
            } else if (OpenableColumns.SIZE.equals(columns[i])) {
                row[i] = file.exists() ? file.length() : null;
            }
        }
        cursor.addRow(row);
        if (getContext() != null) {
            cursor.setNotificationUri(getContext().getContentResolver(), uri);
        }
        return cursor;
    }

    @Override
    public String getType(Uri uri) {
        String name = uri.getLastPathSegment();
        if (name == null) {
            return "application/octet-stream";
        }
        String lower = name.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".json")) {
            return "application/json";
        }
        if (lower.endsWith(".csv")) {
            return "text/csv";
        }
        if (lower.endsWith(".apk")) {
            return "application/vnd.android.package-archive";
        }
        return "application/octet-stream";
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode)
            throws FileNotFoundException {
        if (mode != null && mode.contains("w")) {
            throw new SecurityException("Provider ini hanya-baca");
        }
        File file = resolveFile(uri);
        if (!file.isFile()) {
            throw new FileNotFoundException("File tidak ditemukan: " + uri);
        }
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException("Provider ini hanya-baca");
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException("Provider ini hanya-baca");
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection,
                      String[] selectionArgs) {
        throw new UnsupportedOperationException("Provider ini hanya-baca");
    }
}
