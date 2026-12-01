import { usesFirebaseEmulator, usesProductionPreview, emulatorBucket } from "./firebase-environment.js";
import { richText, richPlain } from './content-contract.generated.mjs';
// Die normale Vorschau bleibt erhalten; der explizite Emulatorweg verwendet Firebase.
export const isLocalTeamPreview = !usesFirebaseEmulator && !usesProductionPreview && (location.protocol === "file:" ||
  ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname));
const storageKey = "radio-mischwerk.team-preview.v1";
const placeholder = "assets/team-profile-placeholder.png";

export function profilePhoto(value, gender = "unspecified") {
  return typeof value === "string" && ( /^assets\/[a-zA-Z0-9_.-]+\.(png|jpe?g|webp)$/.test(value) ||
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value) || storagePhoto(value)) ? value :
    gender === "female" ? "assets/team-profile-female.png" : gender === "male" ? "assets/team-profile-male.png" : placeholder;
}

function storagePhoto(value) {
  try {
    const url = new URL(value);
    const local = usesFirebaseEmulator && url.origin === "http://127.0.0.1:19199";
    if (!local && url.origin !== "https://firebasestorage.googleapis.com") return false;
    const bucket = local ? emulatorBucket : "radio-mischwerk.firebasestorage.app";
    return url.pathname.startsWith(`/v0/b/${bucket}/o/team-profiles%2F`) && url.searchParams.get("alt") === "media" &&
      /^[a-f0-9-]{36}$/.test(url.searchParams.get("token") || "");
  } catch { return false; }
}

export function normalizeProfile(item) {
  const text = (value, length) => typeof value === "string" ? value.trim().slice(0, length) : "";
  const content={};
  for(const [field,max]of[['about',1200],['music',300]])if(item[field+'Content']!==undefined){content[field+'Content']=richText(item[field+'Content'],max);content[field]=richPlain(content[field+'Content']);}
  return {
    id: text(item.id, 80) || text(item.nick, 50).toLocaleLowerCase("de"),
    nick: text(item.nick, 50),
    functions: [...new Map((Array.isArray(item.functions) ? item.functions : ["Moderator"])
      .map(value => text(value, 40)).filter(Boolean).map(value => [value.toLocaleLowerCase("de"), value])).values()].slice(0, 8),
    about: text(item.about, 1200),
    music: text(item.music, 300), ...content,
    gender: ["female", "male"].includes(item.gender) ? item.gender : "unspecified",
    // Nur ein eigenes Bild speichern, damit die Geschlechtsauswahl den Fallback weiter bestimmt.
    photo: typeof item.photo === "string" && !/^assets\/team-profile-/.test(item.photo) &&
      profilePhoto(item.photo) === item.photo ? item.photo : "",
  };
}

function initialTeam() {
  return { version: 1, ready: true, revision: 0, moderators: [
    { id: "preview-member-1", nick: "Mitglied 1", gender: "male", functions: ["Inhaber", "Moderator"],
      about: "Hier steht eure persönliche Vorstellung: Wer ihr seid und was euch am Radio begeistert.",
      music: "Eure Lieblingsgenres und musikalischen Entdeckungen." },
    { id: "preview-member-2", nick: "Mitglied 2", gender: "female", functions: ["Moderator", "Redakteur"],
      about: "Hier ist Platz für eure persönliche Vorstellung und eure Begeisterung für Musik.",
      music: "Euer Sound und eure Lieblingsmusik." },
  ].map(normalizeProfile) };
}

export function readPreviewTeam() {
  if (!isLocalTeamPreview) throw new Error("Lokale Profile sind hier nicht verfügbar.");
  let saved;
  try { saved = localStorage.getItem(storageKey); } catch { return initialTeam(); }
  if (!saved) return initialTeam();
  const data = JSON.parse(saved);
  if (data.version !== 1 || !Number.isInteger(data.revision) || data.revision < 0 || !Array.isArray(data.moderators) || data.moderators.length > 50 ||
      !data.moderators.every(item => item && typeof item.nick === "string" && item.nick.trim())) {
    throw new Error("Die gespeicherte Teamvorschau kann nicht gelesen werden.");
  }
  return { ...data, ready: true, moderators: data.moderators.map(normalizeProfile) };
}

export function savePreviewTeam(data) {
  if (!isLocalTeamPreview) throw new Error("Lokale Profile sind hier nicht verfügbar.");
  if (data.moderators.length > 50) throw new Error("Es sind höchstens 50 Teammitglieder möglich.");
  const moderators = data.moderators.map(normalizeProfile);
  const names = moderators.map(item => item.nick.toLocaleLowerCase("de"));
  if (names.some(name => !name) || new Set(names).size !== names.length) {
    throw new Error("Bitte verwende für jedes Mitglied einen eigenen Namen.");
  }
  const next = { version: 1, ready: true, revision: (data.revision || 0) + 1, moderators };
  try { localStorage.setItem(storageKey, JSON.stringify(next)); }
  catch { throw new Error("Die Vorschau konnte nicht gespeichert werden. Bitte gib Browserspeicher frei oder verwende ein kleineres Bild."); }
  return next;
}
