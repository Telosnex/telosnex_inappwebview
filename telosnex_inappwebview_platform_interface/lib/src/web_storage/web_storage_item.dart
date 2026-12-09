import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import '../types/enum_method.dart';

part 'web_storage_item.g.dart';

///Class that represents a single web storage item of the JavaScript `window.sessionStorage` and `window.localStorage` objects.
@ExchangeableObject()
class WebStorageItemSpec {
  ///Item key.
  String? key;

  ///Item value.
  dynamic value;

  WebStorageItemSpec({this.key, this.value});
}
