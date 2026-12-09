import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import '../in_app_webview/platform_inappwebview_controller.dart';
import '../web_uri.dart';
import 'enum_method.dart';

part 'request_focus_node_href_result.g.dart';

///Class that represents the result used by the [PlatformInAppWebViewController.requestFocusNodeHref] method.
@ExchangeableObject()
class RequestFocusNodeHrefResultSpec {
  ///The anchor's href attribute.
  WebUri? url;

  ///The anchor's text.
  String? title;

  ///The image's src attribute.
  String? src;

  RequestFocusNodeHrefResultSpec({this.url, this.title, this.src});
}
