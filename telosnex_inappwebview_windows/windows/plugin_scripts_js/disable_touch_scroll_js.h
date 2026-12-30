#ifndef TELOSNEX_INAPPWEBVIEW_PLUGIN_DISABLE_TOUCH_SCROLL_JS_H_
#define TELOSNEX_INAPPWEBVIEW_PLUGIN_DISABLE_TOUCH_SCROLL_JS_H_

#include <memory>
#include <optional>
#include <string>

#include "../types/plugin_script.h"

namespace telosnex_inappwebview_plugin
{
  // Used when both disableVerticalScroll and disableHorizontalScroll are true
  // at creation. A touch drag then scrolls only the Flutter scrollable around
  // the web view. Cancelling the touch natively is not an option: WebView2
  // made a click of it, or lost the next tap.
  class DisableTouchScrollJS
  {
  public:
    static std::unique_ptr<PluginScript> DISABLE_TOUCH_SCROLL_JS_PLUGIN_SCRIPT()
    {
      // An adopted sheet, because a page's CSP can block a style element.
      return std::make_unique<PluginScript>(
        "IN_APP_WEBVIEW_DISABLE_TOUCH_SCROLL_JS_PLUGIN_SCRIPT",
        "(function() {"
        "  const sheet = new CSSStyleSheet();"
        "  sheet.replaceSync('* { touch-action: pinch-zoom !important; }');"
        "  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];"
        "})();",
        UserScriptInjectionTime::atDocumentStart,
        false,
        std::nullopt,
        nullptr,
        false
      );
    }
  };
}

#endif //TELOSNEX_INAPPWEBVIEW_PLUGIN_DISABLE_TOUCH_SCROLL_JS_H_
