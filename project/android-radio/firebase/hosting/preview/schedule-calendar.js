export function dateIso(date) {
  return date.getUTCFullYear() + "-" + String(date.getUTCMonth() + 1).padStart(2, "0") + "-" + String(date.getUTCDate()).padStart(2, "0");
}

export function mondayIso(value) {
  var date = new Date(value + "T00:00:00.000Z");
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return dateIso(date);
}

export function berlinTodayIso() {
  var parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  var values = {};
  parts.forEach(function (part) { values[part.type] = part.value; });
  return values.year + "-" + values.month + "-" + values.day;
}

export function weekDayDates(week) {
  var monday = new Date(week + "T00:00:00.000Z");
  return Array.from({ length: 7 }, function (_, index) {
    var date = new Date(monday);
    date.setUTCDate(date.getUTCDate() + index);
    return dateIso(date);
  });
}

export function formatDate(value, options) {
  return new Intl.DateTimeFormat("de-DE", Object.assign({ timeZone: "Europe/Berlin" }, options || {})).format(new Date(value + "T12:00:00+02:00"));
}

function timeMinutes(value) {
  var match = /^(\d{2}):(\d{2})$/.exec(value || "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
}

export function dayTimeline(entries, day) {
  var dayStart = Date.parse(day + "T00:00:00.000Z") / 60000;
  var scheduled = entries.map(function (entry) {
    var entryDay = Date.parse(entry.date + "T00:00:00.000Z") / 60000;
    var start = entry.timing === "allDay" ? entryDay : entryDay + timeMinutes(entry.start);
    var end;
    if (entry.timing === "allDay") end = entryDay + 1440;
    else if (entry.timing === "openEnd") end = Number.isFinite(entry.until) ? entry.until : entryDay + 1440;
    else {
      var endMinute = timeMinutes(entry.end);
      end = entryDay + endMinute + (endMinute < timeMinutes(entry.start) ? 1440 : 0);
    }
    var clippedStart = Math.max(start, dayStart);
    var clippedEnd = Math.min(end, dayStart + 1440);
    if (clippedEnd <= clippedStart) return null;
    return { start: clippedStart - dayStart, end: clippedEnd - dayStart, entry: entry };
  }).filter(Boolean).sort(function (left, right) { return left.start - right.start || left.end - right.end; });
  var result = [];
  var cursor = 0;
  scheduled.forEach(function (slot) {
    if (slot.start > cursor) result.push({ start: cursor, end: slot.start, fallback: true });
    var start = Math.max(cursor, slot.start);
    if (slot.end > start) result.push({ start: start, end: slot.end, entry: slot.entry });
    cursor = Math.max(cursor, slot.end);
  });
  if (cursor < 1440) result.push({ start: cursor, end: 1440, fallback: true });
  return result.length ? result : [{ start: 0, end: 1440, fallback: true }];
}

export function slotTimeText(slot) {
  var entry = slot.entry || { timing: "fixed" };
  var startText = String(Math.floor(slot.start / 60)).padStart(2,"0") + ":" + String(slot.start % 60).padStart(2,"0");
  var endText = slot.end === 1440 ? "00:00" : String(Math.floor(slot.end / 60)).padStart(2,"0") + ":" + String(slot.end % 60).padStart(2,"0");
  return slot.start === 0 && slot.end === 1440 && (slot.fallback || entry.timing === "allDay") ? "Ganztägig" : startText + " – " + endText + " Uhr";
}
