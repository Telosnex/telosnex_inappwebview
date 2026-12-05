package com.telosnex.telosnex_inappwebview_android;

import android.annotation.SuppressLint;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.annotation.RequiresApi;
import androidx.webkit.ServiceWorkerControllerCompat;
import androidx.webkit.ServiceWorkerWebSettingsCompat;
import androidx.webkit.WebViewFeature;

import com.telosnex.telosnex_inappwebview_android.service_worker.ServiceWorkerManager;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Map;
import java.util.UUID;

/**
 * Removes all browsing data with a WebView older than 133, which has no
 * WebStorageCompat.deleteBrowsingData.
 *
 * <p>The older APIs do not remove Cache Storage or service workers. Only a
 * page of the site can remove those. For each site that WebStorage lists, a
 * hidden WebView loads a URL on that site, the plugin answers the request with
 * an empty page, and a script deletes the caches and unregisters the service
 * workers. A service worker can answer the request itself; the script is
 * injected, so it runs in that page too. Network loads are blocked while this
 * runs, so no request reaches a site. Then the older APIs remove cookies, web
 * storage and the HTTP cache.
 *
 * <p>Fails if a site does not report that its caches and service workers are
 * gone.
 */
@RequiresApi(api = Build.VERSION_CODES.N)
final class OlderWebViewDataRemover {
  private static final String LOG_TAG = "OlderWebViewDataRemover";
  private static final String CLEAR_PATH = "/__telosnex_inappwebview_clear_site_data__";
  private static final String BRIDGE = "__telosnexInAppWebViewClearSiteData";
  private static final long SITE_TIMEOUT_MS = 10000;

  interface Done {
    /** Called once on the main thread. A null code: everything was removed. */
    void onDone(@Nullable String errorCode, @Nullable String message);
  }

  private static boolean running = false;

  private final Context context;
  private final WebStorage webStorage;
  private final Done done;
  private final Handler main = new Handler(Looper.getMainLooper());
  // Only a script that the plugin injected knows it.
  private final String nonce = UUID.randomUUID().toString();
  private final ArrayDeque<String> origins = new ArrayDeque<>();
  @Nullable private WebView webView;
  @Nullable private String currentOrigin;
  private int siteGeneration = 0;
  private boolean finished = false;
  private boolean previousServiceWorkerBlockNetworkLoads;

  private OlderWebViewDataRemover(Context context, WebStorage webStorage, Done done) {
    this.context = context;
    this.webStorage = webStorage;
    this.done = done;
  }

  static boolean isSupported() {
    return WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_BASIC_USAGE)
        && WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_BLOCK_NETWORK_LOADS);
  }

  /** Call on the main thread. */
  static void removeAll(@NonNull Context context, @NonNull WebStorage webStorage, @NonNull Done done) {
    if (running) {
      done.onDone("DELETE_BROWSING_DATA_BUSY", "Browsing data is already being removed.");
      return;
    }
    running = true;
    new OlderWebViewDataRemover(context, webStorage, done).start();
  }

  @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
  private void start() {
    ServiceWorkerWebSettingsCompat swSettings =
        ServiceWorkerControllerCompat.getInstance().getServiceWorkerWebSettings();
    previousServiceWorkerBlockNetworkLoads = swSettings.getBlockNetworkLoads();
    swSettings.setBlockNetworkLoads(true);
    if (!ServiceWorkerManager.setNativeInterceptor(this::interceptServiceWorker)) {
      finish("DELETE_BROWSING_DATA_UNSUPPORTED", "This WebView has no service worker controller.");
      return;
    }

    WebView view = new WebView(context);
    webView = view;
    view.getSettings().setJavaScriptEnabled(true);
    view.getSettings().setDomStorageEnabled(true);
    view.getSettings().setBlockNetworkLoads(true);
    view.addJavascriptInterface(new Bridge(), BRIDGE);
    view.setWebViewClient(new WebViewClient() {
      @Override
      public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
        return clearPageFor(request);
      }

      @Override
      public void onPageFinished(WebView v, String url) {
        if (finished || currentOrigin == null) return;
        // Also a page that a service worker returned instead of ours.
        v.evaluateJavascript(clearScript(currentOrigin), null);
      }

      @Override
      public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
        finish("DELETE_BROWSING_DATA_INCOMPLETE", "The WebView renderer stopped.");
        return true;
      }
    });

    webStorage.getOrigins(map -> {
      if (finished) return;
      if (map != null) {
        for (Object value : map.values()) {
          String origin = ((WebStorage.Origin) value).getOrigin();
          String normalized = normalizeOrigin(origin);
          if (normalized != null) origins.add(normalized);
        }
      }
      nextSite();
    });
  }

  private void nextSite() {
    if (finished) return;
    final String origin = origins.poll();
    if (origin == null) {
      removeWithOlderApis();
      return;
    }
    currentOrigin = origin;
    final int generation = ++siteGeneration;
    main.postDelayed(() -> {
      if (!finished && generation == siteGeneration) {
        finish("DELETE_BROWSING_DATA_INCOMPLETE",
            "A site did not finish removing its caches and service workers.");
      }
    }, SITE_TIMEOUT_MS);
    webView.loadUrl(origin + CLEAR_PATH);
  }

  private void onSiteReported(String origin, boolean removed) {
    if (finished || !origin.equals(currentOrigin)) return;
    if (!removed) {
      finish("DELETE_BROWSING_DATA_INCOMPLETE",
          "A site still has caches or service workers.");
      return;
    }
    currentOrigin = null;
    siteGeneration++;
    nextSite();
  }

  private void removeWithOlderApis() {
    CookieManager cookieManager = CookieManager.getInstance();
    cookieManager.removeAllCookies(removed -> {
      if (finished) return;
      cookieManager.flush();
      webStorage.deleteAllData();
      if (webView != null) webView.clearCache(true);
      finish(null, null);
    });
  }

  private void finish(@Nullable String errorCode, @Nullable String message) {
    if (finished) return;
    finished = true;
    siteGeneration++;
    ServiceWorkerManager.setNativeInterceptor(null);
    ServiceWorkerControllerCompat.getInstance().getServiceWorkerWebSettings()
        .setBlockNetworkLoads(previousServiceWorkerBlockNetworkLoads);
    if (webView != null) {
      webView.removeJavascriptInterface(BRIDGE);
      webView.stopLoading();
      webView.destroy();
      webView = null;
    }
    running = false;
    if (errorCode != null) Log.w(LOG_TAG, errorCode + ": " + message);
    done.onDone(errorCode, message);
  }

  @Nullable
  private WebResourceResponse interceptServiceWorker(@NonNull WebResourceRequest request) {
    return clearPageFor(request);
  }

  @Nullable
  private static WebResourceResponse clearPageFor(@NonNull WebResourceRequest request) {
    if (!CLEAR_PATH.equals(request.getUrl().getPath())) return null;
    byte[] page = "<!doctype html><title></title>".getBytes(StandardCharsets.UTF_8);
    return new WebResourceResponse("text/html", "utf-8", new ByteArrayInputStream(page));
  }

  // The origin check rejects an error page, which has no origin of the site.
  private String clearScript(String origin) {
    return "(async () => {"
        + "const origin = " + jsString(origin) + ";"
        + "const report = (ok) => window." + BRIDGE + ".report(" + jsString(nonce) + ", origin, ok);"
        + "try {"
        + "  if (location.origin !== origin) { report(false); return; }"
        + "  for (const key of await caches.keys()) await caches.delete(key);"
        + "  const registrations = await navigator.serviceWorker.getRegistrations();"
        + "  for (const registration of registrations) await registration.unregister();"
        + "  const left = (await caches.keys()).length"
        + "      + (await navigator.serviceWorker.getRegistrations()).length;"
        + "  report(left === 0);"
        + "} catch (e) { report(false); }"
        + "})();";
  }

  private final class Bridge {
    @JavascriptInterface
    public void report(String reportNonce, String origin, boolean removed) {
      if (!nonce.equals(reportNonce)) return;
      main.post(() -> onSiteReported(origin, removed));
    }
  }

  // WebStorage lists origins such as "https://example.com/" or with a port.
  @Nullable
  private static String normalizeOrigin(@Nullable String origin) {
    if (origin == null) return null;
    Uri uri = Uri.parse(origin);
    String scheme = uri.getScheme();
    if (uri.getHost() == null || !("http".equals(scheme) || "https".equals(scheme))) return null;
    String port = uri.getPort() == -1 ? "" : ":" + uri.getPort();
    return scheme + "://" + uri.getHost() + port;
  }

  private static String jsString(String value) {
    return "'" + value.replace("\\", "\\\\").replace("'", "\\'") + "'";
  }
}
