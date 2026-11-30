// Spielanleitung von Knuddelkreuz.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelkreuz = { intro: 'Würfle zwei weiße und vier farbige Würfel. Kreuze geschickt auf deinem eigenen Wertungsblatt und schließe Reihen, bevor das Spiel endet.', sections: [
    { title: 'Weißer Wurf für alle', text: 'Nach jedem Wurf dürfen alle Mitspieler die Summe der beiden weißen Würfel einmal in einer offenen Reihe ihres eigenen Blatts kreuzen. Das ist freiwillig, aber oft wertvoll.' },
    { title: 'Farbwurf für den aktiven Spieler', text: 'Der Würfler kombiniert einen der beiden weißen Würfel mit einem farbigen Würfel. Das Ergebnis darf nur in der passenden Farbreihe angekreuzt werden. Wer keine Kombination nimmt, erhält einen Fehlwurf.' },
    { title: 'Reihen schließen', text: 'Kreuze pro Reihe nur von links nach rechts. Erst nach fünf vorigen Kreuzen darf die letzte Zahl die Reihe schließen; das Schloss zählt als zusätzliches Kreuz. Zwei geschlossene Reihen oder vier Fehlwürfe beenden die Partie.' },
    { title: 'Wertung', text: 'Jedes Kreuz zählt mit: Eine Reihe mit vielen Kreuzen bringt überproportional Punkte. Fehlwürfe kosten fünf Punkte. Am Ende gewinnt die höchste Gesamtwertung.' }
  ] };
}());
