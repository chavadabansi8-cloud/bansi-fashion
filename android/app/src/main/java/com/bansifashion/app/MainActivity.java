package com.bansifashion.app;

import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        ViewCompat.setOnApplyWindowInsetsListener(findViewById(android.R.id.content), (view, insets) -> {
            int statusBarHeight = insets.getInsets(WindowInsetsCompat.Type.statusBars()).top;
            view.setPadding(0, statusBarHeight, 0, 0);
            return insets;
        });

        try {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                webView.addJavascriptInterface(new PdfBridge(), "AndroidPDF");
            }
        } catch (Exception ignored) {
        }
    }

    private class PdfBridge {
        private byte[] decodeBase64Pdf(String base64Input) {
            String clean = base64Input;
            int commaIdx = clean.indexOf(',');
            if (commaIdx != -1) {
                clean = clean.substring(commaIdx + 1);
            }
            return Base64.decode(clean, Base64.DEFAULT);
        }

        @JavascriptInterface
        public boolean sharePdf(String base64Data, String filename, String messageText, String phoneNumber) {
            try {
                byte[] pdfBytes = decodeBase64Pdf(base64Data);
                String safeName = (filename != null && filename.endsWith(".pdf"))
                        ? filename
                        : "Bansi_Fashion_Report.pdf";
                File outFile = new File(getCacheDir(), safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(pdfBytes);
                    fos.flush();
                }

                Uri contentUri = FileProvider.getUriForFile(
                        MainActivity.this,
                        getPackageName() + ".fileprovider",
                        outFile
                );

                // Clean phone number -> 91XXXXXXXXXX@s.whatsapp.net
                String digits = phoneNumber != null ? phoneNumber.replaceAll("[^0-9]", "") : "";
                String jid = null;
                if (digits.length() == 10) {
                    jid = "91" + digits + "@s.whatsapp.net";
                } else if (digits.length() > 10) {
                    jid = digits + "@s.whatsapp.net";
                }

                if (jid != null) {
                    String[] waPackages = new String[]{"com.whatsapp", "com.whatsapp.w4b"};
                    for (String pkg : waPackages) {
                        try {
                            Intent waIntent = new Intent(Intent.ACTION_SEND);
                            waIntent.setType("application/pdf");
                            waIntent.setPackage(pkg);
                            waIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                            waIntent.putExtra("jid", jid);
                            if (messageText != null && !messageText.isEmpty()) {
                                waIntent.putExtra(Intent.EXTRA_TEXT, messageText);
                            }
                            waIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(waIntent);
                            return true;
                        } catch (Exception ignored) {
                            // Try next WhatsApp package or fallback to chooser
                        }
                    }
                }

                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType("application/pdf");
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                if (messageText != null && !messageText.isEmpty()) {
                    shareIntent.putExtra(Intent.EXTRA_TEXT, messageText);
                }
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                Intent chooser = Intent.createChooser(shareIntent, "Send PDF via");
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(chooser);
                return true;
            } catch (Exception e) {
                runOnUiThread(() ->
                        Toast.makeText(MainActivity.this, "PDF share failed: " + e.getMessage(), Toast.LENGTH_SHORT).show()
                );
                return false;
            }
        }

        @JavascriptInterface
        public boolean savePdf(String base64Data, String filename) {
            try {
                byte[] pdfBytes = decodeBase64Pdf(base64Data);
                String safeName = (filename != null && filename.endsWith(".pdf"))
                        ? filename
                        : "Bansi_Fashion_Report.pdf";

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                            if (os != null) {
                                os.write(pdfBytes);
                                os.flush();
                            }
                        }
                    }
                } else {
                    File downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    if (!downloadsDir.exists()) downloadsDir.mkdirs();
                    File outFile = new File(downloadsDir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(pdfBytes);
                        fos.flush();
                    }
                }

                runOnUiThread(() ->
                        Toast.makeText(MainActivity.this, "Saved to Downloads: " + safeName, Toast.LENGTH_LONG).show()
                );
                return true;
            } catch (Exception e) {
                runOnUiThread(() ->
                        Toast.makeText(MainActivity.this, "PDF save failed: " + e.getMessage(), Toast.LENGTH_SHORT).show()
                );
                return false;
            }
        }
    }
}
