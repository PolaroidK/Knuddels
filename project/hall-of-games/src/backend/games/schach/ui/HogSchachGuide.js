// Spielanleitung von Schach.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.schach = { intro: 'Setze den gegnerischen König schachmatt: Er muss angegriffen sein und darf keinen legalen Ausweg mehr besitzen. Der König selbst darf niemals auf ein angegriffenes Feld ziehen.', sections: [
    { title: 'Grundzüge und Ansicht', text: 'Bauern ziehen vorwärts und schlagen schräg, Springer springen in L-Form, Läufer diagonal, Türme gerade und die Dame kombiniert Läufer und Turm. Wähle eine Figur und anschließend ein markiertes Zielfeld. Unter Ansicht drehst du das Brett und setzt den Blick zurück. Ziehen mit Maus oder Finger dreht die Kamera; Mausrad oder zwei Finger ändern die Vergrößerung. Unter Züge findest du das Partieprotokoll und die geschlagenen Figuren.' },
    { title: 'Schach und Ende', text: 'Steht dein König im Schach, musst du sofort den Angriff abwehren: König ziehen, Angreifer schlagen oder Linie blockieren. Kannst du das nicht, ist es Schachmatt. Hat die am Zug befindliche Seite keinen legalen Zug, ohne im Schach zu stehen, ist es Patt und damit Remis.' },
    { title: 'Sonderzüge', text: 'Rochade ist möglich, wenn König und Turm noch nicht zogen und keine bedrohten Felder überquert werden. Ein Bauer darf en passant direkt nach einem gegnerischen Doppelschritt schlagen. Erreicht ein Bauer die letzte Reihe, wählst du seine Umwandlungsfigur.' },
    { title: 'Uhr und Remis', text: 'Die Lobby legt die Bedenkzeit fest; bei Zeitüberschreitung verliert die betreffende Seite. Zusätzlich gelten die üblichen Remisregeln wie dreifache Stellungswiederholung, die 50-Züge-Regel und unzureichendes Material.' }
  ] };
}());
