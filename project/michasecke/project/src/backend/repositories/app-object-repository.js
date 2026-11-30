App._getAppObject = function(key, fallback) {
  var persistence = KnuddelsServer.getPersistence(), sentinel = { missing: true };
  var value = persistence.getObject(key, sentinel);
  return value === sentinel ? fallback : value;
};

App._setAppObject = function(key, value) {
  if (!this._isPersistencePayloadWithinLimit(value)) return false;
  KnuddelsServer.getPersistence().setObject(key, value);
  if (this._checkAppPersistenceCapacity) this._checkAppPersistenceCapacity();
  return true;
};
