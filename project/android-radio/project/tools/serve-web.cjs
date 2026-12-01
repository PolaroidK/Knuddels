const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { localConfigResponse } = require('./local-firebase-preview.cjs');
const { createChartsService } = require('./listener-charts-preview.cjs');
const root = path.resolve(__dirname, '../firebase/hosting');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.mjs': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.ico': 'image/x-icon' };
// Browserprüfungen verwenden weder den normalen Demobestand noch einen echten Historienabruf hinter dem Webserver.
const chartOptions = process.argv.includes('--test') ? {
  file: path.resolve(__dirname, '../../../../build/android-radio/web-tests/isolated-charts.json'), loadHistory: async () => [], startTimer: false,
} : {};
createChartsService(chartOptions).then(charts => http.createServer(async (request, response) => {
  if (await charts.handle(request, response)) return;
  const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  if (pathname === '/preview/firebase-local-config.js') {
    const result = localConfigResponse(request);
    response.writeHead(result.status, result.headers).end(result.body); return;
  }
  const file = path.resolve(root, '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    response.writeHead(404).end(); return;
  }
  response.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream',
    'Cache-Control': 'no-store', 'X-MischWerk-Preview': '3' });
  fs.createReadStream(file).pipe(response);
}).listen(18765, '127.0.0.1')).catch(() => { console.error('Der lokale Vorschauserver konnte nicht gestartet werden.'); process.exitCode = 1; });
