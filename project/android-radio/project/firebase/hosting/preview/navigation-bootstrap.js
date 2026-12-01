(function () {
  var local = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
  var mode = new URLSearchParams(location.search).get("firebase");
  var scope = !local || mode === "live" ? "firebase" : ["emulator", "charts-emulator"].includes(mode) ? mode : "demo";
  var key = "radio-mischwerk.chart-visibility.v1." + scope, saved;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch (_) {}
  var known = saved && saved.version === 1 && typeof saved.visible === "boolean";
  window.radioNavigationBootstrap = { key: key, visible: known ? saved.visible : null };
  document.documentElement.dataset.chartsVisible = String(known && saved.visible);
})();
