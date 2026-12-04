// Enthält ausschließlich die gepflegten Antworten des privaten HOG-Helfers.
HOG.core.createPrivateAssistantAnswers = function () {
  var replies = {
    newsletter: '🕹️ _HOG-Hilfe_°#°Mit /newsletter wählst du deine Themen. Mit /newsletter aus meldest du dich wieder ab.',
    bug: '🕹️ _HOG-Hilfe_°#°Melde Fehler bitte über /bug. Beschreibe kurz, was passiert ist und bei welchem Spiel.',
    season: '🕹️ _HOG-Hilfe_°#°Öffne /games und wähle dort „Saison anzeigen“. Dort siehst du Teilnahme, Stand und die aktuellen Regeln.',
    leaderboard: '🕹️ _HOG-Hilfe_°#°Öffne /games und wähle „Bestenliste / Rangliste“. Die Übersicht zeigt dir die Wertungen je Spiel.',
    'open-lobbies': '🕹️ _HOG-Hilfe_°#°Öffne /games und schau bei den offenen Lobbys vorbei. Dort kannst du direkt einer wartenden Partie beitreten.',
    join: '🕹️ _HOG-Hilfe_°#°Öffne /games, wähle ein Spiel und tritt einer offenen Partie bei – oder eröffne dort selbst eine neue Runde.',
    games: '🕹️ _HOG-Hilfe_°#°Mit /games öffnest du die Spieleübersicht. In jeder Spiellobby findest du außerdem eine passende Hilfe mit den Regeln.',
    overview: '🕹️ _HOG-Hilfe_°#°Ich helfe bei Spielen, offenen Lobbys, Ranglisten, Saison, Newsletter, Bugs und /hog. Frage zum Beispiel: „Wie trete ich einer Partie bei?“'
  };
  function answer(intent, canManage) {
    if (intent === 'management') { return canManage ? '🕹️ _HOG-Hilfe_°#°/hog ist die HOG-Verwaltung: Spiele sperren oder freigeben, den Testmodus steuern sowie Texte, Ankündigungen, Newsletter, Bugs und Saisons pflegen.' : '🕹️ _HOG-Hilfe_°#°/hog ist die Verwaltung für MCMs und AppManager. Zum Spielen öffnest du bitte /games.'; }
    return replies[intent] || '';
  }
  return { answer: answer };
};
