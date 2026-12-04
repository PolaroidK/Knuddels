"use strict";
const { createPermissions } = require("./permissions.generated");
const { createFingerprintLease, SPACING_MS } = require("./fingerprint-lease");
const { failure, validateLookup, sanitizeLookup } = require("./fingerprint-contract");
const LOOKUP_URL = "https://api.acoustid.org/v2/lookup";
const MAX_RESPONSE_BYTES = 1048576;

async function readResponse(response, signal) {
  const declared = Number(response.headers.get("content-length"));
  if (declared > MAX_RESPONSE_BYTES) throw failure(502, "lookup_unavailable");
  const reader = response.body?.getReader();
  if (!reader) throw failure(502, "lookup_unavailable");
  const parts = []; let length = 0, rejectAbort;
  const aborted = new Promise((_, reject) => { rejectAbort = reject; });
  const cancel = () => { void reader.cancel().catch(() => {}); rejectAbort(signal.reason); };
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) cancel();
  try {
    for (;;) {
      const { value, done } = await Promise.race([reader.read(), aborted]); if (done) break;
      length += value.length;
      if (length > MAX_RESPONSE_BYTES) { await reader.cancel(); throw failure(502, "lookup_unavailable"); }
      parts.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } catch (error) { if (error.status) throw error; throw failure(502, "lookup_unavailable"); }
  finally { signal?.removeEventListener("abort", cancel); reader.releaseLock(); }
}
function createFingerprintLookup({ db, Timestamp, getKey, fetchImpl = fetch, now = Date.now, timeoutMs = 10000, lookupUrl = LOOKUP_URL }) {
  const permissions = createPermissions({ db });
  const limiter = createFingerprintLease({ db, Timestamp, permissions, now });
  async function handle(caller, input, signal) {
    const correlation = validateLookup(input);
    if (!(await permissions.get(caller.uid)).musicUse) throw failure(403, "permission_denied");
    let key;
    try { key = getKey().trim(); } catch { throw failure(503, "lookup_not_configured"); }
    if (!/^[A-Za-z0-9_-]{8,128}$/.test(key)) throw failure(503, "lookup_not_configured");
    const lease = await limiter.acquire(caller.uid); let cooldown = SPACING_MS, upstreamSignal;
    try {
      if (signal?.aborted) throw failure(499, "lookup_cancelled");
      upstreamSignal = AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])]);
      const upstream = await fetchImpl(lookupUrl, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "MischWerk/1.0" },
        // AcoustID liest eine durch Leerzeichen getrennte Auswahl. URLSearchParams
        // kodiert diese korrekt als Formular-Plus; ein literales + würde zu %2B.
        body: new URLSearchParams({ client: key, duration: String(input.duration), fingerprint: input.fingerprint, meta: "recordings isrcs", format: "json" }),
        signal: upstreamSignal });
      if (upstream.status === 429) {
        const seconds = Number(upstream.headers.get("retry-after"));
        cooldown = Math.min(60000, Math.max(1000, Number.isFinite(seconds) ? seconds * 1000 : 1000));
        await upstream.body?.cancel(); throw failure(429, "lookup_busy", cooldown);
      }
      if (!upstream.ok) { await upstream.body?.cancel(); throw failure(502, "lookup_unavailable"); }
      const result = { ...sanitizeLookup(await readResponse(upstream, upstreamSignal)), ...correlation };
      const serialized = JSON.stringify(result);
      if (Buffer.byteLength(serialized, "utf8") > MAX_RESPONSE_BYTES || serialized.includes(key)) throw failure(502, "lookup_unavailable");
      return result;
    } catch (error) {
      if (signal?.aborted) throw failure(499, "lookup_cancelled");
      if (upstreamSignal?.aborted && upstreamSignal.reason?.name === "TimeoutError") throw failure(504, "lookup_timeout");
      if (error.status) throw error;
      throw failure(signal?.aborted ? 499 : error.name === "TimeoutError" ? 504 : 502,
        signal?.aborted ? "lookup_cancelled" : error.name === "TimeoutError" ? "lookup_timeout" : "lookup_unavailable");
    } finally { await limiter.release(lease, cooldown); }
  }
  return { handle };
}
module.exports = { createFingerprintLookup, LOOKUP_URL, MAX_RESPONSE_BYTES };
