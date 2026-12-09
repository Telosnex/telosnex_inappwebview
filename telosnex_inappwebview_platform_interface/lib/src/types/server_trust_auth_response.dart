import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import '../in_app_webview/platform_webview.dart';
import 'server_trust_auth_response_action.dart';
import 'enum_method.dart';

part 'server_trust_auth_response.g.dart';

///Class that represents the response used by the [PlatformWebViewCreationParams.onReceivedServerTrustAuthRequest] event.
@ExchangeableObject()
class ServerTrustAuthResponseSpec {
  ///Indicate the [ServerTrustAuthResponseAction] to take in response of the server trust authentication challenge.
  ServerTrustAuthResponseActionSpec? action;

  ServerTrustAuthResponseSpec({
    this.action = ServerTrustAuthResponseActionSpec.CANCEL,
  });
}
