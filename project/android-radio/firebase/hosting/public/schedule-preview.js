import { weekDayDates, berlinTodayIso } from "./schedule-calendar.js";

export function mockSchedule(week, storage = localStorage) {
  var storedSchedule = JSON.parse(storage.getItem("radio-mischwerk.schedule-preview.v1") || "{}")[week];
  if (storedSchedule) return storedSchedule;
  var days = weekDayDates(week);
  var currentExampleWeek = week === "2026-11-02";
  return {
    ready: true,
    week: week,
    today: berlinTodayIso(),
    entries: currentExampleWeek ? [
      { id: 1, date: days[5], start: "12:00", end: "14:00", kind: "live", timing: "fixed", topic: "", moderator: "Otterchen" },
      { id: 2, date: days[5], start: "14:00", end: "15:00", kind: "live", timing: "fixed", topic: "", moderator: "Polaroid" },
    ] : [],
  };
}
