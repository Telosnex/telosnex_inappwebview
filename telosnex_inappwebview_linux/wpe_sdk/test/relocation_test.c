// Loads a page with the headless WPEPlatform and runs JavaScript in it. A
// pass shows that WebKit started WPEWebProcess and WPENetworkProcess from
// the SDK that the test links, at whatever path it is extracted to.
//
// Prints the helper path that WebKit used, from /proc of the web process.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <wpe/webkit.h>
#include <wpe/headless/wpe-headless.h>

static GMainLoop* loop;
static int status = 1;

// Run against the built SDK, not the distro WebKit. An unpatched WPE 2.54.3
// returns success for WEBSITE_DATA_ALL but leaves the OPFS entry behind.
static gboolean js_returned_true(WebKitWebView* view, GAsyncResult* result) {
  g_autoptr(GError) error = NULL;
  g_autoptr(JSCValue) value = webkit_web_view_call_async_javascript_function_finish(view, result, &error);
  if (error) fprintf(stderr, "OPFS JavaScript failed: %s\n", error->message);
  return value && jsc_value_is_boolean(value) && jsc_value_to_boolean(value);
}

static void on_checked(GObject* object, GAsyncResult* result, gpointer data) {
  if (js_returned_true(WEBKIT_WEB_VIEW(object), result)) status = 0;
  else fprintf(stderr, "Expected an absent OPFS marker after clearing ALL.\n");
  g_main_loop_quit(loop);
}

static void on_cleared(GObject* object, GAsyncResult* result, gpointer view) {
  g_autoptr(GError) error = NULL;
  if (!webkit_website_data_manager_clear_finish(WEBKIT_WEBSITE_DATA_MANAGER(object), result, &error)) {
    fprintf(stderr, "WebKit clear failed: %s\n", error ? error->message : "unknown error");
    g_main_loop_quit(loop);
    return;
  }
  webkit_web_view_call_async_javascript_function(WEBKIT_WEB_VIEW(view),
      "const dir = await navigator.storage.getDirectory();"
      "try { await dir.getFileHandle('account'); return false; }"
      "catch (e) { if (e.name !== 'NotFoundError') throw e; return true; }",
      -1, NULL, NULL, NULL, NULL, on_checked, NULL);
}

static void on_seeded(GObject* object, GAsyncResult* result, gpointer data) {
  WebKitWebView* view = WEBKIT_WEB_VIEW(object);
  if (!js_returned_true(view, result)) {
    fprintf(stderr, "Could not seed the OPFS marker.\n");
    g_main_loop_quit(loop);
    return;
  }
  WebKitWebsiteDataManager* manager = webkit_network_session_get_website_data_manager(
      webkit_web_view_get_network_session(view));
  webkit_website_data_manager_clear(manager, WEBKIT_WEBSITE_DATA_ALL, 0, NULL, on_cleared, view);
}

static void on_result(GObject* object, GAsyncResult* result, gpointer data) {
  GError* error = NULL;
  JSCValue* value =
      webkit_web_view_evaluate_javascript_finish(WEBKIT_WEB_VIEW(object), result, &error);
  if (!value) {
    fprintf(stderr, "JavaScript failed: %s\n", error->message);
  } else {
    char* text = jsc_value_to_string(value);
    printf("JavaScript result: %s\n", text);
    gboolean loaded = strcmp(text, "relocated-42") == 0;
    g_free(text);
    g_object_unref(value);
    if (loaded) {
      webkit_web_view_call_async_javascript_function(WEBKIT_WEB_VIEW(object),
          "const dir = await navigator.storage.getDirectory();"
          "await dir.getFileHandle('account', {create: true});"
          "return (await dir.getFileHandle('account')).name === 'account';",
          -1, NULL, NULL, NULL, NULL, on_seeded, NULL);
      return;
    }
  }
  g_main_loop_quit(loop);
}

static int parent_of(const char* pid) {
  char* path = g_strdup_printf("/proc/%s/stat", pid);
  char* stat = NULL;
  int parent = 0;
  if (g_file_get_contents(path, &stat, NULL, NULL)) {
    const char* end = strrchr(stat, ')');
    if (!end || sscanf(end + 2, "%*c %d", &parent) != 1) parent = 0;
  }
  g_free(stat);
  g_free(path);
  return parent;
}

static gboolean descends_from_us(const char* pid) {
  char current[32];
  g_strlcpy(current, pid, sizeof current);
  for (int depth = 0; depth < 8; depth++) {
    int parent = parent_of(current);
    if (parent <= 1) return FALSE;
    if (parent == getpid()) return TRUE;
    g_snprintf(current, sizeof current, "%d", parent);
  }
  return FALSE;
}

// Prints the executable of each process that descends from this process.
// The web process runs inside bubblewrap, so it is a grandchild.
static void print_helpers(void) {
  GDir* proc = g_dir_open("/proc", 0, NULL);
  const char* name;
  while ((name = g_dir_read_name(proc))) {
    if (!g_ascii_isdigit(name[0]) || !descends_from_us(name)) continue;
    char* exe_path = g_strdup_printf("/proc/%s/exe", name);
    char* exe = g_file_read_link(exe_path, NULL);
    if (exe) printf("Helper: %s\n", exe);
    g_free(exe);
    g_free(exe_path);
  }
  g_dir_close(proc);
}

static void on_load_changed(WebKitWebView* view, WebKitLoadEvent event, gpointer data) {
  if (event != WEBKIT_LOAD_FINISHED) return;
  print_helpers();
  webkit_web_view_evaluate_javascript(view, "document.body.dataset.v + '-' + (6 * 7)", -1,
                                      NULL, NULL, NULL, on_result, NULL);
}

static gboolean on_timeout(gpointer data) {
  fprintf(stderr, "Timed out.\n");
  g_main_loop_quit(loop);
  return G_SOURCE_REMOVE;
}

int main(void) {
  loop = g_main_loop_new(NULL, FALSE);
  WPEDisplay* display = wpe_display_headless_new();
  GError* error = NULL;
  if (!wpe_display_connect(display, &error)) {
    fprintf(stderr, "Display failed: %s\n", error->message);
    return 1;
  }
  WebKitWebView* view = WEBKIT_WEB_VIEW(g_object_new(WEBKIT_TYPE_WEB_VIEW, "display", display, NULL));
  // WPE 2.54 defaults StorageAPI and FileSystem to false. Opt in for this test
  // only, to exercise removal of real OPFS rather than skipping it.
  g_autoptr(WebKitFeatureList) features = webkit_settings_get_all_features();
  const char* ids[] = { "StorageAPI", "FileSystem" };
  for (unsigned i = 0; i < G_N_ELEMENTS(ids); ++i) {
    WebKitFeature* feature = webkit_feature_list_find(features, ids[i]);
    if (!feature) {
      fprintf(stderr, "Missing the %s feature needed to exercise OPFS.\n", ids[i]);
      return 1;
    }
    webkit_settings_set_feature_enabled(webkit_web_view_get_settings(view), feature, TRUE);
  }
  g_signal_connect(view, "load-changed", G_CALLBACK(on_load_changed), NULL);
  webkit_web_view_load_html(view, "<body data-v='relocated'>ok</body>", "https://sdk-test.example/");
  g_timeout_add_seconds(60, on_timeout, NULL);
  g_main_loop_run(loop);
  g_object_unref(view);
  g_object_unref(display);
  printf(status == 0 ? "PASS\n" : "FAIL\n");
  return status;
}
