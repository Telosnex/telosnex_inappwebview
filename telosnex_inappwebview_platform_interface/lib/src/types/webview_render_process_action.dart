import 'package:flutter/foundation.dart';
import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';
import '../in_app_webview/platform_webview.dart';
part 'webview_render_process_action.g.dart';

///Class that represents the action to take used by the [PlatformWebViewCreationParams.onRenderProcessUnresponsive] and [PlatformWebViewCreationParams.onRenderProcessResponsive] event
///to terminate the Android [WebViewRenderProcess](https://developer.android.com/reference/android/webkit/WebViewRenderProcess).
@ExchangeableEnum()
class WebViewRenderProcessActionSpec {
  // ignore: unused_field
  final int _value;
  const WebViewRenderProcessActionSpec._internal(this._value);

  ///Cause this renderer to terminate.
  @EnumSupportedPlatforms(platforms: [EnumAndroidPlatform()])
  static const TERMINATE = WebViewRenderProcessActionSpec._internal(0);
}
