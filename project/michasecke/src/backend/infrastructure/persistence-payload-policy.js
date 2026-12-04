App.persistencePayloadLimit = 50000;
App.appPersistenceCapacityWarningThreshold = 0.8;
App.appPersistenceCapacityCheckIntervalMilliseconds = 60000;
App.appPersistenceCapacityLastCheckedAt = 0;
App.appPersistenceCapacityWarningActive = false;

App._isPersistencePayloadWithinLimit = function(value) {
  var serialized = JSON.stringify(value || {}), bytes = 0;
  if (serialized.length > this.persistencePayloadLimit) return false;
  // Knuddels documents 100 kB per JSON object; retain our stricter character cap too.
  for (var i = 0; i < serialized.length; i++) {
    var code = serialized.charCodeAt(i);
    if (code < 128) bytes++;
    else if (code < 2048) bytes += 2;
    else if (code >= 55296 && code <= 56319 && i + 1 < serialized.length) { bytes += 4; i++; }
    else bytes += 3;
  }
  return bytes <= 100000;
};

App._checkAppPersistenceCapacity = function() {
  var now = new Date().getTime(), persistence, size, limit, usage;
  if (now - this.appPersistenceCapacityLastCheckedAt < this.appPersistenceCapacityCheckIntervalMilliseconds) return false;
  this.appPersistenceCapacityLastCheckedAt = now;
  try {
    persistence = KnuddelsServer.getPersistence();
    if (!persistence.getDatabaseFileSize || !persistence.getDatabaseFileSizeLimit) return false;
    size = Number(persistence.getDatabaseFileSize());
    limit = Number(persistence.getDatabaseFileSizeLimit());
  } catch (error) {
    return false;
  }
  if (!isFinite(size) || !isFinite(limit) || limit <= 0) return false;
  usage = size / limit;
  if (usage >= this.appPersistenceCapacityWarningThreshold && !this.appPersistenceCapacityWarningActive && KnuddelsServer.getDefaultLogger) {
    KnuddelsServer.getDefaultLogger().warn('Michasecke: App-Persistenz ist zu ' + Math.round(usage * 100) + '% belegt.');
  }
  this.appPersistenceCapacityWarningActive = usage >= this.appPersistenceCapacityWarningThreshold;
  return this.appPersistenceCapacityWarningActive;
};
