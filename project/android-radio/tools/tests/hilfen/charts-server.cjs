'use strict';
// Testhilfe der Hörer-Charts: lokaler Vorschaudienst mit fester Uhr und synthetischer Titelhistorie
// hinter einem echten HTTP-Server auf 127.0.0.1; keine Verbindung nach außen.
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { createChartsService } = require('../../listener-charts-preview.cjs');

const work = path.resolve(__dirname, '../../../../../build/android-radio/listener-charts-tests');
const fixedNow = Date.parse('2026-11-10T12:00:00Z');
const history = () => Array.from({ length: 12 }, (_, i) => ({ timestamp: fixedNow / 1000 - 60 * (i + 1), metadata: { song: `Beispielband - Titel ${i}` } }));
async function temporaryFile(t) {
  await fs.mkdir(work, { recursive: true });
  const file = path.join(work, `${randomUUID()}.json`);
  t.after(() => fs.rm(file, { recursive: true, force: true }));
  return file;
}
async function serverFor(t, options) {
  const service = await createChartsService({ now: () => fixedNow, loadHistory: history, startTimer: false, ...options });
  const server = http.createServer((request, response) => service.handle(request, response));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { service.stop(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const url = `http://127.0.0.1:${server.address().port}/preview/listener-charts/`;
  return (route, data, cookie, extraHeaders = {}) => new Promise((resolve, reject) => {
    const body = data ? JSON.stringify(data) : null;
    const request = http.request(url + route, { method: data ? 'POST' : 'GET', headers: {
      host: '127.0.0.1:18765', ...(cookie ? { cookie } : {}), ...(data ? { 'content-type': 'application/json' } : {}), ...extraHeaders,
      ...(body ? { 'content-length': Buffer.byteLength(body) } : {}),
    } }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => {
        try { resolve({ status: response.statusCode, cookie: response.headers['set-cookie']?.[0]?.split(';')[0], data: JSON.parse(Buffer.concat(chunks).toString('utf8')) }); }
        catch (error) { reject(error); }
      });
    });
    request.on('error', reject); request.end(body);
  });
}
module.exports = { fixedNow, history, temporaryFile, serverFor };
