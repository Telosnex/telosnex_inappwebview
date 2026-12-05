package com.telosnex.telosnex_inappwebview_android;

import android.os.Build;
import android.webkit.ValueCallback;
import android.webkit.WebStorage;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.webkit.WebStorageCompat;
import androidx.webkit.WebViewFeature;

import com.telosnex.telosnex_inappwebview_android.types.ChannelDelegateImpl;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import io.flutter.plugin.common.MethodCall;
import io.flutter.plugin.common.MethodChannel;

public class MyWebStorage extends ChannelDelegateImpl {
  protected static final String LOG_TAG = "MyWebStorage";
  public static final String METHOD_CHANNEL_NAME = "com.telosnex/telosnex_inappwebview_webstoragemanager";

  @Nullable
  public static WebStorage webStorageManager;
  @Nullable
  public TelosnexInAppWebViewPlugin plugin;

  public MyWebStorage(@NonNull final TelosnexInAppWebViewPlugin plugin) {
    super(new MethodChannel(plugin.messenger, METHOD_CHANNEL_NAME));
    this.plugin = plugin;
  }

  public static void init() {
    if (webStorageManager == null) {
      webStorageManager = WebStorage.getInstance();
    }
  }

  @Override
  public void onMethodCall(@NonNull MethodCall call, @NonNull MethodChannel.Result result) {
    init();

    switch (call.method) {
      case "getOrigins":
        getOrigins(result);
        break;
      case "removeDataModifiedSince":
        // AndroidX only exposes a whole-profile, all-time purge. Never widen a
        // request to remove selected types or a more recent date range.
        if (!Boolean.TRUE.equals(call.argument("all")) || !Boolean.TRUE.equals(call.argument("allTime"))) {
          result.error("UNSUPPORTED_SCOPE", "Android only supports ALL since the epoch.", null);
        } else if (webStorageManager == null) {
          result.error("WEB_STORAGE_UNAVAILABLE", "No default WebStorage instance.", null);
        } else if (!WebViewFeature.isFeatureSupported(WebViewFeature.DELETE_BROWSING_DATA)) {
          // A WebView older than 133.
          if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N || !OlderWebViewDataRemover.isSupported()
              || plugin == null || plugin.applicationContext == null) {
            result.error("DELETE_BROWSING_DATA_UNSUPPORTED",
                "Update Android System WebView to clear all browsing data.", null);
          } else {
            OlderWebViewDataRemover.removeAll(plugin.applicationContext, webStorageManager,
                (errorCode, message) -> {
                  if (errorCode == null) {
                    result.success(null);
                  } else {
                    result.error(errorCode, message, null);
                  }
                });
          }
        } else {
          WebStorageCompat.deleteBrowsingData(webStorageManager, () -> result.success(null));
        }
        break;
      case "deleteAllData":
        if (webStorageManager != null) {
          webStorageManager.deleteAllData();
          result.success(true);
        } else {
          result.success(false);
        }
        break;
      case "deleteOrigin":
        {
          if (webStorageManager != null) {
            String origin = (String) call.argument("origin");
            webStorageManager.deleteOrigin(origin);
            result.success(true);
          } else {
            result.success(false);
          }
        }
        break;
      case "getQuotaForOrigin":
        {
          String origin = (String) call.argument("origin");
          getQuotaForOrigin(origin, result);
        }
        break;
      case "getUsageForOrigin":
       {
          String origin = (String) call.argument("origin");
          getUsageForOrigin(origin, result);
       }
       break;
      default:
        result.notImplemented();
    }
  }

  public void getOrigins(final MethodChannel.Result result) {
    if (webStorageManager == null) {
      result.success(new ArrayList<>());
      return;
    }
    webStorageManager.getOrigins(new ValueCallback<Map>() {
      @Override
      public void onReceiveValue(Map value) {
        List<Map<String, Object>> origins = new ArrayList<>();
        for(Object key : value.keySet()) {
          WebStorage.Origin originObj = (WebStorage.Origin) value.get(key);

          Map<String, Object> originInfo = new HashMap<>();
          originInfo.put("origin", originObj.getOrigin());
          originInfo.put("quota", originObj.getQuota());
          originInfo.put("usage", originObj.getUsage());

          origins.add(originInfo);
        }
        result.success(origins);
      }
    });
  }

  public void getQuotaForOrigin(String origin, final MethodChannel.Result result) {
    if (webStorageManager == null) {
      result.success(0);
      return;
    }
    webStorageManager.getQuotaForOrigin(origin, new ValueCallback<Long>() {
      @Override
      public void onReceiveValue(Long value) {
        result.success(value);
      }
    });
  }

  public void getUsageForOrigin(String origin, final MethodChannel.Result result) {
    if (webStorageManager == null) {
      result.success(0);
      return;
    }
    webStorageManager.getUsageForOrigin(origin, new ValueCallback<Long>() {
      @Override
      public void onReceiveValue(Long value) {
        result.success(value);
      }
    });
  }

  @Override
  public void dispose() {
    super.dispose();
    plugin = null;
  }
}
