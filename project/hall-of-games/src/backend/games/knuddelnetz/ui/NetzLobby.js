HOG.ui.createNetzLobby=function (factory,events) {
  var lobby=factory.create({gameId:'knuddelnetz', soundEffects: true,title:'Knuddelnetz',icon:'knuddelnetz',image:'assets/game-art/knuddelnetz.png',subtitle:'Solo, Duell oder Computer',minPlayers:1,maxPlayers:2,
    options:HOG.core.withAiLevelOption([{id:'mode',label:'Partie',values:['Solo','Computer','Duell'],default:'Computer'}],{id:'mode',value:'Computer'}),privateWhen:{id:'mode',value:'Duell'},
    help:'Verbinde Straßen und Schienen auf deinem eigenen Tableau. Alle erhalten dieselben vier Streckenwürfel.',
    onCreate:function (user,data,session) {
      var mode=data.options && data.options.mode || 'Computer';if (mode==='Duell') { return false; }
      events.startSingle(user,{timeout:data.timeout,level:HOG.core.aiLevels.normalize(data.options && data.options.level)},session,mode==='Solo');return true;
    },onStarted:function (entry,sessions) { events.startFromLobby(entry,sessions); }});
  return HOG.core.createMatchLobbyFacade(lobby,events);
};
