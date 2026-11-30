App._sendScheduledUpdateResult = function(result) {
  if (!result) return false;
  if (result.publicMessage && this.settings.features.channelMessages) this._sendPublicMessage(result.publicMessage);
  if (result.technicalLog) this._logAutoUpdate(result.technicalLog.level, result.technicalLog.message);
  return true;
};
