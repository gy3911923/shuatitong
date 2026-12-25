package com.huainan.shuatitong;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String FILE_PROVIDER_AUTHORITY = "com.huainan.shuatitong.fileprovider";
    private static final String UPDATE_APK_NAME = "shuatitong-update.apk";
    private static final int REQ_FILE = 1001;
    private static final int REQ_INSTALL_PERM = 1002;
    /** 分享文件读取上限，与前端格式说明中的 2MB 保持一致 */
    private static final long SHARE_MAX_BYTES = 2L * 1024 * 1024;
    private volatile boolean canBack = false;
    private long lastBackAt = 0L;
    private WebView web;
    private ValueCallback<Uri[]> filePathCallback;
    /** 待前端拉取的分享文件队列（JSON 字符串） */
    private final List<String> pendingShares = new ArrayList<>();
    private final Object shareLock = new Object();

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setUserAgentString(s.getUserAgentString() + " ShuatiTong/" + appVersion() + " (Android)");
        s.setMediaPlaybackRequiresUserGesture(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            s.setSafeBrowsingEnabled(false);
        }

        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, android.webkit.WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOST.equals(u.getHost())) {
                    String path = u.getPath();
                    if (path == null || "/".equals(path)) path = "/index.html";
                    try {
                        InputStream is = getAssets().open(path.substring(1));
                        String mime = "text/html";
                        if (path.endsWith(".js")) mime = "application/javascript";
                        else if (path.endsWith(".css")) mime = "text/css";
                        else if (path.endsWith(".json")) mime = "application/json";
                        else if (path.endsWith(".png")) mime = "image/png";
                        return new WebResourceResponse(mime, "UTF-8", is);
                    } catch (IOException e) {
                        return null;
                    }
                }
                return super.shouldInterceptRequest(v, req);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = cb;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILE);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        web.loadUrl("https://" + HOST + "/index.html");
        handleShareIntent(getIntent());
        setIntent(new Intent(Intent.ACTION_MAIN));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleShareIntent(intent);
        setIntent(new Intent(Intent.ACTION_MAIN));
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_INSTALL_PERM) {
            if (canInstall()) installApkInternal();
            else Toast.makeText(this, "未授予安装未知应用权限，更新包已下载，可在设置页重试安装", Toast.LENGTH_LONG).show();
            return;
        }
        if (requestCode != REQ_FILE || filePathCallback == null) return;
        final ValueCallback<Uri[]> cb = filePathCallback;
        filePathCallback = null;
        // 文件内容统一交给前端按文件类型与编码解码，避免与页面 input[type=file] 的 change 事件重复导入
        Uri[] uris = (resultCode == RESULT_OK && data != null) ? WebChromeClient.FileChooserParams.parseResult(resultCode, data) : null;
        cb.onReceiveValue(uris);
    }

    /* ---------- 微信 / 文件管理器分享到本应用 ---------- */
    private void handleShareIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (action == null) return;
        if (Intent.ACTION_SEND.equals(action)) {
            Uri stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (stream != null) {
                collectShares(new Uri[]{stream});
                return;
            }
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (text != null && text.trim().length() > 0) {
                String trimmed = text.trim();
                if (trimmed.startsWith("content://") || trimmed.startsWith("file://")) {
                    collectShares(new Uri[]{Uri.parse(trimmed)});
                } else {
                    collectSharedText(text);
                }
            }
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Uri> uris = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (uris != null && !uris.isEmpty()) collectShares(uris.toArray(new Uri[0]));
        } else if (Intent.ACTION_VIEW.equals(action)) {
            Uri data = intent.getData();
            if (data != null) collectShares(new Uri[]{data});
        }
    }

    private void collectSharedText(final String text) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("name", "分享文本.txt");
            obj.put("mime", "text/plain");
            obj.put("kind", "text");
            obj.put("content", text);
            obj.put("size", text.length());
            synchronized (shareLock) {
                pendingShares.add(obj.toString());
            }
            notifyShareArrived();
        } catch (Exception ignored) {
        }
    }

    private void collectShares(final Uri[] uris) {
        new Thread(() -> {
            for (Uri uri : uris) {
                JSONObject obj = readShareUri(uri);
                if (obj == null) continue;
                synchronized (shareLock) {
                    pendingShares.add(obj.toString());
                }
            }
            notifyShareArrived();
        }, "share-read").start();
    }

    private void notifyShareArrived() {
        runOnUiThread(() -> {
            if (web != null) {
                web.evaluateJavascript("window.__androidShareIncoming && window.__androidShareIncoming()", null);
            }
        });
    }

    private JSONObject readShareUri(Uri uri) {
        JSONObject obj = new JSONObject();
        String name = "分享文件";
        try {
            String mime = getContentResolver().getType(uri);
            if (mime == null) mime = "";
            try (android.database.Cursor c = getContentResolver().query(uri,
                    new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    String dn = c.getString(0);
                    if (dn != null && dn.length() > 0) name = dn;
                }
            } catch (Exception ignored) {
            }
            if ("分享文件".equals(name)) {
                String last = uri.getLastPathSegment();
                if (last != null && last.length() > 0) name = last.substring(last.lastIndexOf('/') + 1);
            }
            obj.put("name", name);
            obj.put("mime", mime);
            String lower = name.toLowerCase(Locale.US);
            if (lower.matches(".*\\.(xlsx|xls|docx|doc|pdf|pptx|ppt|zip|rar|7z|png|jpe?g|gif|webp|bmp|apk|mp3|mp4|mov)$")) {
                obj.put("kind", "unsupported");
                obj.put("reason", "binary-format");
                return obj;
            }
            byte[] data;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) throw new IOException("无法打开文件");
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                long total = 0L;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > SHARE_MAX_BYTES) {
                        obj.put("kind", "error");
                        obj.put("reason", "too-large");
                        return obj;
                    }
                    bos.write(buf, 0, n);
                }
                data = bos.toByteArray();
            }
            obj.put("size", data.length);
            if (looksBinary(data)) {
                obj.put("kind", "unsupported");
                obj.put("reason", "binary-content");
                return obj;
            }
            String text = decodeShareText(data);
            if (text == null || text.trim().isEmpty()) {
                obj.put("kind", "error");
                obj.put("reason", "empty");
                return obj;
            }
            obj.put("kind", "text");
            obj.put("content", text);
            return obj;
        } catch (Exception e) {
            try {
                obj.put("name", name);
                obj.put("kind", "error");
                String msg = e.getMessage();
                obj.put("reason", msg == null || msg.isEmpty() ? "读取文件失败" : msg);
            } catch (Exception ignored) {
            }
            return obj;
        }
    }

    private static boolean looksBinary(byte[] data) {
        int n = Math.min(data.length, 1024);
        for (int i = 0; i < n; i++) {
            if (data[i] == 0) return true;
        }
        return false;
    }

    private static String decodeShareText(byte[] data) {
        int off = 0;
        if (data.length >= 3 && (data[0] & 0xFF) == 0xEF && (data[1] & 0xFF) == 0xBB && (data[2] & 0xFF) == 0xBF) {
            off = 3;
        }
        try {
            return StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(data, off, data.length - off)).toString();
        } catch (CharacterCodingException ignored) {
        }
        try {
            return Charset.forName("GBK").newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(data, off, data.length - off)).toString();
        } catch (Exception ignored) {
        }
        return new String(data, off, data.length - off, StandardCharsets.UTF_8);
    }

    /** 系统返回键与全面屏返回手势统一由此分发：弹层 -> 子页面 -> 首页二次确认退出 */
    @Override
    public void onBackPressed() {
        if (canBack) {
            web.evaluateJavascript("window.__androidBack && window.__androidBack()", null);
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastBackAt < 2000L) {
            super.onBackPressed();
        } else {
            lastBackAt = now;
            Toast.makeText(this, "再按一次返回键退出刷题通", Toast.LENGTH_SHORT).show();
        }
    }

    private String appVersion() {
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            return pi.versionName == null ? "0.0.0" : pi.versionName;
        } catch (Exception e) {
            return "0.0.0";
        }
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls();
    }

    private String jsonError(String message) {
        try {
            return new JSONObject().put("ok", false).put("error", message).toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":\"unknown\"}";
        }
    }

    private static int compareVersion(String a, String b) {
        String[] x = a.replaceAll("[^0-9.]", "").split("\\.");
        String[] y = b.replaceAll("[^0-9.]", "").split("\\.");
        int n = Math.max(x.length, y.length);
        for (int i = 0; i < n; i++) {
            int xi = i < x.length && !x[i].isEmpty() ? parseIntSafe(x[i]) : 0;
            int yi = i < y.length && !y[i].isEmpty() ? parseIntSafe(y[i]) : 0;
            if (xi != yi) return xi > yi ? 1 : -1;
        }
        return 0;
    }

    private static int parseIntSafe(String s) {
        try { return Integer.parseInt(s); } catch (Exception e) { return 0; }
    }

    private boolean installApkInternal() {
        File dst = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), UPDATE_APK_NAME);
        if (!dst.exists() || dst.length() < 1024) return false;
        if (!canInstall()) return false;
        Uri uri = Uri.parse("content://" + FILE_PROVIDER_AUTHORITY + "/update/" + UPDATE_APK_NAME);
        Intent intent = new Intent(Intent.ACTION_INSTALL_PACKAGE);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        for (ResolveInfo ri : getPackageManager().queryIntentActivities(intent, PackageManager.MATCH_DEFAULT_ONLY)) {
            grantUriPermission(ri.activityInfo.packageName, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        }
        startActivity(intent);
        return true;
    }

    public class Bridge {
        @JavascriptInterface
        public void setBackState(int v) {
            canBack = (v == 1);
        }

        @JavascriptInterface
        public void requestExit() {
            finish();
        }

        /** 前端拉取微信/文件管理器分享过来的待导入文件，取走即清空 */
        @JavascriptInterface
        public String takeSharedFiles() {
            synchronized (shareLock) {
                if (pendingShares.isEmpty()) return "[]";
                StringBuilder sb = new StringBuilder("[");
                for (int i = 0; i < pendingShares.size(); i++) {
                    if (i > 0) sb.append(',');
                    sb.append(pendingShares.get(i));
                }
                sb.append(']');
                pendingShares.clear();
                return sb.toString();
            }
        }

        @JavascriptInterface
        public boolean copyText(String text) {
            try {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm == null) return false;
                cm.setPrimaryClip(ClipData.newPlainText("刷题通", text == null ? "" : text));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String getAppVersion() {
            return appVersion();
        }

        /** 查询 GitHub Releases 最新正式版；只读取 release 元数据，不上传本机数据 */
        @JavascriptInterface
        public String checkUpdate(String apiUrl) {
            HttpURLConnection con = null;
            try {
                if (apiUrl == null || !apiUrl.startsWith("https://api.github.com/repos/")) {
                    return jsonError("更新源地址不合法，必须指向 GitHub API");
                }
                con = (HttpURLConnection) new URL(apiUrl).openConnection();
                con.setRequestMethod("GET");
                con.setConnectTimeout(12000);
                con.setReadTimeout(15000);
                con.setRequestProperty("Accept", "application/vnd.github+json");
                con.setRequestProperty("User-Agent", "ShuaTiTong-Updater/" + appVersion());
                int code = con.getResponseCode();
                InputStream is = code >= 400 ? con.getErrorStream() : con.getInputStream();
                StringBuilder sb = new StringBuilder();
                if (is != null) {
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = br.readLine()) != null) sb.append(line).append('\n');
                    }
                }
                if (code >= 400) return jsonError("HTTP " + code + "：" + sb.substring(0, Math.min(sb.length(), 240)));
                JSONObject rel = new JSONObject(sb.toString());
                if (rel.optBoolean("draft") || rel.optBoolean("prerelease")) return jsonError("最新版本为预发布，已跳过");
                String ver = rel.optString("tag_name", "").replaceFirst("^[vV]", "");
                String apkUrl = "", fileName = "";
                long apkSize = 0L;
                JSONArray assets = rel.optJSONArray("assets");
                if (assets != null) {
                    for (int i = 0; i < assets.length(); i++) {
                        JSONObject a = assets.optJSONObject(i);
                        if (a == null) continue;
                        String nm = a.optString("name", "");
                        if (nm.toLowerCase(Locale.US).endsWith(".apk")) {
                            apkUrl = a.optString("browser_download_url", "");
                            fileName = nm;
                            apkSize = a.optLong("size", 0L);
                            break;
                        }
                    }
                }
                boolean newer = !ver.isEmpty() && compareVersion(ver, appVersion()) > 0;
                JSONObject out = new JSONObject();
                out.put("ok", true);
                out.put("has_update", newer && !apkUrl.isEmpty());
                out.put("has_release", newer);
                out.put("version", ver);
                out.put("current", appVersion());
                out.put("notes", rel.optString("body", ""));
                out.put("published_at", rel.optString("published_at", ""));
                out.put("url", rel.optString("html_url", ""));
                out.put("apk_url", apkUrl);
                out.put("apk_name", fileName);
                out.put("apk_size", apkSize);
                return out.toString();
            } catch (Exception e) {
                return jsonError(e.getMessage() == null ? e.toString() : e.getMessage());
            } finally {
                if (con != null) con.disconnect();
            }
        }

        /** 下载更新包到应用私有目录，通过 __updateProgress(pct) 回报进度 */
        @JavascriptInterface
        public String downloadApk(String apkUrl) {
            HttpURLConnection con = null;
            try {
                if (apkUrl == null || !apkUrl.startsWith("https://")) return jsonError("安装包地址必须为 HTTPS");
                File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) return jsonError("无法访问应用下载目录");
                File dst = new File(dir, UPDATE_APK_NAME);
                if (dst.exists() && !dst.delete()) return jsonError("旧更新包无法清理，请重启应用后重试");
                con = (HttpURLConnection) new URL(apkUrl).openConnection();
                con.setRequestMethod("GET");
                con.setConnectTimeout(20000);
                con.setReadTimeout(60000);
                con.setInstanceFollowRedirects(true);
                con.setRequestProperty("User-Agent", "ShuaTiTong-Updater/" + appVersion());
                int code = con.getResponseCode();
                if (code >= 400) return jsonError("下载失败 HTTP " + code);
                long total = con.getContentLengthLong();
                byte[] buf = new byte[16384];
                long done = 0L;
                int lastPct = -10;
                try (InputStream in = con.getInputStream(); FileOutputStream out = new FileOutputStream(dst)) {
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        done += n;
                        if (total > 0) {
                            final int pct = (int) (done * 100 / total);
                            if (pct >= lastPct + 5 || pct == 100) {
                                lastPct = pct;
                                final int p = Math.min(100, pct);
                                runOnUiThread(() -> web.evaluateJavascript("window.__updateProgress && window.__updateProgress(" + p + ")", null));
                            }
                        }
                    }
                }
                if (dst.length() < 1024) return jsonError("下载文件过小，可能不是有效安装包");
                runOnUiThread(() -> web.evaluateJavascript("window.__updateProgress && window.__updateProgress(100)", null));
                JSONObject res = new JSONObject();
                res.put("ok", true);
                res.put("size", dst.length());
                return res.toString();
            } catch (Exception e) {
                return jsonError(e.getMessage() == null ? e.toString() : e.getMessage());
            } finally {
                if (con != null) con.disconnect();
            }
        }

        /** 异步检查更新，结果回调 window.__updateChecked(json)，不阻塞 UI 线程 */
        @JavascriptInterface
        public void checkUpdateAsync(final String apiUrl) {
            new Thread(() -> {
                final String result = checkUpdate(apiUrl);
                runOnUiThread(() -> web.evaluateJavascript("window.__updateChecked && window.__updateChecked(" + JSONObject.quote(result) + ")", null));
            }).start();
        }

        /** 异步下载更新包，进度回调 __updateProgress(pct)，结果回调 __updateDownloaded(json) */
        @JavascriptInterface
        public void downloadApkAsync(final String apkUrl) {
            new Thread(() -> {
                final String result = downloadApk(apkUrl);
                runOnUiThread(() -> web.evaluateJavascript("window.__updateDownloaded && window.__updateDownloaded(" + JSONObject.quote(result) + ")", null));
            }).start();
        }

        @JavascriptInterface
        public boolean canInstall() {
            return MainActivity.this.canInstall();
        }

        @JavascriptInterface
        public boolean openInstallSettings() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName()));
                startActivityForResult(i, REQ_INSTALL_PERM);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean installApk() {
            return installApkInternal();
        }

        @JavascriptInterface
        public boolean openUrl(String url) {
            try {
                if (url == null || !url.startsWith("https://")) return false;
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String aiRequest(String url, String auth, String body) {
            HttpURLConnection con = null;
            try {
                con = (HttpURLConnection) new URL(url).openConnection();
                con.setRequestMethod("POST");
                con.setConnectTimeout(10000);
                con.setReadTimeout(60000);
                con.setRequestProperty("Content-Type", "application/json");
                con.setRequestProperty("Authorization", auth);
                con.setDoOutput(true);
                try (OutputStream os = con.getOutputStream()) {
                    os.write(body.getBytes(StandardCharsets.UTF_8));
                }
                int code = con.getResponseCode();
                InputStream is = code >= 400 ? con.getErrorStream() : con.getInputStream();
                StringBuilder sb = new StringBuilder();
                if (is != null) {
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = br.readLine()) != null) sb.append(line).append('\n');
                    }
                }
                String resp = sb.toString();
                if (code >= 400) {
                    return "{\"error\":{\"message\":" + JSONObject.quote("HTTP " + code + ": " + resp.substring(0, Math.min(resp.length(), 400))) + "}}";
                }
                return resp;
            } catch (Exception e) {
                return "{\"error\":{\"message\":" + JSONObject.quote(e.getMessage() == null ? e.toString() : e.getMessage()) + "}}";
            } finally {
                if (con != null) con.disconnect();
            }
        }

        /** 异步 AI 请求：method 为 GET（模型列表）或 POST（对话），结果回调前端 window.__aiHttpDone */
        @JavascriptInterface
        public void aiHttpAsync(final String method, final String url, final String auth, final String body) {
            new Thread(() -> {
                HttpURLConnection con = null;
                int code = 0;
                String resp = "";
                String err = null;
                try {
                    con = (HttpURLConnection) new URL(url).openConnection();
                    boolean get = "GET".equalsIgnoreCase(method);
                    con.setRequestMethod(get ? "GET" : "POST");
                    con.setConnectTimeout(10000);
                    con.setReadTimeout(45000);
                    con.setRequestProperty("Content-Type", "application/json");
                    if (auth != null && !auth.isEmpty()) con.setRequestProperty("Authorization", auth);
                    if (!get) {
                        con.setDoOutput(true);
                        try (OutputStream os = con.getOutputStream()) {
                            os.write((body == null ? "" : body).getBytes(StandardCharsets.UTF_8));
                        }
                    }
                    code = con.getResponseCode();
                    InputStream is = code >= 400 ? con.getErrorStream() : con.getInputStream();
                    StringBuilder sb = new StringBuilder();
                    if (is != null) {
                        try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                            String line;
                            while ((line = br.readLine()) != null) sb.append(line).append('\n');
                        }
                    }
                    resp = sb.toString();
                } catch (Exception e) {
                    err = e.getMessage() == null ? e.toString() : e.getMessage();
                } finally {
                    if (con != null) con.disconnect();
                }
                final String out;
                if (err != null) {
                    out = "{\"status\":0,\"ok\":false,\"error\":" + JSONObject.quote(err) + "}";
                } else {
                    out = "{\"status\":" + code + ",\"ok\":" + (code >= 200 && code < 300) + ",\"body\":" + JSONObject.quote(resp) + "}";
                }
                runOnUiThread(() -> {
                    try {
                        web.evaluateJavascript("window.__aiHttpDone(" + JSONObject.quote(out) + ")", null);
                    } catch (Exception ignored) {
                    }
                });
            }).start();
        }

        @JavascriptInterface
        public boolean saveBackup(String text) {
            String stamp = new SimpleDateFormat("yyyyMMdd_HHmm", Locale.CHINA).format(new Date());
            String fname = "刷题通_学习数据_" + stamp + ".json";
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, fname);
                    cv.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                    cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/刷题通");
                    Uri out = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (out == null) return false;
                    try (OutputStream os = getContentResolver().openOutputStream(out)) {
                        os.write(text.getBytes(StandardCharsets.UTF_8));
                    }
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "刷题通");
                    if (!dir.exists() && !dir.mkdirs()) return false;
                    try (FileOutputStream fos = new FileOutputStream(new File(dir, fname))) {
                        fos.write(text.getBytes(StandardCharsets.UTF_8));
                    }
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }
}
