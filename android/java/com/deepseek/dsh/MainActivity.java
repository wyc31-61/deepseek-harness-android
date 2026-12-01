package com.deepseek.dsh;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final int REQ_FILE = 1001;
    private static final String MODULE_DIR = "/data/adb/modules/dsh";
    private static final String MODULE_UPDATE_DIR = "/data/adb/modules_update/dsh";
    private static final String CONFIG_DIR = "/data/adb/dsh";

    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.setStatusBarColor(Color.parseColor("#070b12"));
        window.setNavigationBarColor(Color.parseColor("#070b12"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#070b12"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setLayoutParams(new android.widget.FrameLayout.LayoutParams(
                android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
                android.widget.FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.addJavascriptInterface(new Bridge(), "DSHNative");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && ("http".equals(uri.getScheme()) || "https".equals(uri.getScheme()))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {}
                    return true;
                }
                return false;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    String[] accept = params.getAcceptTypes();
                    if (accept != null && accept.length > 0 && accept[0] != null && !accept[0].isEmpty()) {
                        intent.setType(accept[0]);
                        if (accept.length > 1) intent.putExtra(Intent.EXTRA_MIME_TYPES, accept);
                    } else {
                        intent.setType("*/*");
                    }
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(Intent.createChooser(intent, "选择文件"), REQ_FILE);
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }
        });

        webView.loadUrl(resolveStartUrl());
    }

    private String resolveStartUrl() {
        // The companion APK bundles the UI in its assets. Loading from
        // /data/adb/modules is not possible for the app's sandboxed WebView
        // because /data/adb is root-only.
        return "file:///android_asset/webroot/index.html";
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    result = new Uri[count];
                    for (int i = 0; i < count; i++) result[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    result = new Uri[]{data.getData()};
                }
            }
            fileCallback.onReceiveValue(result);
            fileCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
                "(function(){try{if(window.DSH&&DSH.ui&&DSH.ui.back)return DSH.ui.back()?'1':'0';" +
                "if(window.DSH&&DSH.ui){var o=document.querySelector('.page-overlay.is-open');" +
                "if(o){DSH.ui.close(o.getAttribute('data-view'));return '1';}" +
                "var p=document.body.getAttribute('data-page');" +
                "if(p&&p!=='home'){DSH.ui.navigate('home');return '1';}}return '0';}catch(e){return '0';}})()",
                value -> {
                    if (value == null || value.indexOf("1") < 0) {
                        moveTaskToBack(true);
                    }
                });
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
            webView.invalidate();
            webView.postDelayed(() -> {
                if (webView != null) webView.invalidate();
            }, 160);
            webView.postDelayed(() -> {
                if (webView != null) webView.invalidate();
            }, 650);
            webView.post(() -> webView.evaluateJavascript(
                    "try{if(window.DSH&&DSH.ui){DSH.ui.fillEnv();if(!DSH.agent||!DSH.agent.running)DSH.ui.hideCommand();}}catch(e){}",
                    null));
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && webView != null) {
            webView.postDelayed(() -> {
                if (webView != null) webView.invalidate();
            }, 120);
            webView.postDelayed(() -> {
                if (webView != null) webView.invalidate();
            }, 500);
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            try {
                webView.removeJavascriptInterface("DSHNative");
                webView.destroy();
            } catch (Exception ignored) {}
            webView = null;
        }
        super.onDestroy();
    }

    private final class Bridge {
        @JavascriptInterface
        public String execRoot(String command) {
            return execRootTimeout(command, 180);
        }

        @JavascriptInterface
        public String execRootTimeout(String command, int timeoutSeconds) {
            RootShell.Result r = RootShell.exec(command, Math.max(5, Math.min(600, timeoutSeconds)));
            try {
                JSONObject o = new JSONObject();
                o.put("code", r.code);
                o.put("stdout", r.stdout);
                o.put("stderr", r.stderr);
                return o.toString();
            } catch (Exception e) {
                return "{\"code\":-1,\"stdout\":\"\",\"stderr\":\"bridge error\"}";
            }
        }

        @JavascriptInterface
        public String readBase64(String path) {
            try {
                RootShell.Result r = RootShell.exec("base64 " + shellQuote(path) + " 2>/dev/null", 30);
                if (r.code != 0) return null;
                return r.stdout.replaceAll("\\s+", "");
            } catch (Exception e) {
                return null;
            }
        }

        @JavascriptInterface
        public boolean writeBase64(String path, String base64) {
            File temp = null;
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                temp = File.createTempFile("dsh_write_", ".bin", getCacheDir());
                try (FileOutputStream fos = new FileOutputStream(temp)) {
                    fos.write(data);
                }
                String dir = path.contains("/") ? path.substring(0, path.lastIndexOf('/')) : "/";
                String cmd = "mkdir -p " + shellQuote(dir) + " && cp " + shellQuote(temp.getAbsolutePath()) +
                        " " + shellQuote(path) + " && chmod 600 " + shellQuote(path);
                RootShell.Result r = RootShell.exec(cmd, 60);
                return r.code == 0;
            } catch (Exception e) {
                return false;
            } finally {
                if (temp != null) {
                    try { temp.delete(); } catch (Exception ignored) {}
                }
            }
        }

        @JavascriptInterface
        public String getModuleDir() {
            File a = new File(MODULE_DIR);
            if (a.isDirectory()) return MODULE_DIR;
            File b = new File(MODULE_UPDATE_DIR);
            if (b.isDirectory()) return MODULE_UPDATE_DIR;
            return MODULE_DIR;
        }

        @JavascriptInterface
        public String getConfigDir() {
            return CONFIG_DIR;
        }

        @JavascriptInterface
        public String readClipboard() {
            try {
                ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (cm == null || !cm.hasPrimaryClip()) return "";
                ClipData clip = cm.getPrimaryClip();
                if (clip == null || clip.getItemCount() == 0) return "";
                CharSequence text = clip.getItemAt(0).coerceToText(MainActivity.this);
                return text == null ? "" : text.toString();
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void setSystemTheme(final String mode) {
            runOnUiThread(() -> {
                boolean light = "light".equals(mode);
                int bg = Color.parseColor(light ? "#f3f6fb" : "#070b12");
                Window win = getWindow();
                win.setStatusBarColor(bg);
                win.setNavigationBarColor(bg);
                View decor = win.getDecorView();
                int flags = decor.getSystemUiVisibility();
                if (light) {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    if (Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                } else {
                    flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
                decor.setSystemUiVisibility(flags);
                if (webView != null) webView.setBackgroundColor(bg);
            });
        }

        @JavascriptInterface
        public void setBusy(final boolean busy) {
            runOnUiThread(() -> {
                Window win = getWindow();
                if (busy) {
                    win.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    win.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
            try {
                Intent i = new Intent(MainActivity.this, KeepAliveService.class);
                i.putExtra(KeepAliveService.EXTRA_ACTION, busy ? "start" : "stop");
                if (busy) {
                    if (Build.VERSION.SDK_INT >= 26) startForegroundService(i);
                    else startService(i);
                } else {
                    stopService(i);
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void overlay(String action, String title, String text) {
            try {
                if ("hide".equals(action)) {
                    stopService(new Intent(MainActivity.this, OverlayService.class));
                    return;
                }
                Intent i = new Intent(MainActivity.this, OverlayService.class);
                i.setAction("show".equals(action) ? OverlayService.ACTION_SHOW : OverlayService.ACTION_UPDATE);
                i.putExtra(OverlayService.EXTRA_TITLE, title == null ? "DEEPSEEK HARNESS" : title);
                i.putExtra(OverlayService.EXTRA_TEXT, text == null ? "" : text);
                if (Build.VERSION.SDK_INT >= 26) startForegroundService(i);
                else startService(i);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public boolean isOverlayGranted() {
            return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(MainActivity.this);
        }

        @JavascriptInterface
        public void requestOverlayPermission() {
            if (Build.VERSION.SDK_INT < 23) return;
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName()));
                startActivity(i);
            } catch (Exception e) {
                try {
                    startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION));
                } catch (Exception ignored) {}
            }
        }

        @JavascriptInterface
        public boolean bringToFront() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(MainActivity.this, MainActivity.class);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    startActivity(i);
                } catch (Exception ignored) {}
            });
            return true;
        }

        @JavascriptInterface
        public void toast(final String message) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, message == null ? "" : message, Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public String appVersion() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "1.2.1";
            }
        }

        @JavascriptInterface
        public boolean isCompanionInstalled() {
            return true;
        }

        @JavascriptInterface
        public String managerName() {
            return "DSH 伴侣";
        }
    }

    static String shellQuote(String s) {
        if (s == null) return "''";
        return "'" + s.replace("'", "'\\''") + "'";
    }
}
