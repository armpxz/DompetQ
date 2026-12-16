package com.dompetq.app;

import android.app.job.JobParameters;
import android.app.job.JobService;

/**
 * Job berkala (12 jam) untuk notifikasi DompetQ.
 * kind "update": cek release terbaru GitHub (job mensyaratkan jaringan).
 * kind "local": evaluasi budget & tenggat tabungan dari snapshot lokal.
 */
public class NotificationJobService extends JobService {

    private volatile Thread worker;

    @Override
    public boolean onStartJob(final JobParameters params) {
        final String kind = params.getExtras() != null
                ? params.getExtras().getString("kind", "local") : "local";
        worker = new Thread(() -> {
            try {
                if ("update".equals(kind)) {
                    NotificationHelper.checkUpdateAndNotify(getApplicationContext());
                } else {
                    NotificationHelper.evaluateLocal(getApplicationContext());
                }
            } finally {
                jobFinished(params, false);
            }
        }, "dompetq-notification-job");
        worker.start();
        return true; // pekerjaan berjalan di thread latar
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        Thread thread = worker;
        if (thread != null) {
            thread.interrupt();
        }
        return true; // jadwalkan ulang bila sistem menghentikan job
    }
}
