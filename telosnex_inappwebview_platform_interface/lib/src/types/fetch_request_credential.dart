import 'package:telosnex_inappwebview_internal_annotations/telosnex_inappwebview_internal_annotations.dart';

import 'fetch_request_credential_default.dart';
import 'fetch_request_federated_credential.dart';
import 'fetch_request_password_credential.dart';
import 'enum_method.dart';

part 'fetch_request_credential.g.dart';

///Class that is an interface for [FetchRequestCredentialDefault], [FetchRequestFederatedCredential] and [FetchRequestPasswordCredential] classes.
@ExchangeableObject()
class FetchRequestCredentialSpec {
  ///Type of credentials.
  String? type;

  FetchRequestCredentialSpec({this.type});
}
