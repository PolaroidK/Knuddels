App._saveUserPreferences = function(user, data) {
  if (!this._isHumanUser(user)) return null;
  return { shell: { message: 'Für Michasecke sind keine persönlichen Audioeinstellungen mehr aktiv.' } };
};
