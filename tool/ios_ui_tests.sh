#!/bin/bash
# Runs the iOS plugin's UI tests (telosnex_inappwebview_ios/example,
# ios/RunnerUITests) on a booted simulator: real UIKit touches, which
# Flutter's tester cannot send to a WKWebView.
#
#   tool/ios_ui_tests.sh <simulator udid>
set -euo pipefail
udid=$1
cd "$(dirname "$0")/../telosnex_inappwebview_ios/example"
flutter pub get
flutter build ios --simulator --debug -t lib/scroll_in_list.dart
cd ios
xcodebuild test -workspace Runner.xcworkspace -scheme RunnerUITests \
  -configuration Debug -destination "id=$udid" -parallel-testing-enabled NO \
  ${IAW_LOGS:+-resultBundlePath "$IAW_LOGS/RunnerUITests.xcresult"}
