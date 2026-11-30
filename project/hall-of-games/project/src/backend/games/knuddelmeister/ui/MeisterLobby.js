// Feste, unterscheidbare Spielseiten; die gemeinsame Lobby übernimmt Einladungen und Statistik.
HOG.ui.createMeisterLobby = function (factory,events) {
  var lobby=factory.create({gameId:'knuddelmeister', soundEffects: true,title:'Knuddelmeister',icon:'knuddelmeister',image:'assets/game-art/knuddelmeister.png',
    subtitle:'1 gegen 1 oder Computer',roles:['Tempel Türkis','Tempel Orange'],playerChoice:true,minPlayers:2,maxPlayers:2,
    options:HOG.core.withAiLevelOption([{id:'opponent',label:'Gegner',values:['Spieler','Computer'],default:'Computer'}],{id:'opponent',value:'Computer'}),
    help:'Wähle eine Bewegungskarte, eine Figur und ihr Ziel. Schlage den gegnerischen Meister oder erreiche seinen Tempel.',
    onCreate:function (user,data,session) { if (!data.options || data.options.opponent!=='Computer') { return false; } events.startComputer(user,{level:data.options.level,timeout:data.timeout},session); return true; },
    onStarted:function (entry,sessions) { events.startFromLobby(entry,sessions); }
  });
  return HOG.core.createMatchLobbyFacade(lobby,events);
};
