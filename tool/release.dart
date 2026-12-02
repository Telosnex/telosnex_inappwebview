/// Releases the publishable workspace members through their tag-push workflow.
import 'dart:io';

import 'release_plan.dart';
import 'release_remote.dart';

// Tag-push runs took about two minutes to appear on 2026-12-02.
const kDiscovery = Duration(minutes: 6);
const kCompletion = Duration(minutes: 30);
const kPropagation = Duration(minutes: 8);
const kInterval = Duration(seconds: 12);

/// One package's remote state: what to do next, the tag object, and its run.
class Snapshot {
  const Snapshot(this.action, {this.object, this.run});

  final ReleaseAction action;
  final String? object;
  final PublishRun? run;
}

Future<Snapshot> inspect(ReleasePackage p, String sha) async {
  final served = await published(p.name, p.version);
  final tag = served ? null : await remoteTag(p.tag);
  final run = served || (tag != null && tag.commit != sha)
      ? null
      : await latestRun(p.tag, sha);
  return Snapshot(
    decide(
      published: served,
      sha: sha,
      tagCommit: tag?.commit,
      runStatus: run?.status,
      conclusion: run?.conclusion,
    ),
    object: tag?.object,
    run: run,
  );
}

String describe(Snapshot s) => switch (s.action) {
  ReleaseAction.skip => 'already on pub.dev; skip',
  ReleaseAction.push => 'push tag alone',
  ReleaseAction.waitForRun =>
    'tag exists; allow ${kDiscovery.inMinutes} min for run kDiscovery, then repair if still absent',
  ReleaseAction.conflict =>
    'BLOCKED: remote tag is not at HEAD; will not move it',
  ReleaseAction.resume => 'resume ${s.run!.url}',
  ReleaseAction.confirm => 'run succeeded; confirm pub.dev visibility',
  ReleaseAction.failed =>
    'BLOCKED: ${s.run!.conclusion} (${s.run!.url}); inspect and rerun the failed workflow before retrying',
};

/// Network/command calls have their own deadlines. Do not treat transport
/// errors as a missing run, especially when deciding whether to delete a tag.
Future<T?> poll<T>(Duration budget, Future<T?> Function() probe) async {
  final clock = Stopwatch()..start();
  do {
    final result = await probe();
    if (result != null) return result;
    await Future<void>.delayed(kInterval);
  } while (clock.elapsed < budget);
  return null;
}

Future<void> publishPackage(ReleasePackage p, String sha) async {
  final tag = p.tag;
  var state = await inspect(p, sha);
  stdout.writeln('$tag: ${describe(state)}');
  if (state.action == ReleaseAction.waitForRun) {
    final initialObject = state.object!;
    final observed = await poll<Snapshot>(kDiscovery, () async {
      final next = await inspect(p, sha);
      return next.action != ReleaseAction.waitForRun ||
              next.object != initialObject
          ? next
          : null;
    });
    state = observed ?? await inspect(p, sha);
    if (state.action == ReleaseAction.waitForRun) {
      if (state.object != initialObject) {
        throw StateError('$tag changed during inspection; retry.');
      }
      stdout.writeln(
        '$tag: still unpublished with no run; deleting this tag alone.',
      );
      await deleteTag(tag, initialObject);
      state = const Snapshot(ReleaseAction.push);
    }
  }
  var run = state.run;
  switch (state.action) {
    case ReleaseAction.skip:
      return;
    case ReleaseAction.conflict:
    case ReleaseAction.failed:
    case ReleaseAction.waitForRun:
      throw StateError('$tag: ${describe(state)}');
    case ReleaseAction.push:
      // A deleted tag can leave a historical run on the same SHA. Only
      // accept a newer run after our push, never that historical success.
      final previous = run?.id ?? 0;
      await pushTag(tag, sha);
      stdout.writeln('$tag: pushed; waiting for pub_publish.yml.');
      run = await poll<PublishRun>(kDiscovery, () async {
        final r = await latestRun(tag, sha);
        return r != null && r.id > previous ? r : null;
      });
      if (run == null) {
        throw StateError(
          '$tag: no new publish run after $kDiscovery. Retry with the same command.',
        );
      }
    case ReleaseAction.resume:
    case ReleaseAction.confirm:
      break;
  }
  final selected = run!;
  stdout.writeln('$tag: ${selected.url}');
  final finished = selected.status == 'completed'
      ? selected
      : await poll<PublishRun>(kCompletion, () async {
          final r = await getRun(selected.id);
          return r.status == 'completed' ? r : null;
        });
  if (finished?.conclusion != 'success') {
    throw StateError(
      '$tag: ${finished?.conclusion ?? 'timed out'} (${selected.url}).',
    );
  }
  stdout.writeln('$tag: workflow succeeded; waiting for pub.dev.');
  final visible = await poll<bool>(
    kPropagation,
    () async => await published(p.name, p.version) ? true : null,
  );
  if (visible == null) {
    throw StateError(
      '$tag: version not served after $kPropagation. Retry; do not retag.',
    );
  }
  stdout.writeln('$tag: confirmed on pub.dev.');
}

Future<void> main(List<String> args) async {
  if (args.isNotEmpty && !(args.length == 1 && args.single == '--apply')) {
    stdout.writeln('Usage: dart run tool/release.dart [--apply]');
    exitCode = args.length == 1 && ['-h', '--help'].contains(args.single)
        ? 0
        : 64;
    return;
  }
  final apply = args.isNotEmpty;
  try {
    stdout.writeln(
      apply
          ? 'Apply: checking release prerequisites.'
          : 'Dry run: no tags will change.',
    );
    final sha = await preflight(requireGreen: apply);
    String read(String path) => File(path).readAsStringSync();
    final levels = packageLevels(read('pubspec.yaml'), read);
    final pending = <ReleasePackage>{};
    var blocked = false;
    for (final level in levels) {
      stdout.writeln('Level: ${level.map((p) => p.name).join(', ')}');
      final states = await Future.wait(level.map((p) => inspect(p, sha)));
      for (var i = 0; i < level.length; i++) {
        final p = level[i];
        final state = states[i];
        stdout.writeln('  ${p.tag}: ${describe(state)}');
        if (state.action == ReleaseAction.skip) continue;
        pending.add(p);
        if (!hasChangelogEntry(read('${p.path}/CHANGELOG.md'), p.version)) {
          stderr.writeln(
            '  Missing changelog notes for ${p.name} ${p.version}.',
          );
          blocked = true;
        }
        if (state.action == ReleaseAction.conflict ||
            state.action == ReleaseAction.failed) {
          blocked = true;
        }
      }
    }
    if (blocked) {
      throw StateError('Resolve the blocked items above before releasing.');
    }
    if (pending.isEmpty) {
      stdout.writeln('Nothing to publish.');
      return;
    }
    if (!apply) {
      stdout.writeln(
        '${pending.length} pending. Run with --apply to publish after CI succeeds.',
      );
      return;
    }
    for (final level in levels) {
      await Future.wait(
        level.where(pending.contains).map((p) => publishPackage(p, sha)),
      );
    }
    stdout.writeln('All versions confirmed on pub.dev.');
  } on Object catch (e) {
    stderr.writeln('Release stopped: $e');
    exitCode = 1;
  }
}
