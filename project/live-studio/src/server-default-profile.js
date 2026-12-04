"use strict";

const { createUserError } = require("./user-errors");

const { moderatorIdFromMountpoint } = require("./spcast-access");
const PUBLIC_FIELDS = ["presetId", "revision", "name", "host", "port", "tls", "isPublic", "bitrateKbps"];

function validateBundledServerDefault(bundled) {
  if (!bundled || typeof bundled !== "object" || Array.isArray(bundled)
    || Object.keys(bundled).some((key) => !PUBLIC_FIELDS.includes(key))
    || typeof bundled.presetId !== "string" || !/^[a-z0-9-]{1,64}$/.test(bundled.presetId)
    || !Number.isInteger(bundled.revision) || bundled.revision < 1
    || typeof bundled.name !== "string" || bundled.name.length < 2 || bundled.name.length > 48
    || typeof bundled.host !== "string" || !bundled.host || /[\s/?#@:\\]/.test(bundled.host)
    || !Number.isInteger(bundled.port) || bundled.port < 1 || bundled.port > 65535
    || typeof bundled.tls !== "boolean" || typeof bundled.isPublic !== "boolean"
    || (Object.hasOwn(bundled, "bitrateKbps") && ![32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320].includes(bundled.bitrateKbps)))
    throw createUserError("Die öffentliche Sendeserver-Vorgabe ist ungültig oder enthält unerlaubte Felder. Zugangsdaten dürfen nicht mitgeliefert werden.");
  return bundled;
}

function reconcileServerProfiles(stored, bundled) {
  validateBundledServerDefault(bundled);
  const profiles = Array.isArray(stored.serverProfiles)
    ? stored.serverProfiles.filter((profile) => typeof profile?.id === "string" && /^[a-z0-9-]{1,64}$/.test(profile.id))
    : [];
  const existing = profiles.find((profile) => profile.id === "default");
  // Altdaten-Schutz: Zugänge einer früheren Sendervorgabe (anderes builtInPresetId) werden nicht übernommen.
  const samePreset = existing?.builtInPresetId === bundled.presetId;
  let builtIn = existing;
  if (!samePreset || existing.builtInRevision !== bundled.revision) {
    const { revision, presetId, ...connection } = bundled;
    builtIn = {
      id: "default",
      ...connection,
      builtInPresetId: presetId,
      builtInRevision: revision,
      mountpoint: samePreset && moderatorIdFromMountpoint(existing.mountpoint) ? existing.mountpoint : "",
      // Persönliche Zugänge bleiben bei Updates derselben Sendervorgabe erhalten.
      username: samePreset && typeof existing.username === "string" ? existing.username : "",
      passwordEncrypted: samePreset && typeof existing.passwordEncrypted === "string" ? existing.passwordEncrypted : "",
    };
  }
  const nextProfiles = [builtIn, ...profiles.filter((profile) => profile.id !== "default")];
  const activeServerId = nextProfiles.some((profile) => profile.id === stored.activeServerId)
    ? stored.activeServerId : "default";
  return {
    profiles: nextProfiles,
    activeServerId,
    changed: JSON.stringify(stored.serverProfiles) !== JSON.stringify(nextProfiles)
      || stored.activeServerId !== activeServerId
      || JSON.stringify(stored.server) !== JSON.stringify(nextProfiles.find((profile) => profile.id === activeServerId)),
  };
}

module.exports = { validateBundledServerDefault, reconcileServerProfiles };
