App._logApplicationWarning = function(message) {
  if (!KnuddelsServer.getDefaultLogger) return false;
  KnuddelsServer.getDefaultLogger().warn(String(message || ''));
  return true;
};

App._logApplicationError = function(message) {
  if (!KnuddelsServer.getDefaultLogger) return false;
  KnuddelsServer.getDefaultLogger().error(String(message || ''));
  return true;
};
