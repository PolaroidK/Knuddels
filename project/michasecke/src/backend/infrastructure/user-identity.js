App._userLabel = function(user) {
  return user && user.getProfileLink ? user.getProfileLink() : this._userNick(user);
};

App._plainUserLabel = function(user) {
  return this._userNick(user);
};

App._userId = function(user) {
  return String(user && user.getUserId ? user.getUserId() : '');
};

App._userNick = function(user) {
  return this._cleanText(user && user.getNick ? user.getNick() : '', 40);
};

App._isHumanUser = function(user) {
  if (!user || !user.getUserId) return false;
  return !(user.getUserType && String(user.getUserType()) !== 'Human');
};
