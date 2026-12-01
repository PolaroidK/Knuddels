// Öffentliche Teamansicht: Karten und Profildialog. Bearbeitungsentscheidungen kommen vom Aufrufer.
import { profilePhoto } from "./team-preview-data.js";
import { renderRich } from './rich-content.js';
import { fromPlain } from './content-contract.generated.mjs';
import { resumePage } from './editor-drafts.js';

const byId = id => document.getElementById(id);

export function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

export function setPortrait(image, profile) {
  const source = profilePhoto(profile.photo, profile.gender);
  if (image.dataset.photoSource === source) return;
  image.dataset.photoSource = source;
  const fallback = profilePhoto("", profile.gender);
  image.onerror = () => { image.onerror = null; image.src = fallback; };
  image.src = source;
}

// cardMode(id) liefert, ob eine Karte bearbeitet statt angesehen wird; onActivate(id, card) behandelt den Klick.
export function createTeamView({ cardMode, onActivate }) {
  const dialog = byId("team-profile-dialog");
  const close = byId("team-profile-close");
  let activeId = null, opener = null, previewingProfile = false, restoreEditingOnClose = false;

  function fillProfile(profile) {
    const signature = JSON.stringify(profile);
    if (dialog.dataset.profileSignature === signature) return;
    dialog.dataset.profileSignature = signature;
    byId("team-profile-name").textContent = profile.nick;
    byId("team-profile-functions").textContent = profile.functions.join(" · ");
    setPortrait(byId("team-profile-image"), profile);
    const sections = byId("team-profile-sections");
    sections.replaceChildren();
    for (const [title, text, content] of [["Über mich", profile.about, profile.aboutContent], ["Meine Musik", profile.music, profile.musicContent]]) {
      if (!text.trim()) continue;
      const section = node("section", "team-profile-section");
      const body = node('div', 'rich-content'); renderRich(body, content || fromPlain(text));
      section.append(node("h3", "", title), body);
      sections.appendChild(section);
    }
  }

  // previewing kennzeichnet eine Entwurfsvorschau, die bei Rechteverlust oder Datenwechsel bestehen bleibt.
  function openProfile(profile, button, { returnToEditing = false, previewing = false } = {}) {
    previewingProfile = previewing;
    restoreEditingOnClose = returnToEditing;
    activeId = profile.id;
    opener = button;
    fillProfile(profile);
    dialog.showModal();
    document.documentElement.classList.add("team-profile-open");
    byId("team-profile-content").scrollTop = 0;
    close.focus({ preventScroll: true });
  }

  function renderMembers(shown, focusedId, memberCount) {
    const members = byId("team-members");
    members.setAttribute("aria-busy", "false");
    members.dataset.memberCount = String(memberCount);
    const cards = new Map([...members.children].map(card => [card.dataset.memberId, card]));
    const ids = new Set(shown.map(profile => profile.id));
    for (const card of cards.values()) if (!ids.has(card.dataset.memberId)) card.remove();
    shown.forEach((profile, index) => {
      let card = cards.get(profile.id);
      if (!card) {
        card = node("button", "team-card");
        card.type = "button"; card.dataset.memberId = profile.id;
        card.setAttribute("aria-haspopup", "dialog");
        const image = node("img", "team-card-image");
        image.alt = ""; image.width = 240; image.height = 160; image.loading = "lazy";
        const copy = node("span", "team-card-copy"), link = node("span", "team-card-link");
        link.append(node("span", "", "Profil ansehen"), node("span", "", "→"));
        link.lastChild.setAttribute("aria-hidden", "true");
        copy.append(node("span", "team-functions"), node("span", "team-card-name"), link);
        card.append(image, copy);
        card.addEventListener("click", () => onActivate(card.dataset.memberId, card));
      }
      const editing = cardMode(profile.id);
      if (editing) card.removeAttribute("aria-haspopup"); else card.setAttribute("aria-haspopup", "dialog");
      card.setAttribute("aria-label", `${profile.nick}: Profil ${editing ? "bearbeiten" : "ansehen"}`);
      card.querySelector(".team-card-link span").textContent = editing ? "Profil bearbeiten" : "Profil ansehen";
      setPortrait(card.querySelector("img"), profile);
      for (const [selector, text] of [[".team-functions", profile.functions.join(" · ")], [".team-card-name", profile.nick]]) {
        const field = card.querySelector(selector); if (field.textContent !== text) field.textContent = text;
      }
      if (members.children[index] !== card) members.insertBefore(card, members.children[index] || null);
      if (profile.id === activeId) opener = card;
      if (profile.id === focusedId && !dialog.open) card.focus({ preventScroll: true });
    });
  }

  // Ein geöffnetes bestätigtes Profil folgt neuen Daten; ein entferntes schließt den Dialog.
  function syncDialog(moderators) {
    if (dialog.open && !previewingProfile) {
      const active = moderators.find(profile => profile.id === activeId);
      if (active) fillProfile(active); else dialog.close();
    }
  }

  function bind() {
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("keydown", event => {
      if (event.key !== "Tab") return;
      const content = byId("team-profile-content");
      if (event.shiftKey && document.activeElement === close) {
        event.preventDefault();
        content.focus();
      } else if (!event.shiftKey && document.activeElement === content) {
        event.preventDefault();
        close.focus();
      }
    });
    dialog.addEventListener("close", () => {
      document.documentElement.classList.remove("team-profile-open");
      if (restoreEditingOnClose) { restoreEditingOnClose = false; resumePage('team'); }
      const target = opener?.isConnected && opener.getClientRects().length ? opener : [...byId('team-members').children].find(card => card.dataset.memberId === activeId) || byId("team-title");
      if (!target.hasAttribute("tabindex") && target.tagName !== "BUTTON") target.tabIndex = -1;
      target.focus({ preventScroll: true });
      activeId = null; previewingProfile = false;
    });
    // Nur ein vollständiger Klick außerhalb schließt; Textauswahl im Profil bleibt möglich.
    let backdropPointer = false;
    dialog.addEventListener("pointerdown", event => { backdropPointer = event.target === dialog; });
    dialog.addEventListener("click", event => {
      if (event.target === dialog && backdropPointer) dialog.close();
      backdropPointer = false;
    });
    window.addEventListener("radio:pagechange", () => {
      if (dialog.open && location.hash !== "#team") { restoreEditingOnClose = false; dialog.close(); }
    });
  }

  return { bind, openProfile, renderMembers, syncDialog,
    close: () => { if (dialog.open) dialog.close(); },
    closePreview: () => { if (dialog.open && previewingProfile) dialog.close(); } };
}
