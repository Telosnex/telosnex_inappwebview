import 'package:test/test.dart';

import '../tool/release_plan.dart';

void main() {
  const main = 'telosnex_inappwebview';
  const interface = '${main}_platform_interface';
  const android = '${main}_android';
  const ios = '${main}_ios';
  const version = '1.20.3-beta.1+4';
  String spec(String name, [List<String> deps = const []]) =>
      'name: $name\nversion: $version\n'
      '${deps.isEmpty ? '' : 'dependencies:\n'}'
      '${deps.map((d) => '  $d: ^1.0.0\n').join()}';
  List<List<ReleasePackage>> levels(Map<String, String> specs) => packageLevels(
    'workspace: [${specs.keys.join(', ')}]',
    (path) => specs[path.substring(0, path.length - '/pubspec.yaml'.length)]!,
  );

  test('plans one interface, parallel platforms, then main', () {
    final plan = levels({
      main: spec(main, [ios, android, interface]),
      ios: spec(ios, [interface]),
      android: spec(android, [interface]),
      '$main/example': 'name: example\npublish_to: none',
      interface: '${spec(interface, ['meta'])}dev_dependencies:\n  $main: any',
    });
    expect(plan.map((level) => level.map((p) => p.name)), [
      [interface],
      [android, ios],
      [main],
    ]);
    expect(plan.last.single.tag, 'pub-$main-v$version');
    expect(plan.last.single.path, main);
  });

  test('rejects cycles and malformed versions before publishing', () {
    expect(
      () => levels({
        main: spec(main, [ios]),
        ios: spec(ios, [main]),
      }),
      throwsFormatException,
    );
    expect(
      () => levels({main: 'name: $main\nversion: latest'}),
      throwsFormatException,
    );
    expect(
      () => levels({'new_package': spec('new_package')}),
      throwsFormatException,
    );
  });

  test('changelog needs notes under the exact version heading', () {
    expect(hasChangelogEntry('## $version\r\n\r\n- Fix\r\n', version), isTrue);
    for (final text in [
      '## 1.2.30\n- Fix',
      '## 1.2.3-beta\n- Fix',
      '## 2.0.0\n- From 1.2.3',
      '## 1.2.3\n\n## 1.2.2\n- Fix',
    ]) {
      expect(hasChangelogEntry(text, '1.2.3'), isFalse, reason: text);
    }
  });

  test('reruns use pub.dev, remote tag target, and matching run state', () {
    ReleaseAction action(
      String? tag,
      String? status,
      String? result, {
      bool published = false,
    }) => decide(
      published: published,
      sha: 'head',
      tagCommit: tag,
      runStatus: status,
      conclusion: result,
    );
    expect(action('other', null, null, published: true), ReleaseAction.skip);
    expect(action(null, 'completed', 'failure'), ReleaseAction.push);
    expect(action('other', 'completed', 'success'), ReleaseAction.conflict);
    expect(action('head', null, null), ReleaseAction.waitForRun);
    expect(action('head', 'queued', null), ReleaseAction.resume);
    expect(action('head', 'in_progress', null), ReleaseAction.resume);
    expect(action('head', 'completed', 'success'), ReleaseAction.confirm);
    expect(action('head', 'completed', 'failure'), ReleaseAction.failed);
    expect(action('head', 'completed', 'cancelled'), ReleaseAction.failed);
  });
}
