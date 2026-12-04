"use strict";
(() => {
  const status = document.querySelector("#live-info-status");
  const refresh = document.querySelector("#live-info-refresh");
  function applyTheme(input = {}) {
    const theme = window.MischwerkColorThemes.getTheme(input.theme);
    document.documentElement.dataset.theme = theme.id;
    document.documentElement.dataset.mode = input.mode === "light" ? "light" : "dark";
    document.documentElement.style.setProperty("--theme-color", theme.accent);
    document.documentElement.style.setProperty("--theme-deck-b", theme.deckB);
  }
  const date = value => {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" }).format(parsed) : "Zeitpunkt nicht angegeben";
  };
  function node(tag, text, className) {
    const element = document.createElement(tag); element.textContent = text;
    if (className) element.className = className;
    return element;
  }
  function link(title, url) {
    const element = node("a", title); element.href = url; element.target = "_blank"; element.rel = "noopener noreferrer"; return element;
  }
  function feedSummary(value) {
    const plain = String(value || "").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ");
    const decoder = document.createElement("textarea"); decoder.innerHTML = plain;
    const text = decoder.value.replace(/\s+/g, " ").trim();
    if (text.length <= 230) return text;
    return text.slice(0, 231).replace(/\s+\S*$/, "") + " …";
  }
  function parseFeed(feed) {
    const xml = new DOMParser().parseFromString(feed.xml, "application/xml");
    if (xml.querySelector("parsererror") || xml.doctype) throw new Error("Ungültiges Feedformat");
    return [...xml.querySelectorAll("item")].slice(0, 30).flatMap(item => {
      const title = item.querySelector("title")?.textContent?.trim();
      const url = item.querySelector("link")?.textContent?.trim();
      let address;
      try { address = new URL(url); } catch { return []; }
      // Feedtexte werden ausschließlich als Text ausgegeben; Artikel und Bilder
      // werden weder eingebettet noch nachgeladen.
      const host = new URL(feed.url).hostname.replace(/^www\./, "");
      if (!title || address.protocol !== "https:" || !(address.hostname === host || address.hostname.endsWith("." + host))) return [];
      const published = item.querySelector("pubDate")?.textContent?.trim() || "";
      return [{ title: title.slice(0, 600), summary: feedSummary(item.querySelector("description")?.textContent), url: address.href, source: feed.name, published }];
    });
  }
  const weatherTypes = [
    [[0], "Sonnig", "sun"], [[1, 2], "Heiter bis wolkig", "cloud"], [[3], "Bedeckt", "cloud"],
    [[45, 48], "Nebel", "cloud"], [[51, 53, 55, 56, 57], "Nieselregen", "rain"],
    [[61, 63, 65, 66, 67], "Regen", "rain"], [[71, 73, 75, 77], "Schnee", "snow"],
    [[80, 81, 82], "Regenschauer", "rain"], [[85, 86], "Schneeschauer", "snow"], [[95, 96, 99], "Gewitter", "storm"],
  ];
  function weatherIcon(type) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); svg.classList.add("weather-icon");
    const paths = {
      sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
      cloud: "M7 18h11a4 4 0 0 0 0-8h-1a6 6 0 0 0-11-1 4.5 4.5 0 0 0 1 9",
      rain: "M6 15a4 4 0 0 1 0-8 5 5 0 0 1 9-1 4.5 4.5 0 0 1 3 9M7 18l-1 3m6-3-1 3m6-3-1 3",
      snow: "M6 14a4 4 0 0 1 0-8 5 5 0 0 1 9-1 4.5 4.5 0 0 1 3 9M7 18v3m-1.5-1.5h3M15 18v3m-1.5-1.5h3",
      storm: "M6 15a4 4 0 0 1 0-8 5 5 0 0 1 9-1 4.5 4.5 0 0 1 3 9M13 13l-4 5h4l-2 5",
    };
    const path = document.createElementNS(svg.namespaceURI, "path"); path.setAttribute("d", paths[type] || paths.cloud); svg.append(path); return svg;
  }
  const degrees = value => Number.isFinite(value) ? `${Math.round(value)}°` : "—";
  let weatherData, weatherDay = 0;
  function renderWeather() {
    const panel = document.querySelector("#live-info-weather"); panel.replaceChildren();
    document.querySelectorAll("[data-weather-day]").forEach(button => {
      button.setAttribute("aria-pressed", String(Number(button.dataset.weatherDay) === weatherDay));
      button.disabled = !weatherData?.cities?.some(city => city.days[Number(button.dataset.weatherDay)]);
    });
    if (!weatherData) return;
    if (weatherData.error) { panel.append(node("p", weatherData.error, "live-info-error")); return; }
    const entries = weatherData.cities.flatMap(city => city.days[weatherDay] ? [{ ...city, forecast: city.days[weatherDay] }] : []);
    if (!entries.length) { panel.append(node("p", "Vorhersage nicht verfügbar.", "live-info-error")); return; }
    const selectedDate = entries[0].forecast.date;
    panel.append(node("p", new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Berlin" }).format(new Date(selectedDate + "T12:00:00+01:00")), "weather-date"));
    const grid = node("div", "", "weather-city-grid");
    for (const city of entries) {
      const [ , label, type] = weatherTypes.find(([codes]) => codes.includes(city.forecast.code)) || [[], "Wetterlage offen", "cloud"];
      const card = node("article", "", "weather-city");
      const heading = node("div", "", "weather-city-heading"); heading.append(node("strong", city.name), weatherIcon(type));
      card.append(heading, node("span", label, "weather-condition"));
      const values = node("div", "", "weather-values");
      for (const [name, value] of [["Höchstwert", city.forecast.maximum], ["Tiefstwert", city.forecast.minimum]]) {
        const reading = node("div", "", name === "Höchstwert" ? "weather-high" : "weather-low");
        reading.append(node("strong", degrees(value)), node("small", name)); values.append(reading);
      }
      card.append(values);
      if (weatherDay === 0 && Number.isFinite(city.current) && city.currentTime.startsWith(selectedDate)) card.append(node("small", `Jetzt ${degrees(city.current)}`, "weather-current"));
      grid.append(card);
    }
    panel.append(grid);
  }
  let newsFeeds = [], newsScope = "de";
  function renderNews() {
    document.querySelectorAll("[data-news-scope]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.newsScope === newsScope)));
      const news = document.querySelector("#live-info-news"), items = [], errors = [];
      for (const feed of newsFeeds.filter(feed => feed.scope === newsScope)) {
        if (feed.error) { errors.push(node("p", `${feed.name}: ${feed.error}`, "live-info-error")); continue; }
        try {
          const entries = parseFeed(feed).filter(item => !/^Deutschland heute$/i.test(item.title)); items.push(...entries);
          if (!entries.length) errors.push(node("p", `${feed.name}: Keine Schlagzeilen verfügbar.`, "live-info-error"));
        } catch { errors.push(node("p", `${feed.name}: Der Feed konnte nicht gelesen werden.`, "live-info-error")); }
      }
      items.sort((a, b) => (Date.parse(b.published) || 0) - (Date.parse(a.published) || 0));
      const seen = new Set();
      const selected = items.filter(item => { const key = item.title.toLocaleLowerCase("de-DE").replace(/\s+/g, " "); if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, 12);
      news.replaceChildren(...errors, ...selected.map(item => {
        const row = node("article", "", "live-info-item");
        row.append(link(item.title, item.url));
        if (item.summary && item.summary !== item.title) row.append(node("p", item.summary, "live-info-summary"));
        row.append(node("small", `${item.source}${Number.isFinite(Date.parse(item.published)) ? " · " + date(item.published) : ""}`)); return row;
      }));
    news.scrollTop = 0;
  }
  let busy = false;
  async function load(force = false) {
    if (busy) return;
    busy = true; refresh.disabled = true; status.textContent = "Wird aktualisiert …";
    try {
      const data = await window.liveInfo.load(force === true);
      weatherData = data.weather; renderWeather();
      newsFeeds = data.feeds; renderNews();
      status.textContent = `Stand ${date(data.fetchedAt)}`;
    } catch { status.textContent = "Liveinfos derzeit nicht erreichbar."; }
    finally { busy = false; refresh.disabled = false; }
  }
  window.liveInfo.onTheme(applyTheme);
  void window.liveInfo.initial().then(applyTheme).then(load);
  refresh.addEventListener("click", () => load(true));
  document.querySelectorAll("[data-weather-day]").forEach(button => button.addEventListener("click", () => { weatherDay = Number(button.dataset.weatherDay); renderWeather(); }));
  document.querySelectorAll("[data-news-scope]").forEach(button => button.addEventListener("click", () => { newsScope = button.dataset.newsScope; renderNews(); }));
  const grid = document.querySelector(".live-info-grid"), weatherCard = document.querySelector('[aria-labelledby="weather-heading"]');
  let resizeFrame;
  new ResizeObserver(() => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      const height = `${weatherCard.getBoundingClientRect().height}px`;
      if (grid.style.getPropertyValue("--weather-card-height") !== height) grid.style.setProperty("--weather-card-height", height);
    });
  }).observe(weatherCard);
  setInterval(load, 300_000);
})();
