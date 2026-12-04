App.openMichasecke = function(user, view) {
  if (view === 'admin' && !this._isMichaseckeAdmin(user)) return this._sendPrivateText(user, 'Die Verwaltung ist nur für Micha und berechtigte App-Admins zugänglich.');
  if (!this._showUserPanel(user, this._prepareUserPanel(user, 'living'))) return false;
  if (view === 'living' || !view) return true;
  if (view === 'admin') return this._showAdminPopup(user, this._openAdminPopup(user));
  return this._showPanelOverlay(user, this._preparePanelOverlay(user, view));
};
