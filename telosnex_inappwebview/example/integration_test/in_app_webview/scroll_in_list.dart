part of 'main.dart';

/// Sends real AppKit events (macos/Runner/MainFlutterWindow.swift). Events
/// from the tester start in Dart, so on macOS they never reach the web view.
const _nativeInput = MethodChannel(
  'telosnex_inappwebview_example/native_input',
);

const _scrollInListPage = 'test_assets/scroll_in_list.html';

enum _ScrollInput { user, trackpad, touch }

bool get _isDesktopTexture =>
    !kIsWeb &&
    (defaultTargetPlatform == TargetPlatform.windows ||
        defaultTargetPlatform == TargetPlatform.linux);

bool get _isMacOS => !kIsWeb && defaultTargetPlatform == TargetPlatform.macOS;

/// Scrolls down by [dy] with the pointer at [at], as this platform's user does.
Future<void> _userScroll(
  WidgetTester tester,
  InAppWebViewController controller,
  Offset at,
  double dy, {
  _ScrollInput input = _ScrollInput.user,
}) async {
  if (input == _ScrollInput.touch) {
    await tester.timedDragFrom(
      at,
      Offset(0, -dy),
      const Duration(milliseconds: 300),
    );
    return;
  }
  if (kIsWeb) {
    // The browser sends a wheel over an iframe to the iframe's document.
    await controller.evaluateJavascript(
      source:
          'document.querySelector("button").dispatchEvent(new WheelEvent('
          '"wheel", {deltaY: $dy, clientX: 50, clientY: 50, '
          'bubbles: true, cancelable: true, composed: true}));',
    );
    return;
  }
  switch (defaultTargetPlatform) {
    case TargetPlatform.macOS:
      await _nativeInput.invokeMethod<void>('scroll', {
        'x': at.dx,
        'y': at.dy,
        'dy': dy,
        'trackpad': input == _ScrollInput.trackpad,
      });
    case TargetPlatform.windows || TargetPlatform.linux:
      await tester.sendEventToBinding(
        PointerScrollEvent(position: at, scrollDelta: Offset(0, dy)),
      );
    default:
      await tester.timedDragFrom(
        at,
        Offset(0, -dy),
        const Duration(milliseconds: 300),
      );
  }
}

/// Polls [read] until [done], for at most 5 seconds; returns the last value.
Future<T> _settle<T>(
  WidgetTester tester,
  FutureOr<T> Function() read,
  bool Function(T) done,
) async {
  var value = await read();
  for (var i = 0; i < 50 && !done(value); i++) {
    await tester.pump(const Duration(milliseconds: 100));
    value = await read();
  }
  return value;
}

void scrollInList() {
  final shouldSkip = !InAppWebView.isClassSupported();

  Future<(InAppWebViewController, ScrollController)> mount(
    WidgetTester tester, {
    required bool disableScroll,
  }) async {
    final binding = tester.binding;
    if (binding is LiveTestWidgetsFlutterBinding) {
      // Without this, the binding drops events that the engine sends.
      binding.shouldPropagateDevicePointerEvents = true;
    }
    final created = Completer<InAppWebViewController>();
    final loaded = Completer<void>();
    final scroll = ScrollController();
    addTearDown(scroll.dispose);
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ListView(
            controller: scroll,
            children: [
              const SizedBox(height: 50),
              SizedBox(
                height: 400,
                child: InAppWebView(
                  key: GlobalKey(),
                  // On the web, the plugin reaches only a same-origin page.
                  initialUrlRequest: kIsWeb
                      ? URLRequest(url: WebUri('/assets/$_scrollInListPage'))
                      : null,
                  initialFile: kIsWeb ? null : _scrollInListPage,
                  initialSettings: InAppWebViewSettings(
                    disableVerticalScroll: disableScroll,
                    disableHorizontalScroll: disableScroll,
                  ),
                  onWebViewCreated: created.complete,
                  onLoadStop: (_, _) {
                    if (!loaded.isCompleted) loaded.complete();
                  },
                ),
              ),
              const SizedBox(height: 3000),
            ],
          ),
        ),
      ),
    );
    final controller = await created.future;
    await tester.pump();
    await loaded.future;
    // The native view is placed and painted after the load.
    await tester.pump(const Duration(seconds: 1));
    return (controller, scroll);
  }

  Future<num> pageScroll(InAppWebViewController controller) async =>
      await controller.evaluateJavascript(source: 'window.scrollY') as num;

  Future<num> clicks(InAppWebViewController controller) async =>
      await controller.evaluateJavascript(source: 'window.clicks') as num;

  /// The binding checks its flag before tear-downs run.
  WidgetTesterCallback resetting(WidgetTesterCallback body) => (tester) async {
    try {
      await body(tester);
      // Remove the web view, and its focus, while the test still runs.
      await tester.pumpWidget(const SizedBox());
      await tester.pump(const Duration(milliseconds: 100));
    } finally {
      final binding = tester.binding;
      if (binding is LiveTestWidgetsFlutterBinding) {
        binding.shouldPropagateDevicePointerEvents = false;
      }
    }
  };

  skippableGroup('web view in a list', () {
    for (final input in [
      _ScrollInput.user,
      if (_isMacOS) _ScrollInput.trackpad,
      if (_isDesktopTexture) _ScrollInput.touch,
    ]) {
      skippableTestWidgets(
        'with scroll disabled, a ${input.name} scroll '
        'over it moves only the list',
        resetting((tester) async {
          final (controller, scroll) = await mount(tester, disableScroll: true);
          final at = tester.getCenter(find.byType(InAppWebView));

          await _userScroll(tester, controller, at, 120, input: input);

          expect(
            await _settle(tester, () => scroll.offset, (v) => v > 0),
            greaterThan(0),
            reason: 'the list did not scroll',
          );
          await tester.pump(const Duration(milliseconds: 500));
          expect(await pageScroll(controller), 0, reason: 'the page scrolled');
          expect(await clicks(controller), 0, reason: 'the scroll clicked');
        }),
      );
    }

    skippableTestWidgets(
      'with scroll disabled, it still takes taps, also after scrolls',
      resetting((tester) async {
        final (controller, _) = await mount(tester, disableScroll: true);

        Future<void> tapAndExpect(int count) async {
          final at = tester.getCenter(find.byType(InAppWebView));
          if (_isMacOS) {
            await _nativeInput.invokeMethod<void>('click', {
              'x': at.dx,
              'y': at.dy,
            });
          } else {
            await tester.tapAt(at);
          }
          expect(
            await _settle(tester, () => clicks(controller), (v) => v >= count),
            count,
          );
        }

        await tapAndExpect(1);
        for (var i = 0; i < 3; i++) {
          final at = tester.getCenter(find.byType(InAppWebView));
          await _userScroll(
            tester,
            controller,
            at,
            40,
            // Wheel and touch in turn where both exist.
            input: _isDesktopTexture && i.isEven
                ? _ScrollInput.touch
                : _ScrollInput.user,
          );
          await tester.pump(const Duration(seconds: 1));
          await tapAndExpect(i + 2);
        }
      }),
      // Tester taps are Dart events: they do not reach an iframe or a UIKit
      // view. iOS: ios/RunnerUITests.
      skip: kIsWeb || defaultTargetPlatform == TargetPlatform.iOS,
    );

    skippableTestWidgets(
      'with scroll enabled, a scroll over it moves only the page',
      resetting((tester) async {
        final (controller, scroll) = await mount(tester, disableScroll: false);
        final at = tester.getCenter(find.byType(InAppWebView));

        await _userScroll(tester, controller, at, 120);

        expect(
          await _settle(tester, () => pageScroll(controller), (v) => v > 0),
          greaterThan(0),
        );
        expect(scroll.offset, 0);
      }),
      // Elsewhere the list also sees the scroll.
      skip: !_isMacOS,
    );
  }, skip: shouldSkip);
}
