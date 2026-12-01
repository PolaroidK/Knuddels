const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

function configPath() {
  return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData/Local'), 'RadioMischWerk/homepage-preview/app-check.json');
}
function readLocalConfig(file = configPath()) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (data.projectId !== 'radio-mischwerk' || typeof data.appId !== 'string' ||
      typeof data.projectNumber !== 'string' || !/^\d+$/.test(data.projectNumber) ||
      !/^[a-f0-9-]{36}$/i.test(data.debugToken || '') || typeof data.tokenResource !== 'string' ||
      !data.tokenResource.startsWith(`projects/${data.projectNumber}/apps/${data.appId}/debugTokens/`)) {
    throw new Error('Ungültige lokale Firebase-Freigabe.');
  }
  return data;
}
function localConfigResponse(request, read = readLocalConfig) {
  const headers = { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store',
    'Cross-Origin-Resource-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff' };
  const origins = ['http://127.0.0.1:18765', 'http://localhost:18765'];
  const hosts = ['127.0.0.1:18765', 'localhost:18765'];
  const h = request.headers;
  if (!hosts.includes(h.host) || request.socket.remoteAddress !== '127.0.0.1' ||
      (h.origin && !origins.includes(h.origin)) || (h['sec-fetch-site'] && !['same-origin', 'none'].includes(h['sec-fetch-site']))) {
    return { status: 403, headers, body: '' };
  }
  if (request.method !== 'GET') return { status: 405, headers: { ...headers, Allow: 'GET' }, body: '' };
  try {
    const config = read();
    return { status: 200, headers, body: `export const appId = ${JSON.stringify(config.appId)};\nexport const debugToken = ${JSON.stringify(config.debugToken)};\n` };
  } catch {
    return { status: 503, headers, body: 'throw new Error("Die lokale Firebase-Freigabe fehlt. Bitte starte die Admin-Vorschau erneut.");' };
  }
}
module.exports = { configPath, readLocalConfig, localConfigResponse };
