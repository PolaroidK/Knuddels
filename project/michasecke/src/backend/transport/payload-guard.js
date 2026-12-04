App.panelPayloadLimit = 9500;
App.chatMessageLimit = 9500;

App._payloadSize = function(data) {
  return JSON.stringify(data || {}).length;
};

App._isTextWithinLimit = function(value, limit) {
  return String(value || '').length <= limit;
};

App._sendSessionEvent = function(session, type, data) {
  if (!session || !session.sendEvent) {
    return false;
  }
  var payload = data || {};
  var size = this._payloadSize(payload);
  if (size > this.panelPayloadLimit) {
    if (KnuddelsServer.getDefaultLogger) {
      KnuddelsServer.getDefaultLogger().error('Michasecke-Event "' + String(type) + '" ist mit ' + size + ' Zeichen zu groß.');
    }
    return false;
  }
  session.sendEvent(type, payload);
  return true;
};
