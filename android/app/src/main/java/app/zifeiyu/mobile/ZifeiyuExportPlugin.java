package app.zifeiyu.mobile;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.UUID;

@CapacitorPlugin(name = "ZifeiyuExport")
public class ZifeiyuExportPlugin extends Plugin {
    private static final String EXPORT_DIR_NAME = "zifeiyu-export";
    private static final long STALE_TEMP_MS = 24L * 60L * 60L * 1000L;
    private volatile boolean exportInFlight = false;

    @Override
    public void load() {
        super.load();
        exportInFlight = false;
        cleanupStaleExports();
    }

    private File getExportDir() {
        File dir = new File(getContext().getCacheDir(), EXPORT_DIR_NAME);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    private void cleanupStaleExports() {
        try {
            File dir = new File(getContext().getCacheDir(), EXPORT_DIR_NAME);
            File[] files = dir.listFiles();
            if (files == null) return;
            long cutoff = System.currentTimeMillis() - STALE_TEMP_MS;
            for (File f : files) {
                if (f.isFile() && f.lastModified() < cutoff) {
                    //noinspection ResultOfMethodCallIgnored
                    f.delete();
                }
            }
        } catch (Exception ignored) {
            // Best-effort cache cleanup
        }
    }

    private void resolveStatus(PluginCall call, String status) {
        JSObject res = new JSObject();
        res.put("status", status);
        call.resolve(res);
    }

    @PluginMethod
    public void savePng(PluginCall call) {
        if (exportInFlight) {
            resolveStatus(call, "busy");
            return;
        }
        String base64Png = call.getString("base64");
        String fileName = call.getString("filename", "zifeiyu-postcard.png");
        // Immediately strip large base64 payload from PluginCall options so Android savedInstanceState
        // never hits Binder TransactionTooLargeException during SAF Activity launch / recreation.
        call.getData().remove("base64");

        if (base64Png == null || base64Png.isEmpty()) {
            resolveStatus(call, "error");
            return;
        }

        byte[] decoded;
        try {
            decoded = Base64.decode(base64Png, Base64.DEFAULT);
            if (decoded == null || decoded.length == 0 || decoded.length > 25 * 1024 * 1024) {
                resolveStatus(call, "error");
                return;
            }
        } catch (IllegalArgumentException e) {
            resolveStatus(call, "error");
            return;
        }

        String token = "export-" + UUID.randomUUID().toString() + ".png";
        File tempFile = new File(getExportDir(), token);
        try (FileOutputStream fos = new FileOutputStream(tempFile)) {
            fos.write(decoded);
            fos.flush();
        } catch (Exception e) {
            //noinspection ResultOfMethodCallIgnored
            tempFile.delete();
            resolveStatus(call, "error");
            return;
        }

        String safeName = (fileName == null || fileName.trim().isEmpty())
            ? "zifeiyu-postcard.png"
            : fileName.replaceAll("[<>:\"/\\\\|?*\\x00-\\x1f]", "_");
        if (!safeName.toLowerCase().endsWith(".png")) {
            safeName = safeName + ".png";
        }

        call.getData().put("exportToken", token);
        exportInFlight = true;
        try {
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("image/png");
            intent.putExtra(Intent.EXTRA_TITLE, safeName);
            startActivityForResult(call, intent, "handleSavePngResult");
        } catch (Exception e) {
            exportInFlight = false;
            //noinspection ResultOfMethodCallIgnored
            tempFile.delete();
            resolveStatus(call, "error");
        }
    }

    @ActivityCallback
    private void handleSavePngResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            exportInFlight = false;
            return;
        }
        String token = call.getString("exportToken", "");
        File tempFile = (token != null && token.matches("^export-[0-9a-fA-F-]+\\.png$"))
            ? new File(getExportDir(), token)
            : null;

        try {
            if (result == null || result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
                resolveStatus(call, "cancelled");
                return;
            }
            Uri uri = result.getData().getData();
            if (uri == null || tempFile == null || !tempFile.isFile()) {
                resolveStatus(call, "error");
                return;
            }
            try (InputStream in = new FileInputStream(tempFile);
                 OutputStream out = getContext().getContentResolver().openOutputStream(uri)) {
                if (out == null) {
                    resolveStatus(call, "error");
                    return;
                }
                byte[] buf = new byte[16 * 1024];
                int n;
                while ((n = in.read(buf)) != -1) {
                    out.write(buf, 0, n);
                }
                out.flush();
            }
            // OutputStream is now flushed and closed before reporting success
            resolveStatus(call, "saved");
        } catch (Exception e) {
            resolveStatus(call, "error");
        } finally {
            if (tempFile != null && tempFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                tempFile.delete();
            }
            exportInFlight = false;
        }
    }
}
