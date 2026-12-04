App._loadUserNumber = function(user, key) {
  return user.getPersistence().getNumber(key, 0);
};

App._saveUserNumber = function(user, key, value) {
  user.getPersistence().setNumber(key, value);
  return value;
};
