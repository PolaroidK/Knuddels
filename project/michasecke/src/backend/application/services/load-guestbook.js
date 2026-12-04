App._loadGuestbookView = function() {
  return { eventType: 'guestbookView', payload: this._projectGuestbookView(this._getGuestbook()) };
};
