import 'package:flutter/foundation.dart';
import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

part 'custom_tabs_relation_type.g.dart';

///Custom Tabs relation for which the result is available.
@ExchangeableEnum()
class CustomTabsRelationTypeSpec {
  // ignore: unused_field
  final int _value;

  // ignore: unused_field
  final int? _nativeValue = null;

  const CustomTabsRelationTypeSpec._internal(this._value);

  ///For App -> Web transitions, requests the app to use the declared origin to be used as origin for the client app in the web APIs context.
  @EnumSupportedPlatforms(platforms: [EnumAndroidPlatform(value: 1)])
  static const USE_AS_ORIGIN = CustomTabsRelationTypeSpec._internal(1);

  ///Requests the ability to handle all URLs from a given origin.
  @EnumSupportedPlatforms(platforms: [EnumAndroidPlatform(value: 2)])
  static const HANDLE_ALL_URLS = CustomTabsRelationTypeSpec._internal(2);
}
