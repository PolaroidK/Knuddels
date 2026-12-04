(function (root) {
  "use strict";
  const fields = [
    "schema",
    "scope",
    "catalogId",
    "audioHashAlgorithm",
    "audioSha256",
    "state",
    "rampMs",
    "durationMs",
    "analyzedUntilMs",
    "uncertaintyMs",
    "method",
    "modelSha256",
    "analysisVersion",
    "origin",
    "revision",
    "updatedUtc",
  ];
  const hash = (value) =>
    typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
  const identifier = (value) =>
    typeof value === "string" &&
    /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(value);
  const integer = (value, min, max) =>
    Number.isSafeInteger(value) && value >= min && value <= max;
  function validateRamp(value) {
    const invalid = () => {
      throw new Error("Die Ramp-Angabe ist ungültig.");
    };
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      Object.keys(value).length !== fields.length ||
      fields.some((key) => !Object.hasOwn(value, key))
    )
      invalid();
    if (
      value.schema !== 1 ||
      !["shared", "local"].includes(value.scope) ||
      (value.scope === "shared"
        ? !identifier(value.catalogId)
        : value.catalogId !== null) ||
      value.audioHashAlgorithm !== "mp3-audiobounds-sha256-v1" ||
      !hash(value.audioSha256) ||
      ![
        "estimated",
        "corrected",
        "candidate",
        "uncertain",
        "not-detected-in-scan",
        "unavailable",
      ].includes(value.state) ||
      !integer(value.durationMs, 1, 604800000) ||
      !integer(value.analyzedUntilMs, 0, value.durationMs) ||
      !integer(value.revision, 1, 2147483647) ||
      typeof value.updatedUtc !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?Z$/.test(
        value.updatedUtc,
      ) ||
      !Number.isFinite(Date.parse(value.updatedUtc))
    )
      invalid();
    if (
      value.rampMs !== null &&
      !integer(value.rampMs, 0, value.analyzedUntilMs)
    )
      invalid();
    if (
      value.rampMs === null
        ? value.uncertaintyMs !== null
        : !integer(value.uncertaintyMs, 0, value.durationMs)
    )
      invalid();
    if (value.state === "unavailable") {
      if (
        value.rampMs !== null ||
        value.analyzedUntilMs !== 0 ||
        value.method !== null ||
        value.modelSha256 !== null ||
        value.analysisVersion !== null ||
        value.origin !== "automatic"
      )
        invalid();
    } else if (value.state === "corrected") {
      if (
        value.rampMs === null ||
        value.origin !== "manual" ||
        value.method !== "manual" ||
        value.analysisVersion !== "manual-v1" ||
        value.modelSha256 !== null
      )
        invalid();
    } else {
      if (
        value.origin !== "automatic" ||
        !identifier(value.method) ||
        !identifier(value.analysisVersion) ||
        !hash(value.modelSha256)
      )
        invalid();
      if (value.state === "estimated" && value.rampMs === null) invalid();
      if (value.state === "not-detected-in-scan" && value.rampMs !== null)
        invalid();
    }
    return Object.freeze(
      Object.fromEntries(fields.map((key) => [key, value[key]])),
    );
  }
  function parseRamp(text) {
    if (
      typeof text !== "string" ||
      new TextEncoder().encode(text).length > 8192
    )
      throw new Error("Die Ramp-Angabe ist zu groß.");
    const keys = new Set();
    // Schlüssel vor JSON.parse prüfen, damit doppelte und maskierte Schlüssel nicht verloren gehen.
    for (let index = 0; index < text.length; index++) {
      if (text[index] !== '"') continue;
      const start = index++;
      while (index < text.length && text[index] !== '"') {
        if (text[index] === "\\") index++;
        index++;
      }
      let next = index + 1;
      while (/\s/.test(text[next] || "") && next < text.length) next++;
      if (text[next] !== ":") continue;
      const key = JSON.parse(text.slice(start, index + 1));
      if (keys.has(key))
        throw new Error("Die Ramp-Angabe enthält doppelte Felder.");
      keys.add(key);
    }
    return validateRamp(JSON.parse(text));
  }
  function projectRamp(ramp, positionSeconds, durationSeconds) {
    if (!ramp)
      return { state: "unknown", value: "—", description: "Keine Ramp-Angabe" };
    try {
      validateRamp(ramp);
    } catch {
      return {
        state: "unknown",
        value: "—",
        description: "Ramp-Angabe prüfen",
      };
    }
    if (["candidate", "uncertain"].includes(ramp.state))
      return {
        state: "uncertain",
        value: "Unsicher",
        description: "Keine verlässliche Anmoderationszeit",
      };
    if (["unavailable", "not-detected-in-scan"].includes(ramp.state))
      return {
        state: "unknown",
        value: "—",
        description:
          ramp.state === "unavailable"
            ? "Keine Ramp-Angabe"
            : "Kein Stimmeinsatz im analysierten Ausschnitt erkannt",
      };
    if (
      !Number.isFinite(positionSeconds) ||
      positionSeconds < 0 ||
      !Number.isFinite(durationSeconds) ||
      durationSeconds <= 0 ||
      ramp.rampMs > durationSeconds * 1000 + 1
    )
      return {
        state: "unknown",
        value: "—",
        description: "Ramp passt nicht zum geladenen Titel",
      };
    const approximate = ramp.state === "estimated";
    if (ramp.rampMs === 0)
      return {
        state: "ended",
        value: "Ab Beginn",
        description: "Stimme setzt ab Dateibeginn ein",
      };
    const remainingMs = Math.max(0, ramp.rampMs - positionSeconds * 1000);
    const tenths = Math.ceil(remainingMs / 100);
    const value = `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, "0")},${tenths % 10}`;
    return {
      state:
        remainingMs === 0 ? "ended" : remainingMs <= 5000 ? "ending" : "ready",
      remainingMs,
      value: (approximate && remainingMs > 0 ? "≈ " : "") + value,
      description:
        remainingMs === 0
          ? "Stimmeinsatz erreicht"
          : approximate
            ? "Automatisch ermittelte Ramp · ungefähr"
            : "Manuell bestätigte Ramp",
    };
  }
  function selectRampRevision(current, incoming) {
    if (!incoming) return { ramp: null, issue: "missing" };
    const next = validateRamp(incoming);
    if (!current) return { ramp: next, issue: null };
    const previous = validateRamp(current);
    if (previous.audioSha256 !== next.audioSha256)
      return { ramp: null, issue: "audio-changed" };
    // Für dieselbe Audiospur schlägt eine manuelle Korrektur stets die automatische
    // Analyse, unabhängig davon, ob eine der beiden lokal oder gemeinsam vorliegt.
    if (previous.origin === "manual" && next.origin === "automatic")
      return { ramp: previous, issue: null };
    if (previous.origin === "automatic" && next.origin === "manual")
      return { ramp: next, issue: null };
    if (previous.scope === "shared" && next.scope === "local")
      return { ramp: previous, issue: null };
    if (previous.scope === "local" && next.scope === "shared")
      return { ramp: next, issue: null };
    if (next.revision < previous.revision)
      return { ramp: previous, issue: null };
    if (
      next.revision === previous.revision &&
      JSON.stringify(previous) !== JSON.stringify(next)
    )
      return { ramp: null, issue: "conflict" };
    return { ramp: next, issue: null };
  }
  const api = { validateRamp, parseRamp, projectRamp, selectRampRevision };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkRampContract = api;
})(typeof window === "object" ? window : globalThis);
