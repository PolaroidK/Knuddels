// Spielanleitung von Knuno.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuno = { intro: 'Lege als Erste oder Erster alle Handkarten ab. Erlaubt ist eine Karte mit gleicher Farbe, gleichem Wert oder eine schwarze Farbwahlkarte.', sections: [
    { title: 'Karten spielen', text: 'Ziehe eine passende Karte auf die Ablage und folge dann ihrer Wirkung: Aussetzen überspringt den Gegner, Richtungswechsel gibt im Duell ebenfalls deinen nächsten Zug ab, +2 und +4 erzeugen Strafkarten. Bei einer schwarzen Karte wählst du die neue Farbe.' },
    { title: 'Strafkarten und Stapeln', text: 'Ohne Stapeln zieht die betroffene Person die angezeigten Karten und setzt aus. Ist Stapeln in der Lobby eingeschaltet, darf auf +2 nur +2 und auf +4 nur +4 gelegt werden; die Strafkarten sammeln sich, bis jemand nicht mehr kontern kann.' },
    { title: 'Knuddel rufen', text: 'Sobald nach deinem Zug nur eine Karte übrig ist, drücke sofort „Knuddel“. Du hast dafür einen kurzen Schutzmoment. Rufst du nicht rechtzeitig, darf die andere Person dich in ihrem Zug erwischen – du erhältst zwei Strafkarten.' },
    { title: 'Ziehen und Gewinnen', text: 'Kannst oder willst du nicht legen, ziehst du. Ist die gezogene Karte passend, darfst du sie direkt ausspielen; sonst wechselt der Zug. Wer seine letzte Karte korrekt ablegt, gewinnt sofort.' }
  ] };
}());
