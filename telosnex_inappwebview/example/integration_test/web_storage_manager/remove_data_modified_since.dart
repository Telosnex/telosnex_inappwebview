part of 'main.dart';

// A local page with no outside resources: a live site can stop finishing its
// load, and the test then times out waiting for onLoadStop.
// The port is free: the Node test server uses 8081-8083 and 4433, and the
// InAppLocalhostServer test 8080.
const _port = 8090;
final _pageUrl = WebUri(
  'http://localhost:$_port/test_assets/web_storage_manager.html',
);

const _seedJs = '''
(async () => {
  localStorage.setItem('wsm_key', 'wsm_value');
  await new Promise((resolve, reject) => {
    const request = indexedDB.open('wsm_db', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('s');
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  await caches.open('wsm_cache');
  // Creating the file (not merely opening the root) leaves a persistent entry.
  if (navigator.storage?.getDirectory) {
    const root = await navigator.storage.getDirectory();
    await root.getFileHandle('wsm_file', {create: true});
  }
  return true;
})()
''';

// Android only: a WebView older than 133 needs a page of the site to remove
// service workers. The other engines are not tested with one.
//
// The worker controls the whole origin and answers every navigation outside
// /test_assets/ itself, without the network, like a site that serves its
// pages offline. The removal must still remove it.
const _serviceWorkerPath = '/web_storage_manager_sw.js';
const _serviceWorkerJs = '''
self.addEventListener('install', (event) => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.mode === 'navigate' && !url.pathname.startsWith('/test_assets/')) {
    event.respondWith(new Response('<!doctype html><title>worker page</title>',
        {headers: {'content-type': 'text/html'}}));
  }
});
''';

/// Serves [_serviceWorkerJs]. Assets are served only below /test_assets/,
/// and a worker there cannot control the whole origin.
Future<bool> _serveServiceWorker(HttpRequest request) async {
  if (request.requestedUri.path != _serviceWorkerPath) return false;
  request.response.headers.contentType = ContentType(
    'text',
    'javascript',
    charset: 'utf-8',
  );
  request.response.write(_serviceWorkerJs);
  await request.response.close();
  return true;
}

const _seedServiceWorkerJs =
    '''
(async () => {
  await navigator.serviceWorker.register('$_serviceWorkerPath', {scope: '/'});
  await navigator.serviceWorker.ready;
  return (await navigator.serviceWorker.getRegistrations()).length;
})()
''';

const _readServiceWorkersJs = '''
(async () => (await navigator.serviceWorker.getRegistrations()).length)()
''';

const _readJs = '''
(async () => {
  const names = indexedDB.databases
    ? (await indexedDB.databases()).map((d) => d.name)
    : [];
  let opfs = null;
  if (navigator.storage?.getDirectory) {
    const root = await navigator.storage.getDirectory();
    try { await root.getFileHandle('wsm_file'); opfs = true; }
    catch (e) { if (e.name !== 'NotFoundError') throw e; opfs = false; }
  }
  return {
    opfs,
    cache: await caches.has('wsm_cache'),
    local: localStorage.getItem('wsm_key'),
    indexedDb: names.includes('wsm_db'),
  };
})()
''';

/// Loads [_pageUrl] in a fresh WebView, runs [js] and
/// removes the WebView again, so the clear runs with no WebView open.
Future<dynamic> _runInPage(WidgetTester tester, String js) async {
  final controller = Completer<InAppWebViewController>();
  final loaded = Completer<void>();
  await tester.pumpWidget(
    Directionality(
      textDirection: TextDirection.ltr,
      child: InAppWebView(
        key: GlobalKey(),
        initialUrlRequest: URLRequest(url: _pageUrl),
        onWebViewCreated: controller.complete,
        onLoadStop: (_, _) {
          if (!loaded.isCompleted) loaded.complete();
        },
      ),
    ),
  );
  await loaded.future;
  final result = await (await controller.future).callAsyncJavaScript(
    functionBody: 'return await $js;',
  );
  await tester.pumpWidget(Container());
  await tester.pump(const Duration(milliseconds: 500));
  return result?.value;
}

void removeDataModifiedSince() {
  skippableTestWidgets('ALL since the epoch clears storage with no WebView '
      'open', (WidgetTester tester) async {
    Future<void> clearAll() =>
        WebStorageManager.instance().removeDataModifiedSince(
          dataTypes: Set.of(WebsiteDataType.ALL),
          date: DateTime.fromMillisecondsSinceEpoch(0),
        );
    // A WebView older than 133 takes the plugin's site-by-site removal.
    final android = defaultTargetPlatform == TargetPlatform.android;
    final cookieUrl = _pageUrl;
    expect(await _runInPage(tester, _seedJs), isTrue);
    if (android) {
      expect(await _runInPage(tester, _seedServiceWorkerJs), 1);
    }
    await CookieManager.instance().setCookie(
      url: cookieUrl,
      name: 'wsm_cookie',
      value: 'v',
    );
    final seeded = await _runInPage(tester, _readJs);
    expect(seeded['local'], 'wsm_value');
    expect(seeded['indexedDb'], isTrue);

    expect(seeded['cache'], isTrue);
    // Apple simulators and WebView2 must exercise the OPFS regression.
    // On other engines an unavailable File System API is not a successful clear.
    if (defaultTargetPlatform == TargetPlatform.iOS ||
        defaultTargetPlatform == TargetPlatform.macOS ||
        defaultTargetPlatform == TargetPlatform.windows ||
        seeded['opfs'] != null) {
      expect(seeded['opfs'], isTrue);
    }
    expect(
      (await CookieManager.instance().getCookie(
        url: cookieUrl,
        name: 'wsm_cookie',
      ))?.value,
      'v',
    );
    await clearAll();

    final cleared = await _runInPage(tester, _readJs);
    if (android) {
      expect(await _runInPage(tester, _readServiceWorkersJs), 0);
    }
    expect(cleared['local'], isNull);
    expect(cleared['indexedDb'], isFalse);
    expect(cleared['cache'], isFalse);
    if (seeded['opfs'] == true) expect(cleared['opfs'], isFalse);
    expect(
      await CookieManager.instance().getCookie(
        url: cookieUrl,
        name: 'wsm_cookie',
      ),
      isNull,
    );
  });

  // Windows and Linux (WPE: the date becomes a span back from now).
  skippableTestWidgets(
    'date: keeps data older than it, removes newer',
    (WidgetTester tester) async {
      expect(await _runInPage(tester, _seedJs), isTrue);

      // Data written before the date is kept.
      await WebStorageManager.instance().removeDataModifiedSince(
        dataTypes: {WebsiteDataType.WKWebsiteDataTypeLocalStorage},
        date: DateTime.now().add(const Duration(hours: 1)),
      );
      expect((await _runInPage(tester, _readJs))['local'], 'wsm_value');

      // Data written after the date is removed. A date sent in the wrong unit
      // (ms read as s) lands in the far future and removes nothing.
      await WebStorageManager.instance().removeDataModifiedSince(
        dataTypes: {WebsiteDataType.WKWebsiteDataTypeLocalStorage},
        date: DateTime.now().subtract(const Duration(hours: 1)),
      );
      final after = await _runInPage(tester, _readJs);
      expect(after['local'], isNull);
      // Only local storage was requested.
      expect(after['indexedDb'], isTrue);
    },
    skip:
        defaultTargetPlatform != TargetPlatform.windows &&
        defaultTargetPlatform != TargetPlatform.linux,
  );
}
