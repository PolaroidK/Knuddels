// Spielanleitung von Mau-Mau.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides['mau-mau'] = { intro: 'Lege als Erste oder Erster alle fünf Handkarten ab. Eine Karte passt über Farbe oder Wert; der Bube bestimmt die nächste Farbe.', sections: [
    { title: 'Karten ablegen', text: 'Lege eine Karte derselben Farbe oder desselben Werts auf die Ablage. Ein Bube passt immer; nach dem Ablegen wählst du die Farbe, mit der weitergespielt wird.' },
    { title: 'Aktionskarten', text: 'Eine 7 zwingt die nächste Person zu zwei Karten. Ist Stapeln aktiv, darf sie mit einer weiteren 7 kontern. Die 8 setzt die nächste Person aus, das Ass dreht die Spielrichtung.' },
    { title: 'Ziehen und Mau', text: 'Kannst oder willst du nicht legen, ziehst du eine Karte. Passt sie, darfst du genau diese Karte sofort spielen. Bei einer Restkarte rufst du Mau; wer es vergisst, kann zwei Strafkarten bekommen.' },
    { title: 'Sieg', text: 'Wer die letzte Handkarte ablegt, gewinnt die Partie sofort. Auch bei mehreren Mitspielenden bleiben die Handkarten der anderen bis zum Ende verborgen.' }
  ] };
}());
