import { confirmDraftLoss } from "./editor-drafts.js";
export function initEditorPanel({ isLocalPreview, isFirebaseEmulator, isProductionPreview }) {
  var drawer = document.getElementById("editor-drawer");
  var drawerReturnFocus = null;
  var drawerClose = document.getElementById("editor-close");
  var drawerBackdrop = document.getElementById("drawer-backdrop");
  var authMessage = document.getElementById("auth-message");
  var editorEmail = document.getElementById("editor-email");
  var editorPassword = document.getElementById("editor-password");

  document.querySelector(".preview-switch").hidden = !isLocalPreview || isFirebaseEmulator || isProductionPreview;
  function setDrawer(open) {
    if (open) drawerReturnFocus = document.activeElement;
    document.body.dataset.drawerOpen = String(open);
    drawer.setAttribute("aria-hidden", String(!open));
    drawer.inert = !open;
    drawerBackdrop.setAttribute("aria-hidden", String(!open));
    if (open) (editorEmail.getClientRects().length ? editorEmail : drawerClose).focus();
    else if (drawerReturnFocus && drawerReturnFocus.isConnected) drawerReturnFocus.focus({ preventScroll: true });
  }

  window.addEventListener("radio:editor-authenticated", function () { if (document.body.dataset.drawerOpen === "true") setDrawer(false); });

  function setPreviewRole(role) {
    if (!isLocalPreview || isFirebaseEmulator || isProductionPreview) return;
    if (role === "unauthorized") {
      delete document.body.dataset.previewRole;
      authMessage.textContent = "Nicht berechtigt";
      window.dispatchEvent(new Event("radio:demo-access"));
      return;
    }
    document.body.dataset.previewRole = role;
    document.getElementById("drawer-role-label").textContent = role === "admin" ? "Vorschaurolle: Admin · Vollzugriff" : "Vorschaurolle: Sendeplan bearbeiten";
    authMessage.textContent = "Vorschauansicht aktiv – keine echte Anmeldung.";
    window.dispatchEvent(new Event("radio:demo-access"));
  }

  drawerClose.addEventListener("click", function () { setDrawer(false); });
  drawerBackdrop.addEventListener("click", function () { setDrawer(false); });
  document.addEventListener("keydown", function (event) {
    // Die deutsche ^-Taste anhand ihrer Position erkennen, auch bei key="Dead".
    if (event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey &&
        event.code === "Backquote" && !event.isComposing) {
      event.preventDefault();
      if (document.body.inert) return;
      if (!event.repeat) setDrawer(document.body.dataset.drawerOpen !== "true");
      return;
    }
    if (event.key === "Escape" && document.body.dataset.drawerOpen === "true") { event.preventDefault(); setDrawer(false); }
  });
  document.getElementById("editor-login-form").addEventListener("submit", function (event) {
    event.preventDefault();
    window.dispatchEvent(new CustomEvent("radio:editor-login", { detail: {
      email: document.getElementById("editor-email").value,
      password: editorPassword.value,
    } }));
  });
  document.querySelectorAll("[data-preview-role]").forEach(function (button) {
    button.addEventListener("click", function () { if (button.dataset.previewRole === document.body.dataset.previewRole || confirmDraftLoss()) setPreviewRole(button.dataset.previewRole); });
  });
  document.getElementById("editor-signout").addEventListener("click", function () {
    if (!confirmDraftLoss()) return;
    delete document.body.dataset.previewRole;
    window.dispatchEvent(new Event("radio:editor-signout"));
  });
}
