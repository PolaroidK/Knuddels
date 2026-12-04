import { dayTimeline, slotTimeText, dateIso, formatDate, weekDayDates } from "./schedule-calendar.js";
export function createScheduleView() {
  var scheduleDays = document.getElementById("schedule-days");
  var weekTitle = document.getElementById("week-title");
  var weekRange = document.getElementById("week-range");
  var weekPrevious = document.getElementById("week-previous");
  var weekNext = document.getElementById("week-next");
  var dayTitle = document.getElementById("day-title");
  var dayPrevious = document.getElementById("day-previous");
  var dayNext = document.getElementById("day-next");
  var scheduleSignature = "";

  function renderSchedule(data, day, schedulePreview, selectedScheduleWeek) {
    var entries = data && Array.isArray(data.entries) ? data.entries : [];
    if (schedulePreview?.week === selectedScheduleWeek && Array.isArray(schedulePreview.entries)) entries = schedulePreview.entries;
    var signature = JSON.stringify([day, entries]);
    if (signature === scheduleSignature) return;
    scheduleSignature = signature;
    var section = scheduleDays.firstElementChild;
    if (!section) {
      section = document.createElement("section"); section.className = "schedule-day";
      var columns = document.createElement("div"); columns.className = "schedule-columns";
      ["Sendung", "Uhrzeit"].forEach(function (label) {
        var cell = document.createElement("span"); cell.textContent = label; columns.appendChild(cell);
      });
      section.appendChild(columns); scheduleDays.appendChild(section);
    }
    var previous = new Map(Array.from(section.querySelectorAll(".schedule-entry"), function (row) { return [row.dataset.slotKey,row]; }));
    var retained = new Set();
    dayTimeline(entries,day).forEach(function (slot,index) {
      var entry = slot.entry || { topic: "MischWerk Radio Show", moderator: "MischWerk am Pult", kind: "autodj", timing: "fixed" };
      var key = JSON.stringify([day,entry.id ?? "fallback",slot.start,slot.end]);
      retained.add(key);
      var row = previous.get(key);
      if (!row) {
        row = document.createElement("div"); row.className = "schedule-entry"; row.dataset.slotKey = key;
        var program = document.createElement("div"); program.className = "schedule-program";
        var topic = document.createElement("strong"); topic.className = "schedule-topic";
        var moderator = document.createElement("span"); moderator.className = "schedule-moderator";
        var time = document.createElement("span"); time.className = "schedule-time";
        var editButton = document.createElement("button"); editButton.type = "button"; editButton.className = "schedule-entry-edit panel-button panel-button-secondary"; editButton.textContent = "Bearbeiten";
        editButton.addEventListener("click", function () { window.dispatchEvent(new Event("radio:editor-begin-workspace")); window.dispatchEvent(new CustomEvent("radio:schedule-editor-open", { detail: { id: row.dataset.entryId } })); });
        program.append(topic,moderator); row.append(program,time,editButton);
      }
      var ownNick = document.body.dataset.editorOwnNick;
      var ownMatch = !ownNick || typeof entry.moderator === 'string' && entry.moderator.trim().normalize('NFC').toLowerCase() === ownNick.trim().normalize('NFC').toLowerCase();
      row.dataset.entryId = entry.id || ""; row.querySelector(".schedule-entry-edit").hidden = slot.fallback || entry.kind !== "live" || !ownMatch;
      var timeText = slotTimeText(slot);
      [[".schedule-time",timeText],[".schedule-topic",entry.topic || "Live-Sendung"],[".schedule-moderator",slot.fallback ? "MischWerk am Pult" : entry.moderator || "Moderation"]].forEach(function (field) {
        var node = row.querySelector(field[0]); if (node.textContent !== field[1]) node.textContent = field[1];
      });
      if (section.children[index+1] !== row) section.insertBefore(row,section.children[index+1] || null);
    });
    previous.forEach(function (row,key) { if (!retained.has(key)) row.remove(); });
  }

  function renderWeekControls({currentScheduleWeek, selectedScheduleWeek, selectedScheduleDay}) {
    var currentDelta = Math.round((Date.parse(selectedScheduleWeek + "T00:00:00Z") - Date.parse(currentScheduleWeek + "T00:00:00Z")) / 86400000);
    var weekEnd = new Date(selectedScheduleWeek + "T00:00:00.000Z");
    weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
    weekTitle.textContent = currentDelta === 0 ? "Aktuelle Woche" : currentDelta < 0 ? "Vergangene Woche" : "Künftige Woche";
    weekRange.textContent = formatDate(selectedScheduleWeek, { day: "2-digit", month: "short" }) + " – " + formatDate(dateIso(weekEnd), { day: "2-digit", month: "short", year: "numeric" });
    weekPrevious.disabled = currentDelta <= -7;
    weekNext.disabled = currentDelta >= 7;
    var weekdays = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
    var dayIndex = weekDayDates(selectedScheduleWeek).indexOf(selectedScheduleDay);
    dayTitle.textContent = weekdays[Math.max(0, dayIndex)] + ", " + formatDate(selectedScheduleDay, { day: "2-digit", month: "2-digit", year: "numeric" });
    var firstAllowedDay = new Date(currentScheduleWeek + "T00:00:00.000Z");
    firstAllowedDay.setUTCDate(firstAllowedDay.getUTCDate() - 7);
    var lastAllowedDay = new Date(currentScheduleWeek + "T00:00:00.000Z");
    lastAllowedDay.setUTCDate(lastAllowedDay.getUTCDate() + 13);
    dayPrevious.disabled = selectedScheduleDay <= dateIso(firstAllowedDay);
    dayNext.disabled = selectedScheduleDay >= dateIso(lastAllowedDay);
  }


  return { renderSchedule, renderWeekControls, reset: () => { scheduleSignature = ""; } };
}
