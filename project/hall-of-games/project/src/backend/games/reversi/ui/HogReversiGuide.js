// Spielanleitung von Knuddelversi.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.reversi = { intro: 'Lege deine Knuddel so, dass du gegnerische Reihen zwischen deinem neuen Knuddel und einem vorhandenen eigenen Knuddel einschließt. Alle eingeschlossenen Knuddel drehen sich auf deine Farbe.', sections: [
    { title: 'Ein gültiger Zug', text: 'Du darfst nur auf ein Feld setzen, von dem aus in mindestens einer waagerechten, senkrechten oder diagonalen Richtung gegnerische Knuddel bis zu einem eigenen eingeschlossen liegen. Die erlaubten Felder werden dir angezeigt.' },
    { title: 'Reihen umdrehen', text: 'Nach einem Zug drehen sich alle passenden eingeschlossenen Reihen gleichzeitig. Ein Zug kann daher in mehreren Richtungen Punkte bringen. Plane nicht nur den direkten Gewinn, sondern auch die Felder, die du danach dem Computer überlässt.' },
    { title: 'Ecken und Kanten', text: 'Ecken können nie wieder gedreht werden und sind besonders wertvoll. Felder direkt neben einer freien Ecke sind dagegen oft riskant, weil sie dem Gegner den Zugang zur Ecke eröffnen.' },
    { title: 'Passen und Ende', text: 'Gibt es für dich keinen legalen Zug, setzt du aus und der Computer spielt weiter. Haben beide Seiten keine legalen Züge mehr, endet die Partie; die höhere Zahl eigener Knuddel gewinnt.' }
  ] };
}());
