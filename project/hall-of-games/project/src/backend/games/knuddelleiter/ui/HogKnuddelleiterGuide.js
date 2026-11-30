// Stellt die Spielhilfe des Pakets bereit.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelleiter = { intro: 'Würfle dich mit deinem Knuddel von Startfeld 0 bis exakt auf Feld 100. Leitern helfen dir voran, Rutschwege bringen dich zurück.', sections: [
    { title: 'Zug und Ziel', text: 'Reihum wird genau einmal gewürfelt. Du ziehst automatisch um die gewürfelte Augenzahl. Über Feld 100 hinausgehende Würfe lassen dich stehen, beenden den Zug aber trotzdem.' },
    { title: 'Leitern und Rutschwege', text: 'Landest du am unteren Ende einer Leiter, kletterst du sofort nach oben. Landest du auf einem Rutschweg, gleitest du zu seinem niedrigeren Zielfeld.' },
    { title: 'Abschluss', text: 'Wer Feld 100 zuerst exakt erreicht, gewinnt. Mit + und − vergrößerst du das Brett; Ganzes Brett setzt die Ansicht zurück. Ein Klick auf eine Spielerkarte zeigt deren Figur. Vergrößerte Bereiche kannst du verschieben oder mit den Pfeiltasten durchsehen. Bei aktivem Zeitlimit würfelt der Server nach 30 Sekunden automatisch. Gibst du auf, spielt die übrige Runde weiter.' }
  ] };
}());
