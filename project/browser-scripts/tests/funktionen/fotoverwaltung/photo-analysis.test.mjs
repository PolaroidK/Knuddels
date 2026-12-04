import test from 'node:test';
import assert from 'node:assert/strict';
import { photoAge, photoNick, photoUrl, largerPhotoUrl } from '../../../src/photo/photo-data.mjs';
import { checkPhotoImage, fetchPhotoResource, parsePhotoScore } from '../../../src/photo/ai-check.mjs';
import { photoScorePresentation } from '../../../src/photo/ai-view.mjs';

const proxies = ['https://proxy.hovida.de/?', 'https://proxy.mein-chatserver.de/?', 'https://quizgame.bplaced.net/proxy/index.php?url=', 'https://hproxy.kntools.de/moderate?url='];
const nativeFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = nativeFetch; });
// Netzabrufe sind in diesen Tests immer nachgebildet.
function api(fetch = () => { throw Error('Ungeplanter Netzabruf'); }) {
  const bound = action => (...args) => { globalThis.fetch = fetch; return action(...args); };
  return { photoUrl, largerPhotoUrl, photoAge, photoNick, parsePhotoScore, photoScorePresentation, fetchPhotoResource: bound(fetchPhotoResource), checkPhotoImage: bound(checkPhotoImage) };
}
const scoreData = score => ({ data: { classes: [{ class: 'not_ai_generated', score: 0.99 }, { class: 'ai_generated', score }] } });

test('Q-27 bis Q-29: Klasse, endlicher Score, Grenzfarben und deutsche Prozentwerte', () => {
  const a = api();
  for (const [score, value, tier] of [[0, '0,00 %', 'low'], [0.4999, '49,99 %', 'low'], [0.5, '50,00 %', 'medium'], [0.6999, '69,99 %', 'medium'], [0.7, '70,00 %', 'high'], [1, '100,00 %', 'high'], [0.00013982207564732912, '0,01 %', 'low'], [0.0003799845147518645, '0,04 %', 'low']]) {
    assert.equal(a.parsePhotoScore(scoreData(score)), score);
    const result = a.photoScorePresentation(score);
    assert.equal(result.value, value); assert.equal(result.tier, tier);
    assert.equal(result.label, tier === 'low' ? 'Niedriger Prozentwert' : tier === 'medium' ? 'Mittlerer Prozentwert' : 'Hoher Prozentwert');
  }
  for (const score of [-0.1, 1.4, NaN, Infinity, '0.7', null]) assert.throws(() => a.parsePhotoScore(scoreData(score)), /gültigen KI-Prüfwert/);
  for (const value of [{}, { data: { classes: [{ class: 'not_ai_generated', score: 1 }] } }, { data: { classes: [{ class: 'ai_generated', score: 0 }, { class: 'ai_generated', score: 1 }] } }]) assert.throws(() => a.parsePhotoScore(value));
});

test('Q-30: Bildvarianten verändern ausschließlich den Dateipfad, Basisauflösung bleibt korrekt', () => {
  const a = api(), base = 'https://photo.knuddels.de/photos-photo.html';
  for (const [url, expected] of [['images/samplel.jpg?token=mall#l', 'https://photo.knuddels.de/images/samplevl.jpg?token=mall#l'], ['https://cdn.example.invalid/samplem12p.jpg?x=l', 'https://cdn.example.invalid/samplevl12p.jpg?x=l'], ['/images/pro0l4?key=lastl', 'https://photo.knuddels.de/images/pro0vl?key=lastl'], ['https://photo.knuddels.de/pro0vl.jpg', 'https://photo.knuddels.de/pro0vl.jpg'], ['/plain.png?name=lastm', 'https://photo.knuddels.de/plain.png?name=lastm']]) assert.equal(a.largerPhotoUrl(url, base), expected);
  for (const value of ['', null, 'javascript:alert(1)', 'data:image/png,abc', 'https://user:secret@example.invalid/a.jpg']) assert.throws(() => a.photoUrl(value, base));
});

test('Q-25/35: Nickklammern und innere Leerzeichen bleiben erhalten; Alter muss angegeben sein', () => {
  const a = api();
  assert.equal(a.photoNick('Älex & $§  (alt) (männlich, 17)'), 'Älex & $§  (alt)');
  assert.equal(a.photoNick('Nick (alt)'), 'Nick (alt)');
  assert.equal(a.photoAge('Nick (weiblich, 17)'), 17);
  assert.equal(a.photoAge('Nick (männlich, 18 Jahre)'), 18);
  for (const text of ['Nick', 'Nick (männlich, unbekannt)', 'Nick (männlich, 0)', 'Nick (männlich, 900)']) assert.equal(a.photoAge(text), null);
});

test('Q-31: Bildfallback und jeder der vier bestehenden Vermittler höchstens einmal', async () => {
  const requests = [], notices = [];
  const a = api(async (url, options) => {
    requests.push(url);
    if (!options.body) return { ok: url.endsWith('original.jpg'), blob: async () => new Blob(['synthetisch'], { type: 'image/jpeg' }) };
    return { ok: !url.startsWith(proxies[0]) && !url.startsWith(proxies[1]), json: async () => scoreData(0.5) };
  });
  const signal = new AbortController().signal;
  assert.equal(await a.checkPhotoImage({ preferred: 'https://example.invalid/variant.jpg', original: 'https://example.invalid/original.jpg' }, signal, () => notices.push('retry')), 0.5);
  assert.equal(requests.length, 5); assert.equal(notices.length, 2);
  const failures = [];
  const b = api(async (url, options) => { failures.push(url); return options.body ? { ok: false } : { ok: true, blob: async () => new Blob(['synthetisch'], { type: 'image/jpeg' }) }; });
  await assert.rejects(b.checkPhotoImage({ preferred: 'https://example.invalid/a.jpg', original: 'https://example.invalid/a.jpg' }, signal, () => {}), /Prüfdienst/);
  assert.equal(failures.length, 5);
  assert.equal(new Set(failures.slice(1)).size, 4);
});

test('K-09 bis K-12: ungültiges JSON/Bild, Zeitlimit und Abbruch ergeben keinen Scheinwert', async () => {
  let calls = 0;
  const invalid = api(async (_, options) => { calls++; return options.body ? { ok: true, json: async () => { throw Error('HTML'); } } : { ok: true, blob: async () => new Blob(['Bild'], { type: 'image/png' }) }; });
  await assert.rejects(invalid.checkPhotoImage({ preferred: 'https://example.invalid/a.jpg', original: 'https://example.invalid/a.jpg' }, new AbortController().signal, () => {}), /Prüfdienst/);
  assert.equal(calls, 5);
  const image = api(async () => ({ ok: true, blob: async () => new Blob(['Login'], { type: 'text/html' }) }));
  await assert.rejects(image.checkPhotoImage({ preferred: 'https://example.invalid/a.jpg', original: 'https://example.invalid/a.jpg' }, new AbortController().signal, () => {}), /Ausgangsbild/);
  const hanging = api((_, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(Error('Stop'), { name: 'AbortError' })))));
  await assert.rejects(hanging.fetchPhotoResource('https://example.invalid/a', { timeout: 5, mode: 'json' }));
  const controller = new AbortController(); controller.abort();
  await assert.rejects(hanging.fetchPhotoResource('https://example.invalid/a', { signal: controller.signal, mode: 'json' }), { name: 'AbortError' });
});
