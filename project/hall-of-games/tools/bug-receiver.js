// Lokaler Empfänger für Hall-of-Games-Bugmeldungen; wird über cloudflared erreichbar gemacht.
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const desktop = process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'Desktop') : process.cwd();
const output = path.resolve(process.argv[2] || path.join(desktop, 'Hall of Games Bug-Meldungen'));
const connectionFolder = path.join(output, 'Verbindung');
const reportsFolder = path.join(output, 'Bugmeldungen');
const configFile = path.join(connectionFolder, 'receiver-config.json');
const connectionFile = path.join(connectionFolder, 'HOG-Verbindung.txt');
const ftpUserId = String(process.env.HOG_FTP_USER_ID || '30807197');
let tunnel;

function readConfig() { try { return JSON.parse(fs.readFileSync(configFile, 'utf8')); } catch { return {}; } }
function saveConfig(value) { fs.writeFileSync(configFile, JSON.stringify(value, null, 2), { encoding: 'utf8', mode: 0o600 }); }
function config() { const value = readConfig(); if (!/^[A-Za-z0-9_-]{32,128}$/.test(value.token || '')) { value.token = crypto.randomBytes(32).toString('base64url'); saveConfig(value); } return value; }
function send(response, status, text) { response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); response.end(text); }
function validToken(left, right) { const a = Buffer.from(String(left || '')), b = Buffer.from(String(right || '')); return a.length === b.length && crypto.timingSafeEqual(a, b); }
function filename(report) { return new Date(report.at || Date.now()).toISOString().replace(/[:.]/g, '-') + '-' + crypto.randomBytes(4).toString('hex'); }
function storeReport(report) { const base = filename(report); fs.writeFileSync(path.join(reportsFolder, base + '.json.tmp'), JSON.stringify(report, null, 2), 'utf8'); fs.renameSync(path.join(reportsFolder, base + '.json.tmp'), path.join(reportsFolder, base + '.json')); }
function receiver(settings) { return http.createServer((request, response) => { if (request.method === 'GET' && request.url === '/knuddelsAccess.txt') { send(response, 200, ftpUserId + '\n'); return; } if (request.method === 'GET' && request.url === '/health') { send(response, 200, 'bereit\n'); return; } if (request.method !== 'POST' || request.url !== '/report') { send(response, 404, 'Nicht gefunden.\n'); return; } let body = ''; request.setEncoding('utf8'); request.on('data', (chunk) => { body += chunk; if (body.length > 12000) { request.destroy(); } }); request.on('end', () => { let payload, report; if (!validToken(request.headers['x-hog-bug-token'], settings.token)) { send(response, 401, 'Nicht autorisiert.\n'); return; } try { try { payload = JSON.parse(body); } catch { payload = { report: new URLSearchParams(body).get('report') }; } report = JSON.parse(payload.report); } catch { send(response, 400, 'Ungültige Meldung.\n'); return; } if (!report || typeof report.nick !== 'string' || typeof report.text !== 'string' || report.text.length > 500) { send(response, 400, 'Ungültige Meldung.\n'); return; } storeReport({ id: String(report.id || ''), nick: report.nick.slice(0, 40), text: report.text, at: Number(report.at) || Date.now(), version: String(report.version || '').slice(0, 40) }); send(response, 201, 'Gespeichert.\n'); console.log('Bugmeldung gespeichert: ' + report.nick); }); }); }
function connection(url, settings) { const text = ['Hall of Games Desktop-Empfänger', '', 'HTTPS-Adresse: ' + url, 'Schlüssel: ' + settings.token, '', 'In Hall of Games: /hog → Bugs → Desktop-Empfänger verbinden.', 'Dort Adresse und Schlüssel einfügen. Die temporäre Adresse ändert sich bei jedem Neustart.', 'Diese Datei liegt in: Verbindung'].join('\r\n'); fs.writeFileSync(connectionFile, text, { encoding: 'utf8', mode: 0o600 }); console.log('Verbindungsdatei gespeichert: ' + connectionFile); }
function startTunnel(port, settings) { const executable = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'OpenSSH', 'ssh.exe') : 'ssh'; tunnel = spawn(executable, ['-T', '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ServerAliveInterval=60', '-R', '80:127.0.0.1:' + port, 'serveo.net'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); const outputLine = (chunk) => { const text = String(chunk), match = text.match(/https:\/\/[^\s]+\.serveousercontent\.com/i); process.stdout.write(text); if (match && !fs.existsSync(connectionFile)) { connection(match[0], settings); } }; tunnel.stdout.on('data', outputLine); tunnel.stderr.on('data', outputLine); tunnel.on('error', (error) => { console.error('Der temporäre Tunnel konnte nicht gestartet werden: ' + error.message); process.exitCode = 1; }); tunnel.on('exit', (code) => { if (code && !process.exitCode) { process.exitCode = code; } }); }
fs.mkdirSync(output, { recursive: true }); fs.mkdirSync(connectionFolder, { recursive: true }); fs.mkdirSync(reportsFolder, { recursive: true }); fs.mkdirSync(path.join(output, 'Protokolle'), { recursive: true }); fs.rmSync(connectionFile, { force: true }); const settings = config(), server = receiver(settings);
server.listen(0, '127.0.0.1', () => { const address = server.address(); console.log('Desktop-Empfänger bereit: ' + output); startTunnel(address.port, settings); });
function stop() { if (tunnel) { tunnel.kill(); } server.close(() => process.exit()); }
process.on('SIGINT', stop); process.on('SIGTERM', stop);
