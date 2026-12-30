import Cocoa
import FlutterMacOS

class MainFlutterWindow: NSWindow {
  override func awakeFromNib() {
    let flutterViewController = FlutterViewController.init()
    let windowFrame = self.frame
    self.contentViewController = flutterViewController
    self.setFrame(windowFrame, display: true)

    RegisterGeneratedPlugins(registry: flutterViewController)
    registerNativeInput(flutterViewController)

    super.awakeFromNib()
  }

  /// Real AppKit input for the integration tests (scroll_in_list.dart). Each
  /// event goes to the view that AppKit's hit test finds. x and y are Flutter
  /// logical pixels.
  private func registerNativeInput(_ controller: FlutterViewController) {
    let channel = FlutterMethodChannel(
      name: "telosnex_inappwebview_example/native_input",
      binaryMessenger: controller.engine.binaryMessenger)
    channel.setMethodCallHandler { [weak self] call, result in
      guard let self, let content = self.contentView,
        let args = call.arguments as? [String: Any],
        let x = args["x"] as? Double, let y = args["y"] as? Double
      else {
        result(FlutterError(code: "bad_args", message: nil, details: nil))
        return
      }
      let point = NSPoint(x: x, y: Double(content.bounds.height) - y)
      guard let target = content.hitTest(point) else {
        result(FlutterError(code: "no_view", message: "\(point)", details: nil))
        return
      }
      switch call.method {
      case "scroll":
        let dy = args["dy"] as? Double ?? 0
        if args["trackpad"] as? Bool == true {
          // began, changed..., ended (CGScrollPhase)
          let phases: [(Int64, Double)] =
            [(1, 0)] + Array(repeating: (2, dy / 4), count: 4) + [(4, 0)]
          for (phase, delta) in phases {
            self.scrollEvent(at: point, dy: delta, phase: phase).map(target.scrollWheel(with:))
          }
        } else {
          self.scrollEvent(at: point, dy: dy, phase: nil).map(target.scrollWheel(with:))
        }
        result(nil)
      case "click":
        let send = { (type: NSEvent.EventType) in
          guard
            let event = NSEvent.mouseEvent(
              with: type, location: point, modifierFlags: [],
              timestamp: ProcessInfo.processInfo.systemUptime,
              windowNumber: self.windowNumber, context: nil, eventNumber: 0,
              clickCount: 1, pressure: type == .leftMouseDown ? 1 : 0)
          else { return }
          // Not through the window: when it is not key, a click there only
          // activates it.
          if type == .leftMouseDown {
            target.mouseDown(with: event)
          } else {
            target.mouseUp(with: event)
          }
        }
        // The web view forwards a press after a round trip to Dart, so the
        // release comes later, as a person's does.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
          send(.leftMouseDown)
          DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
            send(.leftMouseUp)
            result(nil)
          }
        }
      default:
        result(FlutterMethodNotImplemented)
      }
    }
  }

  private func scrollEvent(at point: NSPoint, dy: Double, phase: Int64?) -> NSEvent? {
    guard
      let event = CGEvent(
        scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1,
        wheel1: Int32(-dy), wheel2: 0, wheel3: 0)
    else { return nil }
    // An event made from a CGEvent has no window: its locationInWindow is the
    // screen location. Choose the one that reads as the point in the window.
    let screenHeight = NSScreen.screens.first?.frame.height ?? 0
    event.location = CGPoint(x: point.x, y: screenHeight - point.y)
    if let phase {
      event.setIntegerValueField(.scrollWheelEventIsContinuous, value: 1)
      event.setIntegerValueField(.scrollWheelEventScrollPhase, value: phase)
    }
    return NSEvent(cgEvent: event)
  }
}
