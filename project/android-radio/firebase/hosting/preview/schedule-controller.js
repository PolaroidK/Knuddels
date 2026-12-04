import { dateIso, mondayIso, berlinTodayIso, weekDayDates } from "./schedule-calendar.js";
import { mockSchedule } from "./schedule-preview.js";
import { createScheduleView } from "./schedule-view.js";
export function initSchedule({ isLocalPreview, isFirebaseEmulator, isProductionPreview }) {
  var scheduleDays = document.getElementById("schedule-days");
  var scheduleStatus = document.getElementById("schedule-status");
  var weekPrevious = document.getElementById("week-previous");
  var weekNext = document.getElementById("week-next");
  var dayPrevious = document.getElementById("day-previous");
  var dayNext = document.getElementById("day-next");
  var currentScheduleWeek = null;
  var renderedScheduleWeek = null;
  var selectedScheduleWeek = null;
  var selectedScheduleDay = null;
  var latestScheduleData = null;
  var scheduleCache = new Map();

  var schedulePreview = null;
  window.addEventListener("radio:schedule-preview", function (event) {
    schedulePreview = event.detail;
    if (latestScheduleData) renderSchedule(latestScheduleData);
  });
  const view = createScheduleView();
  function renderSchedule(data) { view.renderSchedule(data, selectedScheduleDay, schedulePreview, selectedScheduleWeek); }
  function renderWeekControls() {
    renderedScheduleWeek = currentScheduleWeek;
    view.renderWeekControls({ currentScheduleWeek, selectedScheduleWeek, selectedScheduleDay });
  }
  function scheduleSelection() {
    var today = berlinTodayIso();
    currentScheduleWeek = mondayIso(today);
    var weeks = scheduleWindowWeeks();
    if (!selectedScheduleDay || !weeks.includes(mondayIso(selectedScheduleDay))) selectedScheduleDay = today;
    selectedScheduleWeek = mondayIso(selectedScheduleDay);
    scheduleCache.forEach(function (_, week) { if (!weeks.includes(week)) scheduleCache.delete(week); });
    latestScheduleData = scheduleCache.get(selectedScheduleWeek) || null;
  }
  function scheduleWindowWeeks() {
    return [-7, 0, 7].map(function (offset) {
      var date = new Date(currentScheduleWeek + "T00:00:00.000Z");
      date.setUTCDate(date.getUTCDate() + offset);
      return dateIso(date);
    });
  }
  function updateScheduleCalendar() {
    if (!document.hidden && renderedScheduleWeek !== mondayIso(berlinTodayIso())) loadSchedule();
  }
  function scheduleFailure(week) {
    if (week !== selectedScheduleWeek) return;
    scheduleDays.setAttribute("aria-busy", "false");
    scheduleStatus.textContent = "Der Sendeplan ist gerade nicht erreichbar. Bitte versuche es später erneut.";
    document.getElementById("schedule-retry").hidden = false;
  }
  function acceptSchedule(week, data) {
    scheduleSelection();
    if (!scheduleWindowWeeks().includes(week)) return;
    if (!data || data.ready !== true || data.week !== week || !Array.isArray(data.entries)) { scheduleFailure(week); return; }
    var previous = scheduleCache.get(week);
    if (previous && (data.revision ?? 0) < (previous.revision ?? 0)) return;
    scheduleCache.set(week, data);
    if (week !== selectedScheduleWeek) return;
    latestScheduleData = data;
    scheduleDays.setAttribute("aria-busy", "false");
    renderSchedule(data);
    scheduleStatus.textContent = "";
    document.getElementById("schedule-retry").hidden = true;
  }
  async function loadSchedule(force, changedWeeks) {
    scheduleSelection();
    renderWeekControls();
    window.dispatchEvent(new Event("radio:schedule-selection"));
    var cached = scheduleCache.get(selectedScheduleWeek);
    latestScheduleData = cached || null;
    if (cached) {
      scheduleDays.setAttribute("aria-busy", "false");
      renderSchedule(cached);
    } else {
      view.reset();
      scheduleDays.replaceChildren();
      scheduleDays.setAttribute("aria-busy", "true");
    }
    if (!cached) scheduleStatus.textContent = "";
    if (!isLocalPreview || isFirebaseEmulator || isProductionPreview) {
      window.dispatchEvent(new CustomEvent("radio:schedule-request", { detail: { week: selectedScheduleWeek, force: force === true, changedWeeks: changedWeeks } }));
      return;
    }
    try { acceptSchedule(selectedScheduleWeek, mockSchedule(selectedScheduleWeek)); }
    catch (_) { scheduleFailure(selectedScheduleWeek); }
  }
  document.getElementById("schedule-retry").addEventListener("click", function () { loadSchedule(true); });
  window.addEventListener("radio:schedule-data", function (event) {
    if (event.detail.error) scheduleFailure(event.detail.week);
    else acceptSchedule(event.detail.week, event.detail.data);
  });
  window.radioScheduleEditorContext = function () {
    scheduleSelection();
    return { ready: latestScheduleData?.ready === true, week: selectedScheduleWeek, day: selectedScheduleDay, weeks: scheduleWindowWeeks(),
      revision: Number.isInteger(latestScheduleData?.revision) ? latestScheduleData.revision : 0,
      entries: Array.isArray(latestScheduleData?.entries) ? latestScheduleData.entries : [],
      knuddelsSyncError: typeof latestScheduleData?.knuddelsSyncError === "string" ? latestScheduleData.knuddelsSyncError : null };
  };
  window.radioRefreshSchedule = function (options) { return loadSchedule(options?.force !== false, options?.weeks); };
  window.setInterval(updateScheduleCalendar, 1000);
  document.addEventListener("visibilitychange", updateScheduleCalendar);

  weekPrevious.addEventListener("click", function () {
    if (weekPrevious.disabled) return;
    var dayIndex = weekDayDates(selectedScheduleWeek).indexOf(selectedScheduleDay);
    var date = new Date(selectedScheduleWeek + "T00:00:00.000Z");
    date.setUTCDate(date.getUTCDate() - 7);
    selectedScheduleWeek = dateIso(date);
    selectedScheduleDay = weekDayDates(selectedScheduleWeek)[Math.max(0, dayIndex)];
    loadSchedule();
  });
  weekNext.addEventListener("click", function () {
    if (weekNext.disabled) return;
    var dayIndex = weekDayDates(selectedScheduleWeek).indexOf(selectedScheduleDay);
    var date = new Date(selectedScheduleWeek + "T00:00:00.000Z");
    date.setUTCDate(date.getUTCDate() + 7);
    selectedScheduleWeek = dateIso(date);
    selectedScheduleDay = weekDayDates(selectedScheduleWeek)[Math.max(0, dayIndex)];
    loadSchedule();
  });
  function moveScheduleDay(offset) {
    var date = new Date(selectedScheduleDay + "T00:00:00.000Z");
    date.setUTCDate(date.getUTCDate() + offset);
    var nextDay = dateIso(date);
    var nextWeek = mondayIso(nextDay);
    var weekDelta = Math.round((Date.parse(nextWeek + "T00:00:00Z") - Date.parse(currentScheduleWeek + "T00:00:00Z")) / 86400000);
    if (![-7, 0, 7].includes(weekDelta)) return;
    var weekChanged = nextWeek !== selectedScheduleWeek;
    selectedScheduleDay = nextDay;
    selectedScheduleWeek = nextWeek;
    if (weekChanged) loadSchedule();
    else {
      renderWeekControls();
      if (latestScheduleData) renderSchedule(latestScheduleData);
      window.dispatchEvent(new Event("radio:schedule-selection"));
    }
  }
  window.addEventListener("radio:schedule-select", function (event) {
    var day = event.detail?.day;
    if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    var week = mondayIso(day);
    var delta = Math.round((Date.parse(week + "T00:00:00Z") - Date.parse(currentScheduleWeek + "T00:00:00Z")) / 86400000);
    if (![-7,0,7].includes(delta)) return;
    selectedScheduleDay=day;selectedScheduleWeek=week;loadSchedule();
  });
  dayPrevious.addEventListener("click", function () {
    if (dayPrevious.disabled) return;
    moveScheduleDay(-1);
  });
  dayNext.addEventListener("click", function () {
    if (dayNext.disabled) return;
    moveScheduleDay(1);
  });
  document.getElementById("schedule-add").addEventListener("click", function () {
    window.dispatchEvent(new Event("radio:editor-begin-workspace"));
    window.dispatchEvent(new Event("radio:schedule-editor-open"));
  });


  return { load: loadSchedule };
}
