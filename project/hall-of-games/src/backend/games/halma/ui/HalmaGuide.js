// Registriert die ausführliche Hilfe ausschließlich für das Halma-Spielpaket.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.halma = { intro: 'Bringe alle zehn Knuddel aus deinem Stern in den gegenüberliegenden Stern. Du ziehst auf Nachbarfelder oder springst über andere Knuddel – geschlagen wird nie. Mit + und − vergrößerst du das Brett, Ganzes Brett setzt die Ansicht zurück. Den vergrößerten Ausschnitt kannst du verschieben oder mit den Pfeiltasten durchsehen.', sections: [
    { title: 'Ein Zug', text: 'Wähle einen hervorgehobenen eigenen Knuddel. Danach markieren eingelassene Lichtpunkte die erlaubten Zielfelder. Du darfst einen Knuddel auf ein freies direktes Nachbarfeld ziehen oder über einen belegten Nachbarn auf das dahinterliegende freie Feld springen.' },
    { title: 'Sprungketten', text: 'Nach jedem Sprung darfst du mit derselben Figur weiter über belegte Nachbarn springen. Alle erreichbaren Endfelder einer vollständigen Sprungkette werden dir direkt angeboten; die Figur springt anschließend jeden Abschnitt sichtbar ab.' },
    { title: 'Kein Schlagen', text: 'Übersprungene Knuddel bleiben stets auf dem Brett. Sie dienen als Sprunghilfe – egal, welcher Farbe sie gehören. Eigene Knuddel dürfen nie auf demselben Feld stehen.' },
    { title: 'Sieg und Computer', text: 'Sobald alle zehn eigenen Knuddel im gegenüberliegenden Stern stehen, gewinnt diese Person. In Computerpartien führt die KI ihre Züge sichtbar und regelkonform aus.' }
  ] };
}());
