App._addGuestbookEntry = function(user, data) {
  if (!this.settings.features.guestbook) return { errorScope: 'guestbook', message: 'Das Gästebuch ist gerade geschlossen.' };
  var maxLength = Math.max(40, Math.min(300, Number(this.settings.guestbookMaxLength) || 180));
  var entryText = this._cleanText(data && data.text, maxLength + 1);
  if (entryText.length < 3) return { errorScope: 'guestbook', message: 'Dein Eintrag darf gern etwas mehr als zwei Zeichen haben.' };
  if (entryText.length > maxLength) return { errorScope: 'guestbook', message: 'Bitte bleib bei höchstens ' + maxLength + ' Zeichen.' };
  var now = new Date().getTime(), lastAt = this._loadUserNumber(user, this.persistenceKeys.lastGuestbookAt);
  var cooldown = Math.max(30, Number(this.settings.guestbookCooldownSeconds) || 300) * 1000;
  if (lastAt && now - lastAt < cooldown) return { errorScope: 'guestbook', message: 'Dein letzter Eintrag ist noch ganz frisch. Versuch es später noch einmal.' };
  var entries = this._getGuestbook().slice();
  var nick = this._userNick(user);
  entries.unshift({ id: this._newId('guestbook'), userId: this._userId(user), nick: nick, text: entryText, createdAt: now });
  try {
    if (!this._saveGuestbook(entries)) return { errorScope: 'guestbook', message: 'Dein Gruß konnte nicht gespeichert werden. Bitte versuche es erneut.' };
  } catch (error) {
    return { errorScope: 'guestbook', message: 'Dein Gruß konnte nicht gespeichert werden. Bitte versuche es erneut.' };
  }
  this._saveUserNumber(user, this.persistenceKeys.lastGuestbookAt, now);
  var profile = this._getProfile(user);
  profile.guestbookEntries = Math.max(0, Number(profile.guestbookEntries) || 0) + 1;
  this._saveProfile(user, profile); this._updateVisitorDirectory(user, profile); this._awardProfilePoints(user, 15);
  var unlocked = this._checkAchievements(user, profile);
  this._recordActivity(user, 'guestbook', nick + ' hat einen Gruß im Gästebuch hinterlassen.');
  return {
    publicMessage: this._pickTextTemplate(this.guestbookAnnouncementTemplates).replace(/\{nick\}/g, this._userLabel(user)),
    refreshPanels: true,
    shell: { message: 'Dein Gruß steht jetzt im Gästebuch.', showGuestbookEntries: true, clearGuestbookForm: true, unlocked: unlocked },
    views: ['guestbook', 'achievements']
  };
};
