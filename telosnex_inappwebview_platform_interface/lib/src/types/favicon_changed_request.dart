import 'dart:typed_data';

import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import '../web_uri.dart';
import 'enum_method.dart';

part 'favicon_changed_request.g.dart';

///Class that represents the request used by the [PlatformWebViewCreationParams.onFaviconChanged] event.
@ExchangeableObject()
class FaviconChangedRequestSpec {
  ///The favicon URL for the current page, if available.
  WebUri? url;

  ///The favicon bytes for the current page, if available.
  Uint8List? icon;

  FaviconChangedRequestSpec({this.url, this.icon});
}
