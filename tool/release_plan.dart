import 'package:pub_semver/pub_semver.dart';
import 'package:yaml/yaml.dart';

class ReleasePackage {
  const ReleasePackage(this.name, this.version, this.path);

  final String name;
  final String version;
  final String path;

  String get tag => 'pub-$name-v$version';
}

/// Topologically group publishable workspace members by their runtime deps.
/// Dev dependencies (e.g. test helpers) do not constrain publish order.
List<List<ReleasePackage>> packageLevels(
  String workspaceYaml,
  String Function(String path) read,
) {
  final members = (loadYaml(workspaceYaml) as YamlMap)['workspace'];
  if (members is! YamlList || members.isEmpty) {
    throw const FormatException('Expected a nonempty pub workspace');
  }
  final packages = <String, ReleasePackage>{};
  final dependencies = <String, Set<String>>{};
  for (final path in members.cast<String>()) {
    final spec = loadYaml(read('$path/pubspec.yaml')) as YamlMap;
    if (spec['publish_to'] == 'none') continue;
    if (spec['publish_to'] != null && spec['publish_to'] != 'https://pub.dev') {
      throw FormatException('$path is not published to pub.dev');
    }
    final name = spec['name'];
    // The workflow only triggers for these names; its package resolver expects
    // to find the manifest in a same-name directory at the repository root.
    if (name is! String ||
        path != name ||
        !RegExp(r'^telosnex_inappwebview(?:_[a-z0-9_]+)?$').hasMatch(name)) {
      throw FormatException('Unsupported publishable package: $name at $path');
    }
    if (packages.containsKey(name)) {
      throw FormatException('Duplicate workspace member: $name');
    }
    final version = spec['version'];
    if (version is! String || Version.parse(version).toString() != version) {
      throw FormatException('Invalid version for $name: $version');
    }
    packages[name] = ReleasePackage(name, version, path);
    dependencies[name] =
        (spec['dependencies'] as YamlMap?)?.keys.cast<String>().toSet() ?? {};
  }
  if (packages.isEmpty) throw const FormatException('No publishable members');
  final levels = <List<ReleasePackage>>[];
  final pending = packages.keys.toSet();
  while (pending.isNotEmpty) {
    final ready =
        pending
            .where((name) => !dependencies[name]!.any(pending.contains))
            .toList()
          ..sort();
    if (ready.isEmpty) {
      throw FormatException('Cyclic package dependencies among: $pending');
    }
    levels.add([for (final name in ready) packages[name]!]);
    pending.removeAll(ready);
  }
  return levels;
}

/// Match the repository's `## <version>` sections, not version mentions or
/// prefix matches. An empty section is not a changelog entry.
bool hasChangelogEntry(String text, String version) {
  var inSection = false;
  for (final raw in text.split('\n')) {
    final line = raw.trimRight();
    if (line.startsWith('## ') || line.startsWith('# ')) {
      inSection = line == '## $version';
    } else if (inSection && line.trim().isNotEmpty) {
      return true;
    }
  }
  return false;
}

enum ReleaseAction { skip, conflict, waitForRun, resume, confirm, failed, push }

ReleaseAction decide({
  required bool published,
  required String sha,
  required String? tagCommit,
  required String? runStatus,
  required String? conclusion,
}) {
  if (published) return ReleaseAction.skip;
  if (tagCommit == null) return ReleaseAction.push;
  if (tagCommit != sha) return ReleaseAction.conflict;
  if (runStatus == null) return ReleaseAction.waitForRun;
  if (runStatus != 'completed') return ReleaseAction.resume;
  return conclusion == 'success' ? ReleaseAction.confirm : ReleaseAction.failed;
}
