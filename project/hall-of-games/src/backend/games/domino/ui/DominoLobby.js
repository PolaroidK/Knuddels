// Dieselbe HOG-Konfiguration wie andere Einzelspiele gegen Computer.
HOG.ui.createDominoLobby=function (factory,events) {
  var lobby=factory.create({gameId:'domino',title:'Domino',icon:'domino',image:'assets/game-art/domino.png',subtitle:'Gegen ein bis drei Computer',soundEffects:true,
    solo:true,playerChoice:false,minPlayers:1,maxPlayers:1,
    options:HOG.core.withAiLevelOption([{id:'opponents',label:'Computergegner',values:['1','2','3'],labels:{'1':'Ein Computer','2':'Zwei Computer','3':'Drei Computer'},default:'1'},HOG.core.playerColours.option('standard','green',false)],null,{id:'strength'}),
    help:'Lege passende Steine an beide Enden. Ohne passenden Stein ziehst du genau einmal und passt danach bei Bedarf.',
    onCreate:function (user,data,session) { events.startComputer(user,data.options || {},session);return true; }});
  return HOG.core.createMatchLobbyFacade(lobby,events);
};
