const http = require('http');
const https = require('https');
const { limits } = require('./compatibilityPolicy');

class ExternalServerAccess {
    constructor(policy, options = {}) {
        this.policy = policy;
        this.now = options.now || Date.now;
        this.timeoutMs = options.timeoutMs || 15000;
        this.records = [];
        this.active = new Set();
        this.proxyChecked = false;
        this.setDomains(options.accessibleDomains || []);
    }

    setDomains(domains) {
        this.domains = Array.from(new Set(domains.map(value => {
            const text = String(value).trim();
            if (!text || /[\s/*?#@]/.test(text)) throw new TypeError('Domain-Freigaben müssen genaue Hostnamen ohne Pfad oder Wildcards sein.');
            const url = new URL('http://' + text);
            if (url.port || url.username || url.password) throw new TypeError('Domain-Freigaben dürfen keinen Port oder Zugangsdaten enthalten.');
            return url.hostname;
        })));
    }

    canAccessURL(value) {
        try {
            const url = new URL(value);
            return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && this.domains.includes(url.hostname);
        } catch (_) { return false; }
    }

    getAllAccessibleDomains() { return this.domains.map(name => ({ getDomainName: () => name, toString: () => name })); }

    getProxyAgent(url) {
        if (url.protocol !== 'https:') return undefined;
        const exclusions = String(process.env.NO_PROXY || process.env.no_proxy || '').split(',').map(value => value.trim().toLowerCase());
        if (exclusions.some(value => value === '*' || value === url.hostname || (value.startsWith('.') && url.hostname.endsWith(value)))) return undefined;
        if (this.proxyChecked) return this.proxyAgent;
        this.proxyChecked = true;
        let proxy = process.env.HTTPS_PROXY || process.env.HTTP_PROXY || process.env.https_proxy || process.env.http_proxy;
        if (!proxy && process.platform === 'win32') {
            try {
                proxy = require('child_process').execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command',
                    "[System.Net.WebRequest]::GetSystemWebProxy().GetProxy('https://example.com').AbsoluteUri"],
                { timeout: 5000, encoding: 'utf8', windowsHide: true }).trim();
                if (/^https:\/\/example\.com\/?$/.test(proxy)) proxy = null;
            } catch (_) { proxy = null; }
        }
        if (proxy) {
            const { HttpsProxyAgent } = require('https-proxy-agent');
            this.proxyAgent = new HttpsProxyAgent(proxy);
            this.policy.notice('http-proxy', 'Für HTTPS wird der konfigurierte Proxy verwendet.', 'info');
        }
        return this.proxyAgent;
    }
    getURL(url, parameters) { this.callURL(url, Object.assign({}, parameters, { method: 'GET' })); }
    postURL(url, parameters) { this.callURL(url, Object.assign({}, parameters, { method: 'POST' })); }
    touchURL(url, parameters) { this.callURL(url, Object.assign({}, parameters, { method: 'GET' }), true); }

    callURL(value, parameters = {}, discardBody = false) {
        let settled = false;
        let request;
        let deadline;
        let responseCode = 0;
        let responseHeaders = {};
        const response = {
            getURLString: () => value, getResponseCode: () => responseCode,
            getHeaderFieldNames: () => Object.keys(responseHeaders), getHeaderFields: () => ({ ...responseHeaders }),
            getHeaderFieldValues: name => { const entry = responseHeaders[String(name).toLowerCase()]; return entry === undefined ? [] : [].concat(entry); }
        };
        const complete = (success, data) => {
            if (settled) return;
            settled = true;
            clearTimeout(deadline);
            if (request) this.active.delete(request);
            const callback = success ? parameters.onSuccess : parameters.onFailure;
            if (typeof callback === 'function') {
                try { callback(data, response); }
                catch (error) { this.policy.notice('http-callback:' + error.message, 'Fehler im HTTP-Callback: ' + error.message, 'error'); }
            }
        };
        const fail = message => { this.policy.notice('http:' + message, message); complete(false, message); };
        if (!this.canAccessURL(value)) { fail('Domain ist im lokalen Testszenario nicht freigegeben: ' + value); return; }
        const url = new URL(value);
        const method = parameters.method || 'GET';
        if (!['GET', 'POST'].includes(method)) { fail('ExternalServerAccess unterstützt GET und POST.'); return; }
        let body = '';
        const headers = { Host: url.host, Connection: 'close' };
        if (parameters.headers !== undefined) { fail('HTTP-Header werden über parameter.header übergeben, nicht über headers.'); return; }
        for (const [name, content] of Object.entries(parameters.header || {})) {
            if (typeof content !== 'string') { fail('HTTP-Header müssen Strings enthalten.'); return; }
            headers[name] = content;
        }
        if (method === 'POST' && parameters.data !== undefined) {
            if (!parameters.data || typeof parameters.data !== 'object' || Array.isArray(parameters.data) ||
                Object.values(parameters.data).some(entry => typeof entry !== 'string')) {
                fail('POST-Daten müssen ein Objekt mit String-Werten sein.'); return;
            }
            body = new URLSearchParams(parameters.data).toString();
            headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8';
            headers['Content-Length'] = String(Buffer.byteLength(body));
        }
        const requestSize = Buffer.byteLength(method + ' ' + url.pathname + url.search + ' HTTP/1.1\r\n' +
            Object.entries(headers).map(([key, content]) => key + ': ' + content + '\r\n').join('') + '\r\n' + body);
        const timestamp = this.now();
        this.records = this.records.filter(record => timestamp - record.time < limits.networkWindowMs);
        if (requestSize > limits.requestBytes) { fail('HTTP-Request überschreitet 10 kB einschließlich Header.'); return; }
        if (this.active.size >= limits.concurrentRequests || this.records.length >= limits.requestsPerWindow ||
            this.records.reduce((sum, record) => sum + record.bytes, 0) + requestSize > limits.networkBytesPerWindow) {
            fail('HTTP-Kontingent oder Parallelitätslimit überschritten.'); return;
        }
        const record = { time: timestamp, bytes: requestSize };
        this.records.push(record);
        try {
            request = (url.protocol === 'https:' ? https : http).request(url, {
                method, headers, agent: this.getProxyAgent(url), maxHeaderSize: limits.responseBytes
            }, incoming => {
                responseCode = incoming.statusCode;
                responseHeaders = incoming.headers;
                let bytes = Buffer.byteLength('HTTP/' + incoming.httpVersion + ' ' + incoming.statusCode + ' ' + incoming.statusMessage + '\r\n' +
                    incoming.rawHeaders.join('\r\n') + '\r\n\r\n');
                record.bytes += bytes;
                const chunks = [];
                const checkLimit = () => {
                    if (bytes > limits.responseBytes || this.records.reduce((sum, item) => sum + item.bytes, 0) > limits.networkBytesPerWindow) {
                        fail('HTTP-Antwort oder Datenkontingent überschreitet das Limit einschließlich Header.');
                        incoming.destroy(); request.destroy(); return false;
                    }
                    return true;
                };
                if (!checkLimit()) return;
                incoming.on('data', chunk => {
                    bytes += chunk.length; record.bytes += chunk.length;
                    if (checkLimit() && !discardBody) chunks.push(chunk);
                });
                incoming.on('error', error => fail(error.message));
                incoming.on('aborted', () => fail('HTTP-Antwort wurde abgebrochen.'));
                incoming.on('end', () => complete(responseCode >= 200 && responseCode < 300, Buffer.concat(chunks).toString('utf8')));
            });
            this.active.add(request);
            deadline = setTimeout(() => { fail('HTTP-Zeitüberschreitung im Emulator.'); request.destroy(); }, this.timeoutMs);
            request.setTimeout(this.timeoutMs, () => { fail('HTTP-Zeitüberschreitung im Emulator.'); request.destroy(); });
            request.on('error', error => fail(error.message));
            request.end(body);
        } catch (error) { fail(error.message); }
    }

    shutdown() { for (const request of this.active) request.destroy(new Error('Externe Anfrage beim App-Shutdown abgebrochen.')); this.active.clear(); }
}

module.exports = { ExternalServerAccess };
