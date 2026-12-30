// src/index.ts
(function() {
  let _JSON_stringify = window.JSON.stringify;
  let _Array_slice = window.Array.prototype.slice;
  _Array_slice.call = window.Function.prototype.call;
  window.flutter_inappwebview_plugin = {
    createFlutterInAppWebView: function(viewId, iframe, iframeContainer, bridgeSecret) {
      const iframeId = iframe.id;
      const webView = {
        viewId,
        iframeId,
        iframe: null,
        iframeContainer: null,
        isFullscreen: false,
        documentTitle: null,
        functionMap: {},
        settings: {},
        javaScriptBridgeEnabled: true,
        disableContextMenuHandler: function(event) {
          event.preventDefault();
          event.stopPropagation();
          return false;
        },
        prepare: function(settings) {
          webView.settings = settings;
          webView.javaScriptBridgeEnabled = webView.settings.javaScriptBridgeEnabled ?? true;
          const javaScriptBridgeOriginAllowList = webView.settings.javaScriptBridgeOriginAllowList;
          if (javaScriptBridgeOriginAllowList != null && !javaScriptBridgeOriginAllowList.includes("*")) {
            if (javaScriptBridgeOriginAllowList.length === 0) {
              webView.javaScriptBridgeEnabled = false;
            }
          }
          document.addEventListener("fullscreenchange", function(event) {
            if (document.fullscreenElement && document.fullscreenElement.id == iframeId) {
              webView.isFullscreen = true;
              _nativeCommunication("onEnterFullscreen", viewId);
            } else if (!document.fullscreenElement && webView.isFullscreen) {
              webView.isFullscreen = false;
              _nativeCommunication("onExitFullscreen", viewId);
            } else {
              webView.isFullscreen = false;
            }
          });
          if (iframe != null) {
            webView.iframe = iframe;
            webView.iframeContainer = iframeContainer;
            iframe.addEventListener("load", function(event) {
              if (iframe.contentWindow == null) {
                return;
              }
              const userScriptsAtStart = _nativeCommunication("getUserOnlyScriptsAt", viewId, [0 /* AT_DOCUMENT_START */]);
              const userScriptsAtEnd = _nativeCommunication("getUserOnlyScriptsAt", viewId, [1 /* AT_DOCUMENT_END */]);
              try {
                let javaScriptBridgeEnabled = webView.javaScriptBridgeEnabled;
                if (javaScriptBridgeOriginAllowList != null) {
                  javaScriptBridgeEnabled = javaScriptBridgeOriginAllowList.map((allowedOriginRule) => new RegExp(allowedOriginRule)).some((rx) => {
                    return rx.test(iframe.contentWindow.location.origin);
                  });
                }
                if (javaScriptBridgeEnabled) {
                  const javaScriptBridgeName = _nativeCommunication("getJavaScriptBridgeName", viewId);
                  iframe.contentWindow[javaScriptBridgeName] = {
                    callHandler: function() {
                      let origin = "";
                      let requestUrl = "";
                      try {
                        origin = iframe.contentWindow.location.origin;
                      } catch (_) {
                      }
                      try {
                        requestUrl = iframe.contentWindow.location.href;
                      } catch (_) {
                      }
                      return _nativeCommunication(
                        "onCallJsHandler",
                        viewId,
                        [arguments[0], _JSON_stringify({
                          "origin": origin,
                          "requestUrl": requestUrl,
                          "isMainFrame": true,
                          "_bridgeSecret": bridgeSecret,
                          "args": _JSON_stringify(_Array_slice.call(arguments, 1))
                        })]
                      );
                    }
                  };
                }
              } catch (e) {
                console.log(e);
              }
              for (const userScript of [...userScriptsAtStart, ...userScriptsAtEnd]) {
                let ifStatement = "if (";
                let source = userScript.source;
                if (userScript.allowedOriginRules != null && !userScript.allowedOriginRules.includes("*")) {
                  if (userScript.allowedOriginRules.length === 0) {
                    source = "";
                  }
                  let jsRegExpArray = "[";
                  for (const allowedOriginRule of userScript.allowedOriginRules) {
                    if (jsRegExpArray.length > 1) {
                      jsRegExpArray += ",";
                    }
                    jsRegExpArray += `new RegExp('${allowedOriginRule.replace("'", "\\'")}')`;
                  }
                  if (jsRegExpArray.length > 1) {
                    jsRegExpArray += "]";
                    ifStatement += `${jsRegExpArray}.some(function(rx) { return rx.test(window.location.origin); })`;
                  }
                }
                webView.evaluateJavascript(ifStatement.length > 4 ? `${ifStatement}) { ${source} }` : source);
              }
              let url = iframe.src;
              try {
                url = iframe.contentWindow.location.href;
              } catch (e) {
                console.log(e);
              }
              _nativeCommunication("onLoadStart", viewId, [url]);
              try {
                const oldLogs = {
                  "log": iframe.contentWindow.console.log,
                  "debug": iframe.contentWindow.console.debug,
                  "error": iframe.contentWindow.console.error,
                  "info": iframe.contentWindow.console.info,
                  "warn": iframe.contentWindow.console.warn
                };
                for (const k in oldLogs) {
                  (function(oldLog) {
                    iframe.contentWindow.console[oldLog] = function() {
                      var message = "";
                      for (var i in arguments) {
                        if (message == "") {
                          message += arguments[i];
                        } else {
                          message += " " + arguments[i];
                        }
                      }
                      oldLogs[oldLog].call(iframe.contentWindow.console, ...arguments);
                      _nativeCommunication("onConsoleMessage", viewId, [oldLog, message]);
                    };
                  })(k);
                }
              } catch (e) {
                console.log(e);
              }
              try {
                const originalPushState = iframe.contentWindow.history.pushState;
                iframe.contentWindow.history.pushState = function(state, unused, url2) {
                  originalPushState.call(iframe.contentWindow.history, state, unused, url2);
                  let iframeUrl = iframe.src;
                  try {
                    iframeUrl = iframe.contentWindow.location.href;
                  } catch (e) {
                    console.log(e);
                  }
                  _nativeCommunication("onUpdateVisitedHistory", viewId, [iframeUrl]);
                };
                const originalReplaceState = iframe.contentWindow.history.replaceState;
                iframe.contentWindow.history.replaceState = function(state, unused, url2) {
                  originalReplaceState.call(iframe.contentWindow.history, state, unused, url2);
                  let iframeUrl = iframe.src;
                  try {
                    iframeUrl = iframe.contentWindow.location.href;
                  } catch (e) {
                    console.log(e);
                  }
                  _nativeCommunication("onUpdateVisitedHistory", viewId, [iframeUrl]);
                };
                const originalClose = iframe.contentWindow.close;
                iframe.contentWindow.close = function() {
                  originalClose.call(iframe.contentWindow);
                  _nativeCommunication("onCloseWindow", viewId);
                };
                const originalOpen = iframe.contentWindow.open;
                iframe.contentWindow.open = function(url2, target, windowFeatures) {
                  const newWindow = originalOpen.call(iframe.contentWindow, ...arguments);
                  _nativeCommunication("onCreateWindow", viewId, [url2, target, windowFeatures]).then(function(handledByClient) {
                    if (handledByClient) {
                      newWindow?.close();
                    }
                  });
                  return newWindow;
                };
                const originalPrint = iframe.contentWindow.print;
                iframe.contentWindow.print = function() {
                  let iframeUrl = iframe.src;
                  try {
                    iframeUrl = iframe.contentWindow.location.href;
                  } catch (e) {
                    console.log(e);
                  }
                  _nativeCommunication("onPrintRequest", viewId, [iframeUrl]);
                  originalPrint.call(iframe.contentWindow);
                };
                webView.functionMap = {
                  "window.open": iframe.contentWindow.open
                };
                const initialTitle = iframe.contentDocument?.title;
                const titleEl = iframe.contentDocument?.querySelector("title");
                webView.documentTitle = initialTitle;
                _nativeCommunication("onTitleChanged", viewId, [initialTitle]);
                if (titleEl != null) {
                  new MutationObserver(function(mutations) {
                    const title = mutations[0].target.innerText;
                    if (title != webView.documentTitle) {
                      webView.documentTitle = title;
                      _nativeCommunication("onTitleChanged", viewId, [title]);
                    }
                  }).observe(
                    titleEl,
                    { subtree: true, characterData: true, childList: true }
                  );
                }
                let oldPixelRatio = iframe.contentWindow.devicePixelRatio;
                iframe.contentWindow.addEventListener("resize", function(e) {
                  const newPixelRatio = iframe.contentWindow.devicePixelRatio;
                  if (newPixelRatio !== oldPixelRatio) {
                    _nativeCommunication("onZoomScaleChanged", viewId, [oldPixelRatio, newPixelRatio]);
                    oldPixelRatio = newPixelRatio;
                  }
                });
                iframe.contentWindow.addEventListener("popstate", function(event2) {
                  let iframeUrl = iframe.src;
                  try {
                    iframeUrl = iframe.contentWindow.location.href;
                  } catch (e) {
                    console.log(e);
                  }
                  _nativeCommunication("onUpdateVisitedHistory", viewId, [iframeUrl]);
                });
                iframe.contentWindow.addEventListener("scroll", function(event2) {
                  let x = 0;
                  let y = 0;
                  try {
                    x = iframe.contentWindow.scrollX;
                    y = iframe.contentWindow.scrollY;
                  } catch (e) {
                    console.log(e);
                  }
                  _nativeCommunication("onScrollChanged", viewId, [x, y]);
                });
                iframe.contentWindow.addEventListener("wheel", function(event2) {
                  if (!webView.settings.disableVerticalScroll || !webView.settings.disableHorizontalScroll) {
                    return;
                  }
                  event2.preventDefault();
                  const rect = iframe.getBoundingClientRect();
                  iframe.dispatchEvent(new WheelEvent("wheel", {
                    deltaX: event2.deltaX,
                    deltaY: event2.deltaY,
                    deltaZ: event2.deltaZ,
                    deltaMode: event2.deltaMode,
                    // Not standard. Flutter tells a mouse from a trackpad by them.
                    wheelDeltaX: event2.wheelDeltaX,
                    wheelDeltaY: event2.wheelDeltaY,
                    clientX: rect.left + event2.clientX,
                    clientY: rect.top + event2.clientY,
                    ctrlKey: event2.ctrlKey,
                    shiftKey: event2.shiftKey,
                    altKey: event2.altKey,
                    metaKey: event2.metaKey,
                    bubbles: true,
                    cancelable: true,
                    composed: true
                  }));
                }, { passive: false });
                iframe.contentWindow.addEventListener("focus", function(event2) {
                  _nativeCommunication("onWindowFocus", viewId);
                });
                iframe.contentWindow.addEventListener("blur", function(event2) {
                  _nativeCommunication("onWindowBlur", viewId);
                });
              } catch (e) {
                console.log(e);
              }
              try {
                if (!webView.settings.javaScriptCanOpenWindowsAutomatically) {
                  iframe.contentWindow.open = function() {
                    throw new Error("JavaScript cannot open windows automatically");
                  };
                }
                if (!webView.settings.verticalScrollBarEnabled && !webView.settings.horizontalScrollBarEnabled) {
                  const style = iframe.contentDocument?.createElement("style");
                  if (style != null) {
                    style.id = "settings.verticalScrollBarEnabled-settings.horizontalScrollBarEnabled";
                    style.innerHTML = "body::-webkit-scrollbar { width: 0px; height: 0px; }";
                    iframe.contentDocument?.head.append(style);
                  }
                }
                if (webView.settings.disableVerticalScroll) {
                  const style = iframe.contentDocument?.createElement("style");
                  if (style != null) {
                    style.id = "settings.disableVerticalScroll";
                    style.innerHTML = "body { overflow-y: hidden; }";
                    iframe.contentDocument?.head.append(style);
                  }
                }
                if (webView.settings.disableHorizontalScroll) {
                  const style = iframe.contentDocument?.createElement("style");
                  if (style != null) {
                    style.id = "settings.disableHorizontalScroll";
                    style.innerHTML = "body { overflow-x: hidden; }";
                    iframe.contentDocument?.head.append(style);
                  }
                }
                if (webView.settings.disableContextMenu) {
                  iframe.contentWindow.addEventListener("contextmenu", webView.disableContextMenuHandler);
                }
              } catch (e) {
                console.log(e);
              }
              _nativeCommunication("onLoadStop", viewId, [url]);
              try {
                iframe.contentWindow.dispatchEvent(new Event("flutterInAppWebViewPlatformReady"));
              } catch (e) {
                console.log(e);
              }
            });
          }
        },
        setSettings: function(newSettings) {
          const iframe2 = webView.iframe;
          if (iframe2 == null) {
            return;
          }
          try {
            if (webView.settings.javaScriptCanOpenWindowsAutomatically != newSettings.javaScriptCanOpenWindowsAutomatically) {
              if (!newSettings.javaScriptCanOpenWindowsAutomatically) {
                iframe2.contentWindow.open = function() {
                  throw new Error("JavaScript cannot open windows automatically");
                };
              } else {
                iframe2.contentWindow.open = webView.functionMap["window.open"];
              }
            }
            if (webView.settings.verticalScrollBarEnabled != newSettings.verticalScrollBarEnabled && webView.settings.horizontalScrollBarEnabled != newSettings.horizontalScrollBarEnabled) {
              if (!newSettings.verticalScrollBarEnabled && !newSettings.horizontalScrollBarEnabled) {
                const style = iframe2.contentDocument?.createElement("style");
                if (style != null) {
                  style.id = "settings.verticalScrollBarEnabled-settings.horizontalScrollBarEnabled";
                  style.innerHTML = "body::-webkit-scrollbar { width: 0px; height: 0px; }";
                  iframe2.contentDocument?.head.append(style);
                }
              } else {
                const styleElement = iframe2.contentDocument?.getElementById("settings.verticalScrollBarEnabled-settings.horizontalScrollBarEnabled");
                if (styleElement) {
                  styleElement.remove();
                }
              }
            }
            if (webView.settings.disableVerticalScroll != newSettings.disableVerticalScroll) {
              if (newSettings.disableVerticalScroll) {
                const style = iframe2.contentDocument?.createElement("style");
                if (style != null) {
                  style.id = "settings.disableVerticalScroll";
                  style.innerHTML = "body { overflow-y: hidden; }";
                  iframe2.contentDocument?.head.append(style);
                }
              } else {
                const styleElement = iframe2.contentDocument?.getElementById("settings.disableVerticalScroll");
                if (styleElement) {
                  styleElement.remove();
                }
              }
            }
            if (webView.settings.disableHorizontalScroll != newSettings.disableHorizontalScroll) {
              if (newSettings.disableHorizontalScroll) {
                const style = iframe2.contentDocument?.createElement("style");
                if (style != null) {
                  style.id = "settings.disableHorizontalScroll";
                  style.innerHTML = "body { overflow-x: hidden; }";
                  iframe2.contentDocument?.head.append(style);
                }
              } else {
                const styleElement = iframe2.contentDocument?.getElementById("settings.disableHorizontalScroll");
                if (styleElement) {
                  styleElement.remove();
                }
              }
            }
            if (webView.settings.disableContextMenu != newSettings.disableContextMenu) {
              if (newSettings.disableContextMenu) {
                iframe2.contentWindow?.addEventListener("contextmenu", webView.disableContextMenuHandler);
              } else {
                iframe2.contentWindow?.removeEventListener("contextmenu", webView.disableContextMenuHandler);
              }
            }
          } catch (e) {
            console.log(e);
          }
          webView.settings = newSettings;
        },
        reload: function() {
          var iframe2 = webView.iframe;
          if (iframe2 != null && iframe2.contentWindow != null) {
            try {
              iframe2.contentWindow.location.reload();
            } catch (e) {
              console.log(e);
              iframe2.contentWindow.location.href = iframe2.src;
            }
          }
        },
        goBack: function() {
          var iframe2 = webView.iframe;
          if (iframe2 != null) {
            try {
              iframe2.contentWindow?.history.back();
            } catch (e) {
              console.log(e);
            }
          }
        },
        goForward: function() {
          var iframe2 = webView.iframe;
          if (iframe2 != null) {
            try {
              iframe2.contentWindow?.history.forward();
            } catch (e) {
              console.log(e);
            }
          }
        },
        goBackOrForward: function(steps) {
          var iframe2 = webView.iframe;
          if (iframe2 != null) {
            try {
              iframe2.contentWindow?.history.go(steps);
            } catch (e) {
              console.log(e);
            }
          }
        },
        evaluateJavascript: function(source) {
          const iframe2 = webView.iframe;
          let result = null;
          if (iframe2 != null) {
            try {
              result = JSON.stringify(iframe2.contentWindow?.eval(source));
            } catch (e) {
            }
          }
          return result;
        },
        stopLoading: function() {
          const iframe2 = webView.iframe;
          if (iframe2 != null) {
            try {
              iframe2.contentWindow?.stop();
            } catch (e) {
              console.log(e);
            }
          }
        },
        getUrl: function() {
          const iframe2 = webView.iframe;
          let url = iframe2?.src;
          try {
            url = iframe2?.contentWindow?.location.href;
          } catch (e) {
            console.log(e);
          }
          return url;
        },
        getTitle: function() {
          const iframe2 = webView.iframe;
          let title = null;
          try {
            title = iframe2?.contentDocument?.title;
          } catch (e) {
            console.log(e);
          }
          return title;
        },
        injectJavascriptFileFromUrl: function(urlFile, scriptHtmlTagAttributes) {
          const iframe2 = webView.iframe;
          try {
            const d = iframe2?.contentDocument;
            if (d == null) {
              return;
            }
            const script = d.createElement("script");
            for (const key of Object.keys(scriptHtmlTagAttributes)) {
              if (scriptHtmlTagAttributes[key] != null) {
                script[key] = scriptHtmlTagAttributes[key];
              }
            }
            if (script.id != null) {
              script.onload = function() {
                _nativeCommunication("onInjectedScriptLoaded", webView.viewId, [script.id]);
              };
              script.onerror = function() {
                _nativeCommunication("onInjectedScriptError", webView.viewId, [script.id]);
              };
            }
            script.src = urlFile;
            if (d.body != null) {
              d.body.appendChild(script);
            }
          } catch (e) {
            console.log(e);
          }
        },
        injectCSSCode: function(source) {
          const iframe2 = webView.iframe;
          try {
            const d = iframe2?.contentDocument;
            if (d == null) {
              return;
            }
            const style = d.createElement("style");
            style.innerHTML = source;
            if (d.head != null) {
              d.head.appendChild(style);
            }
          } catch (e) {
            console.log(e);
          }
        },
        injectCSSFileFromUrl: function(urlFile, cssLinkHtmlTagAttributes) {
          const iframe2 = webView.iframe;
          try {
            const d = iframe2?.contentDocument;
            if (d == null) {
              return;
            }
            const link = d.createElement("link");
            for (const key of Object.keys(cssLinkHtmlTagAttributes)) {
              if (cssLinkHtmlTagAttributes[key] != null) {
                link[key] = cssLinkHtmlTagAttributes[key];
              }
            }
            link.type = "text/css";
            var alternateStylesheet = "";
            if (cssLinkHtmlTagAttributes.alternateStylesheet) {
              alternateStylesheet = "alternate ";
            }
            link.rel = alternateStylesheet + "stylesheet";
            link.href = urlFile;
            if (d.head != null) {
              d.head.appendChild(link);
            }
          } catch (e) {
            console.log(e);
          }
        },
        scrollTo: function(x, y, animated) {
          const iframe2 = webView.iframe;
          try {
            if (animated) {
              iframe2?.contentWindow?.scrollTo({ top: y, left: x, behavior: "smooth" });
            } else {
              iframe2?.contentWindow?.scrollTo(x, y);
            }
          } catch (e) {
            console.log(e);
          }
        },
        scrollBy: function(x, y, animated) {
          const iframe2 = webView.iframe;
          try {
            if (animated) {
              iframe2?.contentWindow?.scrollBy({ top: y, left: x, behavior: "smooth" });
            } else {
              iframe2?.contentWindow?.scrollBy(x, y);
            }
          } catch (e) {
            console.log(e);
          }
        },
        printCurrentPage: function() {
          const iframe2 = webView.iframe;
          try {
            iframe2?.contentWindow?.print();
          } catch (e) {
            console.log(e);
          }
        },
        getContentHeight: function() {
          const iframe2 = webView.iframe;
          try {
            return iframe2?.contentDocument?.documentElement.scrollHeight;
          } catch (e) {
            console.log(e);
          }
          return null;
        },
        getContentWidth: function() {
          const iframe2 = webView.iframe;
          try {
            return iframe2?.contentDocument?.documentElement.scrollWidth;
          } catch (e) {
            console.log(e);
          }
          return null;
        },
        getSelectedText: function() {
          const iframe2 = webView.iframe;
          try {
            let txt;
            const w = iframe2?.contentWindow;
            if (w == null) {
              return null;
            }
            if (w.getSelection) {
              txt = w.getSelection()?.toString();
            } else if (w.document.getSelection) {
              txt = w.document.getSelection()?.toString();
            } else if (w.document.selection) {
              txt = w.document.selection.createRange().text;
            }
            return txt;
          } catch (e) {
            console.log(e);
          }
          return null;
        },
        getScrollX: function() {
          const iframe2 = webView.iframe;
          try {
            return iframe2?.contentWindow?.scrollX;
          } catch (e) {
            console.log(e);
          }
          return null;
        },
        getScrollY: function() {
          const iframe2 = webView.iframe;
          try {
            return iframe2?.contentWindow?.scrollY;
          } catch (e) {
            console.log(e);
          }
          return null;
        },
        isSecureContext: function() {
          const iframe2 = webView.iframe;
          try {
            return iframe2?.contentWindow?.isSecureContext ?? false;
          } catch (e) {
            console.log(e);
          }
          return false;
        },
        canScrollVertically: function() {
          const iframe2 = webView.iframe;
          try {
            return (iframe2?.contentDocument?.body.scrollHeight ?? 0) > (iframe2?.contentWindow?.innerHeight ?? 0);
          } catch (e) {
            console.log(e);
          }
          return false;
        },
        canScrollHorizontally: function() {
          const iframe2 = webView.iframe;
          try {
            return (iframe2?.contentDocument?.body.scrollWidth ?? 0) > (iframe2?.contentWindow?.innerWidth ?? 0);
          } catch (e) {
            console.log(e);
          }
          return false;
        },
        getSize: function() {
          const iframeContainer2 = webView.iframeContainer;
          let width = 0;
          let height = 0;
          if (iframeContainer2 != null) {
            if (iframeContainer2.style.width != null && iframeContainer2.style.width != "" && iframeContainer2.style.width.indexOf("px") > 0) {
              width = parseFloat(iframeContainer2.style.width);
            }
            if (width == null || width == 0) {
              width = iframeContainer2.getBoundingClientRect().width;
            }
            if (iframeContainer2.style.height != null && iframeContainer2.style.height != "" && iframeContainer2.style.height.indexOf("px") > 0) {
              height = parseFloat(iframeContainer2.style.height);
            }
            if (height == null || height == 0) {
              height = iframeContainer2.getBoundingClientRect().height;
            }
          }
          return {
            width,
            height
          };
        }
      };
      return webView;
    },
    getCookieExpirationDate: function(timestamp) {
      return new Date(timestamp).toUTCString();
    },
    nativeAsyncCommunication: function(method, viewId, args) {
      throw new Error("Method not implemented.");
    },
    nativeSyncCommunication: function(method, viewId, args) {
      throw new Error("Method not implemented.");
    },
    nativeCommunication: function(method, viewId, args) {
      try {
        const result = window.flutter_inappwebview_plugin.nativeSyncCommunication(method, viewId, args);
        return result != null ? JSON.parse(result) : null;
      } catch (e1) {
        try {
          const promise = window.flutter_inappwebview_plugin.nativeAsyncCommunication(method, viewId, args);
          return promise.then(function(result) {
            return result != null ? JSON.parse(result) : null;
          });
        } catch (e2) {
          return null;
        }
      }
    }
  };
  let _nativeCommunication = window.flutter_inappwebview_plugin.nativeCommunication;
})();
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vd2ViX3N1cHBvcnQvc3JjL2luZGV4LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQge1xuICBJbkFwcFdlYlZpZXcsXG4gIEluQXBwV2ViVmlld1BsdWdpbixcbiAgSW5BcHBXZWJWaWV3U2V0dGluZ3MsXG4gIEphdmFTY3JpcHRCcmlkZ2VIYW5kbGVyLFxuICBVc2VyU2NyaXB0LFxuICBVc2VyU2NyaXB0SW5qZWN0aW9uVGltZVxufSBmcm9tIFwiLi90eXBlc1wiO1xuXG5kZWNsYXJlIGdsb2JhbCB7XG4gIGludGVyZmFjZSBXaW5kb3cge1xuICAgIHRlbG9zbmV4X2luYXBwd2Vidmlld19wbHVnaW46IEluQXBwV2ViVmlld1BsdWdpbjtcbiAgICB0ZWxvc25leF9pbmFwcHdlYnZpZXc/OiBKYXZhU2NyaXB0QnJpZGdlSGFuZGxlciB8IG51bGw7XG4gICAgY29uc29sZTogQ29uc29sZTtcblxuICAgIGV2YWwoeDogc3RyaW5nKTogYW55O1xuICB9XG59XG5cbihmdW5jdGlvbiAoKSB7XG4gIGxldCBfSlNPTl9zdHJpbmdpZnkgPSB3aW5kb3cuSlNPTi5zdHJpbmdpZnk7XG4gIGxldCBfQXJyYXlfc2xpY2UgPSB3aW5kb3cuQXJyYXkucHJvdG90eXBlLnNsaWNlO1xuICBfQXJyYXlfc2xpY2UuY2FsbCA9IHdpbmRvdy5GdW5jdGlvbi5wcm90b3R5cGUuY2FsbDtcblxuICB3aW5kb3cuZmx1dHRlcl9pbmFwcHdlYnZpZXdfcGx1Z2luID0ge1xuICAgIGNyZWF0ZUZsdXR0ZXJJbkFwcFdlYlZpZXc6IGZ1bmN0aW9uICh2aWV3SWQ6IG51bWJlciB8IHN0cmluZywgaWZyYW1lOiBIVE1MSUZyYW1lRWxlbWVudCwgaWZyYW1lQ29udGFpbmVyOiBIVE1MRGl2RWxlbWVudCwgYnJpZGdlU2VjcmV0OiBzdHJpbmcpIHtcbiAgICAgIGNvbnN0IGlmcmFtZUlkID0gaWZyYW1lLmlkO1xuICAgICAgY29uc3Qgd2ViVmlldzogSW5BcHBXZWJWaWV3ID0ge1xuICAgICAgICB2aWV3SWQ6IHZpZXdJZCxcbiAgICAgICAgaWZyYW1lSWQ6IGlmcmFtZUlkLFxuICAgICAgICBpZnJhbWU6IG51bGwsXG4gICAgICAgIGlmcmFtZUNvbnRhaW5lcjogbnVsbCxcbiAgICAgICAgaXNGdWxsc2NyZWVuOiBmYWxzZSxcbiAgICAgICAgZG9jdW1lbnRUaXRsZTogbnVsbCxcbiAgICAgICAgZnVuY3Rpb25NYXA6IHt9LFxuICAgICAgICBzZXR0aW5nczoge30sXG4gICAgICAgIGphdmFTY3JpcHRCcmlkZ2VFbmFibGVkOiB0cnVlLFxuICAgICAgICBkaXNhYmxlQ29udGV4dE1lbnVIYW5kbGVyOiBmdW5jdGlvbiAoZXZlbnQ6IEV2ZW50KSB7XG4gICAgICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgICBldmVudC5zdG9wUHJvcGFnYXRpb24oKTtcbiAgICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICAgIH0sXG4gICAgICAgIHByZXBhcmU6IGZ1bmN0aW9uIChzZXR0aW5nczogSW5BcHBXZWJWaWV3U2V0dGluZ3MpIHtcbiAgICAgICAgICB3ZWJWaWV3LnNldHRpbmdzID0gc2V0dGluZ3M7XG5cbiAgICAgICAgICB3ZWJWaWV3LmphdmFTY3JpcHRCcmlkZ2VFbmFibGVkID0gd2ViVmlldy5zZXR0aW5ncy5qYXZhU2NyaXB0QnJpZGdlRW5hYmxlZCA/PyB0cnVlO1xuICAgICAgICAgIGNvbnN0IGphdmFTY3JpcHRCcmlkZ2VPcmlnaW5BbGxvd0xpc3QgPSB3ZWJWaWV3LnNldHRpbmdzLmphdmFTY3JpcHRCcmlkZ2VPcmlnaW5BbGxvd0xpc3Q7XG4gICAgICAgICAgaWYgKGphdmFTY3JpcHRCcmlkZ2VPcmlnaW5BbGxvd0xpc3QgIT0gbnVsbCAmJiAhamF2YVNjcmlwdEJyaWRnZU9yaWdpbkFsbG93TGlzdC5pbmNsdWRlcyhcIipcIikpIHtcbiAgICAgICAgICAgIGlmIChqYXZhU2NyaXB0QnJpZGdlT3JpZ2luQWxsb3dMaXN0Lmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgICAvLyBhbiBlbXB0eSBsaXN0IG1lYW5zIHRoYXQgdGhlIEphdmFTY3JpcHQgQnJpZGdlIGlzIG5vdCBhbGxvd2VkIGZvciBhbnkgb3JpZ2luLlxuICAgICAgICAgICAgICB3ZWJWaWV3LmphdmFTY3JpcHRCcmlkZ2VFbmFibGVkID0gZmFsc2U7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuXG4gICAgICAgICAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignZnVsbHNjcmVlbmNoYW5nZScsIGZ1bmN0aW9uIChldmVudDogRXZlbnQpIHtcbiAgICAgICAgICAgIC8vIGRvY3VtZW50LmZ1bGxzY3JlZW5FbGVtZW50IHdpbGwgcG9pbnQgdG8gdGhlIGVsZW1lbnQgdGhhdFxuICAgICAgICAgICAgLy8gaXMgaW4gZnVsbHNjcmVlbiBtb2RlIGlmIHRoZXJlIGlzIG9uZS4gSWYgdGhlcmUgaXNuJ3Qgb25lLFxuICAgICAgICAgICAgLy8gdGhlIHZhbHVlIG9mIHRoZSBwcm9wZXJ0eSBpcyBudWxsLlxuICAgICAgICAgICAgaWYgKGRvY3VtZW50LmZ1bGxzY3JlZW5FbGVtZW50ICYmIGRvY3VtZW50LmZ1bGxzY3JlZW5FbGVtZW50LmlkID09IGlmcmFtZUlkKSB7XG4gICAgICAgICAgICAgIHdlYlZpZXcuaXNGdWxsc2NyZWVuID0gdHJ1ZTtcbiAgICAgICAgICAgICAgX25hdGl2ZUNvbW11bmljYXRpb24oJ29uRW50ZXJGdWxsc2NyZWVuJywgdmlld0lkKTtcbiAgICAgICAgICAgIH0gZWxzZSBpZiAoIWRvY3VtZW50LmZ1bGxzY3JlZW5FbGVtZW50ICYmIHdlYlZpZXcuaXNGdWxsc2NyZWVuKSB7XG4gICAgICAgICAgICAgIHdlYlZpZXcuaXNGdWxsc2NyZWVuID0gZmFsc2U7XG4gICAgICAgICAgICAgIF9uYXRpdmVDb21tdW5pY2F0aW9uKCdvbkV4aXRGdWxsc2NyZWVuJywgdmlld0lkKTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgIHdlYlZpZXcuaXNGdWxsc2NyZWVuID0gZmFsc2U7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfSk7XG5cbiAgICAgICAgICBpZiAoaWZyYW1lICE9IG51bGwpIHtcbiAgICAgICAgICAgIHdlYlZpZXcuaWZyYW1lID0gaWZyYW1lO1xuICAgICAgICAgICAgd2ViVmlldy5pZnJhbWVDb250YWluZXIgPSBpZnJhbWVDb250YWluZXI7XG4gICAgICAgICAgICBpZnJhbWUuYWRkRXZlbnRMaXN0ZW5lcignbG9hZCcsIGZ1bmN0aW9uIChldmVudDogRXZlbnQpIHtcbiAgICAgICAgICAgICAgaWYgKGlmcmFtZS5jb250ZW50V2luZG93ID09IG51bGwpIHtcbiAgICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICBjb25zdCB1c2VyU2NyaXB0c0F0U3RhcnQgPSBfbmF0aXZlQ29tbXVuaWNhdGlvbjxVc2VyU2NyaXB0W10+KCdnZXRVc2VyT25seVNjcmlwdHNBdCcsIHZpZXdJZCwgW1VzZXJTY3JpcHRJbmplY3Rpb25UaW1lLkFUX0RPQ1VNRU5UX1NUQVJUXSk7XG4gICAgICAgICAgICAgIGNvbnN0IHVzZXJTY3JpcHRzQXRFbmQgPSBfbmF0aXZlQ29tbXVuaWNhdGlvbjxVc2VyU2NyaXB0W10+KCdnZXRVc2VyT25seVNjcmlwdHNBdCcsIHZpZXdJZCwgW1VzZXJTY3JpcHRJbmplY3Rpb25UaW1lLkFUX0RPQ1VNRU5UX0VORF0pO1xuXG4gICAgICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICAgICAgbGV0IGphdmFTY3JpcHRCcmlkZ2VFbmFibGVkID0gd2ViVmlldy5qYXZhU2NyaXB0QnJpZGdlRW5hYmxlZDtcbiAgICAgICAgICAgICAgICBpZiAoamF2YVNjcmlwdEJyaWRnZU9yaWdpbkFsbG93TGlzdCAhPSBudWxsKSB7XG4gICAgICAgICAgICAgICAgICBqYXZhU2NyaXB0QnJpZGdlRW5hYmxlZCA9IGphdmFTY3JpcHRCcmlkZ2VPcmlnaW5BbGxvd0xpc3RcbiAgICAgICAgICAgICAgICAgICAgICAubWFwKGFsbG93ZWRPcmlnaW5SdWxlID0+IG5ldyBSZWdFeHAoYWxsb3dlZE9yaWdpblJ1bGUpKVxuICAgICAgICAgICAgICAgICAgICAgIC5zb21lKChyeCkgPT4ge1xuICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuIHJ4LnRlc3QoaWZyYW1lLmNvbnRlbnRXaW5kb3chLmxvY2F0aW9uLm9yaWdpbik7XG4gICAgICAgICAgICAgICAgICAgICAgfSlcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgaWYgKGphdmFTY3JpcHRCcmlkZ2VFbmFibGVkKSB7XG4gICAgICAgICAgICAgICAgICBjb25zdCBqYXZhU2NyaXB0QnJpZGdlTmFtZSA9IF9uYXRpdmVDb21tdW5pY2F0aW9uPHN0cmluZz4oJ2dldEphdmFTY3JpcHRCcmlkZ2VOYW1lJywgdmlld0lkKTtcbiAgICAgICAgICAgICAgICAgIC8vIEB0cy1pZ25vcmVcbiAgICAgICAgICAgICAgICAgIGlmcmFtZS5jb250ZW50V2luZG93IVtqYXZhU2NyaXB0QnJpZGdlTmFtZV0gPSB7XG4gICAgICAgICAgICAgICAgICAgIGNhbGxIYW5kbGVyOiBmdW5jdGlvbiAoKSB7XG4gICAgICAgICAgICAgICAgICAgICAgbGV0IG9yaWdpbiA9ICcnO1xuICAgICAgICAgICAgICAgICAgICAgIGxldCByZXF1ZXN0VXJsID0gJyc7XG4gICAgICAgICAgICAgICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgICAgICAgICAgICAgIG9yaWdpbiA9IGlmcmFtZS5jb250ZW50V2luZG93IS5sb2NhdGlvbi5vcmlnaW47XG4gICAgICAgICAgICAgICAgICAgICAgfSBjYXRjaCAoXykge1xuICAgICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgICAgICAgICAgICAgcmVxdWVzdFVybCA9IGlmcmFtZS5jb250ZW50V2luZG93IS5sb2NhdGlvbi5ocmVmO1xuICAgICAgICAgICAgICAgICAgICAgIH0gY2F0Y2ggKF8pIHtcbiAgICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICAgICAgcmV0dXJuIF9uYXRpdmVDb21tdW5pY2F0aW9uKCdvbkNhbGxKc0hhbmRsZXInLFxuICAgICAgICAgICAgICAgICAgICAgICAgICB2aWV3SWQsXG4gICAgICAgICAgICAgICAgICAgICAgICAgIFthcmd1bWVudHNbMF0sIF9KU09OX3N0cmluZ2lmeSh7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgJ29yaWdpbic6IG9yaWdpbixcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAncmVxdWVzdFVybCc6IHJlcXVlc3RVcmwsXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgJ2lzTWFpbkZyYW1lJzogdHJ1ZSxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAnX2JyaWRnZVNlY3JldCc6IGJyaWRnZVNlY3JldCxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAnYXJncyc6IF9KU09OX3N0cmluZ2lmeShfQXJyYXlfc2xpY2UuY2FsbChhcmd1bWVudHMsIDEpKVxuICAgICAgICAgICAgICAgICAgICAgICAgICB9KV0pO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICB9IGFzIEphdmFTY3JpcHRCcmlkZ2VIYW5kbGVyO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgICAgIGNvbnNvbGUubG9nKGUpO1xuICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgZm9yIChjb25zdCB1c2VyU2NyaXB0IG9mIFsuLi51c2VyU2NyaXB0c0F0U3RhcnQsIC4uLnVzZXJTY3JpcHRzQXRFbmRdKSB7XG4gICAgICAgICAgICAgICAgbGV0IGlmU3RhdGVtZW50ID0gXCJpZiAoXCI7XG4gICAgICAgICAgICAgICAgbGV0IHNvdXJjZSA9IHVzZXJTY3JpcHQuc291cmNlO1xuICAgICAgICAgICAgICAgIGlmICh1c2VyU2NyaXB0LmFsbG93ZWRPcmlnaW5SdWxlcyAhPSBudWxsICYmICF1c2VyU2NyaXB0LmFsbG93ZWRPcmlnaW5SdWxlcy5pbmNsdWRlcyhcIipcIikpIHtcbiAgICAgICAgICAgICAgICAgIGlmICh1c2VyU2NyaXB0LmFsbG93ZWRPcmlnaW5SdWxlcy5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gcmV0dXJuIGVtcHR5IHNvdXJjZSBzdHJpbmcgaWYgYWxsb3dlZE9yaWdpblJ1bGVzIGlzIGFuIGVtcHR5IGxpc3QuXG4gICAgICAgICAgICAgICAgICAgIC8vIGFuIGVtcHR5IGxpc3QgbWVhbnMgdGhhdCB0aGlzIFVzZXJTY3JpcHQgaXMgbm90IGFsbG93ZWQgZm9yIGFueSBvcmlnaW4uXG4gICAgICAgICAgICAgICAgICAgIHNvdXJjZSA9IFwiXCI7XG4gICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICBsZXQganNSZWdFeHBBcnJheSA9IFwiW1wiO1xuICAgICAgICAgICAgICAgICAgZm9yIChjb25zdCBhbGxvd2VkT3JpZ2luUnVsZSBvZiB1c2VyU2NyaXB0LmFsbG93ZWRPcmlnaW5SdWxlcykge1xuICAgICAgICAgICAgICAgICAgICBpZiAoanNSZWdFeHBBcnJheS5sZW5ndGggPiAxKSB7XG4gICAgICAgICAgICAgICAgICAgICAganNSZWdFeHBBcnJheSArPSBcIixcIjtcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICBqc1JlZ0V4cEFycmF5ICs9IGBuZXcgUmVnRXhwKCcke2FsbG93ZWRPcmlnaW5SdWxlLnJlcGxhY2UoXCJcXCdcIiwgXCJcXFxcJ1wiKX0nKWA7XG4gICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICBpZiAoanNSZWdFeHBBcnJheS5sZW5ndGggPiAxKSB7XG4gICAgICAgICAgICAgICAgICAgIGpzUmVnRXhwQXJyYXkgKz0gXCJdXCI7XG4gICAgICAgICAgICAgICAgICAgIGlmU3RhdGVtZW50ICs9IGAke2pzUmVnRXhwQXJyYXl9LnNvbWUoZnVuY3Rpb24ocngpIHsgcmV0dXJuIHJ4LnRlc3Qod2luZG93LmxvY2F0aW9uLm9yaWdpbik7IH0pYDtcbiAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgd2ViVmlldy5ldmFsdWF0ZUphdmFzY3JpcHQoaWZTdGF0ZW1lbnQubGVuZ3RoID4gNCA/IGAke2lmU3RhdGVtZW50fSkgeyAke3NvdXJjZX0gfWAgOiBzb3VyY2UpO1xuICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgbGV0IHVybCA9IGlmcmFtZS5zcmM7XG4gICAgICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICAgICAgdXJsID0gaWZyYW1lLmNvbnRlbnRXaW5kb3cubG9jYXRpb24uaHJlZjtcbiAgICAgICAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgICAgIGNvbnNvbGUubG9nKGUpO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgIF9uYXRpdmVDb21tdW5pY2F0aW9uKCdvbkxvYWRTdGFydCcsIHZpZXdJZCwgW3VybF0pO1xuXG4gICAgICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICAgICAgY29uc3Qgb2xkTG9ncyA9IHtcbiAgICAgICAgICAgICAgICAgICdsb2cnOiBpZnJhbWUuY29udGVudFdpbmRvdy5jb25zb2xlLmxvZyxcbiAgICAgICAgICAgICAgICAgICdkZWJ1Zyc6IGlmcmFtZS5jb250ZW50V2luZG93LmNvbnNvbGUuZGVidWcsXG4gICAgICAgICAgICAgICAgICAnZXJyb3InOiBpZnJhbWUuY29udGVudFdpbmRvdy5jb25zb2xlLmVycm9yLFxuICAgICAgICAgICAgICAgICAgJ2luZm8nOiBpZnJhbWUuY29udGVudFdpbmRvdy5jb25zb2xlLmluZm8sXG4gICAgICAgICAgICAgICAgICAnd2Fybic6IGlmcmFtZS5jb250ZW50V2luZG93LmNvbnNvbGUud2FyblxuICAgICAgICAgICAgICAgIH07XG4gICAgICAgICAgICAgICAgZm9yIChjb25zdCBrIGluIG9sZExvZ3MpIHtcbiAgICAgICAgICAgICAgICAgIChmdW5jdGlvbiAob2xkTG9nKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIEB0cy1pZ25vcmVcbiAgICAgICAgICAgICAgICAgICAgaWZyYW1lLmNvbnRlbnRXaW5kb3cuY29uc29sZVtvbGRMb2ddID0gZnVuY3Rpb24gKCkge1xuICAgICAgICAgICAgICAgICAgICAgIHZhciBtZXNzYWdlID0gJyc7XG4gICAgICAgICAgICAgICAgICAgICAgZm9yICh2YXIgaSBpbiBhcmd1bWVudHMpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChtZXNzYWdlID09ICcnKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgIG1lc3NhZ2UgKz0gYXJndW1lbnRzW2ldO1xuICAgICAgICAgICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgbWVzc2FnZSArPSAnICcgKyBhcmd1bWVudHNbaV07XG4gICAgICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICAgIC8vIEB0cy1pZ25vcmVcbiAgICAgICAgICAgICAgICAgICAgICBvbGRMb2dzW29sZExvZ10uY2FsbChpZnJhbWUuY29udGVudFdpbmRvdy5jb25zb2xlLCAuLi5hcmd1bWVudHMpO1xuICAgICAgICAgICAgICAgICAgICAgIF9uYXRpdmVDb21tdW5pY2F0aW9uKCdvbkNvbnNvbGVNZXNzYWdlJywgdmlld0lkLCBbb2xkTG9nLCBtZXNzYWdlXSk7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgIH0pKGspO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgICAgIGNvbnNvbGUubG9nKGUpO1xuICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgICAgICBjb25zdCBvcmlnaW5hbFB1c2hTdGF0ZSA9IGlmcmFtZS5jb250ZW50V2luZG93Lmhpc3RvcnkucHVzaFN0YXRlO1xuICAgICAgICAgICAgICAgIGlmcmFtZS5jb250ZW50V2luZG93Lmhpc3RvcnkucHVzaFN0YXRlID0gZnVuY3Rpb24gKHN0YXRlLCB1bnVzZWQsIHVybCkge1xuICAgICAgICAgICAgICAgICAgb3JpZ2luYWxQdXNoU3RhdGUuY2FsbChpZnJhbWUuY29udGVudFdpbmRvdyEuaGlzdG9yeSwgc3RhdGUsIHVudXNlZCwgdXJsKTtcbiAgICAgICAgICAgICAgICAgIGxldCBpZnJhbWVVcmwgPSBpZnJhbWUuc3JjO1xuICAgICAgICAgICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgICAgICAgICAgaWZyYW1lVXJsID0gaWZyYW1lLmNvbnRlbnRXaW5kb3chLmxvY2F0aW9uLmhyZWY7XG4gICAgICAgICAgICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICAgICAgICAgIGNvbnNvbGUubG9nKGUpO1xuICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgX25hdGl2ZUNvbW11bmljYXRpb24oJ29uVXBkYXRlVmlzaXRlZEhpc3RvcnknLCB2aWV3SWQsIFtpZnJhbWVVcmxdKTtcbiAgICAgICAgICAgICAgICB9O1xuXG4gICAgICAgICAgICAgICAgY29uc3Qgb3JpZ2luYWxSZXBsYWNlU3RhdGUgPSBpZnJhbWUuY29udGVudFdpbmRvdy5oaXN0b3J5LnJlcGxhY2VTdGF0ZTtcbiAgICAgICAgICAgICAgICBpZnJhbWUuY29udGVudFdpbmRvdy5oaXN0b3J5LnJlcGxhY2VTdGF0ZSA9IGZ1bmN0aW9uIChzdGF0ZSwgdW51c2VkLCB1cmwpIHtcbiAgICAgICAgICAgICAgICAgIG9yaWdpbmFsUmVwbGFjZVN0YXRlLmNhbGwoaWZyYW1lLmNvbnRlbnRXaW5kb3chLmhpc3RvcnksIHN0YXRlLCB1bnVzZWQsIHVybCk7XG4gICAgICAgICAgICAgICAgICBsZXQgaWZyYW1lVXJsID0gaWZyYW1lLnNyYztcbiAgICAgICAgICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICAgICAgICAgIGlmcmFtZVVybCA9IGlmcmFtZS5jb250ZW50V2luZG93IS5sb2NhdGlvbi5ocmVmO1xuICAgICAgICAgICAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgICAgICAgICBjb25zb2xlLmxvZyhlKTtcbiAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgIF9uYXRpdmVDb21tdW5pY2F0aW9uKCdvblVwZGF0ZVZpc2l0ZWRIaXN0b3J5Jywgdmlld0lkLCBbaWZyYW1lVXJsXSk7XG4gICAgICAgICAgICAgICAgfTtcblxuICAgICAgICAgICAgICAgIGNvbnN0IG9yaWdpbmFsQ2xvc2UgPSBpZnJhbWUuY29udGVudFdpbmRvdy5jbG9zZTtcbiAgICAgICAgICAgICAgICBpZnJhbWUuY29udGVudFdpbmRvdy5jbG9zZSA9IGZ1bmN0aW9uICgpIHtcbiAgICAgICAgICAgICAgICAgIG9yaWdpbmFsQ2xvc2UuY2FsbChpZnJhbWUuY29udGVudFdpbmRvdyk7XG4gICAgICAgICAgICAgICAgICBfbmF0aXZlQ29tbXVuaWNhdGlvbignb25DbG9zZVdpbmRvdycsIHZpZXdJZCk7XG4gICAgICAgICAgICAgICAgfTtcblxuICAgICAgICAgICAgICAgIGNvbnN0IG9yaWdpbmFsT3BlbiA9IGlmcmFtZS5jb250ZW50V2luZG93Lm9wZW47XG4gICAgICAgICAgICAgICAgaWZyYW1lLmNvbnRlbnRXaW5kb3cub3BlbiA9IGZ1bmN0aW9uICh1cmwsIHRhcmdldCwgd2luZG93RmVhdHVyZXMpIHtcbiAgICAgICAgICAgICAgICAgIGNvbnN0IG5ld1dpbmRvdyA9IG9yaWdpbmFsT3Blbi5jYWxsKGlmcmFtZS5jb250ZW50V2luZG93LCAuLi5hcmd1bWVudHMpO1xuICAgICAgICAgICAgICAgICAgX25hdGl2ZUNvbW11bmljYXRpb248UHJvbWlzZTxib29sZWFuPj4oJ29uQ3JlYXRlV2luZG93Jywgdmlld0lkLCBbdXJsLCB0YXJnZXQsIHdpbmRvd0ZlYXR1cmVzXSkudGhlbihmdW5jdGlvbiAoaGFuZGxlZEJ5Q2xpZW50KSB7XG4gICAgICAgICAgICAgICAgICAgIGlmIChoYW5kbGVkQnlDbGllbnQpIHtcbiAgICAgICAgICAgICAgICAgICAgICBuZXdXaW5kb3c/LmNsb3NlKCk7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICAgICAgcmV0dXJuIG5ld1dpbmRvdztcbiAgICAgICAgICAgICAgICB9O1xuXG4gICAgICAgICAgICAgICAgY29uc3Qgb3JpZ2luYWxQcmludCA9IGlmcmFtZS5jb250ZW50V2luZG93LnByaW50O1xuICAgICAgICAgICAgICAgIGlmcmFtZS5jb250ZW50V2luZG93LnByaW50ID0gZnVuY3Rpb24gKCkge1xuICAgICAgICAgICAgICAgICAgbGV0IGlmcmFtZVVybCA9IGlmcmFtZS5zcmM7XG4gICAgICAgICAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgICAgICAgICBpZnJhbWVVcmwgPSBpZnJhbWUuY29udGVudFdpbmRvdyEubG9jYXRpb24uaHJlZjtcbiAgICAgICAgICAgICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgICAgICAgICAgY29uc29sZS5sb2coZSk7XG4gICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICBfbmF0aXZlQ29tbXVuaWNhdGlvbignb25QcmludFJlcXVlc3QnLCB2aWV3SWQsIFtpZnJhbWVVcmxdKTtcbiAgICAgICAgICAgICAgICAgIG9yaWdpbmFsUHJpbnQuY2FsbChpZnJhbWUuY29udGVudFdpbmRvdyk7XG4gICAgICAgICAgICAgICAgfTtcblxuICAgICAgICAgICAgICAgIHdlYlZpZXcuZnVuY3Rpb25NYXAgPSB7XG4gICAgICAgICAgICAgICAgICBcIndpbmRvdy5vcGVuXCI6IGlmcmFtZS5jb250ZW50V2luZG93Lm9wZW4sXG4gICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgY29uc3QgaW5pdGlhbFRpdGxlID0gaWZyYW1lLmNvbnRlbnREb2N1bWVudD8udGl0bGU7XG4gICAgICAgICAgICAgICAgY29uc3QgdGl0bGVFbCA9IGlmcmFtZS5jb250ZW50RG9jdW1lbnQ/LnF1ZXJ5U2VsZWN0b3IoJ3RpdGxlJyk7XG4gICAgICAgICAgICAgICAgd2ViVmlldy5kb2N1bWVudFRpdGxlID0gaW5pdGlhbFRpdGxlO1xuICAgICAgICAgICAgICAgIF9uYXRpdmVDb21tdW5pY2F0aW9uKCdvblRpdGxlQ2hhbmdlZCcsIHZpZXdJZCwgW2luaXRpYWxUaXRsZV0pO1xuICAgICAgICAgICAgICAgIGlmICh0aXRsZUVsICE9IG51bGwpIHtcbiAgICAgICAgICAgICAgICAgIG5ldyBNdXRhdGlvbk9ic2VydmVyKGZ1bmN0aW9uIChtdXRhdGlvbnMpIHtcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgdGl0bGUgPSAobXV0YXRpb25zWzBdLnRhcmdldCBhcyBIVE1MRWxlbWVudCkuaW5uZXJUZXh0O1xuICAgICAgICAgICAgICAgICAgICBpZiAodGl0bGUgIT0gd2ViVmlldy5kb2N1bWVudFRpdGxlKSB7XG4gICAgICAgICAgICAgICAgICAgICAgd2ViVmlldy5kb2N1bWVudFRpdGxlID0gdGl0bGU7XG4gICAgICAgICAgICAgICAgICAgICAgX25hdGl2ZUNvbW11bmljYXRpb24oJ29uVGl0bGVDaGFuZ2VkJywgdmlld0lkLCBbdGl0bGVdKTtcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgfSkub2JzZXJ2ZShcbiAgICAgICAgICAgICAgICAgICAgICB0aXRsZUVsLFxuICAgICAgICAgICAgICAgICAgICAgIHtzdWJ0cmVlOiB0cnVlLCBjaGFyYWN0ZXJEYXRhOiB0cnVlLCBjaGlsZExpc3Q6IHRydWV9XG4gICAgICAgICAgICAgICAgICApO1xuICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgIGxldCBvbGRQaXhlbFJhdGlvID0gaWZyYW1lLmNvbnRlbnRXaW5kb3cuZGV2aWNlUGl4ZWxSYXRpbztcbiAgICAgICAgICAgICAgICBpZnJhbWUuY29udGVudFdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdyZXNpemUnLCBmdW5jdGlvbiAoZSkge1xuICAgICAgICAgICAgICAgICAgY29uc3QgbmV3UGl4ZWxSYXRpbyA9IGlmcmFtZS5jb250ZW50V2luZG93IS5kZXZpY2VQaXhlbFJhdGlvO1xuICAgICAgICAgICAgICAgICAgaWYgKG5ld1BpeGVsUmF0aW8gIT09IG9sZFBpeGVsUmF0aW8pIHtcbiAgICAgICAgICAgICAgICAgICAgX25hdGl2ZUNvbW11bmljYXRpb24oJ29uWm9vbVNjYWxlQ2hhbmdlZCcsIHZpZXdJZCwgW29sZFBpeGVsUmF0aW8sIG5ld1BpeGVsUmF0aW9dKTtcbiAgICAgICAgICAgICAgICAgICAgb2xkUGl4ZWxSYXRpbyA9IG5ld1BpeGVsUmF0aW87XG4gICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfSk7XG5cbiAgICAgICAgICAgICAgICBpZnJhbWUuY29udGVudFdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdwb3BzdGF0ZScsIGZ1bmN0aW9uIChldmVudDogRXZlbnQpIHtcbiAgICAgICAgICAgICAgICAgIGxldCBpZnJhbWVVcmwgPSBpZnJhbWUuc3JjO1xuICAgICAgICAgICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgICAgICAgICAgaWZyYW1lVXJsID0gaWZyYW1lLmNvbnRlbnRXaW5kb3chLmxvY2F0aW9uLmhyZWY7XG4gICAgICAgICAgICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICAgICAgICAgIGNvbnNvbGUubG9nKGUpO1xuICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgX25hdGl2ZUNvbW11bmljYXRpb24oJ29uVXBkYXRlVmlzaXRlZEhpc3RvcnknLCB2aWV3SWQsIFtpZnJhbWVVcmxdKTtcbiAgICAgICAgICAgICAgICB9KTtcblxuICAgICAgICAgICAgICAgIGlmcmFtZS5jb250ZW50V2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ3Njcm9sbCcsIGZ1bmN0aW9uIChldmVudDogRXZlbnQpIHtcbiAgICAgICAgICAgICAgICAgIGxldCB4ID0gMDtcbiAgICAgICAgICAgICAgICAgIGxldCB5ID0gMDtcbiAgICAgICAgICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICAgICAgICAgIHggPSBpZnJhbWUuY29udGVudFdpbmRvdyEuc2Nyb2xsWDtcbiAgICAgICAgICAgICAgICAgICAgeSA9IGlmcmFtZS5jb250ZW50V2luZG93IS5zY3JvbGxZO1xuICAgICAgICAgICAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgICAgICAgICBjb25zb2xlLmxvZyhlKTtcbiAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgIF9uYXRpdmVDb21tdW5pY2F0aW9uKCdvblNjcm9sbENoYW5nZWQnLCB2aWV3SWQsIFt4LCB5XSk7XG4gICAgICAgICAgICAgICAgfSk7XG5cbiAgICAgICAgICAgICAgICAvLyBUaGUgYnJvd3NlciBzZW5kcyBhIHdoZWVsIG92ZXIgYW4gaWZyYW1lIG9ubHkgdG8gdGhlIGlmcmFtZSdzXG4gICAgICAgICAgICAgICAgLy8gZG9jdW1lbnQuIFdoZW4gYm90aCBheGVzIGFyZSBkaXNhYmxlZCwgcmVwZWF0IGl0IG9uIHRoZSBpZnJhbWVcbiAgICAgICAgICAgICAgICAvLyBlbGVtZW50LCBzbyB0aGF0IEZsdXR0ZXIgc2Nyb2xscyB3aGF0IGNvbnRhaW5zIHRoZSB3ZWIgdmlldy5cbiAgICAgICAgICAgICAgICBpZnJhbWUuY29udGVudFdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCd3aGVlbCcsIGZ1bmN0aW9uIChldmVudDogV2hlZWxFdmVudCkge1xuICAgICAgICAgICAgICAgICAgaWYgKCF3ZWJWaWV3LnNldHRpbmdzLmRpc2FibGVWZXJ0aWNhbFNjcm9sbCB8fCAhd2ViVmlldy5zZXR0aW5ncy5kaXNhYmxlSG9yaXpvbnRhbFNjcm9sbCkge1xuICAgICAgICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICAgICAgICAgICAgY29uc3QgcmVjdCA9IGlmcmFtZS5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICAgICAgICAgICAgICAgIGlmcmFtZS5kaXNwYXRjaEV2ZW50KG5ldyBXaGVlbEV2ZW50KCd3aGVlbCcsIHtcbiAgICAgICAgICAgICAgICAgICAgZGVsdGFYOiBldmVudC5kZWx0YVgsXG4gICAgICAgICAgICAgICAgICAgIGRlbHRhWTogZXZlbnQuZGVsdGFZLFxuICAgICAgICAgICAgICAgICAgICBkZWx0YVo6IGV2ZW50LmRlbHRhWixcbiAgICAgICAgICAgICAgICAgICAgZGVsdGFNb2RlOiBldmVudC5kZWx0YU1vZGUsXG4gICAgICAgICAgICAgICAgICAgIC8vIE5vdCBzdGFuZGFyZC4gRmx1dHRlciB0ZWxscyBhIG1vdXNlIGZyb20gYSB0cmFja3BhZCBieSB0aGVtLlxuICAgICAgICAgICAgICAgICAgICB3aGVlbERlbHRhWDogKGV2ZW50IGFzIGFueSkud2hlZWxEZWx0YVgsXG4gICAgICAgICAgICAgICAgICAgIHdoZWVsRGVsdGFZOiAoZXZlbnQgYXMgYW55KS53aGVlbERlbHRhWSxcbiAgICAgICAgICAgICAgICAgICAgY2xpZW50WDogcmVjdC5sZWZ0ICsgZXZlbnQuY2xpZW50WCxcbiAgICAgICAgICAgICAgICAgICAgY2xpZW50WTogcmVjdC50b3AgKyBldmVudC5jbGllbnRZLFxuICAgICAgICAgICAgICAgICAgICBjdHJsS2V5OiBldmVudC5jdHJsS2V5LFxuICAgICAgICAgICAgICAgICAgICBzaGlmdEtleTogZXZlbnQuc2hpZnRLZXksXG4gICAgICAgICAgICAgICAgICAgIGFsdEtleTogZXZlbnQuYWx0S2V5LFxuICAgICAgICAgICAgICAgICAgICBtZXRhS2V5OiBldmVudC5tZXRhS2V5LFxuICAgICAgICAgICAgICAgICAgICBidWJibGVzOiB0cnVlLFxuICAgICAgICAgICAgICAgICAgICBjYW5jZWxhYmxlOiB0cnVlLFxuICAgICAgICAgICAgICAgICAgICBjb21wb3NlZDogdHJ1ZSxcbiAgICAgICAgICAgICAgICAgIH0gYXMgV2hlZWxFdmVudEluaXQpKTtcbiAgICAgICAgICAgICAgICB9LCB7cGFzc2l2ZTogZmFsc2V9KTtcblxuICAgICAgICAgICAgICAgIGlmcmFtZS5jb250ZW50V2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ2ZvY3VzJywgZnVuY3Rpb24gKGV2ZW50OiBFdmVudCkge1xuICAgICAgICAgICAgICAgICAgX25hdGl2ZUNvbW11bmljYXRpb24oJ29uV2luZG93Rm9jdXMnLCB2aWV3SWQpO1xuICAgICAgICAgICAgICAgIH0pO1xuXG4gICAgICAgICAgICAgICAgaWZyYW1lLmNvbnRlbnRXaW5kb3cuYWRkRXZlbnRMaXN0ZW5lcignYmx1cicsIGZ1bmN0aW9uIChldmVudDogRXZlbnQpIHtcbiAgICAgICAgICAgICAgICAgIF9uYXRpdmVDb21tdW5pY2F0aW9uKCdvbldpbmRvd0JsdXInLCB2aWV3SWQpO1xuICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICAgICAgY29uc29sZS5sb2coZSk7XG4gICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgICAgIGlmICghd2ViVmlldy5zZXR0aW5ncy5qYXZhU2NyaXB0Q2FuT3BlbldpbmRvd3NBdXRvbWF0aWNhbGx5KSB7XG4gICAgICAgICAgICAgICAgICBpZnJhbWUuY29udGVudFdpbmRvdy5vcGVuID0gZnVuY3Rpb24gKCkge1xuICAgICAgICAgICAgICAgICAgICB0aHJvdyBuZXcgRXJyb3IoJ0phdmFTY3JpcHQgY2Fubm90IG9wZW4gd2luZG93cyBhdXRvbWF0aWNhbGx5Jyk7XG4gICAgICAgICAgICAgICAgICB9O1xuICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgIGlmICghd2ViVmlldy5zZXR0aW5ncy52ZXJ0aWNhbFNjcm9sbEJhckVuYWJsZWQgJiYgIXdlYlZpZXcuc2V0dGluZ3MuaG9yaXpvbnRhbFNjcm9sbEJhckVuYWJsZWQpIHtcbiAgICAgICAgICAgICAgICAgIGNvbnN0IHN0eWxlID0gaWZyYW1lLmNvbnRlbnREb2N1bWVudD8uY3JlYXRlRWxlbWVudCgnc3R5bGUnKTtcbiAgICAgICAgICAgICAgICAgIGlmIChzdHlsZSAhPSBudWxsKSB7XG4gICAgICAgICAgICAgICAgICAgIHN0eWxlLmlkID0gXCJzZXR0aW5ncy52ZXJ0aWNhbFNjcm9sbEJhckVuYWJsZWQtc2V0dGluZ3MuaG9yaXpvbnRhbFNjcm9sbEJhckVuYWJsZWRcIjtcbiAgICAgICAgICAgICAgICAgICAgc3R5bGUuaW5uZXJIVE1MID0gXCJib2R5Ojotd2Via2l0LXNjcm9sbGJhciB7IHdpZHRoOiAwcHg7IGhlaWdodDogMHB4OyB9XCI7XG4gICAgICAgICAgICAgICAgICAgIGlmcmFtZS5jb250ZW50RG9jdW1lbnQ/LmhlYWQuYXBwZW5kKHN0eWxlKTtcbiAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgICBpZiAod2ViVmlldy5zZXR0aW5ncy5kaXNhYmxlVmVydGljYWxTY3JvbGwpIHtcbiAgICAgICAgICAgICAgICAgIGNvbnN0IHN0eWxlID0gaWZyYW1lLmNvbnRlbnREb2N1bWVudD8uY3JlYXRlRWxlbWVudCgnc3R5bGUnKTtcbiAgICAgICAgICAgICAgICAgIGlmIChzdHlsZSAhPSBudWxsKSB7XG4gICAgICAgICAgICAgICAgICAgIHN0eWxlLmlkID0gXCJzZXR0aW5ncy5kaXNhYmxlVmVydGljYWxTY3JvbGxcIjtcbiAgICAgICAgICAgICAgICAgICAgc3R5bGUuaW5uZXJIVE1MID0gXCJib2R5IHsgb3ZlcmZsb3cteTogaGlkZGVuOyB9XCI7XG4gICAgICAgICAgICAgICAgICAgIGlmcmFtZS5jb250ZW50RG9jdW1lbnQ/LmhlYWQuYXBwZW5kKHN0eWxlKTtcbiAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgICBpZiAod2ViVmlldy5zZXR0aW5ncy5kaXNhYmxlSG9yaXpvbnRhbFNjcm9sbCkge1xuICAgICAgICAgICAgICAgICAgY29uc3Qgc3R5bGUgPSBpZnJhbWUuY29udGVudERvY3VtZW50Py5jcmVhdGVFbGVtZW50KCdzdHlsZScpO1xuICAgICAgICAgICAgICAgICAgaWYgKHN0eWxlICE9IG51bGwpIHtcbiAgICAgICAgICAgICAgICAgICAgc3R5bGUuaWQgPSBcInNldHRpbmdzLmRpc2FibGVIb3Jpem9udGFsU2Nyb2xsXCI7XG4gICAgICAgICAgICAgICAgICAgIHN0eWxlLmlubmVySFRNTCA9IFwiYm9keSB7IG92ZXJmbG93LXg6IGhpZGRlbjsgfVwiO1xuICAgICAgICAgICAgICAgICAgICBpZnJhbWUuY29udGVudERvY3VtZW50Py5oZWFkLmFwcGVuZChzdHlsZSk7XG4gICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgaWYgKHdlYlZpZXcuc2V0dGluZ3MuZGlzYWJsZUNvbnRleHRNZW51KSB7XG4gICAgICAgICAgICAgICAgICBpZnJhbWUuY29udGVudFdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdjb250ZXh0bWVudScsIHdlYlZpZXcuZGlzYWJsZUNvbnRleHRNZW51SGFuZGxlcik7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICAgICAgY29uc29sZS5sb2coZSk7XG4gICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICBfbmF0aXZlQ29tbXVuaWNhdGlvbignb25Mb2FkU3RvcCcsIHZpZXdJZCwgW3VybF0pO1xuXG4gICAgICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICAgICAgaWZyYW1lLmNvbnRlbnRXaW5kb3cuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoJ2ZsdXR0ZXJJbkFwcFdlYlZpZXdQbGF0Zm9ybVJlYWR5JykpO1xuICAgICAgICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICAgICAgY29uc29sZS5sb2coZSk7XG4gICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgfSk7XG4gICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgICBzZXRTZXR0aW5nczogZnVuY3Rpb24gKG5ld1NldHRpbmdzOiBJbkFwcFdlYlZpZXdTZXR0aW5ncykge1xuICAgICAgICAgIGNvbnN0IGlmcmFtZSA9IHdlYlZpZXcuaWZyYW1lO1xuICAgICAgICAgIGlmIChpZnJhbWUgPT0gbnVsbCkge1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgIH1cbiAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgaWYgKHdlYlZpZXcuc2V0dGluZ3MuamF2YVNjcmlwdENhbk9wZW5XaW5kb3dzQXV0b21hdGljYWxseSAhPSBuZXdTZXR0aW5ncy5qYXZhU2NyaXB0Q2FuT3BlbldpbmRvd3NBdXRvbWF0aWNhbGx5KSB7XG4gICAgICAgICAgICAgIGlmICghbmV3U2V0dGluZ3MuamF2YVNjcmlwdENhbk9wZW5XaW5kb3dzQXV0b21hdGljYWxseSkge1xuICAgICAgICAgICAgICAgIGlmcmFtZS5jb250ZW50V2luZG93IS5vcGVuID0gZnVuY3Rpb24gKCkge1xuICAgICAgICAgICAgICAgICAgdGhyb3cgbmV3IEVycm9yKCdKYXZhU2NyaXB0IGNhbm5vdCBvcGVuIHdpbmRvd3MgYXV0b21hdGljYWxseScpO1xuICAgICAgICAgICAgICAgIH07XG4gICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgaWZyYW1lLmNvbnRlbnRXaW5kb3chLm9wZW4gPSB3ZWJWaWV3LmZ1bmN0aW9uTWFwW1wid2luZG93Lm9wZW5cIl07XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgaWYgKHdlYlZpZXcuc2V0dGluZ3MudmVydGljYWxTY3JvbGxCYXJFbmFibGVkICE9IG5ld1NldHRpbmdzLnZlcnRpY2FsU2Nyb2xsQmFyRW5hYmxlZCAmJlxuICAgICAgICAgICAgICAgIHdlYlZpZXcuc2V0dGluZ3MuaG9yaXpvbnRhbFNjcm9sbEJhckVuYWJsZWQgIT0gbmV3U2V0dGluZ3MuaG9yaXpvbnRhbFNjcm9sbEJhckVuYWJsZWQpIHtcbiAgICAgICAgICAgICAgaWYgKCFuZXdTZXR0aW5ncy52ZXJ0aWNhbFNjcm9sbEJhckVuYWJsZWQgJiYgIW5ld1NldHRpbmdzLmhvcml6b250YWxTY3JvbGxCYXJFbmFibGVkKSB7XG4gICAgICAgICAgICAgICAgY29uc3Qgc3R5bGUgPSBpZnJhbWUuY29udGVudERvY3VtZW50Py5jcmVhdGVFbGVtZW50KCdzdHlsZScpO1xuICAgICAgICAgICAgICAgIGlmIChzdHlsZSAhPSBudWxsKSB7XG4gICAgICAgICAgICAgICAgICBzdHlsZS5pZCA9IFwic2V0dGluZ3MudmVydGljYWxTY3JvbGxCYXJFbmFibGVkLXNldHRpbmdzLmhvcml6b250YWxTY3JvbGxCYXJFbmFibGVkXCI7XG4gICAgICAgICAgICAgICAgICBzdHlsZS5pbm5lckhUTUwgPSBcImJvZHk6Oi13ZWJraXQtc2Nyb2xsYmFyIHsgd2lkdGg6IDBweDsgaGVpZ2h0OiAwcHg7IH1cIjtcbiAgICAgICAgICAgICAgICAgIGlmcmFtZS5jb250ZW50RG9jdW1lbnQ/LmhlYWQuYXBwZW5kKHN0eWxlKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgY29uc3Qgc3R5bGVFbGVtZW50ID0gaWZyYW1lLmNvbnRlbnREb2N1bWVudD8uZ2V0RWxlbWVudEJ5SWQoXCJzZXR0aW5ncy52ZXJ0aWNhbFNjcm9sbEJhckVuYWJsZWQtc2V0dGluZ3MuaG9yaXpvbnRhbFNjcm9sbEJhckVuYWJsZWRcIik7XG4gICAgICAgICAgICAgICAgaWYgKHN0eWxlRWxlbWVudCkge1xuICAgICAgICAgICAgICAgICAgc3R5bGVFbGVtZW50LnJlbW92ZSgpXG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIGlmICh3ZWJWaWV3LnNldHRpbmdzLmRpc2FibGVWZXJ0aWNhbFNjcm9sbCAhPSBuZXdTZXR0aW5ncy5kaXNhYmxlVmVydGljYWxTY3JvbGwpIHtcbiAgICAgICAgICAgICAgaWYgKG5ld1NldHRpbmdzLmRpc2FibGVWZXJ0aWNhbFNjcm9sbCkge1xuICAgICAgICAgICAgICAgIGNvbnN0IHN0eWxlID0gaWZyYW1lLmNvbnRlbnREb2N1bWVudD8uY3JlYXRlRWxlbWVudCgnc3R5bGUnKTtcbiAgICAgICAgICAgICAgICBpZiAoc3R5bGUgIT0gbnVsbCkge1xuICAgICAgICAgICAgICAgICAgc3R5bGUuaWQgPSBcInNldHRpbmdzLmRpc2FibGVWZXJ0aWNhbFNjcm9sbFwiO1xuICAgICAgICAgICAgICAgICAgc3R5bGUuaW5uZXJIVE1MID0gXCJib2R5IHsgb3ZlcmZsb3cteTogaGlkZGVuOyB9XCI7XG4gICAgICAgICAgICAgICAgICBpZnJhbWUuY29udGVudERvY3VtZW50Py5oZWFkLmFwcGVuZChzdHlsZSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIGNvbnN0IHN0eWxlRWxlbWVudCA9IGlmcmFtZS5jb250ZW50RG9jdW1lbnQ/LmdldEVsZW1lbnRCeUlkKFwic2V0dGluZ3MuZGlzYWJsZVZlcnRpY2FsU2Nyb2xsXCIpO1xuICAgICAgICAgICAgICAgIGlmIChzdHlsZUVsZW1lbnQpIHtcbiAgICAgICAgICAgICAgICAgIHN0eWxlRWxlbWVudC5yZW1vdmUoKVxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICBpZiAod2ViVmlldy5zZXR0aW5ncy5kaXNhYmxlSG9yaXpvbnRhbFNjcm9sbCAhPSBuZXdTZXR0aW5ncy5kaXNhYmxlSG9yaXpvbnRhbFNjcm9sbCkge1xuICAgICAgICAgICAgICBpZiAobmV3U2V0dGluZ3MuZGlzYWJsZUhvcml6b250YWxTY3JvbGwpIHtcbiAgICAgICAgICAgICAgICBjb25zdCBzdHlsZSA9IGlmcmFtZS5jb250ZW50RG9jdW1lbnQ/LmNyZWF0ZUVsZW1lbnQoJ3N0eWxlJyk7XG4gICAgICAgICAgICAgICAgaWYgKHN0eWxlICE9IG51bGwpIHtcbiAgICAgICAgICAgICAgICAgIHN0eWxlLmlkID0gXCJzZXR0aW5ncy5kaXNhYmxlSG9yaXpvbnRhbFNjcm9sbFwiO1xuICAgICAgICAgICAgICAgICAgc3R5bGUuaW5uZXJIVE1MID0gXCJib2R5IHsgb3ZlcmZsb3cteDogaGlkZGVuOyB9XCI7XG4gICAgICAgICAgICAgICAgICBpZnJhbWUuY29udGVudERvY3VtZW50Py5oZWFkLmFwcGVuZChzdHlsZSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIGNvbnN0IHN0eWxlRWxlbWVudCA9IGlmcmFtZS5jb250ZW50RG9jdW1lbnQ/LmdldEVsZW1lbnRCeUlkKFwic2V0dGluZ3MuZGlzYWJsZUhvcml6b250YWxTY3JvbGxcIik7XG4gICAgICAgICAgICAgICAgaWYgKHN0eWxlRWxlbWVudCkge1xuICAgICAgICAgICAgICAgICAgc3R5bGVFbGVtZW50LnJlbW92ZSgpXG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIGlmICh3ZWJWaWV3LnNldHRpbmdzLmRpc2FibGVDb250ZXh0TWVudSAhPSBuZXdTZXR0aW5ncy5kaXNhYmxlQ29udGV4dE1lbnUpIHtcbiAgICAgICAgICAgICAgaWYgKG5ld1NldHRpbmdzLmRpc2FibGVDb250ZXh0TWVudSkge1xuICAgICAgICAgICAgICAgIGlmcmFtZS5jb250ZW50V2luZG93Py5hZGRFdmVudExpc3RlbmVyKCdjb250ZXh0bWVudScsIHdlYlZpZXcuZGlzYWJsZUNvbnRleHRNZW51SGFuZGxlcik7XG4gICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgaWZyYW1lLmNvbnRlbnRXaW5kb3c/LnJlbW92ZUV2ZW50TGlzdGVuZXIoJ2NvbnRleHRtZW51Jywgd2ViVmlldy5kaXNhYmxlQ29udGV4dE1lbnVIYW5kbGVyKTtcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgIGNvbnNvbGUubG9nKGUpO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIHdlYlZpZXcuc2V0dGluZ3MgPSBuZXdTZXR0aW5ncztcbiAgICAgICAgfSxcbiAgICAgICAgcmVsb2FkOiBmdW5jdGlvbiAoKSB7XG4gICAgICAgICAgdmFyIGlmcmFtZSA9IHdlYlZpZXcuaWZyYW1lO1xuICAgICAgICAgIGlmIChpZnJhbWUgIT0gbnVsbCAmJiBpZnJhbWUuY29udGVudFdpbmRvdyAhPSBudWxsKSB7XG4gICAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgICBpZnJhbWUuY29udGVudFdpbmRvdy5sb2NhdGlvbi5yZWxvYWQoKTtcbiAgICAgICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgICAgY29uc29sZS5sb2coZSk7XG4gICAgICAgICAgICAgIGlmcmFtZS5jb250ZW50V2luZG93LmxvY2F0aW9uLmhyZWYgPSBpZnJhbWUuc3JjO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfSxcbiAgICAgICAgZ29CYWNrOiBmdW5jdGlvbiAoKSB7XG4gICAgICAgICAgdmFyIGlmcmFtZSA9IHdlYlZpZXcuaWZyYW1lO1xuICAgICAgICAgIGlmIChpZnJhbWUgIT0gbnVsbCkge1xuICAgICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgICAgaWZyYW1lLmNvbnRlbnRXaW5kb3c/Lmhpc3RvcnkuYmFjaygpO1xuICAgICAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgICBjb25zb2xlLmxvZyhlKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIH0sXG4gICAgICAgIGdvRm9yd2FyZDogZnVuY3Rpb24gKCkge1xuICAgICAgICAgIHZhciBpZnJhbWUgPSB3ZWJWaWV3LmlmcmFtZTtcbiAgICAgICAgICBpZiAoaWZyYW1lICE9IG51bGwpIHtcbiAgICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICAgIGlmcmFtZS5jb250ZW50V2luZG93Py5oaXN0b3J5LmZvcndhcmQoKTtcbiAgICAgICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgICAgY29uc29sZS5sb2coZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgICBnb0JhY2tPckZvcndhcmQ6IGZ1bmN0aW9uIChzdGVwcykge1xuICAgICAgICAgIHZhciBpZnJhbWUgPSB3ZWJWaWV3LmlmcmFtZTtcbiAgICAgICAgICBpZiAoaWZyYW1lICE9IG51bGwpIHtcbiAgICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICAgIGlmcmFtZS5jb250ZW50V2luZG93Py5oaXN0b3J5LmdvKHN0ZXBzKTtcbiAgICAgICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgICAgY29uc29sZS5sb2coZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgICBldmFsdWF0ZUphdmFzY3JpcHQ6IGZ1bmN0aW9uIChzb3VyY2UpIHtcbiAgICAgICAgICBjb25zdCBpZnJhbWUgPSB3ZWJWaWV3LmlmcmFtZTtcbiAgICAgICAgICBsZXQgcmVzdWx0ID0gbnVsbDtcbiAgICAgICAgICBpZiAoaWZyYW1lICE9IG51bGwpIHtcbiAgICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICAgIHJlc3VsdCA9IEpTT04uc3RyaW5naWZ5KGlmcmFtZS5jb250ZW50V2luZG93Py5ldmFsKHNvdXJjZSkpO1xuICAgICAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgICByZXR1cm4gcmVzdWx0O1xuICAgICAgICB9LFxuICAgICAgICBzdG9wTG9hZGluZzogZnVuY3Rpb24gKCkge1xuICAgICAgICAgIGNvbnN0IGlmcmFtZSA9IHdlYlZpZXcuaWZyYW1lO1xuICAgICAgICAgIGlmIChpZnJhbWUgIT0gbnVsbCkge1xuICAgICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgICAgaWZyYW1lLmNvbnRlbnRXaW5kb3c/LnN0b3AoKTtcbiAgICAgICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgICAgY29uc29sZS5sb2coZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgICBnZXRVcmw6IGZ1bmN0aW9uICgpIHtcbiAgICAgICAgICBjb25zdCBpZnJhbWUgPSB3ZWJWaWV3LmlmcmFtZTtcbiAgICAgICAgICBsZXQgdXJsID0gaWZyYW1lPy5zcmM7XG4gICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIHVybCA9IGlmcmFtZT8uY29udGVudFdpbmRvdz8ubG9jYXRpb24uaHJlZjtcbiAgICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICBjb25zb2xlLmxvZyhlKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgcmV0dXJuIHVybDtcbiAgICAgICAgfSxcbiAgICAgICAgZ2V0VGl0bGU6IGZ1bmN0aW9uICgpIHtcbiAgICAgICAgICBjb25zdCBpZnJhbWUgPSB3ZWJWaWV3LmlmcmFtZTtcbiAgICAgICAgICBsZXQgdGl0bGUgPSBudWxsO1xuICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICB0aXRsZSA9IGlmcmFtZT8uY29udGVudERvY3VtZW50Py50aXRsZTtcbiAgICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICBjb25zb2xlLmxvZyhlKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgcmV0dXJuIHRpdGxlO1xuICAgICAgICB9LFxuICAgICAgICBpbmplY3RKYXZhc2NyaXB0RmlsZUZyb21Vcmw6IGZ1bmN0aW9uICh1cmxGaWxlLCBzY3JpcHRIdG1sVGFnQXR0cmlidXRlcykge1xuICAgICAgICAgIGNvbnN0IGlmcmFtZSA9IHdlYlZpZXcuaWZyYW1lO1xuICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICBjb25zdCBkID0gaWZyYW1lPy5jb250ZW50RG9jdW1lbnQ7XG4gICAgICAgICAgICBpZiAoZCA9PSBudWxsKSB7XG4gICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGNvbnN0IHNjcmlwdCA9IGQuY3JlYXRlRWxlbWVudCgnc2NyaXB0Jyk7XG4gICAgICAgICAgICBmb3IgKGNvbnN0IGtleSBvZiBPYmplY3Qua2V5cyhzY3JpcHRIdG1sVGFnQXR0cmlidXRlcykpIHtcbiAgICAgICAgICAgICAgaWYgKHNjcmlwdEh0bWxUYWdBdHRyaWJ1dGVzW2tleV0gIT0gbnVsbCkge1xuICAgICAgICAgICAgICAgIC8vIEB0cy1pZ25vcmVcbiAgICAgICAgICAgICAgICBzY3JpcHRba2V5XSA9IHNjcmlwdEh0bWxUYWdBdHRyaWJ1dGVzW2tleV07XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGlmIChzY3JpcHQuaWQgIT0gbnVsbCkge1xuICAgICAgICAgICAgICBzY3JpcHQub25sb2FkID0gZnVuY3Rpb24gKCkge1xuICAgICAgICAgICAgICAgIF9uYXRpdmVDb21tdW5pY2F0aW9uKCdvbkluamVjdGVkU2NyaXB0TG9hZGVkJywgd2ViVmlldy52aWV3SWQsIFtzY3JpcHQuaWRdKTtcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICBzY3JpcHQub25lcnJvciA9IGZ1bmN0aW9uICgpIHtcbiAgICAgICAgICAgICAgICBfbmF0aXZlQ29tbXVuaWNhdGlvbignb25JbmplY3RlZFNjcmlwdEVycm9yJywgd2ViVmlldy52aWV3SWQsIFtzY3JpcHQuaWRdKTtcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgICAgc2NyaXB0LnNyYyA9IHVybEZpbGU7XG4gICAgICAgICAgICBpZiAoZC5ib2R5ICE9IG51bGwpIHtcbiAgICAgICAgICAgICAgZC5ib2R5LmFwcGVuZENoaWxkKHNjcmlwdCk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgY29uc29sZS5sb2coZSk7XG4gICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgICBpbmplY3RDU1NDb2RlOiBmdW5jdGlvbiAoc291cmNlKSB7XG4gICAgICAgICAgY29uc3QgaWZyYW1lID0gd2ViVmlldy5pZnJhbWU7XG4gICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIGNvbnN0IGQgPSBpZnJhbWU/LmNvbnRlbnREb2N1bWVudDtcbiAgICAgICAgICAgIGlmIChkID09IG51bGwpIHtcbiAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgY29uc3Qgc3R5bGUgPSBkLmNyZWF0ZUVsZW1lbnQoJ3N0eWxlJyk7XG4gICAgICAgICAgICBzdHlsZS5pbm5lckhUTUwgPSBzb3VyY2U7XG4gICAgICAgICAgICBpZiAoZC5oZWFkICE9IG51bGwpIHtcbiAgICAgICAgICAgICAgZC5oZWFkLmFwcGVuZENoaWxkKHN0eWxlKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICBjb25zb2xlLmxvZyhlKTtcbiAgICAgICAgICB9XG4gICAgICAgIH0sXG4gICAgICAgIGluamVjdENTU0ZpbGVGcm9tVXJsOiBmdW5jdGlvbiAodXJsRmlsZSwgY3NzTGlua0h0bWxUYWdBdHRyaWJ1dGVzKSB7XG4gICAgICAgICAgY29uc3QgaWZyYW1lID0gd2ViVmlldy5pZnJhbWU7XG4gICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIGNvbnN0IGQgPSBpZnJhbWU/LmNvbnRlbnREb2N1bWVudDtcbiAgICAgICAgICAgIGlmIChkID09IG51bGwpIHtcbiAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgY29uc3QgbGluayA9IGQuY3JlYXRlRWxlbWVudCgnbGluaycpO1xuICAgICAgICAgICAgZm9yIChjb25zdCBrZXkgb2YgT2JqZWN0LmtleXMoY3NzTGlua0h0bWxUYWdBdHRyaWJ1dGVzKSkge1xuICAgICAgICAgICAgICBpZiAoY3NzTGlua0h0bWxUYWdBdHRyaWJ1dGVzW2tleV0gIT0gbnVsbCkge1xuICAgICAgICAgICAgICAgIC8vIEB0cy1pZ25vcmVcbiAgICAgICAgICAgICAgICBsaW5rW2tleV0gPSBjc3NMaW5rSHRtbFRhZ0F0dHJpYnV0ZXNba2V5XTtcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgICAgbGluay50eXBlID0gJ3RleHQvY3NzJztcbiAgICAgICAgICAgIHZhciBhbHRlcm5hdGVTdHlsZXNoZWV0ID0gXCJcIjtcbiAgICAgICAgICAgIGlmIChjc3NMaW5rSHRtbFRhZ0F0dHJpYnV0ZXMuYWx0ZXJuYXRlU3R5bGVzaGVldCkge1xuICAgICAgICAgICAgICBhbHRlcm5hdGVTdHlsZXNoZWV0ID0gXCJhbHRlcm5hdGUgXCI7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBsaW5rLnJlbCA9IGFsdGVybmF0ZVN0eWxlc2hlZXQgKyBcInN0eWxlc2hlZXRcIjtcbiAgICAgICAgICAgIGxpbmsuaHJlZiA9IHVybEZpbGU7XG4gICAgICAgICAgICBpZiAoZC5oZWFkICE9IG51bGwpIHtcbiAgICAgICAgICAgICAgZC5oZWFkLmFwcGVuZENoaWxkKGxpbmspO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgIGNvbnNvbGUubG9nKGUpO1xuICAgICAgICAgIH1cbiAgICAgICAgfSxcbiAgICAgICAgc2Nyb2xsVG86IGZ1bmN0aW9uICh4LCB5LCBhbmltYXRlZCkge1xuICAgICAgICAgIGNvbnN0IGlmcmFtZSA9IHdlYlZpZXcuaWZyYW1lO1xuICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICBpZiAoYW5pbWF0ZWQpIHtcbiAgICAgICAgICAgICAgaWZyYW1lPy5jb250ZW50V2luZG93Py5zY3JvbGxUbyh7dG9wOiB5LCBsZWZ0OiB4LCBiZWhhdmlvcjogJ3Ntb290aCd9KTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgIGlmcmFtZT8uY29udGVudFdpbmRvdz8uc2Nyb2xsVG8oeCwgeSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgY29uc29sZS5sb2coZSk7XG4gICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgICBzY3JvbGxCeTogZnVuY3Rpb24gKHgsIHksIGFuaW1hdGVkKSB7XG4gICAgICAgICAgY29uc3QgaWZyYW1lID0gd2ViVmlldy5pZnJhbWU7XG4gICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIGlmIChhbmltYXRlZCkge1xuICAgICAgICAgICAgICBpZnJhbWU/LmNvbnRlbnRXaW5kb3c/LnNjcm9sbEJ5KHt0b3A6IHksIGxlZnQ6IHgsIGJlaGF2aW9yOiAnc21vb3RoJ30pO1xuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgaWZyYW1lPy5jb250ZW50V2luZG93Py5zY3JvbGxCeSh4LCB5KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICBjb25zb2xlLmxvZyhlKTtcbiAgICAgICAgICB9XG4gICAgICAgIH0sXG4gICAgICAgIHByaW50Q3VycmVudFBhZ2U6IGZ1bmN0aW9uICgpIHtcbiAgICAgICAgICBjb25zdCBpZnJhbWUgPSB3ZWJWaWV3LmlmcmFtZTtcbiAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgaWZyYW1lPy5jb250ZW50V2luZG93Py5wcmludCgpO1xuICAgICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgIGNvbnNvbGUubG9nKGUpO1xuICAgICAgICAgIH1cbiAgICAgICAgfSxcbiAgICAgICAgZ2V0Q29udGVudEhlaWdodDogZnVuY3Rpb24gKCkge1xuICAgICAgICAgIGNvbnN0IGlmcmFtZSA9IHdlYlZpZXcuaWZyYW1lO1xuICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICByZXR1cm4gaWZyYW1lPy5jb250ZW50RG9jdW1lbnQ/LmRvY3VtZW50RWxlbWVudC5zY3JvbGxIZWlnaHQ7XG4gICAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgY29uc29sZS5sb2coZSk7XG4gICAgICAgICAgfVxuICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICB9LFxuICAgICAgICBnZXRDb250ZW50V2lkdGg6IGZ1bmN0aW9uICgpIHtcbiAgICAgICAgICBjb25zdCBpZnJhbWUgPSB3ZWJWaWV3LmlmcmFtZTtcbiAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgcmV0dXJuIGlmcmFtZT8uY29udGVudERvY3VtZW50Py5kb2N1bWVudEVsZW1lbnQuc2Nyb2xsV2lkdGg7XG4gICAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgY29uc29sZS5sb2coZSk7XG4gICAgICAgICAgfVxuICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICB9LFxuICAgICAgICBnZXRTZWxlY3RlZFRleHQ6IGZ1bmN0aW9uICgpIHtcbiAgICAgICAgICBjb25zdCBpZnJhbWUgPSB3ZWJWaWV3LmlmcmFtZTtcbiAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgbGV0IHR4dDtcbiAgICAgICAgICAgIGNvbnN0IHcgPSBpZnJhbWU/LmNvbnRlbnRXaW5kb3c7XG4gICAgICAgICAgICBpZiAodyA9PSBudWxsKSB7XG4gICAgICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgaWYgKHcuZ2V0U2VsZWN0aW9uKSB7XG4gICAgICAgICAgICAgIHR4dCA9IHcuZ2V0U2VsZWN0aW9uKCk/LnRvU3RyaW5nKCk7XG4gICAgICAgICAgICB9IGVsc2UgaWYgKHcuZG9jdW1lbnQuZ2V0U2VsZWN0aW9uKSB7XG4gICAgICAgICAgICAgIHR4dCA9IHcuZG9jdW1lbnQuZ2V0U2VsZWN0aW9uKCk/LnRvU3RyaW5nKCk7XG4gICAgICAgICAgICAgIC8vIEB0cy1pZ25vcmVcbiAgICAgICAgICAgIH0gZWxzZSBpZiAody5kb2N1bWVudC5zZWxlY3Rpb24pIHtcbiAgICAgICAgICAgICAgLy8gQHRzLWlnbm9yZVxuICAgICAgICAgICAgICB0eHQgPSB3LmRvY3VtZW50LnNlbGVjdGlvbi5jcmVhdGVSYW5nZSgpLnRleHQ7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICByZXR1cm4gdHh0O1xuICAgICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgIGNvbnNvbGUubG9nKGUpO1xuICAgICAgICAgIH1cbiAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgfSxcbiAgICAgICAgZ2V0U2Nyb2xsWDogZnVuY3Rpb24gKCkge1xuICAgICAgICAgIGNvbnN0IGlmcmFtZSA9IHdlYlZpZXcuaWZyYW1lO1xuICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICByZXR1cm4gaWZyYW1lPy5jb250ZW50V2luZG93Py5zY3JvbGxYO1xuICAgICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgIGNvbnNvbGUubG9nKGUpO1xuICAgICAgICAgIH1cbiAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgfSxcbiAgICAgICAgZ2V0U2Nyb2xsWTogZnVuY3Rpb24gKCkge1xuICAgICAgICAgIGNvbnN0IGlmcmFtZSA9IHdlYlZpZXcuaWZyYW1lO1xuICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICByZXR1cm4gaWZyYW1lPy5jb250ZW50V2luZG93Py5zY3JvbGxZO1xuICAgICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgIGNvbnNvbGUubG9nKGUpO1xuICAgICAgICAgIH1cbiAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgfSxcbiAgICAgICAgaXNTZWN1cmVDb250ZXh0OiBmdW5jdGlvbiAoKSB7XG4gICAgICAgICAgY29uc3QgaWZyYW1lID0gd2ViVmlldy5pZnJhbWU7XG4gICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIHJldHVybiBpZnJhbWU/LmNvbnRlbnRXaW5kb3c/LmlzU2VjdXJlQ29udGV4dCA/PyBmYWxzZTtcbiAgICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICBjb25zb2xlLmxvZyhlKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgICB9LFxuICAgICAgICBjYW5TY3JvbGxWZXJ0aWNhbGx5OiBmdW5jdGlvbiAoKSB7XG4gICAgICAgICAgY29uc3QgaWZyYW1lID0gd2ViVmlldy5pZnJhbWU7XG4gICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIHJldHVybiAoaWZyYW1lPy5jb250ZW50RG9jdW1lbnQ/LmJvZHkuc2Nyb2xsSGVpZ2h0ID8/IDApID4gKGlmcmFtZT8uY29udGVudFdpbmRvdz8uaW5uZXJIZWlnaHQgPz8gMCk7XG4gICAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgY29uc29sZS5sb2coZSk7XG4gICAgICAgICAgfVxuICAgICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgICAgfSxcbiAgICAgICAgY2FuU2Nyb2xsSG9yaXpvbnRhbGx5OiBmdW5jdGlvbiAoKSB7XG4gICAgICAgICAgY29uc3QgaWZyYW1lID0gd2ViVmlldy5pZnJhbWU7XG4gICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIHJldHVybiAoaWZyYW1lPy5jb250ZW50RG9jdW1lbnQ/LmJvZHkuc2Nyb2xsV2lkdGggPz8gMCkgPiAoaWZyYW1lPy5jb250ZW50V2luZG93Py5pbm5lcldpZHRoID8/IDApO1xuICAgICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgIGNvbnNvbGUubG9nKGUpO1xuICAgICAgICAgIH1cbiAgICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICAgIH0sXG4gICAgICAgIGdldFNpemU6IGZ1bmN0aW9uICgpIHtcbiAgICAgICAgICBjb25zdCBpZnJhbWVDb250YWluZXIgPSB3ZWJWaWV3LmlmcmFtZUNvbnRhaW5lcjtcbiAgICAgICAgICBsZXQgd2lkdGggPSAwLjA7XG4gICAgICAgICAgbGV0IGhlaWdodCA9IDAuMDtcbiAgICAgICAgICBpZiAoaWZyYW1lQ29udGFpbmVyICE9IG51bGwpIHtcbiAgICAgICAgICAgIGlmIChpZnJhbWVDb250YWluZXIuc3R5bGUud2lkdGggIT0gbnVsbCAmJiBpZnJhbWVDb250YWluZXIuc3R5bGUud2lkdGggIT0gJycgJiYgaWZyYW1lQ29udGFpbmVyLnN0eWxlLndpZHRoLmluZGV4T2YoJ3B4JykgPiAwKSB7XG4gICAgICAgICAgICAgIHdpZHRoID0gcGFyc2VGbG9hdChpZnJhbWVDb250YWluZXIuc3R5bGUud2lkdGgpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgaWYgKHdpZHRoID09IG51bGwgfHwgd2lkdGggPT0gMC4wKSB7XG4gICAgICAgICAgICAgIHdpZHRoID0gaWZyYW1lQ29udGFpbmVyLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpLndpZHRoO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgaWYgKGlmcmFtZUNvbnRhaW5lci5zdHlsZS5oZWlnaHQgIT0gbnVsbCAmJiBpZnJhbWVDb250YWluZXIuc3R5bGUuaGVpZ2h0ICE9ICcnICYmIGlmcmFtZUNvbnRhaW5lci5zdHlsZS5oZWlnaHQuaW5kZXhPZigncHgnKSA+IDApIHtcbiAgICAgICAgICAgICAgaGVpZ2h0ID0gcGFyc2VGbG9hdChpZnJhbWVDb250YWluZXIuc3R5bGUuaGVpZ2h0KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGlmIChoZWlnaHQgPT0gbnVsbCB8fCBoZWlnaHQgPT0gMC4wKSB7XG4gICAgICAgICAgICAgIGhlaWdodCA9IGlmcmFtZUNvbnRhaW5lci5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKS5oZWlnaHQ7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICB3aWR0aDogd2lkdGgsXG4gICAgICAgICAgICBoZWlnaHQ6IGhlaWdodFxuICAgICAgICAgIH07XG4gICAgICAgIH1cbiAgICAgIH07XG5cbiAgICAgIHJldHVybiB3ZWJWaWV3O1xuICAgIH0sXG4gICAgZ2V0Q29va2llRXhwaXJhdGlvbkRhdGU6IGZ1bmN0aW9uICh0aW1lc3RhbXA6IG51bWJlcikge1xuICAgICAgcmV0dXJuIChuZXcgRGF0ZSh0aW1lc3RhbXApKS50b1VUQ1N0cmluZygpO1xuICAgIH0sXG4gICAgbmF0aXZlQXN5bmNDb21tdW5pY2F0aW9uOiBmdW5jdGlvbiAobWV0aG9kOiBzdHJpbmcsIHZpZXdJZDogbnVtYmVyIHwgc3RyaW5nLCBhcmdzPzogYW55W10pIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihcIk1ldGhvZCBub3QgaW1wbGVtZW50ZWQuXCIpO1xuICAgIH0sXG4gICAgbmF0aXZlU3luY0NvbW11bmljYXRpb246IGZ1bmN0aW9uIChtZXRob2Q6IHN0cmluZywgdmlld0lkOiBudW1iZXIgfCBzdHJpbmcsIGFyZ3M/OiBhbnlbXSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKFwiTWV0aG9kIG5vdCBpbXBsZW1lbnRlZC5cIik7XG4gICAgfSxcbiAgICBuYXRpdmVDb21tdW5pY2F0aW9uOiBmdW5jdGlvbiAobWV0aG9kOiBzdHJpbmcsIHZpZXdJZDogbnVtYmVyIHwgc3RyaW5nLCBhcmdzPzogYW55W10pIHtcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IHJlc3VsdCA9IHdpbmRvdy5mbHV0dGVyX2luYXBwd2Vidmlld19wbHVnaW4ubmF0aXZlU3luY0NvbW11bmljYXRpb24obWV0aG9kLCB2aWV3SWQsIGFyZ3MpO1xuICAgICAgICByZXR1cm4gcmVzdWx0ICE9IG51bGwgPyBKU09OLnBhcnNlKHJlc3VsdCkgOiBudWxsO1xuICAgICAgfSBjYXRjaCAoZTEpIHtcbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICBjb25zdCBwcm9taXNlID0gd2luZG93LmZsdXR0ZXJfaW5hcHB3ZWJ2aWV3X3BsdWdpbi5uYXRpdmVBc3luY0NvbW11bmljYXRpb24obWV0aG9kLCB2aWV3SWQsIGFyZ3MpO1xuICAgICAgICAgIHJldHVybiBwcm9taXNlLnRoZW4oZnVuY3Rpb24gKHJlc3VsdCkge1xuICAgICAgICAgICAgcmV0dXJuIHJlc3VsdCAhPSBudWxsID8gSlNPTi5wYXJzZShyZXN1bHQpIDogbnVsbDtcbiAgICAgICAgICB9KTtcbiAgICAgICAgfSBjYXRjaCAoZTIpIHtcbiAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0sXG4gIH07XG5cbiAgbGV0IF9uYXRpdmVDb21tdW5pY2F0aW9uID0gd2luZG93LmZsdXR0ZXJfaW5hcHB3ZWJ2aWV3X3BsdWdpbi5uYXRpdmVDb21tdW5pY2F0aW9uO1xufSkoKTsiXSwKICAibWFwcGluZ3MiOiAiO0NBbUJDLFdBQVk7QUFDWCxNQUFJLGtCQUFrQixPQUFPLEtBQUs7QUFDbEMsTUFBSSxlQUFlLE9BQU8sTUFBTSxVQUFVO0FBQzFDLGVBQWEsT0FBTyxPQUFPLFNBQVMsVUFBVTtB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QUFLO0FBQUEsWUFDaEQ7QUFDQSxnQkFBSSxTQUFTLFFBQVEsU0FBUyxHQUFLO0FBQ2pDLHNCQUFRQSxpQkFBZ0Isc0JBQXNCLEVBQUU7QUFBQSxZQUNsRDtBQUNBLGdCQUFJQSxpQkFBZ0IsTUFBTSxVQUFVLFFBQVFBLGlCQUFnQixNQUFNLFVBQVUsTUFBTUEsaUJBQWdCLE1BQU0sT0FBTyxRQUFRLElBQUksSUFBSSxHQUFHO0FBQ2hJLHVCQUFTLFdBQVdBLGlCQUFnQixNQUFNLE1BQU07QUFBQSxZQUNsRDtBQUNBLGdCQUFJLFVBQVUsUUFBUSxVQUFVLEdBQUs7QUFDbkMsdUJBQVNBLGlCQUFnQixzQkFBc0IsRUFBRTtBQUFBLFlBQ25EO0FBQUEsVUFDRjtBQUNBLGlCQUFPO0FBQUEsWUFDTDtBQUFBLFlBQ0E7QUFBQSxVQUNGO0FBQUEsUUFDRjtBQUFBLE1BQ0Y7QUFFQSxhQUFPO0FBQUEsSUFDVDtBQUFBLElBQ0EseUJBQXlCLFNBQVUsV0FBbUI7QUFDcEQsYUFBUSxJQUFJLEtBQUssU0FBUyxFQUFHLFlBQVk7QUFBQSxJQUMzQztBQUFBLElBQ0EsMEJBQTBCLFNBQVUsUUFBZ0IsUUFBeUIsTUFBYztBQUN6RixZQUFNLElBQUksTUFBTSx5QkFBeUI7QUFBQSxJQUMzQztBQUFBLElBQ0EseUJBQXlCLFNBQVUsUUFBZ0IsUUFBeUIsTUFBYztBQUN4RixZQUFNLElBQUksTUFBTSx5QkFBeUI7QUFBQSxJQUMzQztBQUFBLElBQ0EscUJBQXFCLFNBQVUsUUFBZ0IsUUFBeUIsTUFBYztBQUNwRixVQUFJO0FBQ0YsY0FBTSxTQUFTLE9BQU8sNEJBQTRCLHdCQUF3QixRQUFRLFFBQVEsSUFBSTtBQUM5RixlQUFPLFVBQVUsT0FBTyxLQUFLLE1BQU0sTUFBTSxJQUFJO0FBQUEsTUFDL0MsU0FBUyxJQUFJO0FBQ1gsWUFBSTtBQUNGLGdCQUFNLFVBQVUsT0FBTyw0QkFBNEIseUJBQXlCLFFBQVEsUUFBUSxJQUFJO0FBQ2hHLGlCQUFPLFFBQVEsS0FBSyxTQUFVLFFBQVE7QUFDcEMsbUJBQU8sVUFBVSxPQUFPLEtBQUssTUFBTSxNQUFNLElBQUk7QUFBQSxVQUMvQyxDQUFDO0FBQUEsUUFDSCxTQUFTLElBQUk7QUFDWCxpQkFBTztBQUFBLFFBQ1Q7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFFQSxNQUFJLHVCQUF1QixPQUFPLDRCQUE0QjtBQUNoRSxHQUFHOyIsCiAgIm5hbWVzIjogWyJ1cmwiLCAiZXZlbnQiLCAiaWZyYW1lIiwgImlmcmFtZUNvbnRhaW5lciJdCn0K
