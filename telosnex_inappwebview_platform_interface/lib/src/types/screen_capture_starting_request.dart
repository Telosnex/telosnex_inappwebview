import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import 'frame_info.dart';
import 'enum_method.dart';

part 'screen_capture_starting_request.g.dart';

///Class that represents the request used by the [PlatformWebViewCreationParams.onScreenCaptureStarting] event.
@ExchangeableObject()
class ScreenCaptureStartingRequestSpec {
  ///The frame that requests screen capture.
  FrameInfoSpec? frame;

  ///Whether to cancel the screen capture.
  bool? cancel;

  ///Whether the event has been handled.
  bool? handled;

  ScreenCaptureStartingRequestSpec({this.frame, this.cancel, this.handled});
}
