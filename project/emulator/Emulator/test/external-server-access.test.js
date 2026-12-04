const assert = require('assert/strict');
const http = require('http');
const { ExternalServerAccess } = require('../runtime/externalServerAccess');
const { CompatibilityPolicy } = require('../runtime/compatibilityPolicy');

(async function() {
    let requests = 0;
    const server = http.createServer((request, response) => {
        requests++;
        if (request.url === '/hang') return;
        if (request.url === '/large') { response.end('ä'.repeat(26000)); return; }
        if (request.url === '/headers') { response.setHeader('X-Large', 'x'.repeat(51000)); response.end('small'); return; }
        if (request.url === '/headers-medium') { response.setHeader('X-Medium', 'x'.repeat(20000)); response.end('small'); return; }
        if (request.url === '/failure') { response.writeHead(503); response.end('nicht verfügbar'); return; }
        if (request.url === '/redirect') { response.writeHead(302, { Location: 'http://unapproved.example/' }); response.end(); return; }
        let body = '';
        request.on('data', chunk => { body += chunk; });
        request.on('end', () => response.end(JSON.stringify({ method: request.method, body, header: request.headers['x-test'] || '', contentType: request.headers['content-type'] || '' })));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const url = 'http://127.0.0.1:' + server.address().port;
    const policy = new CompatibilityPolicy({}, () => {});
    const api = new ExternalServerAccess(policy, { timeoutMs: 50 });
    const call = (method, address, parameters = {}) => new Promise(resolve => {
        api[method](address, Object.assign({}, parameters, {
            onSuccess: (data, response) => resolve({ ok: true, data, code: response.getResponseCode() }),
            onFailure: (data, response) => resolve({ ok: false, data, code: response.getResponseCode() })
        }));
    });
    try {
        assert.equal((await call('getURL', url)).ok, false); assert.equal(requests, 0, 'Nicht freigegebene Domains dürfen nicht kontaktiert werden.');
        api.setDomains(['127.0.0.1']);
        assert.equal(api.canAccessURL(url), true); assert.equal(api.canAccessURL('file:///test'), false);
        assert.equal(api.canAccessURL('http://127.0.0.1.evil.example'), false);
        assert.throws(() => api.setDomains(['*.example.org']));
        assert.equal(api.getAllAccessibleDomains()[0].getDomainName(), '127.0.0.1');
        const get = await call('getURL', url + '/ok'); assert.equal(get.ok, true); assert.equal(JSON.parse(get.data).method, 'GET');
        const post = await call('postURL', url + '/ok', { data: { name: 'Grüße', value: '42' }, header: { 'X-Test': 'test' } });
        assert.equal(post.ok, true); const result = JSON.parse(post.data);
        assert.equal(result.method, 'POST'); assert.equal(result.header, 'test'); assert.match(result.contentType, /form-urlencoded/);
        assert.equal(new URLSearchParams(result.body).get('name'), 'Grüße');
        assert.equal((await call('postURL', url, { data: 'wrong' })).ok, false);
        assert.equal((await call('postURL', url, { data: { number: 7 } })).ok, false);
        assert.equal((await call('getURL', url, { headers: { anything: 'wrong parameter' } })).ok, false);
        assert.equal((await call('getURL', url + '/failure')).code, 503);
        assert.equal((await call('getURL', url + '/failure')).ok, false);
        assert.equal((await call('getURL', url + '/redirect')).ok, false, 'Weiterleitungen dürfen die Domain-Prüfung nicht umgehen.');
        const beforeLarge = requests;
        assert.equal((await call('postURL', url, { data: { value: 'x'.repeat(10001) } })).ok, false);
        assert.equal(requests, beforeLarge, 'Überlange Requests müssen vor dem Netzwerkzugriff scheitern.');
        assert.equal((await call('getURL', url + '/large')).ok, false, 'Antwortlimit muss UTF-8-Bytes zählen.');
        assert.equal((await call('getURL', url + '/headers')).ok, false, 'Antwortheader gehören zum Limit.');
        assert.equal((await call('getURL', url + '/headers-medium')).ok, true, 'Nodes kleineres Standard-Headerlimit darf gültige Plattformantworten nicht ablehnen.');
        const timeout = await call('getURL', url + '/hang'); assert.equal(timeout.ok, false); assert.match(timeout.data, /Zeitüberschreitung/);
        await new Promise(resolve => setTimeout(resolve, 10)); assert.equal(api.active.size, 0);
        api.records = []; api.timeoutMs = 5000;
        const held = Array.from({ length: 50 }, () => call('getURL', url + '/hang'));
        assert.equal((await call('getURL', url + '/ok')).ok, false, 'Der 51. parallele Request muss scheitern.');
        api.shutdown(); await Promise.all(held);
        api.records = [];
        let now = 1000; api.now = () => now;
        for (let index = 0; index < 100; index++) assert.equal((await call('getURL', url + '/ok')).ok, true);
        assert.equal((await call('getURL', url + '/ok')).ok, false, 'Der 101. Request im Zeitfenster muss scheitern.');
        now += 600000; assert.equal((await call('getURL', url + '/ok')).ok, true, 'Abgelaufene Kontingente müssen freigegeben werden.');
        api.records = [{ time: now, bytes: 50000000 }]; assert.equal((await call('getURL', url + '/ok')).ok, false);
        console.log('Externe Server: Freigaben, GET/POST, Fehler, Header, UTF-8, Timeout und Kontingente geprüft.');
    } finally {
        api.shutdown(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
