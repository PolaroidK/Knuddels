const http = require('node:http');
let calls = 0;
const started = [];
let nextMode = 'ok', delayMs = 2000;
const uuid = 'a76199a6-5f50-4618-8f3c-251be0587d5e';
http.createServer(async (request, response) => {
  response.setHeader('content-type', 'application/json');
  if (request.method === 'GET' && request.url === '/stats') {
    response.end(JSON.stringify({ syntheticOnly: true, calls, started })); return;
  }
  if (request.method === 'POST' && request.url === '/control') {
    const parts = []; let length = 0;
    for await (const part of request) { length += part.length; if (length > 4096) { response.writeHead(413).end('{}'); return; } parts.push(part); }
    let value;
    try { value = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { response.writeHead(400).end('{}'); return; }
    if (!['ok', 'rate-limit', 'delay', 'oversized'].includes(value.nextMode)
      || value.delayMs !== undefined && (!Number.isSafeInteger(value.delayMs) || value.delayMs < 1 || value.delayMs > 12000)) {
      response.writeHead(400).end('{}'); return;
    }
    nextMode = value.nextMode; delayMs = value.delayMs ?? 2000;
    response.end('{"syntheticOnly":true,"configured":true}'); return;
  }
  if (request.method !== 'POST' || request.url !== '/lookup') { response.writeHead(404).end('{}'); return; }
  const parts = []; let length = 0;
  for await (const part of request) {
    length += part.length; if (length > 200000) { response.writeHead(413).end('{}'); return; } parts.push(part);
  }
  const form = new URLSearchParams(Buffer.concat(parts).toString('utf8'));
  if (form.get('client') !== 'synthetic-application-token' || form.get('meta') !== 'recordings isrcs'
    || form.has('user') || form.has('submit')) { response.writeHead(400).end('{}'); return; }
  calls++; started.push(Date.now());
  if (started.length > 1000) started.shift();
  const mode = nextMode; nextMode = 'ok';
  if (mode === 'rate-limit') { response.setHeader('retry-after', '1'); response.writeHead(429).end('{"status":"error"}'); return; }
  if (mode === 'oversized') { response.end('x'.repeat(1048577)); return; }
  if (mode === 'delay') await new Promise(resolve => { const timer = setTimeout(resolve, delayMs); response.once('close', () => { clearTimeout(timer); resolve(); }); });
  if (response.destroyed) return;
  response.end(JSON.stringify({ status: 'ok', results: [{ id: uuid, score: 0.99, recordings: [{ id: uuid,
    title: 'Synthetische Aufnahme', duration: Number(form.get('duration')),
    artists: [{ id: uuid, name: 'Testgenerator' }], isrcs: ['DEAAA2600001'] }] }] }));
}).listen(19699, '127.0.0.1', () => console.log('Synthetischer AcoustID-Prüfdienst bereit auf http://127.0.0.1:19699/lookup.'));
