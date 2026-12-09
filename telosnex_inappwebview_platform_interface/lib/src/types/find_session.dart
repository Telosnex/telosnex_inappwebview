import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import 'search_result_display_style.dart';
import 'enum_method.dart';

part 'find_session.g.dart';

@ExchangeableObject()
class FindSessionSpec {
  ///Returns the total number of results.
  int resultCount;

  ///Returns the index of the currently highlighted result.
  ///If no result is currently highlighted.
  int highlightedResultIndex;

  /// Defines how results are reported through the find panel's UI.
  SearchResultDisplayStyleSpec searchResultDisplayStyle;

  FindSessionSpec({
    required this.resultCount,
    required this.highlightedResultIndex,
    required this.searchResultDisplayStyle,
  });
}
