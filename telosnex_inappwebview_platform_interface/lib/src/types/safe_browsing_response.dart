import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import '../in_app_webview/platform_inappwebview_controller.dart';
import '../in_app_webview/platform_webview.dart';
import 'safe_browsing_response_action.dart';
import 'enum_method.dart';

part 'safe_browsing_response.g.dart';

///Class that represents the response used by the [PlatformWebViewCreationParams.onSafeBrowsingHit] event.
///It is used to indicate an action to take when hitting a malicious URL.
@ExchangeableObject()
class SafeBrowsingResponseSpec {
  ///If reporting is enabled, all reports will be sent according to the privacy policy referenced by [PlatformInAppWebViewController.getSafeBrowsingPrivacyPolicyUrl].
  bool report;

  ///Indicate the [SafeBrowsingResponseAction] to take when hitting a malicious URL.
  SafeBrowsingResponseActionSpec? action;

  SafeBrowsingResponseSpec({
    this.report = true,
    this.action = SafeBrowsingResponseActionSpec.SHOW_INTERSTITIAL,
  });
}
