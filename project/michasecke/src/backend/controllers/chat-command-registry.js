App.chatCommands = {
  ecke: function(user) { return App.openMichasecke(user, 'living'); },
  wohnzimmer: function(user) { return App.openMichasecke(user, 'living'); },
  momente: function(user) { return App.openMichasecke(user, 'moments'); },
  heute: function(user) { return App.openMichasecke(user, 'today'); },
  besucher: function(user) { return App.openMichasecke(user, 'visitors'); },
  gästebuch: function(user) { return App.openMichasecke(user, 'guestbook'); },
  erfolge: function(user) { return App.openMichasecke(user, 'achievements'); },
  update: function(user, params) { return App.runMichaseckeUpdateCommand(user, params); },
  michaadmin: function(user) { return App.openMichasecke(user, 'admin'); }
};
