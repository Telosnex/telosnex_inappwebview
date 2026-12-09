import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import '../in_app_webview/platform_webview.dart';
import '../types/in_app_webview_hit_test_result.dart';
import 'context_menu_item.dart';
import 'context_menu_settings.dart';
import '../types/enum_method.dart';

part 'context_menu.g.dart';

///Class that represents the WebView context menu. It used by [PlatformWebViewCreationParams.contextMenu].
@SupportedPlatforms(
  platforms: [
    AndroidPlatform(
      note:
          'To make it work properly on Android, JavaScript should be enabled!',
    ),
    IOSPlatform(),
  ],
)
@ExchangeableObject()
class ContextMenuSpec {
  ///Event fired when the context menu for this WebView is being built.
  ///
  ///[hitTestResult] represents the hit result for hitting an HTML elements.
  final void Function(InAppWebViewHitTestResultSpec hitTestResult)?
  onCreateContextMenu;

  ///Event fired when the context menu for this WebView is being hidden.
  final void Function()? onHideContextMenu;

  ///Event fired when a context menu item has been clicked.
  ///
  ///[contextMenuItemClicked] represents the [ContextMenuItem] clicked.
  final void Function(ContextMenuItemSpec contextMenuItemClicked)?
  onContextMenuActionItemClicked;

  ///Use [settings] instead
  @Deprecated("Use settings instead")
  final ContextMenuOptionsSpec? options;

  ///Context menu settings.
  final ContextMenuSettingsSpec? settings;

  ///List of the custom [ContextMenuItem].
  final List<ContextMenuItemSpec> menuItems;

  @ExchangeableObjectConstructor()
  ContextMenuSpec({
    this.menuItems = const [],
    this.onCreateContextMenu,
    this.onHideContextMenu,
    @Deprecated("Use settings instead") this.options,
    this.settings,
    this.onContextMenuActionItemClicked,
  });

  @ExchangeableObjectMethod(toMapMergeWith: true)
  // ignore: unused_element
  Map<String, dynamic> _toMapMergeWith({EnumMethod? enumMethod}) {
    return {
      "settings":
          (settings as ContextMenuSettings?)?.toMap(enumMethod: enumMethod) ??
          (options as ContextMenuOptions?)?.toMap(enumMethod: enumMethod),
    };
  }
}
