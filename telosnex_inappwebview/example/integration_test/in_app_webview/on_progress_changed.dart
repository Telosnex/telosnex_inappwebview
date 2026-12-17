part of 'main.dart';

void onProgressChanged() {
  final shouldSkip = !InAppWebView.isPropertySupported(
    PlatformWebViewCreationParamsProperty.onProgressChanged,
  );

  skippableTestWidgets('onProgressChanged', (WidgetTester tester) async {
    final Completer<void> onProgressChangedCompleter = Completer<void>();
    await tester.pumpWidget(
      Directionality(
        textDirection: TextDirection.ltr,
        child: InAppWebView(
          key: GlobalKey(),
          // The local test server: github.com sometimes sent nothing for
          // the whole minute, and the test timed out.
          initialUrlRequest: URLRequest(
            url: WebUri('http://${environment["NODE_SERVER_IP"]}:8082/'),
          ),
          initialSettings: InAppWebViewSettings(clearCache: true),
          onProgressChanged: (controller, progress) {
            if (progress == 100 && !onProgressChangedCompleter.isCompleted) {
              onProgressChangedCompleter.complete();
            }
          },
        ),
      ),
    );
    await expectLater(onProgressChangedCompleter.future, completes);
  }, skip: shouldSkip);
}
