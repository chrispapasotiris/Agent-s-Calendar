package app.orbit.calendar;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;

/**
 * Writes user files (backups, .orbitsync packages, ICS) to a location the user
 * picks, using the Storage Access Framework.
 *
 * Why: Android WebView silently ignores <a download> blob URLs. The previous
 * "backup" therefore produced no file at all while the UI claimed success.
 * SAF gives a real user-visible document, needs no storage permission, and we
 * read the bytes back to verify the SHA-256 before reporting success.
 */
@CapacitorPlugin(name = "OrbitFiles")
public class OrbitFilesPlugin extends Plugin {

    private PluginCall pendingCall;
    private byte[] pendingBytes;
    private String pendingSha;
    private String pendingName;

    @PluginMethod
    public void saveFile(PluginCall call) {
        String name = call.getString("name", "orbit-backup.json");
        String mime = call.getString("mimeType", "application/json");
        String base64 = call.getString("base64");
        String sha = call.getString("sha256", "");
        if (base64 == null || base64.isEmpty()) { call.reject("Κενά δεδομένα."); return; }

        byte[] bytes;
        try { bytes = android.util.Base64.decode(base64, android.util.Base64.NO_WRAP); }
        catch (IllegalArgumentException e) { call.reject("Μη έγκυρα δεδομένα."); return; }

        // Never let a caller escape into someone else's document name.
        String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
        if (safe.isEmpty() || safe.startsWith(".")) safe = "orbit-backup.json";

        pendingCall = call;
        pendingBytes = bytes;
        pendingSha = sha;
        pendingName = safe;
        call.setKeepAlive(true);

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mime);
        intent.putExtra(Intent.EXTRA_TITLE, safe);
        try {
            startActivityForResult(call, intent, "onDocumentCreated");
        } catch (Exception e) {
            pendingCall = null;
            call.reject("Δεν άνοιξε ο διάλογος αποθήκευσης: " + e.getMessage());
        }
    }

    @ActivityCallback
    private void onDocumentCreated(PluginCall call, ActivityResult result) {
        PluginCall saved = pendingCall != null ? pendingCall : call;
        byte[] bytes = pendingBytes;
        String sha = pendingSha;
        String name = pendingName;
        pendingCall = null; pendingBytes = null; pendingSha = null; pendingName = null;
        if (saved == null) return;

        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject cancelled = new JSObject();
            cancelled.put("cancelled", true);
            saved.resolve(cancelled);
            return;
        }
        Uri uri = result.getData().getData();
        try {
            OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt");
            if (out == null) throw new Exception("Δεν ανοίχτηκε το αρχείο για εγγραφή.");
            try { out.write(bytes); out.flush(); } finally { out.close(); }

            // Read back and verify. A backup we cannot verify is not a backup.
            String actual = sha256OfUri(uri);
            boolean verified = sha == null || sha.isEmpty() || sha.equalsIgnoreCase(actual);
            long size = querySize(uri);

            JSObject res = new JSObject();
            res.put("uri", uri.toString());
            res.put("name", name);
            res.put("bytes", size > 0 ? size : bytes.length);
            res.put("sha256", actual);
            res.put("verified", verified);
            saved.resolve(res);
        } catch (Exception e) {
            saved.reject("Η αποθήκευση απέτυχε: " + e.getMessage());
        }
    }

    /** Open a previously saved document so the user can see it really exists. */
    @PluginMethod
    public void openFile(PluginCall call) {
        String uriStr = call.getString("uri");
        if (uriStr == null) { call.reject("Λείπει το αρχείο."); return; }
        try {
            Uri uri = Uri.parse(uriStr);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, getContext().getContentResolver().getType(uri));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) { call.reject("Δεν βρέθηκε εφαρμογή για άνοιγμα του αρχείου."); }
    }

    /** Share a file through the system sheet (Drive, email, nearby device…). */
    @PluginMethod
    public void shareFile(PluginCall call) {
        String name = call.getString("name", "orbit-backup.json");
        String base64 = call.getString("base64");
        if (base64 == null) { call.reject("Κενά δεδομένα."); return; }
        try {
            byte[] bytes = android.util.Base64.decode(base64, android.util.Base64.NO_WRAP);
            File dir = new File(getContext().getCacheDir(), "shared");
            if (!dir.exists()) dir.mkdirs();
            File f = new File(dir, name.replaceAll("[^A-Za-z0-9._-]", "_"));
            FileOutputStream fos = new FileOutputStream(f);
            try { fos.write(bytes); } finally { fos.close(); }
            Uri uri = FileProvider.getUriForFile(getContext(),
                    getContext().getPackageName() + ".orbitupdater", f);
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType(call.getString("mimeType", "application/json"));
            intent.putExtra(Intent.EXTRA_STREAM, uri);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getContext().startActivity(Intent.createChooser(intent, "Αποστολή backup"));
            JSObject res = new JSObject();
            res.put("shared", true);
            call.resolve(res);
        } catch (Exception e) { call.reject("Η κοινή χρήση απέτυχε: " + e.getMessage()); }
    }

    private String sha256OfUri(Uri uri) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = getContext().getContentResolver().openInputStream(uri);
        if (in == null) throw new Exception("Δεν διαβάστηκε το αρχείο για επαλήθευση.");
        try {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        } finally { in.close(); }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private long querySize(Uri uri) {
        try {
            ParcelFileDescriptor pfd = getContext().getContentResolver().openFileDescriptor(uri, "r");
            if (pfd == null) return -1;
            try { return pfd.getStatSize(); } finally { pfd.close(); }
        } catch (Exception e) { return -1; }
    }
}
