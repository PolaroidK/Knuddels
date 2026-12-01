import { doc, getFirestore, onSnapshot } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { getRadioFirebaseClient } from "./firebase-client.js";
import { usesFirebaseEmulator, emulatorProject, emulatorPorts } from "./firebase-environment.js";
import { observeOwnWishStatus } from './own-wish-status.js';

const form = document.getElementById("wishbox-form");
const wishTextField = document.getElementById("wish-text");
const nameField = document.getElementById("wish-display-name");
const count = document.getElementById("wishbox-count");
const submitButton = document.getElementById("wishbox-submit");
const feedback = document.getElementById("wishbox-feedback");
const statusDetail = document.getElementById("wishbox-status-detail");
const availability = document.getElementById("wishbox-availability");
const localPreview = location.protocol === "file:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
const localStatusUrl = usesFirebaseEmulator ? `http://127.0.0.1:${emulatorPorts.functions}/${emulatorProject}/europe-west3/getPublicStationState`
  : "https://europe-west3-radio-mischwerk.cloudfunctions.net/getPublicStationState";

const submissionIdPattern = /^[a-zA-Z0-9_-]{1,80}$/;
const schemeOrService = /[a-z][a-z0-9+.-]*:\/|(?:^|[\s(<])\/\/|(?:^|[\s(<])(?:www\.|spotify:|mailto:|magnet:|javascript:|data:)/;
const domainPattern = /(^|[\s(<\["'|])(?:[a-z0-9\u00c0-\u024f-]+\.)*[a-z0-9\u00c0-\u024f][a-z0-9\u00c0-\u024f-]+\.(?:[a-z\u00c0-\u024f]{2,63}|xn--[a-z0-9-]+)(?=$|[/:?#\s)>\]"',;!])/;
const shortDomainPattern = /(^|[\s(<])(?:x\.com|t\.co|(?:[0-9]{1,3}\.){3}[0-9]{1,3})(?=$|[/:?#\s)>])/;

let runtime = null;
let statusUnsubscribe = null;
let isOpen = false;
let busy = false;
let started = false;
let refreshing = false;
let hasWishStatus = false;
let statusGeneration = 0, validUntil = 0;

function normalizedText(value) {
  return value.replace(/\s+/g, " ").trim();
}

function hasLink(value) {
  let candidate = value.replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").replace(/[\u3002\uFF0E\uFF61]/g, ".");
  try { candidate = decodeURIComponent(candidate.replace(/\+/g, "%2B")); } catch (_) { /* prüft den unveränderten Text */ }
  candidate = candidate.toLowerCase();
  return schemeOrService.test(candidate) || domainPattern.test(candidate) || shortDomainPattern.test(candidate);
}

function combinedWish() {
  return normalizedText(wishTextField.value);
}

function updateFormValidity() {
  const text = combinedWish();
  const invalid = !text || text.length > 300 || hasLink(text) || nameField.value.trim().length > 50;
  count.textContent = text.length + " / 300";
  count.classList.toggle("schedule-topic-empty", text.length > 300 || hasLink(text));
  const canUseForm = Boolean(runtime) && isOpen && !busy;
  wishTextField.disabled = !canUseForm;
  nameField.disabled = !canUseForm;
  submitButton.disabled = !canUseForm || invalid;
}

function publishAvailability(available = true) {
  window.dispatchEvent(new CustomEvent("radio:wishbox-availability", { detail: { open: isOpen, available } }));
}

function setMessage(message, detail) {
  feedback.textContent = message;
  if (detail !== undefined) statusDetail.textContent = detail;
}

function stateLabel(data) {
  const state = data?.state;
  const position = Number.isInteger(data?.position) && data.position > 0 ? data.position : null;
  if (state === "pending") return ["Dein Wunsch wird übermittelt …", "Wir warten auf die Bestätigung vom Sender."];
  if (state === "received") return ["Dein Wunsch ist angenommen.", position ? "Aktuelle Position: " + position : "Er steht in der Wunschliste."];
  if (state === "queued") return ["Dein Wunsch steht in der Wunschliste.", position ? "Aktuelle Position: " + position : "Die aktuelle Position wird aktualisiert."];
  if (state === "preparing") return ["Dein Wunsch wird vorbereitet.", position ? "Aktuelle Position: " + position : ""];
  if (state === "playing") return ["Dein Wunsch wird vorbereitet.", position ? "Aktuelle Position: " + position : ""];
  if (state === "done") return ["Dein Wunsch wurde gespielt.", "Danke fürs Zuhören!"];
  if (state === "discarded") return ["Dein Wunsch wurde nicht übernommen.", "Du kannst es später erneut versuchen."];
  return ["Dein Wunschstatus wird geladen …", ""];
}

async function watchWishStatus(uid, submissionId) {
  statusUnsubscribe?.();
  if (!runtime || !submissionIdPattern.test(submissionId)) return;
  const generation = ++statusGeneration;
  const stop = await observeOwnWishStatus(runtime, uid, submissionId, (data) => {
    if (generation !== statusGeneration) return;
    if (!data) {
      setMessage("Dein Wunsch wird übermittelt …", "Wir warten auf die Bestätigung vom Sender.");
      return;
    }
    const [label, detail] = stateLabel(data);
    setMessage(label, detail);
  }, () => { if (generation === statusGeneration) setMessage("Der Status ist gerade nicht erreichbar.", "Bitte erneut prüfen."); });
  if (generation !== statusGeneration) stop(); else statusUnsubscribe = stop;
}

async function ensureAnonymousUser() {
  return runtime.ensureAnonymousUser();
}

async function getLocalPreviewStatus() {
  const response = await fetch(localStatusUrl, { cache: "no-store" });
  if (!response.ok) throw new Error("status_unavailable");
  return response.json();
}

async function refreshWishboxStatus() {
  if ((!runtime && !localPreview) || refreshing) return;
  refreshing = true;
  try {
    let state;
    if (localPreview) {
      state = await getLocalPreviewStatus();
    } else {
      const result = await runtime.getWishboxStatus();
      state = result.data;
    }
    validUntil = state?.contractVersion === 2 ? Number(state.validUntil) || 0 : Number(state.updatedAt) + 45000;
    isOpen = state?.wishboxOpen === true && validUntil > Date.now();
    publishAvailability(true);
    availability.textContent = isOpen ? "Wunschbox geöffnet" : "Wunschbox geschlossen";
    availability.dataset.open = String(isOpen);
    const currentUser = runtime?.auth.currentUser;
    const lastId = currentUser && localStorage.getItem("radio-mischwerk:last-wish:" + currentUser.uid);
    if (lastId) {
      hasWishStatus = true;
      watchWishStatus(currentUser.uid, lastId);
    } else if (!hasWishStatus) {
      setMessage(isOpen ? "Die Wunschbox ist geöffnet." : "Die Wunschbox ist gerade geschlossen.",
        isOpen ? (localPreview ? "" : "Sende deinen Musikwunsch direkt ans MischWerk.") : "Du kannst später wieder einen Musikwunsch senden.");
    }
  } catch (error) {
    isOpen = false;
    publishAvailability(false);
    availability.textContent = "Wunschbox-Status nicht verfügbar";
    availability.dataset.open = "false";
    if (!hasWishStatus) setMessage("Die Wunschbox ist momentan nicht erreichbar.", error?.code === "functions/failed-precondition"
      ? "Die Wunschbox ist geschlossen oder der Senderstatus ist veraltet."
      : "Bitte versuche es später erneut.");
  } finally {
    refreshing = false;
  }
  updateFormValidity();
}

async function initializeWishbox() {
  if (started) return;
  started = true;
  updateFormValidity();
  if (localPreview) {
    availability.textContent = "Wunschbox-Status wird geladen …";
    availability.dataset.open = "false";
    setMessage("Die Wunschbox wird vorbereitet.", "");
    await refreshWishboxStatus();
    window.setInterval(() => {
      if (!document.hidden) refreshWishboxStatus();
    }, 10_000);
    return;
  }
  try {
    const client = await getRadioFirebaseClient();
    if (!client) {
      availability.textContent = "Wunschbox-Status nur online verfügbar";
      availability.dataset.open = "false";
      setMessage("Wunschbox nicht verfügbar", "Bitte versuche es später erneut.");
      return;
    }
    runtime = {
      auth: client.auth,
      db: client.db,
      ensureAnonymousUser: client.ensureAnonymousUser,
      callable: client.callable,
      getWishboxStatus: client.callable("getWishboxStatus"),
      submitWish: client.callable("submitWish"),
    };
    window.setInterval(() => {
      if (isOpen && Date.now() >= validUntil) { isOpen = false; publishAvailability(false); availability.textContent = 'Wunschbox-Status nicht verfügbar'; }
    }, 250);
    await refreshWishboxStatus();
    window.setInterval(() => {
      if (!document.hidden) refreshWishboxStatus();
    }, 10_000);
  } catch (_) {
    runtime = null;
    availability.textContent = "Wunschbox-Status nicht verfügbar";
    availability.dataset.open = "false";
    setMessage("Die Wunschbox ist momentan nicht erreichbar.", "Bitte versuche es später erneut.");
  }
}

form.addEventListener("input", updateFormValidity);
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  updateFormValidity();
  if (!runtime || !isOpen || busy || submitButton.disabled) return;
  const text = combinedWish();
  const displayName = normalizedText(nameField.value).slice(0, 50) || null;
  if (!text || text.length > 300 || hasLink(text)) {
    setMessage("Bitte prüfe deinen Musikwunsch.", "Nur Interpret und Titel, höchstens 300 Zeichen und keine Links.");
    return;
  }
  busy = true;
  updateFormValidity();
  submitButton.textContent = "Wird gesendet …";
  try {
    const user = await ensureAnonymousUser();
    const submissionId = crypto.randomUUID();
    const receipt = await runtime.submitWish({ submissionId, text, displayName });
    if (receipt.data?.accepted !== true || receipt.data?.submissionId !== submissionId) throw new Error("invalid_receipt");
    localStorage.setItem("radio-mischwerk:last-wish:" + user.uid, submissionId);
    watchWishStatus(user.uid, submissionId);
    setMessage(receipt.data.state === "pending" ? "Dein Wunsch wird übermittelt …" : "Dein Wunsch wurde angenommen.", "Der aktuelle Status erscheint hier.");
    wishTextField.value = "";
    updateFormValidity();
  } catch (error) {
    const code = error?.details?.relayCode || error?.code || "";
    const messages = {
      CLOSED: ["Die Wunschbox ist gerade geschlossen.", "Du kannst später wieder einen Musikwunsch senden."],
      RATE_LIMITED: ["Bitte warte kurz, bevor du erneut sendest.", "Du kannst alle 30 Sekunden einen Musikwunsch senden."],
      INVALID: ["Der Wunsch konnte nicht geprüft werden.", "Bitte prüfe Interpret, Titel, Zeichenzahl und Links."],
    };
    const mapped = messages[code] || messages[String(code).toUpperCase().replace("FUNCTIONS/", "")];
    if (mapped === messages.CLOSED) {
      isOpen = false;
      availability.textContent = "Wunschbox geschlossen";
      availability.dataset.open = "false";
    }
    setMessage(mapped ? mapped[0] : "Der Wunsch konnte gerade nicht gesendet werden.", mapped ? mapped[1] : "Bitte versuche es später erneut.");
    if (mapped === messages.CLOSED) refreshWishboxStatus();
  } finally {
    busy = false;
    submitButton.textContent = "Wunsch senden";
    updateFormValidity();
  }
});

window.addEventListener("radio:pagechange", () => initializeWishbox());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshWishboxStatus();
});
initializeWishbox();
