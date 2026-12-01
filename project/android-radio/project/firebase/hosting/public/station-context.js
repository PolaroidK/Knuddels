import { readStationState, readBroadcastMode } from "./radio-public-source.js";
export function initStationContext(ticker) {
  var stationTopic = document.getElementById("station-topic");
  var stationMode = document.getElementById("station-mode");
  var currentBroadcastMode = "unknown";
  var currentStation = null;
  var broadcastModeUpdatedAt = 0;
  var broadcastModePending = false;

  function renderStationContext() {
    var age = Date.now() - Number(currentStation?.updatedAt);
    var fresh = currentStation && age >= -30_000 && age <= 45_000 && (currentStation.contractVersion !== 2 ||
      currentStation.broadcastState === 'ended' || currentStation.broadcastState === 'live' && currentStation.validUntil > Date.now());
    var modeAge = Date.now() - broadcastModeUpdatedAt;
    var modeFresh = broadcastModeUpdatedAt > 0 && modeAge >= -30_000 && modeAge <= 45_000;
    var nick = fresh && typeof currentStation.moderatorNick === "string" ? currentStation.moderatorNick.trim() : "";
    // Bestätigte Studiomoderation bleibt führend; AutoDJ hat einen eigenen Sendeservernachweis.
    var mode = fresh && currentStation.onAir === false || !fresh && modeFresh && currentBroadcastMode === "autodj" ? "autodj"
      : fresh && currentStation.onAir === true && nick && nick.length <= 50 && !/^(MischWerk am Pult|Radio MischWerk|AutoDJ)$/i.test(nick) ? "live" : "unknown";
    var topic = fresh && typeof currentStation.topic === "string" && currentStation.topic.trim() ? currentStation.topic.trim() : "MischWerk Radio Show";
    var label = mode === "autodj" ? "MischWerk am Pult" : mode === "live" ? "Es moderiert " + nick : "Moderation derzeit nicht verfügbar";
    if (stationTopic.textContent !== topic) stationTopic.textContent = topic;
    if (stationMode.textContent !== label) stationMode.textContent = label;
    stationMode.closest(".show-context").dataset.mode = mode;
  }
  async function refreshBroadcastMode() {
    if (broadcastModePending) return;
    broadcastModePending = true;
    try {
      currentBroadcastMode = await readBroadcastMode();
      broadcastModeUpdatedAt = Date.now();
    } catch (_) { currentBroadcastMode = "unknown"; broadcastModeUpdatedAt = 0; }
    finally { broadcastModePending = false; }
    renderStationContext();
  }
  async function refreshStationState() {
    try {
      var data = await readStationState();
      currentStation = data;
      var age = Date.now() - Number(data.updatedAt);
      ticker.update(age >= -30_000 && age <= 45_000 ? data.ticker : null);
    } catch (_) { currentStation = null; ticker.update(null); }
    renderStationContext();
  }


  refreshStationState();
  refreshBroadcastMode();
  window.setInterval(refreshStationState, 15_000);
  window.setInterval(refreshBroadcastMode, 15_000);
  window.setInterval(renderStationContext, 1_000);
}
