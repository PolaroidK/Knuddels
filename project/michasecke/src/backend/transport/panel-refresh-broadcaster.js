App._refreshOpenMichaseckeHubs = function(options) {
  options = options || {};
  var users = this._getOnlineHumanUsers();
  var headerbarMode = typeof AppViewMode !== 'undefined' && AppViewMode.Headerbar ? AppViewMode.Headerbar : 'Headerbar';
  var overlayMode = typeof AppViewMode !== 'undefined' && AppViewMode.Overlay ? AppViewMode.Overlay : 'Overlay', refreshed = 0;
  for (var i = 0; i < users.length; i++) {
    var current = users[i], headerbar = current && current.getAppContentSession ? current.getAppContentSession(headerbarMode) : null;
    var overlay = current && current.getAppContentSession ? current.getAppContentSession(overlayMode) : null;
    if (headerbar && headerbar !== options.skippedSession) { this._sendSessionEvent(headerbar, 'panelRefreshRequested', {}); refreshed++; }
    if (overlay && overlay !== options.skippedSession && this._isOwnPanelOverlaySession(overlay)) { this._sendSessionEvent(overlay, 'panelRefreshRequested', {}); refreshed++; }
  }
  return refreshed;
};
