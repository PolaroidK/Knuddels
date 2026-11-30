App.onUserDeleted = function(userId, userPersistence) {
  if (userPersistence) {
    try {
      userPersistence.deleteAllNumbers();
      userPersistence.deleteAllStrings();
      userPersistence.deleteAllObjects();
    } catch (error) {
      this._logApplicationWarning('Michasecke: Nutzerdaten konnten bei der Accountlöschung nicht vollständig entfernt werden: ' + error);
    }
  }
  if (!this._removeVisitorFromDeletedAccount(userId)) {
    this._logApplicationWarning('Michasecke: Besucherdaten konnten bei der Accountlöschung nicht entfernt werden.');
  }
};
