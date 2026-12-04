// Schreibt bestätigte Meldungen aus dem dauerhaften HOG-Cloud-Postfach auf den Desktop.
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const desktop = process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'Desktop') : process.cwd();
const output = path.resolve(process.argv[2] || path.join(desktop, 'Hall of Games Bug-Meldungen'));
const connectionFolder = path.join(output, 'Verbindung');
const reportsFolder = path.join(output, 'Bugmeldungen');
const logsFolder = path.join(output, 'Protokolle');
const configFile = path.join(connectionFolder, 'poller-config.json');
const connectionFile = path.join(connectionFolder, 'HOG-Verbindung.txt');
const logFile = path.join(logsFolder, 'bug-empfang.log');
const lockFile = path.join(logsFolder, 'bug-empfang.pid');
// Cloudflare KV's free daily list budget must also cover stored reports and manual checks.
// 48 polls per day stay far below the 1,000 daily list-operation limit.
const interval = 1800000;
const workerUrl = 'https://hog-bug-empfang.benjamin-alexander-klewer.workers.dev';
const initializeOnly = process.argv.indexOf('--initialize') !== -1;

function log(message) { const line = new Date().toISOString() + ' ' + message; console.log(line); fs.appendFileSync(logFile, line + '\r\n', 'utf8'); }
function processExists(pid) { try { process.kill(pid, 0); return true; } catch (error) { return error.code !== 'ESRCH'; } }
function acquireLock() {
  try { fs.writeFileSync(lockFile, String(process.pid), { encoding: 'utf8', flag: 'wx' }); } catch {
    const pid = Number(fs.readFileSync(lockFile, 'utf8'));
    if (pid && processExists(pid)) { return false; }
    try { fs.unlinkSync(lockFile); } catch { return false; }
    return acquireLock();
  }
  process.on('exit', function () { try { if (Number(fs.readFileSync(lockFile, 'utf8')) === process.pid) { fs.unlinkSync(lockFile); } } catch {} });
  return true;
}
function xml(value) { return String(value || '').replace(/[&<>\"']/g, function (character) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&apos;' }[character]; }); }
function notify(reports) {
  if (process.platform !== 'win32') { return; }
  const names = reports.slice(0, 3).map(function (report) { return report.nick; }).join(', ');
  const more = reports.length > 3 ? ' und weitere' : '';
  const title = reports.length === 1 ? 'Neue Bugmeldung' : reports.length + ' neue Bugmeldungen';
  const text = names + more + ' · gespeichert in Hall of Games Bug-Meldungen';
  const payload = '<toast><visual><binding template="ToastGeneric"><text>' + xml(title) + '</text><text>' + xml(text) + '</text></binding></visual></toast>';
  const script = "$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Runtime.WindowsRuntime;$null=[Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom,ContentType=WindowsRuntime];$null=[Windows.UI.Notifications.ToastNotification,Windows.UI.Notifications,ContentType=WindowsRuntime];$null=[Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime];$xml=New-Object Windows.Data.Xml.Dom.XmlDocument;$xml.LoadXml('" + payload.replace(/'/g, "''") + "');$toast=[Windows.UI.Notifications.ToastNotification]::new($xml);[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Windows PowerShell').Show($toast)";
  try {
    const child = spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', script], { detached: true, stdio: 'ignore', windowsHide: true });
    child.unref();
  } catch (error) { log('Benachrichtigung konnte nicht angezeigt werden: ' + error.message); }
}
function readConfig() { try { return JSON.parse(fs.readFileSync(configFile, 'utf8')); } catch { return {}; } }
function writeConfig(value) { fs.writeFileSync(configFile, JSON.stringify(value, null, 2), { encoding: 'utf8', mode: 0o600 }); }
function validUrl(value) { return /^https:\/\/[A-Za-z0-9.-]+\.workers\.dev$/.test(String(value || '')) ? String(value).replace(/\/$/, '') : ''; }
function validToken(value) { return /^[A-Za-z0-9_-]{32,128}$/.test(String(value || '')); }
function settings() {
  const value = readConfig();
  if (!validUrl(value.workerUrl)) { value.workerUrl = validUrl(process.env.HOG_WORKER_URL) || workerUrl; }
  if (!validToken(value.submitToken)) { value.submitToken = crypto.randomBytes(32).toString('base64url'); }
  if (!validToken(value.pollToken)) { value.pollToken = crypto.randomBytes(32).toString('base64url'); }
  writeConfig(value);
  return value;
}
function connection(value) { return ['Hall of Games Bug-Empfang', '', 'Cloud-Adresse: ' + (value.workerUrl || 'noch nicht eingetragen'), 'App-Schlüssel: ' + value.submitToken, 'PC-Schlüssel: ' + value.pollToken, '', 'Diese Datei wird nur vom PC-Script verwendet.', 'Die Cloud-Adresse und der App-Schlüssel werden einmalig in /hog → Bugs hinterlegt.', 'Nicht weitergeben.'].join('\r\n'); }
function reportName(report) { return String(report.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) || 'bug'; }
function validReport(report) { const image = report && report.image; return report && /^[A-Za-z0-9_-]{1,80}$/.test(String(report.id || '')) && typeof report.nick === 'string' && typeof report.text === 'string' && (!image || (/^image\/(jpeg|png|webp)$/.test(String(image.type || '')) && /^[A-Za-z0-9+/]+={0,2}$/.test(String(image.data || '')) && String(image.data).length <= 80000)); }
function imageExtension(type) { return { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[type] || ''; }
function store(report) {
  const base = reportName(report), image = report.image, extension = image && imageExtension(image.type), imagePath = extension && path.join(reportsFolder, base + '.' + extension);
  if (imagePath) {
    fs.writeFileSync(imagePath + '.tmp', Buffer.from(image.data, 'base64'));
    fs.renameSync(imagePath + '.tmp', imagePath);
  }
  fs.writeFileSync(path.join(reportsFolder, base + '.json.tmp'), JSON.stringify(report, null, 2), 'utf8');
  fs.renameSync(path.join(reportsFolder, base + '.json.tmp'), path.join(reportsFolder, base + '.json'));
}
async function receive(value) {
  if (!value.workerUrl || !validToken(value.pollToken)) { return; }
  const headers = { 'X-HOG-Poller-Token': value.pollToken };
  const response = await fetch(value.workerUrl + '/poll', { headers: headers });
  if (!response.ok) { throw new Error('Cloud-Abruf: HTTP ' + response.status); }
  const data = await response.json(), reports = Array.isArray(data.reports) ? data.reports.filter(validReport) : [];
  if (!reports.length) { return; }
  reports.forEach(store);
  const ack = await fetch(value.workerUrl + '/ack', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-HOG-Poller-Token': value.pollToken }, body: JSON.stringify({ ids: reports.map(function (report) { return report.id; }) }) });
  if (!ack.ok) { throw new Error('Cloud-Bestätigung: HTTP ' + ack.status); }
  log(reports.length + ' Bugmeldung(en) gespeichert.');
  notify(reports);
}
fs.mkdirSync(connectionFolder, { recursive: true }); fs.mkdirSync(reportsFolder, { recursive: true }); fs.mkdirSync(logsFolder, { recursive: true });
const value = settings(); fs.writeFileSync(connectionFile, connection(value), { encoding: 'utf8', mode: 0o600 });
if (initializeOnly) { console.log('Verbindung vorbereitet: ' + connectionFile); process.exit(0); }
if (!acquireLock()) { console.log('Bug-Empfang läuft bereits.'); process.exit(0); }
log('Bug-Empfang gestartet.');
async function loop() { try { await receive(value); } catch (error) { log('Fehler: ' + error.message); } }
loop(); setInterval(loop, interval);
