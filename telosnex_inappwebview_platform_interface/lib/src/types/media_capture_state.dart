import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

part 'media_capture_state.g.dart';

///Class that describes whether a media device, like a camera or microphone, is currently capturing audio or video.
@ExchangeableEnum()
class MediaCaptureStateSpec {
  // ignore: unused_field
  final int _value;
  const MediaCaptureStateSpec._internal(this._value);

  ///The media device is off.
  static const NONE = MediaCaptureStateSpec._internal(0);

  ///The media device is actively capturing audio or video.
  static const ACTIVE = MediaCaptureStateSpec._internal(1);

  ///The media device is muted, and not actively capturing audio or video.
  static const MUTED = MediaCaptureStateSpec._internal(2);
}
