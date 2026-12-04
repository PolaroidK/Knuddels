App._deleteGuestbookEntry = function(user, data) {
  var id = this._cleanText(data && data.id, 80), entries = this._getGuestbook(), kept = [], removed = null;
  for (var i = 0; i < entries.length; i++) {
    if (entries[i].id === id) {
      var permission = { actorUserId: this._userId(user), actorIsAdmin: this._isMichaseckeAdmin(user), entry: entries[i] };
      if (!this._isGuestbookDeleteAllowed(permission)) return { errorScope: 'guestbook', message: 'Diesen Eintrag darf nur der Verfasser oder Micha entfernen.' };
      removed = entries[i];
    } else kept.push(entries[i]);
  }
  if (!removed) return { errorScope: 'guestbook', message: 'Der Eintrag wurde nicht gefunden.' };
  try {
    if (!this._saveGuestbook(kept)) return { errorScope: 'guestbook', message: 'Der Eintrag konnte nicht entfernt werden. Bitte versuche es erneut.' };
  } catch (error) {
    return { errorScope: 'guestbook', message: 'Der Eintrag konnte nicht entfernt werden. Bitte versuche es erneut.' };
  }
  return { refreshPanels: true, shell: { message: 'Der Gästebucheintrag wurde entfernt.', showGuestbookEntries: true }, views: ['guestbook'] };
};
