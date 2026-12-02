import 'package:flutter_test/flutter_test.dart';
import 'package:telosnex_inappwebview_platform_interface/telosnex_inappwebview_platform_interface.dart';

void main() {
  test('recognizes the complete selection, not a mutable ALL singleton', () {
    final saved = Set.of(WebsiteDataType.ALL);
    addTearDown(() => WebsiteDataType.ALL.addAll(saved));
    expect(WebsiteDataType.requestsAll(saved), isTrue);
    WebsiteDataType.ALL.clear();
    expect(WebsiteDataType.requestsAll({}), isFalse);
    expect(
      WebsiteDataType.requestsAll({WebsiteDataType.WKWebsiteDataTypeCookies}),
      isFalse,
    );
    expect(WebsiteDataType.requestsAll(saved), isTrue);
  });
}
