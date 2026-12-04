"use strict";
const assert = require("node:assert/strict");
const fixture = {
  fetchedAt: Date.UTC(2026, 10, 21, 12),
  weather: { name:"DWD ICON · Open-Meteo", cities:[{name:"Hamburg",current:4,currentTime:"2026-11-21T13:00",days:[{date:"2026-11-21",minimum:-2,maximum:7,code:3},{date:"2026-11-22",minimum:-3,maximum:5,code:61}]}] },
  feeds: [
    { name: "Tagesschau", scope: "de", url: "https://www.tagesschau.de/index~rss2.xml", xml: '<rss><channel><item><title>Erste Testmeldung</title><link>https://www.tagesschau.de/test</link><pubDate>Sat, 21 Nov 2026 12:00:00 GMT</pubDate><description>Kurze Meldung aus dem Feed. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Weiterer Inhalt. Volltext-Endmarke</description></item><item><title>Unsicherer Link</title><link>javascript:alert(1)</link></item></channel></rss>' },
    { name: "Deutschlandfunk", scope: "world", url: "https://www.deutschlandfunk.de/nachrichten-100.rss", xml: '<rss><channel><item><title>&lt;img src=x onerror=alert(1)&gt;</title><link>https://www.deutschlandfunk.de/test</link><pubDate>Sat, 21 Nov 2026 13:00:00 GMT</pubDate></item></channel></rss>' },
  ],
};
const cityTemplate = fixture.weather.cities[0];
fixture.weather.cities = require("../../../src/live-info-weather").CITIES.map(city => ({ ...structuredClone(cityTemplate), name: city.name }));
async function check({ windows, evaluate, delay }) {
  await evaluate("document.querySelector('#live-info-open').click()");
  const deadline = Date.now() + 8000;
  while (!windows.window || windows.window.webContents.isLoading()) {
    if (Date.now() > deadline) throw new Error("Liveinfo-Fenster wurde nicht bereit.");
    await delay(30);
  }
  const popup = windows.window;
  const read = value => popup.webContents.executeJavaScript(value);
  while (!await read("document.querySelectorAll('.live-info-item').length===1")) {
    if (Date.now() > deadline) throw new Error("Liveinfo-Inhalte wurden nicht bereit.");
    await delay(30);
  }
  assert.equal(await read("document.body.textContent.includes('Volltext-Endmarke')"), false);
  assert.equal(await read("document.querySelectorAll('#live-info-news img, #live-info-news script').length"), 0);
  assert.equal(await read("document.body.textContent.includes('Unsicherer Link')"), false);
  assert.equal(await read("document.querySelector('.live-info-item small').textContent.startsWith('Tagesschau')"), true);
  assert.equal(await read("document.querySelector('.live-info-summary').textContent.startsWith('Kurze Meldung')"), true);
  assert.ok(await read("document.querySelector('.live-info-summary').textContent.length<=232"));
  assert.equal(await read("document.querySelector('.weather-high strong').textContent"), "7°");
  assert.equal(await read("document.querySelector('.weather-low strong').textContent"), "-2°");
  await read("document.querySelector('[data-weather-day=\"1\"]').click()");
  assert.equal(await read("document.querySelector('.weather-high strong').textContent"), "5°");
  assert.equal(await read("document.querySelector('.weather-low strong').textContent"), "-3°");
  await read("document.querySelector('[data-news-scope=world]').click()");
  assert.equal(await read("document.querySelector('.live-info-item small').textContent.startsWith('Deutschlandfunk')"),true);
  assert.equal(await read("document.querySelectorAll('#live-info-news img, #live-info-news script').length"),0);
  await read("document.querySelector('[data-news-scope=de]').click()");
  assert.equal(await read("document.querySelector('.live-info-item small').textContent.startsWith('Tagesschau')"),true);
  await evaluate("document.querySelector('#live-info-open').click()");
  assert.strictEqual(windows.window, popup, "erneuter Klick verwendet dasselbe Fenster");
  for (const theme of require("../../../src/color-themes").themes) {
    for (const mode of ["light", "dark"]) {
      await evaluate(`setTheme('${theme.id}');setMode('${mode}')`); await delay(40);
      assert.equal(await read("document.documentElement.dataset.theme"), theme.id);
      assert.equal(await read("document.documentElement.dataset.mode"), mode);
      assert.equal(await read("document.documentElement.style.getPropertyValue('--theme-color')"), theme.accent);
    }
  }
  for (const [width,height] of [[1120,880],[1060,800],[960,720],[960,640]]) {
    popup.setSize(width,height); await delay(100);
    const geometry = await read("(()=>{const w=document.querySelector('[aria-labelledby=weather-heading]').getBoundingClientRect(),n=document.querySelector('.live-info-news-card').getBoundingClientRect();return {width:innerWidth,height:innerHeight,page:document.scrollingElement.scrollHeight,weather:w.bottom,news:n.bottom,horizontal:document.documentElement.scrollWidth>innerWidth,cities:document.querySelectorAll('.weather-city').length};})()");
    assert.equal(geometry.cities,8);
    assert.equal(geometry.horizontal,false);
    assert.ok(geometry.page<=geometry.height+1&&geometry.weather<=geometry.height&&geometry.news<=geometry.height,'alle acht Städte und beide Karten passen ins Popup: '+JSON.stringify(geometry));
  }

  assert.equal(await read("document.documentElement.scrollWidth>innerWidth"), false);
  assert.ok(await read("Math.abs(document.querySelector('[aria-labelledby=weather-heading]').getBoundingClientRect().height-document.querySelector('.live-info-news-card').getBoundingClientRect().height)<1"),'Nachrichtenkarte folgt der natürlichen Wetterhöhe');
  assert.equal(await read("getComputedStyle(document.querySelector('#live-info-weather')).overflowY"),"visible",'Wetter wird nicht intern gescrollt');
  assert.equal(await read("getComputedStyle(document.querySelector('#live-info-news')).overflowY"),"auto",'nur die Nachrichtenliste scrollt intern');
  const saved = fixture.feeds[0];
  fixture.feeds[0] = { ...saved, error: "Isolierter Quellenausfall" };
  await read("document.querySelector('#live-info-refresh').click()"); await delay(60);
  assert.equal(await read("document.querySelectorAll('.live-info-item').length"), 0);
  assert.equal(await read("document.body.textContent.includes('Isolierter Quellenausfall')"), true);
  await read("document.querySelector('[data-news-scope=world]').click()");
  assert.equal(await read("document.querySelectorAll('.live-info-item').length"),1,'Welt bleibt trotz Inland-Fehler erreichbar');
  fixture.feeds[0] = saved;
  windows.close();
  await evaluate("setTheme('orange');setMode('dark')");
  console.log("Liveinfo-Fenster: Uhrklick, Wiederverwendung, kurze Feedmeldungen, Höchst-/Tiefstwerte und Vorhersagetage, sichere Links, beide Modi aller Themes und Quellenausfall geprüft.");
}
module.exports = { fixture, check };
