App.panelOverlaySessions = App.panelOverlaySessions || {};

App._showPanelOverlay = function(user, prepared) {
  var overlay = this.overlayConfiguration, mode, key, current, content, session;
  if (!user || !prepared || !prepared.view || !prepared.pageData || typeof AppContent === 'undefined' || !AppContent.overlayContent) return this._reportPanelOverlayFailure(user, 'Der Bereich kann gerade nicht geöffnet werden.', 'Ungültige Overlay-Anfrage.');
  if (typeof AppViewMode === 'undefined' || !AppViewMode.Overlay) return this._reportPanelOverlayFailure(user, 'Dein Client unterstützt die Michasecke-Ansichten leider nicht.', 'AppViewMode.Overlay ist nicht verfügbar.');
  if (!overlay || overlay.width < 50 || overlay.width > 1000 || overlay.height < 50 || overlay.height > 1000) return this._reportPanelOverlayFailure(user, 'Der Bereich ist gerade nicht verfügbar.', 'Ungültige Overlay-Konfiguration.');
  if (!user.getUserId || !user.getAppContentSession || !user.canShowAppViewMode || !user.canSendAppContent || !user.sendAppContent) return this._reportPanelOverlayFailure(user, 'Dein Client kann diesen Bereich gerade nicht öffnen.', 'Benötigte User-AppContent-API fehlt.');
  mode = AppViewMode.Overlay;
  try {
    if (!user.canShowAppViewMode(mode)) return this._reportPanelOverlayFailure(user, 'Dein Client unterstützt dieses Fenster leider nicht.', 'Overlay-Modus wird vom Client abgelehnt.');
  } catch (error) {
    return this._reportPanelOverlayFailure(user, 'Dein Client unterstützt dieses Fenster leider nicht.', 'Overlay-Modus konnte nicht geprüft werden: ' + error);
  }
  try { key = String(user.getUserId()); } catch (error) { return this._reportPanelOverlayFailure(user, 'Der Bereich kann gerade nicht geöffnet werden.', 'Overlay-Nutzerkennung konnte nicht gelesen werden: ' + error); }
  try { current = user.getAppContentSession(mode); } catch (error) { return this._reportPanelOverlayFailure(user, 'Der Bereich kann gerade nicht geöffnet werden.', 'Overlay-Session konnte nicht gelesen werden: ' + error); }
  if (current && (this.panelOverlaySessions[key] === current || this._isOwnPanelOverlaySession(current))) {
    try {
      this.panelOverlaySessions[key] = current;
      if (!current.sendEvent) throw new Error('Overlay-Session kann keine Events empfangen.');
      current.sendEvent('overlayView', { view: prepared.view });
      return true;
    } catch (error) {
      return this._reportPanelOverlayFailure(user, 'Der Bereich konnte nicht gewechselt werden. Bitte schließe ihn und versuche es erneut.', 'Overlay-Wechsel fehlgeschlagen: ' + error);
    }
  }
  if (current) return this._reportPanelOverlayFailure(user, 'Ein anderes Fenster ist noch geöffnet. Bitte schließe es zuerst.', 'Fremde Overlay-Session bleibt unverändert.');
  try {
    content = AppContent.overlayContent(new HTMLFile(overlay.assetPath, prepared.pageData), overlay.width, overlay.height);
  } catch (error) {
    return this._reportPanelOverlayFailure(user, 'Der Bereich konnte nicht vorbereitet werden.', 'Overlay-Erstellung fehlgeschlagen: ' + error);
  }
  try {
    if (content.setResponsive) content.setResponsive(true);
    if (!user.canSendAppContent(content)) return this._reportPanelOverlayFailure(user, 'Der Bereich kann auf diesem Client gerade nicht angezeigt werden.', 'Client lehnt Overlay-Inhalt ab.');
  } catch (error) {
    return this._reportPanelOverlayFailure(user, 'Der Bereich kann auf diesem Client gerade nicht angezeigt werden.', 'Overlay-Inhalt konnte nicht geprüft werden: ' + error);
  }
  try {
    session = user.sendAppContent(content);
  } catch (error) {
    return this._reportPanelOverlayFailure(user, 'Der Bereich konnte nicht geöffnet werden. Bitte versuche es erneut.', 'Overlay-Versand fehlgeschlagen: ' + error);
  }
  if (!session) return this._reportPanelOverlayFailure(user, 'Der Bereich konnte nicht geöffnet werden. Bitte versuche es erneut.', 'sendAppContent lieferte keine Overlay-Session.');
  this.panelOverlaySessions[key] = session;
  return true;
};

App._reportPanelOverlayFailure = function(user, message, detail) {
  if (this._logApplicationWarning) this._logApplicationWarning('Michasecke-Overlay: ' + String(detail || message));
  if (user && this._sendPrivateText) this._sendPrivateText(user, message);
  return false;
};

App._isOwnPanelOverlaySession = function(session) {
  var mode = typeof AppViewMode !== 'undefined' && AppViewMode.Overlay ? AppViewMode.Overlay : 'Overlay';
  if (!session || !session.getAppContent || session.getAppViewMode() !== mode) return false;
  var content = session.getAppContent(), file = content && content.getHTMLFile && content.getHTMLFile();
  return !!(file && file.getAssetPath && file.getAssetPath() === this.overlayConfiguration.assetPath);
};

App._removeOwnPanelOverlay = function(user, session) {
  var mode = typeof AppViewMode !== 'undefined' && AppViewMode.Overlay ? AppViewMode.Overlay : 'Overlay';
  var key = user && user.getUserId ? String(user.getUserId()) : '';
  var current = user && user.getAppContentSession ? user.getAppContentSession(mode) : null;
  if (current !== session || !(this.panelOverlaySessions[key] === session || this._isOwnPanelOverlaySession(session))) return this._reportPanelOverlayFailure(user, 'Dieses Fenster ist nicht mehr aktiv.', 'Schließen einer nicht aktiven Overlay-Session verhindert.');
  delete this.panelOverlaySessions[key];
  try {
    if (!session.remove) return this._reportPanelOverlayFailure(user, 'Das Fenster konnte nicht geschlossen werden.', 'Overlay-Session besitzt keine remove-Methode.');
    session.remove(); return true;
  } catch (error) {
    return this._reportPanelOverlayFailure(user, 'Das Fenster konnte nicht geschlossen werden.', 'Overlay-Schließen fehlgeschlagen: ' + error);
  }
};
