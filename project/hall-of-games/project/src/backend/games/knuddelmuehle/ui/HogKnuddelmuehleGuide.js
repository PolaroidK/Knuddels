// Spielanleitung von Knuddelmühle.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelmuehle = { intro: 'Bilde Reihen aus drei eigenen Knuddeln, entferne gegnerische Figuren und halte dein Spielmaterial beweglich. Du gewinnst, wenn der Gegner zu wenige Figuren hat oder keinen legalen Zug mehr besitzt.', sections: [
    { title: 'Setzphase', text: 'Zu Beginn setzt ihr abwechselnd je neun Knuddel auf freie Punkte. Erst wenn beide Vorräte auf dem Brett liegen, beginnt die Zugphase. Eine Mühle besteht aus drei eigenen Knuddeln auf einer durchgehenden Brettlinie.' },
    { title: 'Mühle schließen', text: 'Schließt dein gesetzter oder gezogener Knuddel eine Mühle, entfernst du danach einen gegnerischen Knuddel. Die erlaubten Figuren sind im Brett markiert; eine geschlossene gegnerische Mühle bleibt geschützt, solange außerhalb noch eine Figur steht.' },
    { title: 'Zugphase und Springen', text: 'Mit mehr als drei eigenen Knuddeln bewegst du eine Figur nur auf einen freien Nachbarpunkt. Hast du genau drei Knuddel übrig, darfst du auf jeden freien Punkt springen. Erzeuge Zwickmühlen, bei denen du im nächsten Zug zwei Mühlen schließen könntest.' },
    { title: 'Sieg und Remis', text: 'Der Gegner verliert bei weniger als drei Knuddeln oder wenn er nicht ziehen kann. Drei gleiche Stellungen oder 60 Halbzüge ohne Entfernen führen zu einem Remis.' }
  ] };
}());
