App.runMichaseckeUpdateCommand = function(user, params) {
  var result = this._runMichaseckeUpdateCommand(user, params);
  if (result.publicMessage && this.settings.features.channelMessages) this._sendPublicMessage(result.publicMessage);
  if (result.technicalLog) this._logAutoUpdate(result.technicalLog.level, result.technicalLog.message);
  return this._sendPrivateText(user, result.privateMessage);
};
