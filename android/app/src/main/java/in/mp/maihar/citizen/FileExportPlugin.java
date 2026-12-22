package in.mp.maihar.citizen;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "FileExport")
public class FileExportPlugin extends Plugin {

    @PluginMethod
    public void shareCsv(PluginCall call) {
        String rawName = call.getString("filename", "maihar-export.csv");
        String content = call.getString("content", "");
        if (rawName == null || rawName.trim().isEmpty()) {
            rawName = "maihar-export.csv";
        }
        String safeName = rawName.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (!safeName.toLowerCase().endsWith(".csv")) {
            safeName = safeName + ".csv";
        }

        try {
            File outFile = new File(getContext().getCacheDir(), safeName);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                // UTF-8 BOM ensures Hindi/Devanagari columns open cleanly in Excel/Sheets
                fos.write(new byte[] { (byte) 0xEF, (byte) 0xBB, (byte) 0xBF });
                if (content != null) {
                    fos.write(content.getBytes(StandardCharsets.UTF_8));
                }
                fos.flush();
            }

            String authority = getContext().getPackageName() + ".fileprovider";
            Uri contentUri = FileProvider.getUriForFile(getContext(), authority, outFile);

            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType("text/csv");
            shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
            shareIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
            shareIntent.setClipData(ClipData.newRawUri("", contentUri));
            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Intent chooser = Intent.createChooser(shareIntent, safeName);
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if (getActivity() != null) {
                getActivity().startActivity(chooser);
            } else {
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(chooser);
            }

            JSObject ret = new JSObject();
            ret.put("uri", contentUri.toString());
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Failed to export CSV file", ex);
        }
    }
}
