/// Bounded I/O for the federated release driver. All refs are fully qualified;
/// tags are created directly on origin, without changing local tag refs.
library;

import 'dart:async';
import 'dart:convert';
import 'dart:io';

const _repo = 'Telosnex/telosnex_inappwebview';
const _limit = Duration(seconds: 60);

Future<String> _command(String exe, List<String> args) async {
  final process = await Process.start(
    exe,
    args,
    environment: {'GH_PROMPT_DISABLED': '1', 'GIT_TERMINAL_PROMPT': '0'},
  );
  final out = StringBuffer(), err = StringBuffer();
  final output = process.stdout.transform(utf8.decoder).listen(out.write);
  final errors = process.stderr.transform(utf8.decoder).listen(err.write);
  try {
    await Future.wait<void>([
      process.exitCode.then((code) {
        if (code != 0) {
          throw ProcessException(exe, args, err.toString().trim(), code);
        }
      }),
      output.asFuture<void>(),
      errors.asFuture<void>(),
    ]).timeout(_limit);
  } on TimeoutException {
    process.kill(ProcessSignal.sigkill);
    throw TimeoutException('Timed out: $exe ${args.join(' ')}', _limit);
  } finally {
    unawaited(output.cancel());
    unawaited(errors.cancel());
  }
  return out.toString().trim();
}

Future<String> _git(List<String> args) => _command('git', args);

Future<Map<String, dynamic>> _api(
  String path, [
  Map<String, String>? query,
]) async {
  final text = await _command('gh', [
    'api',
    '--hostname',
    'github.com',
    '--method',
    'GET',
    'repos/$_repo/actions/$path',
    for (final entry in (query ?? <String, String>{}).entries) ...[
      '-f',
      '${entry.key}=${entry.value}',
    ],
  ]);
  return jsonDecode(text) as Map<String, dynamic>;
}

/// Dry runs may inspect/report non-green CI; a real release fails closed.
Future<String> preflight({bool requireGreen = true}) async {
  if (await _git(['rev-parse', '--show-prefix']) != '' ||
      await _git(['branch', '--show-current']) != 'master' ||
      await _git(['status', '--porcelain', '--untracked-files=all']) != '') {
    throw StateError('Run from the repository root on a clean master.');
  }
  final validUrls = {
    for (final base in [
      'https://github.com/',
      'git@github.com:',
      'ssh://git@github.com/',
    ])
      for (final suffix in ['', '.git']) '$base${_repo.toLowerCase()}$suffix',
  };
  for (final push in [false, true]) {
    final url = await _git([
      'remote',
      'get-url',
      '--all',
      if (push) '--push',
      'origin',
    ]);
    if (!validUrls.contains(url.toLowerCase())) {
      throw StateError(
        'origin must have a single ${push ? 'push' : 'fetch'} URL for $_repo.',
      );
    }
  }
  final sha = await _git(['rev-parse', 'HEAD']);
  // Check both the tracking ref and the live remote without modifying either.
  if (await _git(['rev-parse', 'refs/remotes/origin/master']) != sha ||
      await _git(['ls-remote', '--refs', 'origin', 'refs/heads/master']) !=
          '$sha\trefs/heads/master') {
    throw StateError(
      'HEAD is not current origin/master. Fetch and fast-forward first.',
    );
  }
  final blockers = <String>[];
  for (final workflow in ['unit.yml', 'integration.yml']) {
    final run = await _workflowRun(workflow, 'master', sha);
    stdout.writeln(
      'CI $workflow: ${run == null ? 'no push run' : '${run.status} ${run.conclusion} ${run.url}'}',
    );
    if (run?.status != 'completed' || run?.conclusion != 'success') {
      blockers.add(workflow);
    }
  }
  if (blockers.isNotEmpty) {
    final reason = 'Release blocked: ${blockers.join(', ')} not green on $sha.';
    if (requireGreen) throw StateError(reason);
    stdout.writeln(reason);
  }
  return sha;
}

Future<bool> published(String name, String version) async {
  final uri = Uri.https('pub.dev', '/api/packages/$name/versions/$version');
  final client = HttpClient()..connectionTimeout = _limit;
  try {
    return await (() async {
      final response = await (await client.getUrl(uri)).close();
      if (response.statusCode == 404) return false;
      if (response.statusCode != 200) {
        throw HttpException('HTTP ${response.statusCode}', uri: uri);
      }
      final body =
          jsonDecode(await response.transform(utf8.decoder).join()) as Map;
      if (body['version'] != version || body['pubspec']?['name'] != name) {
        throw FormatException('Unexpected registry response from $uri');
      }
      return true;
    })().timeout(_limit);
  } finally {
    client.close(force: true);
  }
}

Future<({String object, String commit})?> remoteTag(String tag) async {
  final ref = 'refs/tags/$tag';
  final text = await _git(['ls-remote', 'origin', ref, '$ref^{}']);
  if (text.isEmpty) return null;
  final refs = {
    for (final line in text.split('\n'))
      line.split('\t')[1]: line.split('\t')[0],
  };
  final object = refs[ref]!;
  return (object: object, commit: refs['$ref^{}'] ?? object);
}

class PublishRun {
  PublishRun._(Map<String, dynamic> json)
    : id = json['id'] as int,
      status = json['status'] as String,
      conclusion = json['conclusion'] as String? ?? '',
      url = json['html_url'] as String;
  final int id;
  final String status, conclusion, url;
}

Future<PublishRun?> _workflowRun(
  String workflow,
  String branch,
  String sha,
) async {
  final response = await _api('workflows/$workflow/runs', {
    'event': 'push',
    'branch': branch,
    'head_sha': sha,
    'per_page': '1',
  });
  final rows = response['workflow_runs'] as List;
  if (rows.isEmpty) return null;
  final row = rows.single as Map<String, dynamic>;
  if (row['event'] != 'push' ||
      row['head_branch'] != branch ||
      row['head_sha'] != sha) {
    throw StateError(
      'Unexpected workflow run returned for $workflow $branch $sha.',
    );
  }
  return PublishRun._(row);
}

/// GitHub's `branch` query works for branches, but not tags, even when
/// `head_branch` contains that tag. Search this workflow's exact push SHA
/// and match the tag locally. Fail closed if GitHub's search cap is reached.
Future<PublishRun?> latestRun(String tag, String sha) async {
  for (var page = 1; page <= 10; page++) {
    final response = await _api('workflows/pub_publish.yml/runs', {
      'event': 'push',
      'head_sha': sha,
      'per_page': '100',
      'page': '$page',
    });
    final rows = response['workflow_runs'] as List;
    for (final row in rows.cast<Map<String, dynamic>>()) {
      if (row['head_branch'] == tag &&
          row['head_sha'] == sha &&
          row['event'] == 'push') {
        return PublishRun._(row);
      }
    }
    if (rows.length < 100) return null;
  }
  throw StateError(
    'Cannot rule out a run for $tag: GitHub search limit reached.',
  );
}

Future<PublishRun> getRun(int id) async => PublishRun._(await _api('runs/$id'));

Future<void> _push(String tag, String source, String expectedObject) async {
  final ref = 'refs/tags/$tag';
  await _git([
    '-c',
    'remote.origin.mirror=false',
    'push',
    '--no-follow-tags',
    '--recurse-submodules=no',
    '--force-with-lease=$ref:$expectedObject',
    'origin',
    '$source:$ref',
  ]);
}

Future<void> pushTag(String tag, String sha) => _push(tag, sha, '');
Future<void> deleteTag(String tag, String expectedObject) =>
    _push(tag, '', expectedObject);
