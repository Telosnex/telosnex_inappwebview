import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:telosnex_inappwebview_android/telosnex_inappwebview_android.dart';
import 'package:telosnex_inappwebview_platform_interface/telosnex_inappwebview_platform_interface.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('preserves request scope and propagates a provider failure', () async {
    final manager = AndroidWebStorageManager.instance();
    const channel = MethodChannel(
      'com.telosnex/telosnex_inappwebview_webstoragemanager',
    );
    final messenger =
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    final calls = <MethodCall>[];
    messenger.setMockMethodCallHandler(channel, (call) async {
      calls.add(call);
      throw PlatformException(code: 'DELETE_BROWSING_DATA_UNSUPPORTED');
    });
    addTearDown(() => messenger.setMockMethodCallHandler(channel, null));

    for (final (types, micros, all, allTime) in [
      ({...WebsiteDataType.ALL}, 0, true, true),
      ({WebsiteDataType.WKWebsiteDataTypeCookies}, 0, false, true),
      ({...WebsiteDataType.ALL}, 1, true, false),
    ]) {
      await expectLater(
        manager.removeDataModifiedSince(
          dataTypes: types,
          date: DateTime.fromMicrosecondsSinceEpoch(micros),
        ),
        throwsA(isA<PlatformException>()),
      );
      expect(calls.last.method, 'removeDataModifiedSince');
      expect(calls.last.arguments, {'all': all, 'allTime': allTime});
    }
  });
}
