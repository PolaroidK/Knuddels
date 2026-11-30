App.onEventReceived = function(user, type, data, appContentSession) {
  if (!this._requireAllowedChannel(user)) return;
  try {
    this._dispatchClientEvent({ user: user, type: type, data: data, session: appContentSession });
  } catch (error) {
    this._logApplicationError('Michasecke-Aktion fehlgeschlagen (' + String(type || 'unbekannt') + '): ' + error);
    this._sendSessionEvent(appContentSession, 'actionError', { message: 'Das hat gerade nicht geklappt. Bitte versuche es noch einmal.' });
  }
};
