import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import 'web_history_item.dart';
import 'enum_method.dart';

part 'web_history.g.dart';

///This class contains a snapshot of the current back/forward list for a `WebView`.
@ExchangeableObject()
class WebHistorySpec {
  ///List of all [WebHistoryItem]s.
  List<WebHistoryItemSpec>? list;

  ///Index of the current [WebHistoryItem].
  int? currentIndex;

  WebHistorySpec({this.list, this.currentIndex});
}
