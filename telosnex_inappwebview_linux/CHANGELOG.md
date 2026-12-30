## 1.0.9

- Support `disableVerticalScroll` and `disableHorizontalScroll`. Before, a scroll over a WebView in a Flutter scrollable moved both the page and the scrollable.
- Touch scrolling is disabled only when both are `true`.

## 1.0.8

- The prebuilt WPE WebKit SDK is now WPE WebKit 2.54.6. It fixes several
  crashes and rendering problems. 2.54.6 has no security advisory.
  See the [release notes](https://wpewebkit.org/release/wpewebkit-2.54.6.html).
- WPE WebKit now reports port 80, not 0, in the HTTP authentication challenge
  of an `http` site on the default port. Logins saved under either port are
  still found, replaced and removed.

## 1.0.7

- The prebuilt WPE WebKit SDK is now WPE WebKit 2.54.5. It fixes font optical
  sizing, media loaded over custom URI schemes, WebXR jitter, and several
  crashes and rendering problems. 2.54.5 has no security advisory.
  See the [release notes](https://wpewebkit.org/release/wpewebkit-2.54.5.html).

## 1.0.6

- A fast click on a web view that does not have focus is no longer lost.
  Pointer input is now sent in arrival order while the press waits for focus,
  and the release is sent at its own position.

## 1.0.5

- The prebuilt WPE WebKit SDK is now WPE WebKit 2.54.4. It fixes a GL file
  descriptor leak with some Nvidia drivers, gamepad input to visible web views
  that do not have focus, and several crashes. It also uses less memory.
  See the [release notes](https://wpewebkit.org/release/wpewebkit-2.54.4.html).

## 1.0.4

- Use WPE WebKit’s native all-types mask for `fetchDataRecords` and `removeDataFor`, matching `removeDataModifiedSince`.

## 1.0.3

- The prebuilt WPE WebKit SDK is now WPE WebKit 2.54.3. It has the security
  fixes of [WSA-2026-0007](https://wpewebkit.org/security/WSA-2026-0007.html).
- Fixes a web process crash that could occur when a web view was closed
  ([WebKit bug 327729](https://bugs.webkit.org/show_bug.cgi?id=327729)).

## 1.0.2

- Flutter 3.50 compatability

## 1.0.1

- Requires `telosnex_inappwebview_platform_interface` 1.1.0.
- Fix analyzer lints. No behavior changes.

## 1.0.0

First release of `telosnex_inappwebview_linux`. It is a fork of `flutter_inappwebview_linux` 0.1.0-beta.1 by Lorenzo Pichilli.

- Renamed from `flutter_inappwebview_linux`. The native names changed too: the C++ plugin class and the method channels. An app can contain this package and `flutter_inappwebview` together.
- Uses the WPEPlatform API only. It needs WPE WebKit 2.50 or later, built with WPEPlatform. The WPEBackend-FDO fallback is removed.
- The build downloads a pinned, prebuilt, relocatable WPE WebKit SDK (WPE WebKit 2.54.2) and bundles it with the app. See [WPE_BACKEND.md](https://github.com/Telosnex/telosnex_inappwebview/blob/master/telosnex_inappwebview_linux/WPE_BACKEND.md).
- If runtime packages for the SDK are missing, the build names them.
- Cookies persist across restarts.
- Visible webviews are not black on GPU hardware.
- Fixes for crashes, security, and behavior from a review of `in_app_webview.cc`. See [REVIEW_in_app_webview.md](https://github.com/Telosnex/telosnex_inappwebview/blob/master/telosnex_inappwebview_linux/REVIEW_in_app_webview.md).
- The origin allow lists for scripts are enforced. `onLoadStop` is called only for the current load.
- Headless webviews install initial user scripts before they load content. Dispose waits for startup. Dart controllers are released when startup fails.
- JavaScript handler replies arrive as JSON. Before, objects arrived as `{}`.
- DNS errors are `HOST_LOOKUP`. `WebsiteDataType.ALL` clears every WebKit data type.
- `FormData` bodies are bytes. The `onLoad` and `onError` callbacks of injected scripts are called.
- When WebKit cancels a client certificate request, the page loads again.

## Upstream history

The entries below are from `flutter_inappwebview_linux`. They use its version numbers.

## 0.1.0-beta.1

- Initial release.
