App._presentApplicationResult = function(user, session, result) {
  if (!result) return false;
  if (result.publicMessage && this.settings.features.channelMessages) this._sendPublicMessage(result.publicMessage);
  if (result.technicalLog) this._logAutoUpdate(result.technicalLog.level, result.technicalLog.message);
  if (result.panel) this._showUserPanel(user, result.panel);
  if (result.popup) return this._showAdminPopup(user, result);
  if (result.overlay) return this._showPanelOverlay(user, result.overlay);
  if (result.closeOverlay) return this._removeOwnPanelOverlay(user, result.closeOverlay.session);
  if (result.restartAutoUpdate) this._startAutoUpdateMonitor();
  if (result.refreshPanels) this._refreshOpenMichaseckeHubs({ skippedSession: session });
  if (result.errorScope || result.eventType || Object.prototype.toString.call(result) === '[object Array]') return this._sendUseCaseResponse(session, result);
  if (!session) return true;
  return this._sendSessionEvent(session, 'actionApplied', { feedback: result.shell || {}, refresh: !!result.refreshPanels });
};
