import 'dart:async';

import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:telosnex_inappwebview_linux/src/in_app_webview/custom_platform_view.dart';

const _textureId = 3;
const _manager = MethodChannel('com.telosnex/telosnex_inappwebview_manager');
const _view = MethodChannel('com.telosnex/custom_platform_view_$_textureId');
const _events = EventChannel(
  'com.telosnex/custom_platform_view_${_textureId}_events',
);

void main() {
  final binding = TestWidgetsFlutterBinding.ensureInitialized();
  final messenger = binding.defaultBinaryMessenger;

  /// What reached the native view, in order.
  late List<String> calls;

  /// The reply to each `setFocused(true)`; null replies at once.
  Completer<void>? focusReply;

  setUp(() {
    calls = [];
    focusReply = null;
    messenger.setMockMethodCallHandler(_manager, (call) async {
      if (call.method == 'createInAppWebView') return _textureId;
      return null;
    });
    messenger.setMockMethodCallHandler(_view, (call) async {
      final args = call.arguments;
      switch (call.method) {
        case 'setCursorPos':
          final [x, y] = args as List<Object?>;
          calls.add(
            'cursor ${(x! as double).round()},${(y! as double).round()}',
          );
        case 'setPointerButton':
          final map = args as Map<Object?, Object?>;
          const kinds = ['activate', 'down', 'enter', 'leave', 'up'];
          final kind = kinds[map['kind']! as int];
          if (kind == 'down' || kind == 'up') {
            calls.add('$kind button ${map['button']}');
          }
        case 'setFocused':
          calls.add('focused ${call.arguments}');
          if (call.arguments == true) await focusReply?.future;
      }
      return null;
    });
    messenger.setMockStreamHandler(
      _events,
      MockStreamHandler.inline(onListen: (_, _) {}),
    );
  });

  tearDown(() {
    messenger.setMockMethodCallHandler(_manager, null);
    messenger.setMockMethodCallHandler(_view, null);
    messenger.setMockStreamHandler(_events, null);
  });

  Future<void> show(WidgetTester tester) async {
    await tester.pumpWidget(
      const Directionality(
        textDirection: TextDirection.ltr,
        child: Center(
          child: SizedBox(width: 400, height: 300, child: CustomPlatformView()),
        ),
      ),
    );
    // Creation is a platform-channel round trip.
    await tester.pump();
    await tester.pump();
    expect(find.byType(Texture), findsOneWidget);
  }

  /// The view's top-left corner, in the window.
  Offset origin(WidgetTester tester) =>
      tester.getTopLeft(find.byType(CustomPlatformView));

  testWidgets(
    'a press and release during the focus round trip reach WebKit in order',
    (tester) async {
      await show(tester);
      // Not focused: the press waits for the native focus change.
      FocusManager.instance.primaryFocus?.unfocus();
      await tester.pump();
      calls.clear();
      final reply = focusReply = Completer<void>();

      final at = origin(tester) + const Offset(40, 50);
      final mouse = await tester.createGesture(kind: PointerDeviceKind.mouse);
      await mouse.down(at);
      await mouse.up();
      await tester.pump();
      // Nothing about the click has gone before the focus change is done.
      expect(calls, ['focused true']);

      reply.complete();
      await tester.pump();
      expect(calls.where((c) => !c.startsWith('focused')), [
        'cursor 40,50',
        'down button 1',
        'cursor 40,50',
        'up button 1',
      ]);
    },
  );

  testWidgets('releases at the release position, not the last cursor', (
    tester,
  ) async {
    await show(tester);
    final at = origin(tester);
    const mouse = PointerDeviceKind.mouse;
    await tester.sendEventToBinding(
      PointerAddedEvent(kind: mouse, device: 9, position: at),
    );
    await tester.sendEventToBinding(
      PointerDownEvent(
        pointer: 7,
        kind: mouse,
        device: 9,
        buttons: kPrimaryMouseButton,
        position: at + const Offset(10, 20),
      ),
    );
    await tester.pump();
    // A release that comes without a move first, as some devices send.
    await tester.sendEventToBinding(
      PointerUpEvent(
        pointer: 7,
        kind: mouse,
        device: 9,
        position: at + const Offset(30, 60),
      ),
    );
    await tester.pump();

    final release = calls.indexOf('up button 1');
    expect(release, greaterThan(0));
    expect(calls[release - 1], 'cursor 30,60');
  });

  testWidgets('input after a focused press is sent at once', (tester) async {
    await show(tester);
    final at = origin(tester) + const Offset(5, 5);
    final mouse = await tester.createGesture(kind: PointerDeviceKind.mouse);
    // The first click focuses the view.
    await mouse.down(at);
    await mouse.up();
    await tester.pump();
    calls.clear();
    // Now a focus change would never reply: nothing may wait for one.
    focusReply = Completer<void>();

    await mouse.down(at);
    await mouse.moveTo(at + const Offset(1, 0));
    await mouse.up();
    expect(calls, [
      'cursor 5,5',
      'down button 1',
      'cursor 6,5',
      'cursor 6,5',
      'up button 1',
    ]);
  });
}
