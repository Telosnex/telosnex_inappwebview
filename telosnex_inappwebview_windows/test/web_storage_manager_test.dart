import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:telosnex_inappwebview_platform_interface/telosnex_inappwebview_platform_interface.dart';
import 'package:telosnex_inappwebview_windows/telosnex_inappwebview_windows.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('only a complete set requests whole-profile deletion', () async {
    const channel = MethodChannel(
      'com.telosnex/telosnex_inappwebview_webstoragemanager',
    );
    final messenger =
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    final calls = <MethodCall>[];
    messenger.setMockMethodCallHandler(channel, (call) async {
      calls.add(call);
      return null;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(channel, null));

    final manager = WindowsWebStorageManager.instance();
    final cutoff = DateTime.fromMillisecondsSinceEpoch(42);
    final partial = {...WebsiteDataType.ALL}
      ..remove(WebsiteDataType.WKWebsiteDataTypeDiskCache);
    for (final types in [
      partial,
      {...WebsiteDataType.ALL},
    ]) {
      await manager.removeDataModifiedSince(dataTypes: types, date: cutoff);
    }

    expect(calls, hasLength(2));
    expect(calls.first.arguments['all'], isFalse);
    expect(calls.last.arguments['all'], isTrue);
    expect(calls.last.arguments['timestamp'], 42);
  });
}
