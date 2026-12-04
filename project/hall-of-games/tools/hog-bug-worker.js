// Cloudflare Worker für Hall-of-Games-Bugmeldungen.
// Bindings: HOG_BUGS (KV), HOG_SUBMIT_TOKEN und HOG_POLL_TOKEN (Secrets).
var FTP_USER_ID = '30807197';
var MAX_REPORTS = 100;

function text(status, body) {
  return new Response(body, { status: status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}

function json(status, body) {
  return new Response(JSON.stringify(body), { status: status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

function token(request, name, expected) {
  var actual = request.headers.get(name) || '';
  return typeof expected === 'string' && expected.length > 0 && actual.length === expected.length && actual === expected;
}

function reportId(value) {
  var id = String(value || '');
  return /^[A-Za-z0-9_-]{1,80}$/.test(id) ? id : '';
}

function cleanReport(value) {
  var report = value && typeof value === 'object' ? value : {};
  var id = reportId(report.id);
  if (!id || typeof report.nick !== 'string' || typeof report.text !== 'string' || report.nick.length > 40 || report.text.length > 500) { return null; }
  var picture = report.image && typeof report.image === 'object' ? report.image : null, result = { id: id, nick: report.nick, text: report.text, at: Number(report.at) || Date.now(), version: String(report.version || '').slice(0, 40) };
  if (report.imageUpload) { if (picture || reportId(report.imageUpload) !== id) { return null; } result.imageUpload = id; }
  if (picture) { if (!/^image\/(jpeg|png|webp)$/.test(String(picture.type || '')) || !/^[A-Za-z0-9+/]+={0,2}$/.test(String(picture.data || '')) || String(picture.data).length > 80000) { return null; } result.image = { type: String(picture.type), data: String(picture.data) }; }
  return result;
}

async function bodyData(request) {
  var raw = await request.text(), data;
  try { data = JSON.parse(raw); } catch (error) { data = null; }
  if (data && typeof data === 'object') { return data; }
  return Object.fromEntries(new URLSearchParams(raw));
}

async function bodyReport(request) {
  var data = await bodyData(request);
  return data && typeof data.report === 'string' ? JSON.parse(data.report) : null;
}

function uploadKey(id, part) { return 'upload:' + id + ':' + part; }

async function acceptImage(request, env) {
  var data = await bodyData(request), id = reportId(data && data.id), index = Number(data && data.index), total = Number(data && data.total), type = String(data && data.type || ''), chunk = String(data && data.chunk || ''), meta;
  if (!id || !Number.isInteger(index) || !Number.isInteger(total) || index < 0 || total < 1 || index >= total || total > 12 || !/^image\/(jpeg|png|webp)$/.test(type) || !/^[A-Za-z0-9+/]+={0,2}$/.test(chunk) || chunk.length > 7500) { return null; }
  try { meta = JSON.parse(await env.HOG_BUGS.get(uploadKey(id, 'meta')) || 'null'); } catch (error) { meta = null; }
  if (meta && (meta.total !== total || meta.type !== type)) { return null; }
  await Promise.all([env.HOG_BUGS.put(uploadKey(id, 'meta'), JSON.stringify({ total: total, type: type }), { expirationTtl: 3600 }), env.HOG_BUGS.put(uploadKey(id, String(index)), chunk, { expirationTtl: 3600 })]);
  return { id: id, index: index, total: total };
}

async function attachImage(report, env) {
  var id = report && report.imageUpload, meta, chunks, image;
  if (!id) { return report; }
  try { meta = JSON.parse(await env.HOG_BUGS.get(uploadKey(id, 'meta')) || 'null'); } catch (error) { meta = null; }
  if (!meta || !Number.isInteger(meta.total) || meta.total < 1 || meta.total > 12 || !/^image\/(jpeg|png|webp)$/.test(String(meta.type || ''))) { return null; }
  chunks = await Promise.all(Array.from({ length: meta.total }, function (unused, index) { return env.HOG_BUGS.get(uploadKey(id, String(index))); }));
  image = chunks.join('');
  if (chunks.some(function (chunk) { return typeof chunk !== 'string'; }) || !/^[A-Za-z0-9+/]+={0,2}$/.test(image) || image.length > 80000) { return null; }
  delete report.imageUpload; report.image = { type: meta.type, data: image };
  await Promise.all(['meta'].concat(chunks.map(function (unused, index) { return String(index); })).map(function (part) { return env.HOG_BUGS.delete(uploadKey(id, part)); }));
  return report;
}

async function pending(env) {
  var listed = await env.HOG_BUGS.list({ prefix: 'report:', limit: MAX_REPORTS });
  var keys = listed.keys.sort(function (left, right) { return left.name < right.name ? -1 : left.name > right.name ? 1 : 0; });
  var reports = await Promise.all(keys.map(async function (entry) { var value = await env.HOG_BUGS.get(entry.name); try { return value ? JSON.parse(value) : null; } catch (error) { return null; } }));
  return reports.filter(Boolean);
}

async function acknowledge(request, env) {
  var body = await request.json(), ids = body && Array.isArray(body.ids) ? body.ids : [];
  var valid = ids.map(reportId).filter(Boolean).slice(0, MAX_REPORTS);
  await Promise.all(valid.map(function (id) { return env.HOG_BUGS.delete('report:' + id); }));
  return json(200, { removed: valid.length });
}

export default {
  async fetch(request, env) {
    var url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/knuddelsAccess.txt') { return text(200, FTP_USER_ID + '\n'); }
    if (request.method === 'GET' && url.pathname === '/health') { return json(200, { ready: true }); }
    if (request.method === 'POST' && url.pathname === '/report') {
      if (!token(request, 'X-HOG-Bug-Token', env.HOG_SUBMIT_TOKEN)) { return text(401, 'Nicht autorisiert.\n'); }
      try {
        var report = cleanReport(await bodyReport(request)); report = await attachImage(report, env);
        if (!report) { return text(400, 'Ungültige Meldung.\n'); }
        await env.HOG_BUGS.put('report:' + report.id, JSON.stringify(report));
        return json(201, { stored: report.id });
      } catch (error) { return text(400, 'Ungültige Meldung.\n'); }
    }
    if (request.method === 'POST' && url.pathname === '/image') {
      if (!token(request, 'X-HOG-Bug-Token', env.HOG_SUBMIT_TOKEN)) { return text(401, 'Nicht autorisiert.\n'); }
      try { var image = await acceptImage(request, env); return image ? json(201, image) : text(400, 'Ungültiger Bildanhang.\n'); } catch (error) { return text(400, 'Ungültiger Bildanhang.\n'); }
    }
    if (request.method === 'GET' && url.pathname === '/poll') {
      if (!token(request, 'X-HOG-Poller-Token', env.HOG_POLL_TOKEN)) { return text(401, 'Nicht autorisiert.\n'); }
      return json(200, { reports: await pending(env) });
    }
    if (request.method === 'POST' && url.pathname === '/ack') {
      if (!token(request, 'X-HOG-Poller-Token', env.HOG_POLL_TOKEN)) { return text(401, 'Nicht autorisiert.\n'); }
      try { return await acknowledge(request, env); } catch (error) { return text(400, 'Ungültige Bestätigung.\n'); }
    }
    return text(404, 'Nicht gefunden.\n');
  }
};
