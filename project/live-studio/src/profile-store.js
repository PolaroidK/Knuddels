const { createUserError } = require("./user-errors");
const { randomUUID, createHash } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const {replaceFileAtomically} = require('./atomic-file');

const DEFAULT_PROFILE = { id: "default", name: "Standard", createdAt: 0 };

function createProfileStore(userDataPath) {
  const registryPath = path.join(userDataPath, "profiles.json");
  const profilesPath = path.join(userDataPath, "profiles");
  let accountSelection = Promise.resolve();

  async function writeRegistry(registry) {
    await fs.mkdir(userDataPath, { recursive: true });
    const temporaryPath = `${registryPath}.${randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporaryPath, JSON.stringify(registry, null, 2), { encoding: "utf8", mode: 0o600 });
      await replaceFileAtomically(temporaryPath, registryPath);
    } catch {
      await fs.rm(temporaryPath, { force: true }).catch(() => {});
      throw createUserError("Die Profile konnten nicht gespeichert werden.");
    }
  }

  // Altdaten-Migration: Installationen vor der Profilverwaltung speicherten settings.json direkt im
  // Benutzerdatenordner. Ohne profiles.json wird sie einmalig in das Standardprofil kopiert.
  async function copyLegacyRootSettings() {
    const defaultDirectory = path.join(profilesPath, DEFAULT_PROFILE.id);
    await fs.mkdir(defaultDirectory, { recursive: true });
    try {
      await fs.copyFile(path.join(userDataPath, "settings.json"), path.join(defaultDirectory, "settings.json"), fs.constants.COPYFILE_EXCL);
    } catch (copyError) {
      if (copyError.code !== "ENOENT" && copyError.code !== "EEXIST") throw copyError;
    }
  }

  async function readRegistry() {
    try {
      const registry = JSON.parse(await fs.readFile(registryPath, "utf8"));
      const profiles = Array.isArray(registry.profiles)
        ? registry.profiles.filter((profile) => typeof profile?.id === "string" && /^[a-z0-9-]{1,64}$/.test(profile.id)
          && typeof profile.name === "string" && profile.name.length > 0).slice(0, 50)
        : [];
      const activeProfileId = profiles.some((profile) => profile.id === registry.activeProfileId)
        ? registry.activeProfileId
        : profiles[0]?.id || DEFAULT_PROFILE.id;
      return { version: 1, activeProfileId, profiles: profiles.length ? profiles : [DEFAULT_PROFILE] };
    } catch (error) {
      if (error.code !== "ENOENT") throw createUserError("Die Profile konnten nicht gelesen werden.");
      await copyLegacyRootSettings();
      const registry = { version: 1, activeProfileId: DEFAULT_PROFILE.id, profiles: [DEFAULT_PROFILE] };
      await writeRegistry(registry);
      return registry;
    }
  }

  async function initialize() {
    const registry = await readRegistry();
    await Promise.all(registry.profiles.map((profile) => fs.mkdir(path.join(profilesPath, profile.id), { recursive: true })));
    return registry;
  }

  async function create(name) {
    const normalizedName = typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
    if (normalizedName.length < 2 || normalizedName.length > 32) {
      throw createUserError("Der Profilname muss zwischen 2 und 32 Zeichen lang sein.");
    }
    const registry = await readRegistry();
    if (registry.profiles.length >= 50) throw createUserError("Es können höchstens 50 Profile angelegt werden.");
    if (registry.profiles.some((profile) => profile.name.toLocaleLowerCase("de-DE") === normalizedName.toLocaleLowerCase("de-DE"))) {
      throw createUserError("Ein Profil mit diesem Namen gibt es bereits.");
    }
    const profile = { id: randomUUID(), name: normalizedName, createdAt: Date.now() };
    await fs.mkdir(path.join(profilesPath, profile.id), { recursive: true });
    const next = { ...registry, activeProfileId: profile.id, profiles: [...registry.profiles, profile] };
    await writeRegistry(next);
    return next;
  }

  async function activate(profileId) {
    const registry = await readRegistry();
    if (!registry.profiles.some((profile) => profile.id === profileId)) throw createUserError("Dieses Profil wurde nicht gefunden.");
    const next = { ...registry, activeProfileId: profileId };
    await writeRegistry(next);
    return next;
  }

  function activateFirebaseAccount(projectId, uid, displayName = '', {claimLegacy=false} = {}) {
    if (typeof projectId !== 'string' || !/^[a-z][a-z0-9-]{4,62}$/.test(projectId)
        || typeof uid !== 'string' || !uid.trim() || uid.length > 128 || /[\u0000-\u001f\u007f]/u.test(uid))
      return Promise.reject(createUserError('Das angemeldete Konto kann keinem lokalen Profil zugeordnet werden.'));
    const operation = accountSelection.then(async () => {
      const registry = await initialize();
      let profile = registry.profiles.find(item => item.firebaseProjectId === projectId && item.firebaseUid === uid);
      let profiles = registry.profiles;
      if (!profile) {
        // Altdaten-Migration: Profile aus der Zeit vor der Kontozuordnung besitzen kein firebaseUid.
        if (claimLegacy && !profiles.some(item => item.firebaseUid)) {
          // Den bisherigen persönlichen Bestand einmalig dem bereits angemeldeten
          // Konto zuordnen. Keine Einstellungen verschieben oder überschreiben.
          profile = { ...profiles.find(item => item.id === registry.activeProfileId), firebaseProjectId:projectId, firebaseUid:uid };
          profiles = profiles.map(item => item.id === profile.id ? profile : item);
        } else {
          if (profiles.length >= 50) throw createUserError('Es können höchstens 50 lokale Kontoprofile angelegt werden.');
          const id = 'account-' + createHash('sha256').update(projectId + ':' + uid).digest('hex').slice(0,40);
          if (profiles.some(item => item.id === id)) throw createUserError('Das lokale Kontoprofil ist nicht eindeutig zugeordnet.');
          profile = { id, name:String(displayName || 'MischWerk-Konto').trim().slice(0,32) || 'MischWerk-Konto',
            createdAt:Date.now(), firebaseProjectId:projectId, firebaseUid:uid };
          profiles = [...profiles, profile];
          await fs.mkdir(path.join(profilesPath,id), {recursive:true});
        }
      }
      if (profile.id === registry.activeProfileId && profiles === registry.profiles) return registry;
      const next = { ...registry, activeProfileId:profile.id, profiles };
      await writeRegistry(next);
      return next;
    });
    accountSelection = operation.catch(() => {});
    return operation;
  }

  function getSettingsPath(profileId) {
    if (typeof profileId !== "string" || !/^[a-z0-9-]{1,64}$/.test(profileId)) throw createUserError("Ungültiges Profil.");
    return path.join(profilesPath, profileId, "settings.json");
  }

  return { initialize, create, activate, activateFirebaseAccount, getSettingsPath };
}

module.exports = { createProfileStore };
