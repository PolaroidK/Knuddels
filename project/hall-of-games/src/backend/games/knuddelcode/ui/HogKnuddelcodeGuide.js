// Spielanleitung von Knuddelcode.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelcode = { intro: 'Knuddelcode ist ein Vierstellen-Codeknacken mit sechs Knuddelfarben. Das Ziel ist, den geheimen Code mit möglichst wenigen Versuchen zu finden.', sections: [
    { title: 'Code festlegen', text: 'Im Duell legt jede Person einen geheimen Code aus genau vier Farben fest; Wiederholungen sind erlaubt. Erst wenn beide Codes stehen, könnt ihr gleichzeitig den gegnerischen Code raten. Gegen den Computer ist sein Code bereits gesetzt.' },
    { title: 'Hinweise richtig lesen', text: 'Nach jedem Versuch zeigen helle Punkte: richtige Farbe am richtigen Platz. Goldene Punkte zeigen: richtige Farbe, aber an einer anderen Stelle. Ein Punkt gehört immer nur zu einer Codefigur – aus der Reihenfolge der Punkte lässt sich keine Position ablesen.' },
    { title: 'Systematisch raten', text: 'Nutze frühe Versuche, um Farben auszuschließen, und ändere danach gezielt Positionen. Vergleiche jeden Hinweis mit dem vorherigen Versuch. Du hast höchstens zehn Versuche, bevor deine eigene Rate-Runde endet.' },
    { title: 'Computer-Modi und Stufen', text: 'Bei „Ich rate“ setzt der Server den Code. Bei „KI rät meinen Code“ legst du ihn selbst fest; die KI erhält nur dieselben Hinweise wie ein Mensch. Leicht rät gelegentlich zufällig, Mittel hält alle Hinweise ein und Schwer minimiert die größte verbleibende Codemenge.' },
    { title: 'Entscheidung im Duell', text: 'Knackt eine Person im Spiel gegen einen Menschen den Code, rät die andere bis zum Abschluss weiter. Gewonnen hat, wer den Gegnercode mit weniger Versuchen löst; bei Gleichstand entscheidet die schnellere richtige Lösung. Nicht verfügbare Computer-Modi werden erst angeboten, wenn ihr kompletter Ablauf fertig ist.' }
  ] };
}());
