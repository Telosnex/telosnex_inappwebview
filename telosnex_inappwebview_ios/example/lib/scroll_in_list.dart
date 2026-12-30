import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:telosnex_inappwebview_ios/telosnex_inappwebview_ios.dart';
import 'package:telosnex_inappwebview_platform_interface/telosnex_inappwebview_platform_interface.dart';

/// The app of ios/RunnerUITests: a web view with scrolling disabled, in a
/// list. The status line shows what each received.
void main() {
  WidgetsFlutterBinding.ensureInitialized();
  // XCUITest reads Flutter text through the accessibility tree.
  SemanticsBinding.instance.ensureSemantics();
  runApp(const MaterialApp(home: ScrollInList()));
}

const _page = '''
<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body { margin: 0; height: 3000px; }
  button { position: fixed; inset: 0; width: 100%; height: 100%; }
</style></head><body><button>tap</button>
<script>
  let clicks = 0;
  const send = () => window.flutter_inappwebview.callHandler(
      'state', clicks, Math.round(window.scrollY));
  document.querySelector('button').onclick = () => { clicks++; send(); };
  addEventListener('scroll', send);
</script></body></html>''';

class ScrollInList extends StatefulWidget {
  const ScrollInList({super.key});

  @override
  State<ScrollInList> createState() => _ScrollInListState();
}

class _ScrollInListState extends State<ScrollInList> {
  final _scroll = ScrollController();
  var _loaded = false;
  Object _clicks = 0;
  Object _pageScroll = 0;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final list = _scroll.hasClients ? _scroll.offset.round() : 0;
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            Text(
              'loaded=$_loaded clicks=$_clicks page=$_pageScroll list=$list',
            ),
            Expanded(
              child: ListView(
                controller: _scroll,
                children: [
                  SizedBox(
                    height: 1200,
                    child: IOSInAppWebViewWidget(
                      IOSInAppWebViewWidgetCreationParams(
                        initialData: InAppWebViewInitialData(data: _page),
                        initialSettings: InAppWebViewSettings(
                          disableVerticalScroll: true,
                          disableHorizontalScroll: true,
                        ),
                        onWebViewCreated: (controller) {
                          controller.addJavaScriptHandler(
                            handlerName: 'state',
                            callback: (List<dynamic> args) => setState(() {
                              _clicks = args[0] as Object;
                              _pageScroll = args[1] as Object;
                            }),
                          );
                        },
                        onLoadStop: (_, _) => setState(() => _loaded = true),
                      ),
                    ).build(context),
                  ),
                  const SizedBox(height: 3000),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
