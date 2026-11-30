App._loadGuestbookPage = function(user, data) {
  if (!this._isHumanUser(user)) return null;
  return { eventType: 'guestbookPage', payload: this._projectGuestbookPage(this._getGuestbook(), data && data.page) };
};
