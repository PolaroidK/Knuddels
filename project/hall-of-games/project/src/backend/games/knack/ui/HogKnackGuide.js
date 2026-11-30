// Spielanleitung von Knack.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knack = { intro: 'Knack ist ein Runden-Kartenspiel für zwei bis vier Personen. Du hältst drei Karten; gewertet wird nur die beste einzelne Farbe deiner Hand.', sections: [
    { title: 'Wert einer Hand', text: 'Ass zählt 11, Bilder 10 und Zahlen ihren aufgedruckten Wert. Addiere nur Karten derselben Farbe und behalte die höchste Farbensumme. Drei gleiche Werte zählen 30,5; 31 Punkte sind die Besthand und beenden die Runde sofort zu deinen Gunsten.' },
    { title: 'Dein Zug', text: 'Tausche eine Handkarte gegen eine offene Tischkarte, tausche alle drei Karten gegen den Tisch oder schiebe. Schieben verändert deine Hand nicht; schieben alle aktiven Personen nacheinander, werden die drei Tischkarten vollständig erneuert.' },
    { title: 'Klopfen und Aufdecken', text: 'Klopfst du, verzichtest du auf weitere Züge. Alle anderen aktiven Personen erhalten genau einen letzten Zug, danach werden die Hände aufgedeckt. Die niedrigste Hand verliert ein Leben; bei Gleichstand verlieren alle niedrigsten Hände.' },
    { title: 'Leben und Ausscheiden', text: 'Du startest mit drei Leben. Nach dem letzten verlorenen Leben schwimmst du noch eine Runde; verlierst du dann erneut, scheidest du aus. Wer als Letztes aktiv bleibt, gewinnt die Partie.' }
  ] };
}());
