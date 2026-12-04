"use strict";

const { weatherUrl, parseWeather } = require("./live-info-weather");
const NEWS = Object.freeze([
  { id: "tagesschau-inland", name: "Tagesschau", scope: "de", url: "https://www.tagesschau.de/inland/index~rss2.xml" },
  { id: "deutschlandfunk-inland", name: "Deutschlandfunk", scope: "de", url: "https://www.deutschlandfunk.de/deutschland-heute-100.rss" },
  { id: "tagesschau-welt", name: "Tagesschau", scope: "world", url: "https://www.tagesschau.de/ausland/index~rss2.xml" },
]);

// Nur feste öffentliche Quellen; keine vom Renderer vorgegebenen Abrufadressen.
function createLiveInfoService({ fetchImpl = globalThis.fetch, now = Date.now } = {}) {
  let cached, pending;
  async function read(url) {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(12_000), headers: { "User-Agent": "MischWerk-Live-Studio/1.0 (Feedreader)" } });
    if (!response.ok) throw new Error(`Quelle antwortet mit HTTP ${response.status}.`);
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 1_048_576) {
        await response.body.cancel?.().catch(() => {});
        throw new Error("Die Antwort der Quelle ist zu groß.");
      }
      chunks.push(Buffer.from(chunk));
    }
    return new TextDecoder("utf-8").decode(Buffer.concat(chunks));
  }
  async function weather() {
    return parseWeather(JSON.parse(await read(weatherUrl())), now());
  }
  async function load({ refresh = false } = {}) {
    if (cached && now() - cached.fetchedAt < (refresh ? 10_000 : 300_000)) return cached;
    if (pending) return pending;
    pending = (async () => {
      const [dwd, ...feeds] = await Promise.allSettled([weather(), ...NEWS.map(async source => ({ ...source, xml: await read(source.url) }))]);
      const result = { fetchedAt: now(), weather: dwd.status === "fulfilled" ? dwd.value : { error: "Wetter derzeit nicht erreichbar." }, feeds: feeds.map((feed, index) => feed.status === "fulfilled" ? feed.value : { ...NEWS[index], error: "Feed derzeit nicht erreichbar." }) };
      cached = result;
      return result;
    })().finally(() => { pending = null; });
    return pending;
  }
  return { load };
}
module.exports = { createLiveInfoService };
