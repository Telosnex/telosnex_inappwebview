import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import '../chrome_safari_browser/platform_chrome_safari_browser.dart';
import 'enum_method.dart';

part 'prewarming_token.g.dart';

///Class that represents the Prewarming Token returned by [PlatformChromeSafariBrowser.prewarmConnections].
@ExchangeableObject()
class PrewarmingTokenSpec {
  ///Prewarming Token id.
  final String id;

  PrewarmingTokenSpec({required this.id});
}
