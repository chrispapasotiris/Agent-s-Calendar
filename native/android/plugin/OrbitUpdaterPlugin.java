package app.orbit.calendar;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Orbit in-app updater.
 *
 * Downloads the new APK inside the app (no browser), reports real byte progress
 * to the WebView, keeps a live progress notification in the Android shade so the
 * user can close the dialog, and finally hands the file to the system installer.
 *
 * Only GitHub Release asset URLs are accepted.
 */
@CapacitorPlugin(name = "OrbitUpdater")
public class OrbitUpdaterPlugin extends Plugin {

    private static final String CHANNEL_ID = "orbit-update";
    private static final int NOTIFICATION_ID = 9101;

    private volatile boolean cancelled = false;
    private volatile boolean running = false;
    private File lastApk = null;

    private NotificationManager notificationManager() {
        return (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "Orbit updates", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Πρόοδος λήψης ενημερώσεων Orbit");
            channel.setShowBadge(false);
            channel.setSound(null, null);
            notificationManager().createNotificationChannel(channel);
        }
    }

    private void notifyProgress(String title, String text, long received, long total, boolean done) {
        ensureChannel();
        NotificationCompat.Builder builder = new NotificationCompat.Builder(getContext(), CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(!done)
            .setOnlyAlertOnce(true)
            .setAutoCancel(done);
        if (done) {
            builder.setSmallIcon(android.R.drawable.stat_sys_download_done);
            builder.setProgress(0, 0, false);
        } else if (total > 0) {
            builder.setProgress(100, (int) Math.min(100, (received * 100) / total), false);
        } else {
            builder.setProgress(0, 0, true);
        }
        if (done && lastApk != null) {
            try {
                builder.setContentIntent(installPendingIntent(lastApk));
            } catch (Exception ignored) { }
        }
        try {
            notificationManager().notify(NOTIFICATION_ID, builder.build());
        } catch (SecurityException ignored) { }
    }

    private PendingIntent installPendingIntent(File apk) {
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".orbitupdater", apk);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(getContext(), 1, intent, flags);
    }

    private boolean isAllowedUrl(String url) {
        if (url == null) return false;
        if (!url.startsWith("https://github.com/")) return false;
        return url.contains("/releases/download/native-");
    }

    private File targetFile(String filename) {
        String safe = filename == null ? "orbit-update.apk" : filename.replaceAll("[^A-Za-z0-9._-]", "_");
        if (!safe.endsWith(".apk")) safe = safe + ".apk";
        File dir = new File(getContext().getExternalFilesDir(null), "updates");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, safe);
    }

    @PluginMethod
    public void download(final PluginCall call) {
        final String url = call.getString("url");
        final String filename = call.getString("filename");
        if (!isAllowedUrl(url)) {
            call.reject("Μη επιτρεπτή πηγή ενημέρωσης.");
            return;
        }
        if (running) {
            call.reject("Υπάρχει ήδη λήψη σε εξέλιξη.");
            return;
        }
        running = true;
        cancelled = false;
        call.setKeepAlive(true);
        final File dest = targetFile(filename);

        new Thread(new Runnable() {
            @Override
            public void run() {
                HttpURLConnection connection = null;
                InputStream input = null;
                FileOutputStream output = null;
                try {
                    String current = url;
                    int redirects = 0;
                    while (true) {
                        URL u = new URL(current);
                        connection = (HttpURLConnection) u.openConnection();
                        connection.setInstanceFollowRedirects(false);
                        connection.setConnectTimeout(20000);
                        connection.setReadTimeout(30000);
                        connection.setRequestProperty("User-Agent", "Orbit-Calendar-Updater");
                        int code = connection.getResponseCode();
                        if (code == HttpURLConnection.HTTP_MOVED_PERM || code == HttpURLConnection.HTTP_MOVED_TEMP || code == 307 || code == 308) {
                            String location = connection.getHeaderField("Location");
                            connection.disconnect();
                            if (location == null || ++redirects > 6) throw new Exception("Πάρα πολλές ανακατευθύνσεις.");
                            current = new URL(new URL(current), location).toString();
                            continue;
                        }
                        if (code != HttpURLConnection.HTTP_OK) throw new Exception("HTTP " + code);
                        break;
                    }

                    long total = connection.getContentLengthLong();
                    input = connection.getInputStream();
                    output = new FileOutputStream(dest);
                    byte[] buffer = new byte[64 * 1024];
                    long received = 0;
                    long lastNotify = 0;
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        if (cancelled) {
                            output.close();
                            output = null;
                            dest.delete();
                            notificationManager().cancel(NOTIFICATION_ID);
                            running = false;
                            JSObject cancelledEvent = new JSObject();
                            cancelledEvent.put("cancelled", true);
                            notifyListeners("cancelled", cancelledEvent);
                            call.resolve(cancelledEvent);
                            return;
                        }
                        output.write(buffer, 0, read);
                        received += read;
                        long now = System.currentTimeMillis();
                        if (now - lastNotify > 200) {
                            lastNotify = now;
                            JSObject progress = new JSObject();
                            progress.put("received", received);
                            progress.put("total", total);
                            progress.put("fraction", total > 0 ? (double) received / (double) total : 0);
                            notifyListeners("progress", progress);
                            notifyProgress("Λήψη ενημέρωσης Orbit",
                                formatMb(received) + " / " + (total > 0 ? formatMb(total) : "…"),
                                received, total, false);
                        }
                    }
                    output.flush();
                    output.close();
                    output = null;
                    lastApk = dest;

                    JSObject done = new JSObject();
                    done.put("path", dest.getAbsolutePath());
                    done.put("received", received);
                    done.put("total", total > 0 ? total : received);
                    notifyListeners("complete", done);
                    notifyProgress("Η ενημέρωση Orbit είναι έτοιμη", "Πάτα για εγκατάσταση", received, total, true);
                    running = false;
                    call.resolve(done);
                } catch (final Exception ex) {
                    running = false;
                    if (output != null) { try { output.close(); } catch (Exception ignored) { } }
                    dest.delete();
                    notificationManager().cancel(NOTIFICATION_ID);
                    JSObject error = new JSObject();
                    error.put("message", ex.getMessage() == null ? "Σφάλμα λήψης." : ex.getMessage());
                    notifyListeners("failed", error);
                    call.reject(ex.getMessage() == null ? "Σφάλμα λήψης." : ex.getMessage());
                } finally {
                    if (input != null) { try { input.close(); } catch (Exception ignored) { } }
                    if (connection != null) connection.disconnect();
                }
            }
        }, "orbit-updater").start();
    }

    private static String formatMb(long bytes) {
        return String.format(java.util.Locale.US, "%.1f MB", bytes / (1024.0 * 1024.0));
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        cancelled = true;
        JSObject result = new JSObject();
        result.put("cancelled", true);
        call.resolve(result);
    }

    @PluginMethod
    public void install(PluginCall call) {
        if (lastApk == null || !lastApk.exists()) {
            call.reject("Δεν υπάρχει κατεβασμένη ενημέρωση.");
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".orbitupdater", lastApk);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            notificationManager().cancel(NOTIFICATION_ID);
            JSObject result = new JSObject();
            result.put("started", true);
            call.resolve(result);
        } catch (Exception ex) {
            call.reject("Δεν ξεκίνησε η εγκατάσταση: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        boolean allowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            allowed = getContext().getPackageManager().canRequestPackageInstalls();
        }
        JSObject result = new JSObject();
        result.put("allowed", allowed);
        call.resolve(result);
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
            intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void dismissNotification(PluginCall call) {
        notificationManager().cancel(NOTIFICATION_ID);
        call.resolve();
    }
}
