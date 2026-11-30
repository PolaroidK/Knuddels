// Spielanleitung von Knuffeln.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuffeln = { intro: 'Fülle deinen Wertungsblock klug: Jede Kategorie darf pro Partie genau einmal eingetragen werden. Nach allen gefüllten Feldern gewinnt die höchste Gesamtpunktzahl.', sections: [
    { title: 'Eine Runde würfeln', text: 'Du würfelst fünf Würfel bis zu dreimal. Nach dem ersten Wurf kannst du einzelne Würfel markieren und behalten; nur die übrigen Würfel werden erneut gewürfelt. Nach dem dritten Wurf musst du ein freies Wertungsfeld wählen.' },
    { title: 'Wertung eintragen', text: 'Wähle nach einem Wurf ein noch freies Feld. Die Vorschau zeigt dir die erreichbaren Punkte für jede Kategorie. Du darfst auch ein ungünstiges Ergebnis eintragen – dann erhält diese Kategorie entsprechend wenige oder keine Punkte, bleibt aber dauerhaft belegt. Auf schmalen Ansichten wählst du das Blatt über die Spielernamen oder durch seitliches Wischen. Der Punkt markiert die Person am Zug. Scrolle innerhalb des Blattes zu den unteren Wertungen; Würfeln und Aufgeben bleiben erreichbar. Mit der Tastatur kannst du den Blattbereich fokussieren und mit den Pfeil- oder Bildtasten scrollen.' },
    { title: 'Kombinationen planen', text: 'Die oberen Felder zählen passende Augen, die unteren belohnen feste Kombinationen wie Straße, Full House, Vierling, Knuffeln oder Chance. Hebe starke Würfe für wertvolle Felder auf und sichere schwache Runden lieber in einer weniger wichtigen Kategorie ab.' },
    { title: 'Partieende', text: 'Nach jedem Eintrag ist die nächste Person an der Reihe. Sind alle Wertungsfelder gefüllt, wird der Block addiert und die Rangfolge angezeigt. Bei mehreren Personen spielt ihr bis jede aktive Person ihren Block vollständig gefüllt hat.' }
  ] };
}());
