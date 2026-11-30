App._sendPrivateText = function(user, message) {
  if (!user || !user.sendPrivateMessage || !this._isTextWithinLimit(message, this.chatMessageLimit)) return false;
  user.sendPrivateMessage(message);
  return true;
};
