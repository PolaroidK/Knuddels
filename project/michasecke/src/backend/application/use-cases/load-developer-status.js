App._loadDeveloperStatus = function(user) {
  if (!user || !user.isAppDeveloper || !user.isAppDeveloper()) return null;
  var status = this._getChannelAccessStatus();
  return 'Michasecke-Technikstatus: Channel "' + status.actualChannelName + '" ist ' +
    (status.allowed ? 'freigegeben.' : 'gesperrt. Erlaubt: ' + status.allowedChannelNames.join(', ') + '.');
};
