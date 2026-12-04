App._setupAttendanceProfileHighlight = function() {
  try {
    if (!this._isRunningInAllowedChannel()) return false;
    if (!KnuddelsServer.getToplistAccess || !KnuddelsServer.getAppProfileEntryAccess || typeof ToplistDisplayType === 'undefined') return false;
    var definitions = [
      { key: this.persistenceKeys.profileMinutes, name: 'Michasecke-Minuten', sortIndex: 10, display: ToplistDisplayType.Value },
      { key: this.persistenceKeys.profilePoints, name: 'Michasecke-Punkte', sortIndex: 20, display: ToplistDisplayType.ValueAndRank },
      { key: this.persistenceKeys.profileInteractions, name: 'Wohnzimmer-Aktionen', sortIndex: 30, display: ToplistDisplayType.Value },
      { key: this.persistenceKeys.profileVisits, name: 'Besuche in Michasecke', sortIndex: 40, display: ToplistDisplayType.Value }
    ];
    for (var i = 0; i < definitions.length; i++) {
      var item = definitions[i], toplist = KnuddelsServer.getToplistAccess().createOrUpdateToplist(item.key, item.name, { ascending: false, sortIndex: item.sortIndex });
      KnuddelsServer.getAppProfileEntryAccess().createOrUpdateEntry(toplist, item.display);
    }
    return true;
  } catch (error) {
    if (KnuddelsServer.getDefaultLogger) KnuddelsServer.getDefaultLogger().warn('Michasecke-Profilhighlight konnte nicht eingerichtet werden: ' + error);
    return false;
  }
};
