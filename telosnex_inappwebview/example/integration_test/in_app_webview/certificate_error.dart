part of 'main.dart';

/// A page load's events, in order: `start`, `stop` and `error`, each with
/// its URL.
class _LoadEvents {
  final List<String> log = [];
  final List<(WebResourceRequest, WebResourceError)> errors = [];
  final StreamController<void> _changes = StreamController<void>.broadcast();

  void add(String event, WebUri? url) {
    log.add('$event $url');
    // The logs go to the test output, where CI keeps them.
    // ignore: avoid_print
    print('[certificate error] ${log.last}');
    _changes.add(null);
  }

  /// Waits for [event]. A load that never ends fails here with the events
  /// that did come, before the test's own timeout.
  Future<void> waitFor(String event) async {
    final deadline = DateTime.now().add(const Duration(seconds: 20));
    while (!log.contains(event)) {
      final left = deadline.difference(DateTime.now());
      if (left.isNegative) {
        fail('No "$event" after 20 s. Events: $log');
      }
      await _changes.stream.first.timeout(left, onTimeout: () {});
    }
  }
}

// Windows: WebView2 blocks a page with a bad certificate, and the load must
// still end with onReceivedError (TEL-8819).
void certificateError() {
  final shouldSkip = kIsWeb || defaultTargetPlatform != TargetPlatform.windows;

  skippableGroup('certificate error', () {
    late HttpServer secure;
    late HttpServer plain;
    late WebUri badUrl;
    late WebUri goodUrl;
    late WebUri redirectUrl;
    late WebUri imageUrl;

    setUpAll(() async {
      // Signed by a CA that no system trusts, and for another name.
      final pfx = await rootBundle.load('test_assets/certificate.pfx');
      final bytes = pfx.buffer.asUint8List(
        pfx.offsetInBytes,
        pfx.lengthInBytes,
      );
      secure = await HttpServer.bindSecure(
        InternetAddress.loopbackIPv4,
        0,
        SecurityContext()
          ..useCertificateChainBytes(bytes, password: 'password')
          ..usePrivateKeyBytes(bytes, password: 'password'),
      );
      // A handshake that the client ends is an error on this stream.
      secure.listen((request) {
        request.response
          ..headers.contentType = ContentType.html
          ..write('<h1>secure</h1>')
          ..close();
      }, onError: (Object _) {});
      badUrl = WebUri('https://127.0.0.1:${secure.port}/');

      plain = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
      goodUrl = WebUri('http://127.0.0.1:${plain.port}/good');
      redirectUrl = WebUri('http://127.0.0.1:${plain.port}/redirect');
      imageUrl = WebUri('http://127.0.0.1:${plain.port}/image');
      plain.listen((request) {
        final response = request.response;
        response.headers.contentType = ContentType.html;
        switch (request.uri.path) {
          case '/good':
            response.write('<h1>good</h1>');
          case '/redirect':
            response
              ..statusCode = HttpStatus.found
              ..headers.set(HttpHeaders.locationHeader, badUrl.toString());
          case '/image':
            response.write('<h1>good</h1><img src="${badUrl}image.png">');
          default:
            response.statusCode = HttpStatus.notFound;
        }
        response.close();
      });
    });

    tearDownAll(() async {
      await secure.close(force: true);
      await plain.close(force: true);
    });

    Future<(InAppWebViewController, _LoadEvents)> open(
      WidgetTester tester,
      WebUri url, {
      ServerTrustAuthResponseAction? action,
    }) async {
      final events = _LoadEvents();
      final created = Completer<InAppWebViewController>();
      await tester.pumpWidget(
        Directionality(
          textDirection: TextDirection.ltr,
          child: InAppWebView(
            key: GlobalKey(),
            initialUrlRequest: URLRequest(url: url),
            onWebViewCreated: created.complete,
            onLoadStart: (_, url) => events.add('start', url),
            onLoadStop: (_, url) => events.add('stop', url),
            onReceivedError: (_, request, error) {
              events.errors.add((request, error));
              events.add('error', request.url);
            },
            onReceivedServerTrustAuthRequest: action == null
                ? null
                : (_, challenge) async =>
                      ServerTrustAuthResponse(action: action),
          ),
        ),
      );
      return (await created.future, events);
    }

    /// The load of [badUrl] ended with one main-frame error. WebView2 gives
    /// the certificate as the reason when it blocks the page itself, and a
    /// stopped connection when the app answered CANCEL.
    void expectLoadError(_LoadEvents events, {bool byApp = false}) {
      expect(events.errors, hasLength(1), reason: '${events.log}');
      final (request, error) = events.errors.single;
      expect(request.url, badUrl);
      expect(request.isForMainFrame, isTrue);
      expect(
        error.description,
        byApp
            ? 'Indicates that the connection was stopped.'
            : 'Indicates that the SSL certificate is not valid.',
      );
      expect(events.log, isNot(contains('stop $badUrl')));
    }

    skippableTestWidgets('first page', (tester) async {
      final (_, events) = await open(tester, badUrl);
      await events.waitFor('error $badUrl');
      expectLoadError(events);
    });

    skippableTestWidgets('first page, rejected by the app', (tester) async {
      final (_, events) = await open(
        tester,
        badUrl,
        action: ServerTrustAuthResponseAction.CANCEL,
      );
      await events.waitFor('error $badUrl');
      expectLoadError(events, byApp: true);
    });

    skippableTestWidgets('after a good page', (tester) async {
      final (controller, events) = await open(tester, goodUrl);
      await events.waitFor('stop $goodUrl');
      await controller.loadUrl(urlRequest: URLRequest(url: badUrl));
      await events.waitFor('error $badUrl');
      expectLoadError(events);
    });

    // As above, but the rejected navigation leaves the good page in place.
    skippableTestWidgets('after a good page, rejected by the app', (
      tester,
    ) async {
      final (controller, events) = await open(
        tester,
        goodUrl,
        action: ServerTrustAuthResponseAction.CANCEL,
      );
      await events.waitFor('stop $goodUrl');
      await controller.loadUrl(urlRequest: URLRequest(url: badUrl));
      await events.waitFor('error $badUrl');
      expectLoadError(events, byApp: true);
    });

    skippableTestWidgets('after a redirect', (tester) async {
      final (_, events) = await open(tester, redirectUrl);
      await events.waitFor('error $badUrl');
      expectLoadError(events);
    });

    skippableTestWidgets('after a redirect, rejected by the app', (
      tester,
    ) async {
      final (_, events) = await open(
        tester,
        redirectUrl,
        action: ServerTrustAuthResponseAction.CANCEL,
      );
      await events.waitFor('error $badUrl');
      expectLoadError(events, byApp: true);
    });

    skippableTestWidgets('an image does not fail its page', (tester) async {
      final (_, events) = await open(tester, imageUrl);
      await events.waitFor('stop $imageUrl');
      await Future<void>.delayed(const Duration(seconds: 1));
      expect(events.errors, isEmpty, reason: '${events.log}');
    });

    // By another host name: WebView2 remembers the answer for the host, and
    // the other tests need 127.0.0.1 to stay rejected.
    skippableTestWidgets('allowed by the app', (tester) async {
      final url = badUrl.replace(host: 'localhost');
      final (_, events) = await open(
        tester,
        WebUri.uri(url),
        action: ServerTrustAuthResponseAction.PROCEED,
      );
      await events.waitFor('stop $url');
      expect(events.errors, isEmpty, reason: '${events.log}');
    });
  }, skip: shouldSkip);
}
