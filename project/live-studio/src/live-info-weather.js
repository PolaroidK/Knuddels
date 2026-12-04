"use strict";

// Repräsentative Städte von Nord nach Süd; keine Standortfreigabe erforderlich.
const CITIES = Object.freeze([
  { name: "Hamburg", latitude: 53.55, longitude: 9.99 },
  { name: "Berlin", latitude: 52.52, longitude: 13.41 },
  { name: "Hannover", latitude: 52.38, longitude: 9.73 },
  { name: "Leipzig", latitude: 51.34, longitude: 12.37 },
  { name: "Köln", latitude: 50.94, longitude: 6.96 },
  { name: "Frankfurt", latitude: 50.11, longitude: 8.68 },
  { name: "Stuttgart", latitude: 48.78, longitude: 9.18 },
  { name: "München", latitude: 48.14, longitude: 11.58 },
]);
const WEATHER_SOURCE = "https://open-meteo.com/en/docs/dwd-api";
function weatherUrl() {
  const url = new URL("https://api.open-meteo.com/v1/dwd-icon");
  for (const [key, value] of Object.entries({
    latitude: CITIES.map(city => city.latitude).join(","),
    longitude: CITIES.map(city => city.longitude).join(","),
    current: "temperature_2m,weather_code", daily: "temperature_2m_max,temperature_2m_min,weather_code",
    timezone: "Europe/Berlin", forecast_days: 2,
  })) url.searchParams.set(key, value);
  return url.href;
}
const temperature = value => typeof value === "number" && Number.isFinite(value) && value >= -80 && value <= 65 ? value : null;
function parseWeather(input, now = Date.now()) {
  if (!Array.isArray(input) || input.length !== CITIES.length) throw new Error("Unvollständige Wetterübersicht.");
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(now);
  const tomorrow = new Date(new Date(today + "T12:00:00Z").getTime() + 86400_000).toISOString().slice(0, 10);
  const cities = CITIES.map((city, index) => {
    const result = input[index];
    if (result?.daily_units?.temperature_2m_max !== "°C" || result?.daily_units?.temperature_2m_min !== "°C"
      || !Number.isFinite(result.latitude) || !Number.isFinite(result.longitude)
      || Math.abs(result.latitude - city.latitude) > .2 || Math.abs(result.longitude - city.longitude) > .2) return null;
    const days = [today, tomorrow].map(date => {
      const day = Array.isArray(result.daily?.time) ? result.daily.time.indexOf(date) : -1;
      if (day < 0) return null;
      const maximum = temperature(result.daily.temperature_2m_max?.[day]);
      const minimum = temperature(result.daily.temperature_2m_min?.[day]);
      if (minimum === null || maximum === null || minimum > maximum) return null;
      return { date, maximum, minimum, code: Number.isInteger(result.daily.weather_code?.[day]) ? result.daily.weather_code[day] : null };
    });
    if (!days.some(Boolean)) return null;
    const current = result.current_units?.temperature_2m === "°C" ? temperature(result.current?.temperature_2m) : null;
    return { name: city.name, current, currentTime: result.current?.time || "", days };
  }).filter(Boolean);
  if (!cities.length) throw new Error("Keine aktuellen Temperaturen verfügbar.");
  return { name: "DWD ICON · Open-Meteo", sourceUrl: WEATHER_SOURCE, cities };
}
module.exports = { CITIES, weatherUrl, parseWeather };
