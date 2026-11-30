App.clientEventHandlers = {
  loadPanelShell: { useCase: '_loadPanelShell' },
  loadPanelView: { useCase: '_loadPanelView', payloadKey: 'view' },
  openAdminPopup: { useCase: '_openAdminPopup' },
  openPanelOverlay: { useCase: '_openPanelOverlay', payloadKey: 'view' },
  closePanelOverlay: { useCase: '_closePanelOverlay', session: true },
  saveUserPreferences: { useCase: '_saveUserPreferences' },
  performInteraction: { useCase: '_performLivingRoomAction' },
  getPolaroidPage: { useCase: '_loadPolaroidPage' },
  setDailyMood: { useCase: '_setDailyMood' },
  completeDailyTask: { useCase: '_completeDailyTask' },
  addGuestbookEntry: { useCase: '_addGuestbookEntry' },
  getGuestbookPage: { useCase: '_loadGuestbookPage' },
  deleteGuestbookEntry: { useCase: '_deleteGuestbookEntry' },
  saveMichaseckeSettings: { useCase: '_saveMichaseckeSettings' },
  runAutoUpdate: { useCase: '_runAutoUpdateFromAdmin' }
};

App._dispatchClientEvent = function(options) {
  options = options || {};
  var user = options.user, type = options.type, data = options.data, session = options.session;
  var eventType = this._cleanText(type, 100), payload = data && typeof data === 'object' ? data : {};
  var route = this.clientEventHandlers[eventType], useCaseName = route && route.useCase;
  if (!useCaseName || typeof this[useCaseName] !== 'function') {
    this._sendSessionEvent(session, 'actionError', { message: 'Diese Anfrage wird von Michasecke nicht unterstützt.' });
    return false;
  }
  if (this._payloadSize(payload) > this.panelPayloadLimit) {
    this._sendSessionEvent(session, 'actionError', { message: 'Diese Anfrage ist zu groß.' });
    return false;
  }
  var useCaseInput = route.payloadKey ? payload[route.payloadKey] : payload;
  return this._presentApplicationResult(user, session, route.session ? this[useCaseName](user, useCaseInput, session) : this[useCaseName](user, useCaseInput));
};
