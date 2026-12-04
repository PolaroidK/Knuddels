App._logAutoUpdate = function(level, message) {
  if (!KnuddelsServer.getDefaultLogger) return false;
  var logger = KnuddelsServer.getDefaultLogger();
  if (!logger || !logger[level]) return false;
  logger[level]('[Michasecke Auto-Update] ' + message);
  return true;
};
