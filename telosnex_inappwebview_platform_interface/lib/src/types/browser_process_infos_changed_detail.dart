import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import '../webview_environment/platform_webview_environment.dart';
import 'browser_process_info.dart';
import 'enum_method.dart';

part 'browser_process_infos_changed_detail.g.dart';

///An object that contains information for the [PlatformWebViewEnvironment.onProcessInfosChanged] event.
@ExchangeableObject()
class BrowserProcessInfosChangedDetailSpec {
  ///The kind of the process.
  @SupportedPlatforms(platforms: [WindowsPlatform()])
  List<BrowserProcessInfoSpec> infos;

  BrowserProcessInfosChangedDetailSpec({this.infos = const []});
}
