App._getUserObject = function(user, key, fallback) {
  var sentinel = { missing: true }, value = user.getPersistence().getObject(key, sentinel);
  return value === sentinel ? fallback : value;
};

App._setUserObject = function(user, key, value) {
  if (!this._isPersistencePayloadWithinLimit(value)) return false;
  user.getPersistence().setObject(key, value);
  return true;
};
