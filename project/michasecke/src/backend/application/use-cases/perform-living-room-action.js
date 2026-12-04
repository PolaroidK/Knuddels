App._performLivingRoomAction = function(user, data) {
  if (!this.settings.features.interactions) return { errorScope: 'action', message: 'Die Wohnzimmer-Aktionen machen gerade eine kleine Pause.' };
  var actionId = this._cleanText(data && data.action, 20), action = this.livingRoomActions[actionId];
  if (!action) return { errorScope: 'action', message: 'Diese Aktion gibt es in Michasecke nicht.' };
  var requestedTargetId = this._cleanText(data && data.targetUserId, 40), target = this._findInteractionTarget(user, requestedTargetId);
  if (requestedTargetId && !target) return { errorScope: 'action', message: 'Diese Person ist gerade nicht mehr im Channel.' };
  var currentDate = new Date(), now = currentDate.getTime(), lastAt = this._loadUserNumber(user, this.persistenceKeys.lastInteractionAt);
  var cooldown = Math.max(5, Math.min(10, Number(this.settings.interactionCooldownSeconds) || 10)) * 1000;
  if (lastAt && now - lastAt < cooldown) {
    return { errorScope: 'action', message: 'Mach es dir kurz gemütlich. Die nächste Aktion ist in ' + Math.ceil((cooldown - (now - lastAt)) / 1000) + ' Sekunden möglich.' };
  }
  this._saveUserNumber(user, this.persistenceKeys.lastInteractionAt, now);
  var recipients = requestedTargetId ? [user] : this._getOnlineHumanUsers(), unlocked = [], profile, recipient;
  if (!recipients.length) recipients = [user];
  for (var i = 0; i < recipients.length; i++) {
    recipient = recipients[i]; profile = this._getProfile(recipient);
    profile.interactions = Math.max(0, Number(profile.interactions) || 0) + 1;
    profile.actions = profile.actions && typeof profile.actions === 'object' ? profile.actions : {};
    profile.actions[actionId] = Math.max(0, Number(profile.actions[actionId]) || 0) + 1;
    this._saveProfile(recipient, profile); this._updateVisitorDirectory(recipient, profile); this._syncActivityProfileHighlights(recipient, profile); this._awardProfilePoints(recipient, 10);
    if (String(this._userId(recipient)) === String(this._userId(user))) unlocked = this._checkAchievements(recipient, profile);
    else this._checkAchievements(recipient, profile);
  }
  var templates = target ? this.targetedInteractionTextTemplates[actionId] : this.groupInteractionTextTemplates[actionId] || this.interactionTextTemplates[actionId];
  var template = this._pickTextTemplate(templates);
  var publicMessage = this._formatInteractionText({ actorLabel: this._userLabel(user), targetLabel: target ? this._userLabel(target) : '', template: template });
  var displayMessage = this._formatInteractionText({ actorLabel: this._plainUserLabel(user), targetLabel: target ? this._plainUserLabel(target) : '', template: template });
  this._recordActivity(user, actionId, displayMessage);
  var evolution = this._evolveLivingRoom({ actionId: actionId, userId: this._userId(user), nick: this._userNick(user), now: now, hour: currentDate.getHours(), day: this._dateKey(currentDate) });
  var moments = [];
  for (var j = 0; j < evolution.unlocked.length; j++) moments.push(this._projectPolaroidMoment(evolution.unlocked[j], this.polaroidMomentCatalog));
  if (moments.length) publicMessage += ' · Moment: ' + (moments[0].chatIcon || '📸') + ' ' + moments[0].title;
  return { publicMessage: publicMessage, refreshPanels: true, shell: { message: displayMessage, unlocked: unlocked, moments: moments }, views: ['living', 'moments', 'achievements'] };
};
