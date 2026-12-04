App.onDeveloperCommand = function(user) {
  var message = this._loadDeveloperStatus(user);
  if (message) this._sendPrivateText(user, message);
};
