// Saved HTTP logins for a site on http port 80. WPE WebKit before 2.54.6
// reported port 0 for it and later versions report 80, so a login stored
// under either port must be found. Needs an unlocked keyring, and permission
// to listen on port 80 (CI runs as root).

import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:telosnex_inappwebview_linux/telosnex_inappwebview_linux.dart';
import 'package:telosnex_inappwebview_platform_interface/telosnex_inappwebview_platform_interface.dart';

import 'review_common.dart';

URLProtectionSpace _space(String host, int port) => URLProtectionSpace(
  host: host,
  protocol: 'http',
  realm: 'saved',
  port: port,
);

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  setUp(LinuxInAppWebViewPlatform.registerWith);

  PlatformHttpAuthCredentialDatabase database() =>
      PlatformHttpAuthCredentialDatabase(
        const PlatformHttpAuthCredentialDatabaseCreationParams(),
      );

  for (final storedPort in [0, 80]) {
    testWidgets('a login stored under port $storedPort logs in on port 80', (
      tester,
    ) async {
      await tester.pumpWidget(const MaterialApp(home: SizedBox()));
      // One host per case: WebKit reuses a login within a session.
      final host = '127.0.0.${storedPort + 2}';
      final HttpServer server;
      try {
        server = await HttpServer.bind(host, 80);
      } on SocketException catch (e) {
        markTestSkipped('cannot listen on port 80: $e');
        return;
      }
      final expected = 'Basic ${base64.encode(utf8.encode('u:p'))}';
      server.listen((r) async {
        if (r.headers.value('authorization') == expected) {
          r.response
            ..headers.contentType = ContentType.html
            ..write('<title>in</title>');
        } else {
          r.response
            ..statusCode = 401
            ..headers.set('WWW-Authenticate', 'Basic realm="saved"');
        }
        await r.response.close();
      });
      final db = database();
      final space = _space(host, storedPort);
      await db.setHttpAuthCredential(
        protectionSpace: space,
        credential: URLCredential(username: 'u', password: 'p'),
      );
      final ports = <int?>[];
      final t = await TestView.start(
        tester,
        onReceivedHttpAuthRequest: (_, challenge) async {
          ports.add(challenge.protectionSpace.port);
          return HttpAuthResponse(
            action: HttpAuthResponseAction.USE_SAVED_HTTP_AUTH_CREDENTIALS,
          );
        },
      );
      try {
        final n = t.loadStops.length;
        await t.controller.loadUrl(
          urlRequest: URLRequest(url: WebUri('http://$host/')),
        );
        await waitFor(
          tester,
          () => t.loadStops.length > n || t.errors.isNotEmpty,
          reason: 'auth load',
        );
        await settle(tester, const Duration(milliseconds: 500));
        expect(ports, hasLength(1), reason: 'ports reported: $ports');
        expect(
          await t.js('document.title'),
          'in',
          reason: 'ports reported: $ports',
        );
      } finally {
        await t.dispose();
        await server.close(force: true);
        await db.removeHttpAuthCredentials(protectionSpace: space);
      }
    });
  }

  testWidgets('ports 0 and 80 hold one http login', (tester) async {
    final db = database();
    const host = 'saved-login.test';
    Future<List<String?>> passwords(int port) async => [
      for (final c in await db.getHttpAuthCredentials(
        protectionSpace: _space(host, port),
      ))
        c.password,
    ];
    Future<void> save(int port, String password) => db.setHttpAuthCredential(
      protectionSpace: _space(host, port),
      credential: URLCredential(username: 'u', password: password),
    );

    await save(0, 'old');
    expect(await passwords(80), ['old']);

    // A new password replaces the old one.
    await save(80, 'new');
    expect(await passwords(0), ['new']);
    expect(await passwords(80), ['new']);
    expect(await passwords(8080), isEmpty);

    // Removing it leaves nothing behind.
    await save(0, 'old');
    await db.removeHttpAuthCredential(
      protectionSpace: _space(host, 80),
      credential: URLCredential(username: 'u', password: 'old'),
    );
    expect(await passwords(0), isEmpty);
    await save(0, 'old');
    await db.removeHttpAuthCredentials(protectionSpace: _space(host, 80));
    expect(await passwords(0), isEmpty);
  });
}
