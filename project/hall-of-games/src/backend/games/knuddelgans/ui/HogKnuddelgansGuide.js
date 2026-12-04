// Stellt die vollständigen Spieltexte ausschließlich aus dem Knuddelgans-Paket bereit.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelgans = { intro: 'Ziehe mit zwei Würfeln über 63 Felder zum Ziel. Die Gans beschleunigt dich, besondere Orte verändern deinen Zug. Mit + und − vergrößerst du das Brett; Ganzes Brett setzt die Ansicht zurück. Eine Spielerkarte zeigt deren Figur. Den Ausschnitt kannst du verschieben oder per Pfeiltasten durchsehen.', sections: [
    { title: 'Ziel und erster Wurf', text: 'Feld 63 muss exakt erreicht werden; darüber hinaus prallst du zurück. Beim ersten Wurf springt eine 3+6 auf Feld 26, eine 4+5 auf Feld 53.' },
    { title: 'Orte auf dem Weg', text: 'Gänsefelder ziehen dieselbe Augenzahl ein zweites Mal und erlauben einen neuen Wurf. Warte- und Aussetzfelder beenden auch einen Gans-Folgezug. Die Brücke führt auf 12 und kostet wie die Herberge eine Runde. Auf Brunnen und Gefängnis würfelst du bis zur Ablösung nicht selbst weiter. Warten alle verbliebenen Knuddel dort, endet die Partie unentschieden. Das Labyrinth führt auf 30 zurück, der Tod auf 1.' },
    { title: 'Begegnungen', text: 'Landest du bei einem anderen Knuddel, tauscht ihr die Felder. Auf Brunnen und Gefängnis löst du stattdessen die wartende Figur ab.' }
  ] };
}());
