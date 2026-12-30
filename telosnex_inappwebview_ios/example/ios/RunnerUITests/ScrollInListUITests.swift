import XCTest

/// Real touches on lib/scroll_in_list.dart. Events from Flutter's tester start
/// in Dart, so they never reach the WKWebView. Run with tool/ios_ui_tests.sh.
final class ScrollInListUITests: XCTestCase {
  private let app = XCUIApplication()

  override func setUp() {
    continueAfterFailure = false
    app.launch()
    waitFor("the page to load") { $0["loaded"] == "true" }
  }

  /// The status line, for example "loaded=true clicks=0 page=0 list=0".
  private func status() -> [String: String] {
    let line = app.descendants(matching: .any)
      .matching(NSPredicate(format: "label BEGINSWITH 'loaded='")).firstMatch
    guard line.exists else { return [:] }
    var values: [String: String] = [:]
    for part in line.label.split(separator: " ") {
      let pair = part.split(separator: "=")
      if pair.count == 2 { values[String(pair[0])] = String(pair[1]) }
    }
    return values
  }

  private func waitFor(
    _ what: String, timeout: TimeInterval = 10, line: UInt = #line,
    _ done: ([String: String]) -> Bool
  ) {
    let end = Date().addingTimeInterval(timeout)
    while Date() < end {
      if done(status()) { return }
      RunLoop.current.run(until: Date().addingTimeInterval(0.1))
    }
    XCTFail("Timed out waiting for \(what): \(status())", line: line)
  }

  private func point(_ y: CGFloat) -> XCUICoordinate {
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: y))
  }

  private func scrollUp() {
    point(0.6).press(
      forDuration: 0, thenDragTo: point(0.5), withVelocity: .default,
      thenHoldForDuration: 0.2)
  }

  /// A tap on a list that still coasts only stops the list.
  private func waitForListToStop() {
    var last = ""
    var same = 0
    waitFor("the list to stop") {
      let now = $0["list"] ?? ""
      same = now == last ? same + 1 : 0
      last = now
      return same >= 5
    }
  }

  func testScrollOverWebViewMovesOnlyTheList() {
    scrollUp()
    waitFor("the list to scroll") { (Int($0["list"] ?? "") ?? 0) > 0 }
    XCTAssertEqual(status()["page"], "0", "the page scrolled")
    XCTAssertEqual(status()["clicks"], "0", "the scroll clicked")
  }

  func testTapsReachThePageAlsoAfterScrolls() {
    point(0.5).tap()
    waitFor("tap 1") { $0["clicks"] == "1" }
    for i in 2...5 {
      let before = Int(status()["list"] ?? "") ?? 0
      scrollUp()
      waitFor("scroll \(i)") { (Int($0["list"] ?? "") ?? 0) > before }
      waitForListToStop()
      point(0.5).tap()
      waitFor("tap \(i)") { $0["clicks"] == "\(i)" }
    }
  }
}
