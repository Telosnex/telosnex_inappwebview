import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import 'enum_method.dart';
import 'ssl_certificate.dart';

part 'ssl_certificate_dname.g.dart';

///Distinguished name helper class. Used by [SslCertificate].
@ExchangeableObject()
class SslCertificateDNameSpec {
  ///Common-name (CN) component of the name
  // ignore: non_constant_identifier_names
  String? CName;

  ///Distinguished name (normally includes CN, O, and OU names)
  // ignore: non_constant_identifier_names
  String? DName;

  ///Organization (O) component of the name
  // ignore: non_constant_identifier_names
  String? OName;

  ///Organizational Unit (OU) component of the name
  // ignore: non_constant_identifier_names
  String? UName;

  SslCertificateDNameSpec({
    this.CName = "",
    this.DName = "",
    this.OName = "",
    this.UName = "",
  });
}
