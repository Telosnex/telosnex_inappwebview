import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import 'enum_method.dart';

part 'launching_external_uri_scheme_response.g.dart';

///Class that represents the response used by the [PlatformWebViewCreationParams.onLaunchingExternalUriScheme] event.
@ExchangeableObject()
class LaunchingExternalUriSchemeResponseSpec {
  ///Set to `true` to cancel the external URI scheme launch.
  bool cancel;

  LaunchingExternalUriSchemeResponseSpec({required this.cancel});
}
