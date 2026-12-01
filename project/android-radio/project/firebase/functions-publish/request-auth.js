const crypto = require("node:crypto");

const MAX_PAYLOAD_LENGTH = 256_000;
const MAX_AGE_MS = 45_000;
const MAX_FUTURE_MS = 15_000;
const NONCE_PATTERN = /^[A-Za-z0-9]{16}$/;
const SIGNATURE_PATTERN = /^[0-9a-f]{64}$/;
const own = (value, key) => value !== null && typeof value === "object" &&
  Object.prototype.hasOwnProperty.call(value, key);

function contentType(request) {
  const type = (request.get("content-type") || "").split(";", 1)[0].trim().toLowerCase();
  return ["application/json", "application/x-www-form-urlencoded", "text/plain", "application/octet-stream"].includes(type)
    ? type : type ? "other" : "none";
}

function decodeBody(request, type) {
  const body = request.body === undefined ? request.rawBody : request.body;
  if (body && typeof body === "object" && !Buffer.isBuffer(body)) {
    return Array.isArray(body) ? null : body;
  }
  if (typeof body !== "string" && !Buffer.isBuffer(body)) return null;
  const text = Buffer.isBuffer(body) ? body.toString("utf8") : body;
  try {
    if (type === "application/json") {
      const parsed = JSON.parse(text);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    }
    if (type === "application/x-www-form-urlencoded") {
      const parsed = Object.create(null);
      for (const [key, value] of new URLSearchParams(text)) {
        if (own(parsed, key)) return null;
        parsed[key] = value;
      }
      return parsed;
    }
  } catch {
    // Ungültige Transportdaten ergeben dieselbe öffentliche Auth-Fehlerantwort.
  }
  return null;
}

function timestampBucket(value, nowMs) {
  if (typeof value !== "string" || !/^\d{1,16}$/.test(value)) return "invalid";
  const timestamp = Number(value);
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) return "invalid";
  if (nowMs - timestamp > MAX_AGE_MS) return "stale";
  if (timestamp - nowMs > MAX_FUTURE_MS) return "future";
  return "ok";
}

function constantTimeMatch(value, expected) {
  if (typeof value !== "string" || typeof expected !== "string" || !expected) return false;
  const supplied = Buffer.from(value, "utf8");
  const target = Buffer.from(expected, "utf8");
  return supplied.length === target.length && crypto.timingSafeEqual(supplied, target);
}

function authenticateRequest(request, secret, nowMs) {
  const requestContentType = contentType(request);
  const body = decodeBody(request, requestContentType);
  const authHeader = request.get("authorization") || "";
  const bearerPrefixPresent = authHeader.startsWith("Bearer ");
  const supplied = bearerPrefixPresent ? authHeader.slice(7) : "";
  const signed = ["ts", "nonce", "sig"].some((key) => own(body, key));
  const authMode = authHeader ? "bearer" : signed ? "signed" : "none";
  const diagnostics = {
    authMode,
    payloadPresent: own(body, "payload"),
    tsPresent: own(body, "ts"),
    nonceStringOk: typeof body?.nonce === "string" && NONCE_PATTERN.test(body.nonce),
    sigPresent: own(body, "sig"),
    sigLength: typeof body?.sig === "string" ? body.sig.length : 0,
    tsSkewBucket: timestampBucket(body?.ts, nowMs),
    requestContentType,
    authorizationHeaderPresent: authHeader.length > 0,
    bearerPrefixPresent,
    deliveredTokenLength: Buffer.byteLength(supplied, "utf8"),
    probeHeaderPresent: request.get("x-mischwerk-probe") !== undefined,
  };
  if (authMode === "bearer") {
    return { authenticated: constantTimeMatch(supplied, secret), body, diagnostics };
  }
  if (authMode !== "signed" || typeof secret !== "string" || !secret ||
      typeof body.payload !== "string" || body.payload.length > MAX_PAYLOAD_LENGTH ||
      diagnostics.tsSkewBucket !== "ok" || !diagnostics.nonceStringOk ||
      typeof body.sig !== "string" || !SIGNATURE_PATTERN.test(body.sig)) {
    return { authenticated: false, body, diagnostics };
  }
  // Exakt die übertragene Zeichenfolge signieren, vor jedem JSON-Parsing.
  const expected = crypto.createHmac("sha256", Buffer.from(secret, "utf8"))
    .update("v1." + body.ts + "." + body.nonce + "." + body.payload, "utf8")
    .digest();
  const received = Buffer.from(body.sig, "hex");
  const authenticated = received.length === expected.length && crypto.timingSafeEqual(received, expected);
  return { authenticated, body, diagnostics };
}

module.exports = { authenticateRequest, MAX_PAYLOAD_LENGTH };
