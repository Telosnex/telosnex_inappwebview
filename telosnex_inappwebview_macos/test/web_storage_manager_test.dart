import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:telosnex_inappwebview_macos/telosnex_inappwebview_macos.dart';
import 'package:telosnex_inappwebview_platform_interface/telosnex_inappwebview_platform_interface.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('only the complete data set requests all native WebKit types', () async {
    final manager = MacOSWebStorageManager.instance();
    const channel = MethodChannel(
      'com.telosnex/telosnex_inappwebview_webstoragemanager',
    );
    final messenger =
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    final calls = <MethodCall>[];
    messenger.setMockMethodCallHandler(channel, (call) async {
      calls.add(call);
      return call.method == 'fetchDataRecords' ? [] : true;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(channel, null));

    for (final (types, all) in [
      ({...WebsiteDataType.ALL}, true),
      ({WebsiteDataType.WKWebsiteDataTypeCookies}, false),
      (<WebsiteDataType>{}, false),
    ]) {
      calls.clear();
      await manager.fetchDataRecords(dataTypes: types);
      await manager.removeDataFor(dataTypes: types, dataRecords: []);
      await manager.removeDataModifiedSince(
        dataTypes: types,
        date: DateTime.fromMillisecondsSinceEpoch(1234),
      );
      expect(calls.map((call) => call.method), [
        'fetchDataRecords',
        'removeDataFor',
        'removeDataModifiedSince',
      ]);
      for (final call in calls) {
        expect(call.arguments['all'], all);
        expect(
          call.arguments['dataTypes'],
          unorderedEquals(types.map((t) => t.toNativeValue())),
        );
      }
      expect(calls.last.arguments['timestamp'], 1234);
    }
  });
}
