package io.github.sofaleya.schitalochka;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.StatusBarManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.InstallSourceInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.Executor;

import androidx.webkit.WebViewAssetLoader;

import ru.rustore.sdk.appupdate.manager.factory.RuStoreAppUpdateManagerFactory;
import ru.rustore.sdk.appupdate.model.UpdateAvailability;

public class MainActivity extends Activity {

    static final String START_URL = BuildConfig.DEBUG
            ? "https://appassets.androidplatform.net/assets/index.html"
            : "https://sofaleya.github.io/schitalochka/";
    private static final String HOST = "sofaleya.github.io";
    private static final String RUSTORE = "ru.vk.store";
    private static final int FILE_REQ = 41;
    static final String EXTRA_FOCUS_AMT = "focus_amt";

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;

    // Подменяет navigator.share и скачивание blob-файлов: в WebView их нет,
    // поэтому копии и выгрузки уходят в обычное меню «Поделиться» Android.
    private static final String BRIDGE_JS =
        "(function(){if(window.__schApk)return;window.__schApk=1;" +
        "function send(blob,name,title){return new Promise(function(ok,no){var r=new FileReader();" +
        "r.onload=function(){var s=String(r.result);AndroidApp.shareFile(name||'file',blob.type||'application/octet-stream'," +
        "s.substring(s.indexOf(',')+1),title||'');ok()};r.onerror=no;r.readAsDataURL(blob)})}" +
        "var can=function(d){return !!(d&&d.files&&d.files.length)};" +
        "var sh=function(d){if(can(d)){var p=Promise.resolve();d.files.forEach(function(f){p=p.then(function(){return send(f,f.name,d.title)})});return p}" +
        "AndroidApp.shareText(((d&&d.title)?d.title+'\\n':'')+((d&&d.text)||'')+((d&&d.url)?'\\n'+d.url:''));return Promise.resolve()};" +
        "try{Object.defineProperty(navigator,'canShare',{value:can,configurable:true})}catch(e){navigator.canShare=can}" +
        "try{Object.defineProperty(navigator,'share',{value:sh,configurable:true})}catch(e){navigator.share=sh}" +
        "document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[download]');" +
        "if(!a)return;var h=a.getAttribute('href')||'';if(h.indexOf('blob:')!==0&&h.indexOf('data:')!==0)return;e.preventDefault();" +
        "fetch(h).then(function(r){return r.blob()}).then(function(b){send(b,a.getAttribute('download'),'')})},true)})();";

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#14111C"));
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);

        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int l, t, r, b;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                l = i.left; t = i.top; r = i.right; b = i.bottom;
            } else {
                l = insets.getSystemWindowInsetLeft(); t = insets.getSystemWindowInsetTop();
                r = insets.getSystemWindowInsetRight(); b = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(l, t, r, b);
            return insets;
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);

        web.addJavascriptInterface(new Bridge(), "AndroidApp");

        WebViewAssetLoader acceptanceAssets = BuildConfig.DEBUG ? new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build() : null;
        web.setWebViewClient(new WebViewClient() {
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return acceptanceAssets == null ? null : acceptanceAssets.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (BuildConfig.DEBUG) return !WebViewAssetLoader.DEFAULT_DOMAIN.equals(u.getHost());
                if (HOST.equals(u.getHost()) || isYandex(u.getHost())) return false;
                openExternal(u);
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                view.evaluateJavascript(BRIDGE_JS, null);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                String[] types = params.getAcceptTypes();
                if (types != null) {
                    java.util.ArrayList<String> mimes = new java.util.ArrayList<>();
                    for (String t : types) {
                        for (String p : t.split(",")) {
                            p = p.trim();
                            if (p.contains("/") && !p.equals("*/*")) mimes.add(p);
                        }
                    }
                    if (!mimes.isEmpty() && mimes.size() == countAccept(types)) {
                        i.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
                    }
                }
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                    i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                }
                try {
                    startActivityForResult(Intent.createChooser(i, "Выбери файл"), FILE_REQ);
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        handleLaunchIntent(getIntent(), savedInstanceState);
    }

    private void handleLaunchIntent(Intent intent, Bundle savedInstanceState) {
        boolean focus = intent != null && intent.getBooleanExtra(EXTRA_FOCUS_AMT, false);
        String start = startFrom(intent);

        if (focus && start == null) {
            start = START_URL + "?new=e&focus=1";
        } else if (focus && start != null && !start.contains("focus=")) {
            start = start + (start.contains("?") ? "&" : "?") + "focus=1";
        }

        if (savedInstanceState != null && start == null) {
            web.restoreState(savedInstanceState);
        } else {
            web.loadUrl(start != null ? start : START_URL);
        }
    }

    // ярлык с главного экрана приходит как ссылка на сайт с ?new=e / ?new=i / ?ns=1
    private static String startFrom(Intent i) {
        if (i == null || i.getData() == null) return null;
        Uri u = i.getData();
        if (!HOST.equals(u.getHost()) &&
                !(BuildConfig.DEBUG && WebViewAssetLoader.DEFAULT_DOMAIN.equals(u.getHost()))) return null;
        String q = u.getEncodedQuery();
        return q == null ? null : START_URL + "?" + q;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String u = startFrom(intent);
        boolean focus = intent != null && intent.getBooleanExtra(EXTRA_FOCUS_AMT, false);
        if (u != null && web != null) {
            if (focus && !u.contains("focus=")) u = u + (u.contains("?") ? "&" : "?") + "focus=1";
            web.loadUrl(u);
        } else if (focus && web != null) {
            web.loadUrl(START_URL + "?new=e&focus=1");
        }
    }

    private static boolean isYandex(String h) {
        return h != null && h.matches("(.+\\.)?(yandex\\.(ru|com|by|kz|uz|net)|ya\\.ru)");
    }

    private static int countAccept(String[] types) {
        int n = 0;
        for (String t : types) for (String p : t.split(",")) if (!p.trim().isEmpty()) n++;
        return n;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode != FILE_REQ || fileCallback == null) {
            super.onActivityResult(requestCode, resultCode, data);
            return;
        }
        Uri[] result = null;
        if (resultCode == RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            if (clip != null) {
                result = new Uri[clip.getItemCount()];
                for (int k = 0; k < clip.getItemCount(); k++) result[k] = clip.getItemAt(k).getUri();
            } else if (data.getData() != null) {
                result = new Uri[]{data.getData()};
            }
        }
        fileCallback.onReceiveValue(result);
        fileCallback = null;
    }

    private void openExternal(Uri u) {
        if ("https".equals(u.getScheme()) && "www.rustore.ru".equals(u.getHost())
                && ("/catalog/app/" + getPackageName()).equals(u.getPath())) {
            Uri app = Uri.parse("rustore://apps.rustore.ru/app/" + getPackageName());
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, app).setPackage(RUSTORE));
                return;
            } catch (ActivityNotFoundException ignored) {
                // Без клиента RuStore откроется HTTPS-карточка приложения.
            }
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (ActivityNotFoundException ignored) {
        }
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        android.webkit.CookieManager.getInstance().flush();
    }

    private class Bridge {
        @JavascriptInterface
        public void shareFile(String name, String mime, String base64, String title) {
            try {
                File dir = new File(getCacheDir(), "share");
                dir.mkdirs();
                String safe = name.replaceAll("[\\\\/:*?\"<>|]", "_");
                File f = new File(dir, safe);
                try (FileOutputStream os = new FileOutputStream(f)) {
                    os.write(Base64.decode(base64, Base64.DEFAULT));
                }
                Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
                send.putExtra(Intent.EXTRA_STREAM, uri);
                if (title != null && !title.isEmpty()) send.putExtra(Intent.EXTRA_SUBJECT, title);
                send.setClipData(ClipData.newRawUri(safe, uri));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(send, safe)));
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                    "Не получилось сохранить файл", Toast.LENGTH_SHORT).show());
            }
        }

        @JavascriptInterface
        public void setReminder(boolean on, int h, int m, String done) {
            Reminder.prefs(MainActivity.this).edit()
                .putBoolean("on", on).putInt("h", h).putInt("m", m)
                .putString("done", done == null ? "" : done).apply();
            Reminder.schedule(MainActivity.this);
        }

        @JavascriptInterface
        public int versionCode() {
            try {
                PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                return (int) (Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
            } catch (PackageManager.NameNotFoundException e) {
                return 0;
            }
        }

        @JavascriptInterface
        public String versionName() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (PackageManager.NameNotFoundException e) {
                return "";
            }
        }

        @JavascriptInterface
        public String updateSource() {
            if (BuildConfig.DEBUG) return "acceptance";
            PackageManager pm = getPackageManager();
            try {
                String installer;
                if (Build.VERSION.SDK_INT >= 30) {
                    InstallSourceInfo source = pm.getInstallSourceInfo(getPackageName());
                    if (RUSTORE.equals(source.getInitiatingPackageName())) return "rustore";
                    installer = source.getInstallingPackageName();
                } else {
                    installer = pm.getInstallerPackageName(getPackageName());
                }
                if (RUSTORE.equals(installer)) return "rustore";
                return installer == null ? "unknown" : "apk";
            } catch (PackageManager.NameNotFoundException | IllegalArgumentException e) {
                return "unknown";
            }
        }

        @JavascriptInterface
        public void checkRuStoreUpdate(long id) {
            runOnUiThread(() -> {
                if (!"rustore".equals(updateSource())) {
                    sendRuStoreResult(id, -1);
                    return;
                }
                try {
                    RuStoreAppUpdateManagerFactory.INSTANCE.create(MainActivity.this)
                        .getAppUpdateInfo()
                        .addOnSuccessListener(info -> {
                            int availability = info.getUpdateAvailability();
                            if (availability == UpdateAvailability.UPDATE_AVAILABLE ||
                                    availability == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) {
                                Number code = info.getAvailableVersionCode();
                                sendRuStoreResult(id, code == null ? -1 : code.longValue());
                            } else {
                                sendRuStoreResult(id, availability == UpdateAvailability.UPDATE_NOT_AVAILABLE ? 0 : -1);
                            }
                        })
                        .addOnFailureListener(error -> sendRuStoreResult(id, -1));
                } catch (RuntimeException e) {
                    sendRuStoreResult(id, -1);
                }
            });
        }

        private void sendRuStoreResult(long id, long code) {
            runOnUiThread(() -> {
                if (isDestroyed() || web.getUrl() == null || !web.getUrl().startsWith(START_URL)) return;
                web.evaluateJavascript("window.dispatchEvent(new CustomEvent('sch-rustore-update'," +
                        "{detail:{id:" + id + ",code:" + code + "}}))", null);
            });
        }

        @JavascriptInterface
        public boolean askNotifications() {
            if (Build.VERSION.SDK_INT < 33) return true;
            if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED) return true;
            runOnUiThread(() -> requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 42));
            return false;
        }

        @JavascriptInterface
        public boolean notificationsAllowed() {
            if (Build.VERSION.SDK_INT < 33) return true;
            return checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void setBars(String hex) {
            try {
                final int c = Color.parseColor(hex.trim());
                runOnUiThread(() -> {
                    getWindow().setStatusBarColor(c);
                    getWindow().setNavigationBarColor(c);
                    ((View) web.getParent()).setBackgroundColor(c);
                });
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public boolean tileAddSupported() {
            return Build.VERSION.SDK_INT >= 33;
        }

        @JavascriptInterface
        public void tileRequestAdd() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33) {
                    try {
                        StatusBarManager sb = getSystemService(StatusBarManager.class);
                        if (sb == null) throw new IllegalStateException("no status bar");
                        ComponentName cn = new ComponentName(MainActivity.this, ExpenseTileService.class);
                        Icon icon = Icon.createWithResource(MainActivity.this, R.drawable.ic_qs_fluff);
                        Executor ex = runnable -> runOnUiThread(runnable);
                        sb.requestAddTileService(cn, getString(R.string.tile_new_expense), icon, ex, result -> {
                            if (result != null && result == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED) {
                                Toast.makeText(MainActivity.this, "Плитка добавлена", Toast.LENGTH_SHORT).show();
                            } else if (result != null && result == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED) {
                                Toast.makeText(MainActivity.this, "Плитка уже в шторке", Toast.LENGTH_SHORT).show();
                            }
                        });
                        return;
                    } catch (Exception ignored) {}
                }
                Toast.makeText(MainActivity.this,
                    "Открой шторку → редактировать плитки → найди «Новая трата»",
                    Toast.LENGTH_LONG).show();
            });
        }

        @JavascriptInterface
        public void shareText(String text) {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT, text);
            runOnUiThread(() -> startActivity(Intent.createChooser(send, "Поделиться")));
        }
    }
}
