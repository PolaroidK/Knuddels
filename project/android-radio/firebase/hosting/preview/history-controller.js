import { parseHistoryTracks } from "./history-data.mjs";
import { readTrackHistory } from "./radio-public-source.js";
export function initHistory() {
  var historyList = document.getElementById("history-list");
  var historyStatus = document.getElementById("history-status");
  var currentHistoryEntries = [];
  var historyExpanded = false;
  var historyMore = document.getElementById("history-more");
  var historyTimeFormat = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  var historyRequestActive = false;

  function renderHistoryList() {
    if (!historyList) return;
    var canExpand = currentHistoryEntries.length > 5;
    if (!canExpand) historyExpanded = false;
    historyMore.hidden = !canExpand;
    historyMore.textContent = historyExpanded ? "Weniger sehen" : "Mehr sehen";
    historyMore.setAttribute("aria-expanded", String(historyExpanded));
    historyList.replaceChildren();
    if (!currentHistoryEntries.length) {
      var emptyRow = document.createElement("tr");
      var empty = document.createElement("td");
      empty.className = "history-empty";
      empty.colSpan = 2;
      empty.textContent = "Noch keine Titelmeldungen verfügbar.";
      emptyRow.appendChild(empty);
      historyList.appendChild(emptyRow);
      return;
    }
    currentHistoryEntries.slice(0, historyExpanded ? 10 : 5).forEach(function (entry) {
      var row = document.createElement("tr");
      row.className = "history-row";
      var timeCell = document.createElement("td");
      timeCell.className = "history-time";
      var time = document.createElement("time");
      time.dateTime = new Date(entry.timestamp * 1000).toISOString();
      time.textContent = historyTimeFormat.format(new Date(entry.timestamp * 1000));
      timeCell.appendChild(time);
      var song = document.createElement("td");
      song.className = "history-song";
      var artist = document.createElement("span");
      artist.className = "history-artist";
      artist.textContent = entry.artist;
      var title = document.createElement("strong");
      title.className = "history-title";
      title.textContent = entry.title;
      song.append(title, artist);
      row.append(song, timeCell);
      historyList.appendChild(row);
    });
  }

  historyMore.addEventListener("click", function () {
    historyExpanded = !historyExpanded;
    renderHistoryList();
  });

  async function refreshTrackHistory() {
    if (historyRequestActive) return;
    historyRequestActive = true;
    try {
      currentHistoryEntries = parseHistoryTracks(await readTrackHistory()) || [];
      historyStatus.textContent = "Aktualisiert um " + new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date()) + " Uhr.";
      renderHistoryList();
    } catch (_) {
      historyStatus.textContent = currentHistoryEntries.length
        ? "Historie momentan nicht erreichbar. Die zuletzt geladenen Titel bleiben sichtbar."
        : "Die Titelhistorie ist momentan nicht erreichbar.";
    } finally {
      historyRequestActive = false;
    }
  }

  return { render: renderHistoryList, start() { refreshTrackHistory(); window.setInterval(refreshTrackHistory, 5_000); } };
}
