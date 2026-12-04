App.onAppStart = function() {
  var result = this._startApplication();
  if (result.blocked) this._logApplicationWarning('Michasecke wurde im nicht freigegebenen Channel "' + result.channelName + '" blockiert.');
  return this._presentApplicationStart(result);
};
