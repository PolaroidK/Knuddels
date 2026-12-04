"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createLiveInfoService } = require("../../../src/live-info-service");
const { CITIES, weatherUrl, parseWeather } = require("../../../src/live-info-weather");
const NOW = Date.UTC(2026, 10, 21, 12);
const rawWeather = () => CITIES.map(city => ({ ...city,
  daily_units: { temperature_2m_max: "°C", temperature_2m_min: "°C" },
  current_units: { temperature_2m: "°C" }, current: { temperature_2m: 4.5, time: "2026-11-21T13:00" },
  daily: { time: ["2026-11-21", "2026-11-22"], temperature_2m_max: [7, 5], temperature_2m_min: [-2, -3], weather_code: [3, 61] },
}));
const response = url => new Response(url.includes("dwd-icon") ? JSON.stringify(rawWeather()) : "<rss/>");
test("DWD-Temperaturen, beide Vorhersagetage, feste Städte und gemeinsamer Cache", async () => {
  let time = NOW;
  const urls = [];
  const service = createLiveInfoService({ now: () => time, fetchImpl: async url => { urls.push(url); return response(url); } });
  const [first, second] = await Promise.all([service.load(), service.load()]);
  assert.strictEqual(first, second); assert.equal(urls.length, 4);
  assert.equal(first.weather.cities.length, 8);
  assert.equal(first.weather.cities[0].days[0].minimum, -2);
  assert.equal(first.weather.cities[0].days[1].maximum, 5);
  assert.equal(new URL(weatherUrl()).searchParams.get("timezone"), "Europe/Berlin");
  assert.strictEqual(await service.load({refresh:true}), first);
  time += 10_001; await service.load({refresh:true}); assert.equal(urls.length, 8);
  time += 300_001; await service.load(); assert.equal(urls.length, 12);
});
test("fehlende Werte werden nicht zu Null oder dem falschen Vorhersagetag", () => {
  const raw = rawWeather(); raw[0].daily.temperature_2m_min[0] = null; raw[0].current.temperature_2m = null;
  const result = parseWeather(raw, NOW);
  assert.equal(result.cities[0].days[0], null);
  assert.equal(result.cities[0].days[1].date, "2026-11-22");
  assert.equal(result.cities[0].current, null);
  assert.throws(() => parseWeather(rawWeather(), NOW + 3 * 86400_000), /Keine aktuellen/);
  const wrongUnits = rawWeather(); wrongUnits.forEach(city => { city.daily_units.temperature_2m_max = "°F"; });
  assert.throws(() => parseWeather(wrongUnits, NOW));
});
test("Ausfall einer Quelle blockiert weder Wetter noch zweiten Nachrichtenfeed", async () => {
  const service = createLiveInfoService({ now:()=>NOW, fetchImpl: async url => {
    if (url.includes("tagesschau")) throw new Error("offline"); return response(url);
  } });
  const result = await service.load();
  assert.equal(result.weather.cities.length, 8); assert.ok(result.feeds[0].error); assert.ok(result.feeds[1].xml);
});
test("unpassende oder übergroße Antworten bleiben auf ihre Quelle begrenzt", async () => {
  const service = createLiveInfoService({ fetchImpl: async () => new Response("a".repeat(1_048_577)) });
  const result = await service.load(); assert.ok(result.weather.error); assert.ok(result.feeds.every(feed => feed.error));
});
module.exports = { rawWeather, NOW };
