// Spielanleitung von Knuddelkästchen.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelkaestchen = { intro: 'Ihr zeichnet auf einem 3×3-Feld abwechselnd Linien zwischen benachbarten Punkten. Ziel ist es, mehr Kästchen als der Gegner zu schließen.', sections: [
    { title: 'Eine Linie wählen', text: 'Wähle eine noch freie waagerechte oder senkrechte Verbindung. Bereits gezogene Linien sind nicht erneut verfügbar. Die Anzeige markiert, wer an der Reihe ist.' },
    { title: 'Kästchen schließen', text: 'Vervollständigt deine Linie die vierte Seite eines oder mehrerer Kästchen, gehören diese Kästchen dir. Du erhältst für jedes geschlossene Kästchen einen Punkt und bleibst sofort am Zug.' },
    { title: 'Taktik', text: 'Vermeide es, einzelne Kästchen mit drei Seiten offen zu lassen, wenn der Gegner die vierte Seite nehmen kann. Häufig lohnt es sich, zunächst Ketten vorzubereiten und später mehrere Kästchen in einem Zug hintereinander zu sichern.' },
    { title: 'Auswertung', text: 'Sind alle neun Kästchen vergeben, endet die Partie. Wer mehr Kästchen besitzt, gewinnt; bei gleicher Punktzahl ist es unentschieden.' }
  ] };
}());
