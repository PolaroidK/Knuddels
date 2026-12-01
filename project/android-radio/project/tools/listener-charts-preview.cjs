const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { randomUUID, createHash } = require('node:crypto');
const model = require('./listener-charts-model.cjs');
const historyURL = 'https://mischwerk.spcast.eu:9000/sp/cache/history/history.json';
const prefix = '/preview/listener-charts/';
const defaultFile = path.resolve(__dirname, '../../../../build/android-radio/listener-charts/state.json');

async function createChartsService({ file = defaultFile, now = Date.now, loadHistory, write, startTimer = true } = {}) {
  const { parseHistoryTracks } = await import(pathToFileURL(path.resolve(__dirname, '../firebase/hosting/preview/history-data.mjs')).href);
  let state, failure;
  try { state = model.validateState(JSON.parse(await fs.readFile(file, 'utf8'))); }
  catch (error) { if (error.code === 'ENOENT') state = model.initialState(); else failure = error; }
  const persist = write || (async data => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const temporary = `${file}.${randomUUID()}.tmp`;
    try { await fs.writeFile(temporary, JSON.stringify(data), 'utf8'); await fs.rename(temporary, file); }
    finally { await fs.rm(temporary, { force: true }); }
  });
  let queue = Promise.resolve(), cache = null, loading;
  function mutate(action) {
    const result = queue.then(async () => {
      if (failure) throw new Error('Die lokalen Hörercharts konnten nicht gelesen werden. Die vorhandene Datei bleibt erhalten.');
      const next = structuredClone(state);
      const changed = model.closeMonths(next, now());
      const result = action ? action(next) : null;
      if (changed || action) { model.validateState(next); await persist(next); state = next; }
      return result;
    });
    queue = result.catch(() => {});
    return result;
  }
  async function recent() {
    if (cache && now() - cache.at < 5000) return cache.songs;
    if (loading) return loading;
    loading = (async () => {
      let rows;
      if (loadHistory) rows = await loadHistory();
      else {
        const response = await fetch(historyURL, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error('Die zuletzt gespielten Songs sind gerade nicht erreichbar.');
        rows = await response.json();
      }
      const parsed = parseHistoryTracks(rows, now());
      if (!parsed) throw new Error('Die Titelhistorie konnte nicht gelesen werden.');
      const seen = new Set();
      const songs = parsed.map(song => ({ ...song, id: model.songKey(song) })).filter(song => {
        if (seen.has(song.id)) return false;
        seen.add(song.id); return true;
      });
      cache = { at: now(), songs };
      return songs;
    })().finally(() => { loading = null; });
    return loading;
  }
  async function handle(request, response) {
    const url = new URL(request.url, 'http://localhost');
    if (!url.pathname.startsWith(prefix)) return false;
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' };
    const send = (status, data) => response.writeHead(status, headers).end(JSON.stringify(data));
    const host = request.headers.host;
    if (!['127.0.0.1:18765', 'localhost:18765'].includes(host) ||
        !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress) ||
        request.headers['sec-fetch-site'] === 'cross-site' ||
        (request.headers.origin && request.headers.origin !== `http://${host}`)) { send(403, { error: 'Nur in der lokalen Vorschau verfügbar.' }); return true; }
    try {
      let browser = /(?:^|;\s*)mw_charts_browser=([a-f0-9-]{36})(?:;|$)/i.exec(request.headers.cookie || '')?.[1];
      if (!browser) {
        browser = randomUUID();
        headers['Set-Cookie'] = `mw_charts_browser=${browser}; HttpOnly; SameSite=Strict; Path=/preview; Max-Age=31536000`;
      }
      const voter = createHash('sha256').update(browser).digest('hex');
      await mutate();
      if (request.method === 'GET' && url.pathname === `${prefix}settings`) {
        if (state.homepageVisible !== undefined && typeof state.homepageVisible !== 'boolean') throw new Error('Ungültige Sichtbarkeit.');
        send(200, { visible: state.homepageVisible ?? true });
      } else if (request.method === 'GET' && url.pathname === `${prefix}recent`) {
        const songs = await recent();
        const month = model.monthKey(now());
        send(200, { month, songs: songs.map(song => ({ ...song, stars: state.months[month]?.votes[`${voter}:${song.id}`]?.stars || 0 })) });
      } else if (request.method === 'GET' && url.pathname === `${prefix}months`) {
        send(200, { months: [...new Set([model.monthKey(now()), ...Object.keys(state.months)])].sort().reverse() });
      } else if (request.method === 'GET' && url.pathname === `${prefix}report`) {
        send(200, model.report(state, url.searchParams.get('month') || model.monthKey(now()), now()));
      } else if (request.method === 'POST' && [`${prefix}vote`, `${prefix}visibility`].includes(url.pathname)) {
        if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] || '')) { send(415, { error: 'JSON wird benötigt.' }); return true; }
        let text = '';
        for await (const chunk of request) { text += chunk; if (Buffer.byteLength(text) > 8192) throw Object.assign(new Error('Die Anfrage ist zu groß.'), { status: 413 }); }
        let data;
        try { data = JSON.parse(text); } catch { throw Object.assign(new Error('Ungültige Bewertung.'), { status: 400 }); }
        if (url.pathname === `${prefix}visibility`) {
          if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length !== 1 || typeof data.visible !== 'boolean') throw Object.assign(new Error('Ungültige Sichtbarkeit.'), { status: 400 });
          // Nur der lokale Vorführweg; echte Adminrechte prüft ausschließlich Firebase.
          send(200, await mutate(next => { next.homepageVisible = data.visible; return { saved: true, visible: data.visible }; }));
          return true;
        }
        if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).some(key => !['commandId', 'month', 'songId', 'stars'].includes(key))) throw Object.assign(new Error('Ungültige Bewertung.'), { status: 400 });
        const songs = await recent();
        send(200, await mutate(next => model.castVote(next, { ...data, voter }, songs, now())));
      } else { send(404, { error: 'Nicht gefunden.' }); }
    } catch (error) { send(error.status || 503, { error: error.status ? error.message : 'Die lokalen Hörercharts sind gerade nicht verfügbar. Bitte erneut versuchen.' }); }
    return true;
  }
  await mutate().catch(() => {});
  const timer = startTimer ? setInterval(() => mutate().catch(() => {}), 30000) : null;
  timer?.unref();
  return { handle, closeMonths: () => mutate(), stop: () => clearInterval(timer) };
}
module.exports = { createChartsService };
