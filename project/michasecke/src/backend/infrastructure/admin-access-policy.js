App._isConfiguredAppManager = function(user) {
  if (!user || !user.getNick) return false;
  var nicks = this.settings && this.settings.appManagerNicks;
  if (Object.prototype.toString.call(nicks) !== '[object Array]') return false;
  var nick = this._cleanText(user.getNick(), 40).toLowerCase();
  for (var i = 0; i < nicks.length; i++) if (nick === this._cleanText(nicks[i], 40).toLowerCase()) return true;
  return false;
};

App._isMichaseckeAdmin = function(user) {
  if (!user || !this._isRunningInAllowedChannel()) return false;
  if ((user.isChannelOwner && user.isChannelOwner()) || (user.isAppManager && user.isAppManager()) || (user.isAppDeveloper && user.isAppDeveloper())) return true;
  if (this._isConfiguredAppManager(user)) return true;
  var configuredId = this._cleanText(this.settings.hostUserId, 40);
  if (configuredId && String(user.getUserId()) === configuredId) return true;
  return this._cleanText(user.getNick(), 40).toLowerCase() === this._cleanText(this.settings.hostNick || 'Michaderbeste', 40).toLowerCase();
};

App._mayRunMichaseckeUpdate = function(user) {
  var nick;
  if (!user || !this._isRunningInAllowedChannel()) return false;
  if (user.isChannelModerator && user.isChannelModerator()) return true;
  nick = this._cleanText(user.getNick ? user.getNick() : '', 40).toLowerCase();
  return nick === 'michaderbeste' || nick === 'chip und chap';
};
