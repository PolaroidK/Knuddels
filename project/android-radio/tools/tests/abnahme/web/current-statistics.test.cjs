const { test, expect } = require('../../hilfen/browser.cjs');
const endpoint = 'https://mischwerk.sp.radio.fm/statistics?json=1';
function statistics(song, stream = {}, root = {}) {
  return { totalstreams: 1, activestreams: 1, streams: [{ id: 1, streampath: '/stream',
    serverurl: 'https://mischwerk.spcast.eu', streamstatus: 1, backupstatus: 0, songtitle: song, ...stream }], ...root };
}
async function setup(page, { provider, firebase = 'return null;' }) {
  const errors = [], unexpected = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/firebase-client.js')) return route.fulfill({ contentType: 'text/javascript',
      body: `export async function getRadioFirebaseClient(){${firebase}}` });
    if (url.hostname === '127.0.0.1') return route.continue();
    if (url.hostname === 'www.gstatic.com' && url.pathname.endsWith('/firebase-firestore.js')) return route.fulfill({
      contentType: 'text/javascript', body: 'export const doc=()=>({});export const getFirestore=()=>({});export const onSnapshot=()=>()=>{};' });
    if (url.href === endpoint) {
      requests.push(route.request());
      return provider(route, requests.length);
    }
    if (url.pathname.endsWith('/getPublicStationState')) return route.fulfill({ json: { updatedAt: Date.now(),
      currentSong: 'Veralteter Firebase-Titel', currentArtist: 'Andere Band', currentTrackOrigin: 'live', currentTrackUpdatedAt: Date.now() } });
    if (url.pathname.endsWith('/history.json')) return route.fulfill({ json: [{
      timestamp: Math.floor(Date.now() / 1000) - 10, metadata: { song: 'Historie - Veralteter Titel' },
    }] });
    if (url.pathname.endsWith('/whoIsLive.php')) return route.fulfill({ body: 'autodj' });
    unexpected.push(url.origin + url.pathname);
    return route.abort();
  });
  return { requests, verify: () => { expect(errors).toEqual([]); expect(unexpected).toEqual([]); } };
}

test('Statistik wird sofort und exakt nach 1000 Millisekunden gelesen, unabhängig von Firebase', async ({ page }) => {
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  let song = 'a-ha - Take on Me - Live';
  await page.addInitScript(() => {
    const original = window.fetch;
    window.statisticsRequestOptions = [];
    window.fetch = function(input, options) {
      const request = new Request(input, options);
      if (request.url === 'https://mischwerk.sp.radio.fm/statistics?json=1') {
        window.statisticsRequestOptions.push({cache:request.cache,credentials:request.credentials});
      }
      return original.call(this, input, options);
    };
  });
  await page.context().addCookies([{name:'synthetic_statistics_cookie',value:'omit-me',domain:'mischwerk.sp.radio.fm',path:'/',secure:true}]);
  const { requests, verify } = await setup(page, {
    firebase: 'return new Promise(()=>{});', provider: route => route.fulfill({ json: statistics(song) }),
  });
  await page.goto('/preview/');
  await expect(page.locator('#track-title')).toHaveText('Take on Me - Live');
  await expect(page.locator('#track-artist')).toHaveText('a-ha');
  const player = await page.locator('#player').elementHandle();
  song = 'Neue Band - Nächster Titel';
  await page.clock.fastForward(999);
  expect(requests).toHaveLength(1);
  await page.clock.fastForward(1);
  await expect(page.locator('#track-title')).toHaveText('Nächster Titel');
  expect(requests).toHaveLength(2);
  for (const request of requests) {
    expect(request.url()).toBe(endpoint);
    expect(request.method()).toBe('GET');
    expect(request.headers().cookie).toBeUndefined();
  }
  expect(await page.evaluate(() => window.statisticsRequestOptions)).toEqual([
    {cache:'no-store',credentials:'omit'}, {cache:'no-store',credentials:'omit'},
  ]);
  expect(await player.evaluate(el => el === document.getElementById('player'))).toBe(true);
  verify();
});

test('Jingles zeigen den DJ und eine neutrale Live-Anzeige; Musik behält ihren Interpreten', async ({ page }) => {
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  let song = 'Prüfband - Musiktitel';
  const { verify } = await setup(page, { provider: route => route.fulfill({ json: statistics(song) }) });
  await page.goto('/preview/');
  await expect(page.locator('#track-title')).toHaveText('Musiktitel');
  await expect(page.locator('#track-artist')).toHaveText('Prüfband');
  song = 'Prüf-DJ - Live bei Radio MischWerk';
  await page.clock.fastForward(1000);
  await expect(page.locator('#track-title')).toHaveText('Live bei Radio MischWerk');
  await expect(page.locator('#track-artist')).toHaveText('Prüf-DJ');
  await expect(page.locator('#track-title')).not.toContainText(/Intro|Outro|Jingle/);
  song = 'Nächste Band - Nächster Musiktitel';
  await page.clock.fastForward(1000);
  await expect(page.locator('#track-title')).toHaveText('Nächster Musiktitel');
  await expect(page.locator('#track-artist')).toHaveText('Nächste Band');
  verify();
});

test('Falsche Identität, doppelte Streams und widersprüchliche oder ungültige Daten sind unbekannt', async ({ page }) => {
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  let reply = { json: statistics('Band - Gültiger Titel') };
  const { requests, verify } = await setup(page, { provider: route => route.fulfill(reply) });
  await page.goto('/preview/');
  await expect(page.locator('#track-title')).toHaveText('Gültiger Titel');
  const invalid = [
    { contentType: 'text/html', body: '<html>Fehler</html>' },
    { contentType: 'application/json', body: '{kaputt' },
    { json: statistics('Unknown') }, { json: statistics('') },
    { json: statistics('Band - Zeile eins\nZeile zwei') },
    { json: statistics('Band - Titel', { id: 2 }) },
    { json: statistics('Band - Titel', { streampath: '/anderer-stream' }) },
    { json: statistics('Band - Titel', { serverurl: 'https://anderer-sender.invalid' }) },
    { json: statistics('Band - Titel', { streamstatus: '1' }) },
    { json: statistics('Band - Titel', {}, { activestreams: 0 }) },
    { json: statistics('Band - Titel', { streamstatus: 0 }, { activestreams: 0 }) },
    { json: statistics('Band - Titel', {}, { totalstreams: 0 }) },
    { json: statistics('Band - Titel', {}, { totalstreams: 2, activestreams: 2,
      streams: [...statistics('Band - Titel').streams, ...statistics('Andere Band - Titel').streams] }) },
    { status: 503, body: '' },
  ];
  for (const value of invalid) {
    const previous = requests.length;
    reply = value;
    await page.clock.fastForward(1000);
    await expect.poll(() => requests.length).toBe(previous + 1);
    await expect(page.locator('#track-title')).toHaveText('Titel derzeit nicht verfügbar');
    await expect(page.locator('#track-artist')).toHaveText('');
  }
  reply = { json: statistics('Band - Wieder da') };
  await page.clock.fastForward(1000);
  await expect(page.locator('#track-title')).toHaveText('Wieder da');
  verify();
});

test('Aktiver Backupstream und Titel ohne Trenner werden korrekt angezeigt; Firebase überschreibt nichts', async ({ page }) => {
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  let value = statistics('Band - Statistik-Titel', { streamstatus: 0, backupstatus: 1 });
  const { verify } = await setup(page, { provider: route => route.fulfill({ json: value }) });
  await page.goto('/preview/');
  await expect(page.locator('#track-title')).toHaveText('Statistik-Titel');
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('radio:current-track', { detail: {
    title:'Späte Firebase-Meldung',artist:'Andere Band',source:'firebase',available:true,updatedAt:Date.now(),origin:'live',
  } })));
  await expect(page.locator('#track-title')).toHaveText('Statistik-Titel');
  value = statistics('Ein Titel ohne Interpret');
  await page.clock.fastForward(1000);
  await expect(page.locator('#track-title')).toHaveText('Ein Titel ohne Interpret');
  await expect(page.locator('#track-artist')).toHaveText('');
  verify();
});

test('Ein hängender Statistikabruf überlappt nicht und wird nach zehn Sekunden abgebrochen', async ({ page }) => {
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  const { requests, verify } = await setup(page, { provider: (route, call) => call === 1 ? undefined :
    route.fulfill({ json: statistics('Band - Nach dem Timeout') }) });
  await page.goto('/preview/');
  await expect.poll(() => requests.length).toBe(1);
  await page.clock.fastForward(9000);
  expect(requests).toHaveLength(1);
  const aborted = page.waitForEvent('requestfailed', request => request.url() === endpoint);
  await page.clock.fastForward(1000);
  await aborted;
  await page.clock.fastForward(1000);
  await expect(page.locator('#track-title')).toHaveText('Nach dem Timeout');
  verify();
});

test('Kurze und lange Titel ändern weder Playerhöhe noch die Position der Lautstärke',async({page},testInfo)=>{
  let song='Beispielband - Abendlicht';
  // Während der Größenprüfung keine konkurrierende Pollantwort einspeisen.
  // Abrufintervall und Wiederholung werden in den separaten Statistikfällen geprüft.
  const f=await setup(page,{provider:(route,count)=>count===1?route.fulfill({json:statistics(song)}):new Promise(()=>{})});
  await page.goto('/preview/');
  await expect(page.locator('#track-title')).toHaveText('Abendlicht');
  await page.evaluate(()=>document.fonts.ready);
  const settled=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const metrics=()=>page.evaluate(()=>{
    const box=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return{height:r.height,top:r.top};};
    return{player:box('.radio-deck'),volume:box('.volume-row'),content:box('#start'),font:parseFloat(getComputedStyle(document.getElementById('track-title')).fontSize)};
  });
  for(const width of testInfo.project.name==='desktop'?[320,390,768,1024,1440,1920]:[390]){
    await page.setViewportSize({width,height:900});
    song='Beispielband - Abendlicht';
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent('radio:current-track',{detail:{source:'statistics',available:true,title:'Abendlicht',artist:'Beispielband'}})));
    await expect(page.locator('#track-title')).toHaveAttribute('title','Abendlicht');
    await settled();const before=await metrics();
    for(const [text,artist] of [['Major Tom (völlig losgelöst)','Peter Schilling'],['I’d Do Anything for Love (But I Won’t Do That)','Beispielinterpret'],['Ein außergewöhnlich langer Titel mit vielen zusätzlichen Worten und einer sehr ausführlichen Beschreibung '.repeat(4),'Beispielinterpret mit mehreren Gästen und einem langen Orchesternamen']]){
      song=`${artist} - ${text}`;
      await page.evaluate(({text,artist})=>window.dispatchEvent(new CustomEvent('radio:current-track',{detail:{source:'statistics',available:true,title:text,artist}})),{text,artist});
      await settled();const after=await metrics();
      expect(after.player.height,`${width}: feste Playerhöhe`).toBeCloseTo(before.player.height,1);
      expect(after.volume.top,`${width}: Lautstärke bleibt stehen`).toBeCloseTo(before.volume.top,1);
      expect(after.content.top,`${width}: Seiteninhalt springt nicht`).toBeCloseTo(before.content.top,1);
      // Mehr kurze Wörter können größer passen als ein einzelnes langes Wort; maßgeblich bleibt die native Obergrenze.
      expect(after.font).toBeGreaterThanOrEqual(18);expect(after.font).toBeLessThanOrEqual(before.font);
      await expect(page.locator('#track-title')).toHaveText(text);
      await expect(page.locator('#track-title')).toHaveAttribute('title',text);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
    }
    song='Beispielband - Abendlicht';
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent('radio:current-track',{detail:{source:'statistics',available:true,title:'Abendlicht',artist:'Beispielband'}})));
    await expect(page.locator('#track-title')).toHaveAttribute('title','Abendlicht');
    await settled();expect((await metrics()).font).toBeCloseTo(before.font,1);
  }
  f.verify();
});
