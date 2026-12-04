App._loadProfileMetric = function(user, key) {
  if (!user || !user.getPersistence) return 0;
  return Math.max(0, Number(user.getPersistence().getNumber(key, 0)) || 0);
};

App._saveProfileMetric = function(user, key, value) {
  if (!user || !user.getPersistence) return false;
  user.getPersistence().setNumber(key, Math.max(0, Number(value) || 0));
  return value;
};
