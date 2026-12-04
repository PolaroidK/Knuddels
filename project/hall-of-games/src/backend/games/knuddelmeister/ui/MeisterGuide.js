(function () {
  var guides=HOG.core.gameGuides=HOG.core.gameGuides || {};
  guides.knuddelmeister={intro:'Führe deinen gekrönten Meister und vier Schüler über das 5×5-Brett. Die fünf Bewegungskarten gehören keinem dauerhaft: Nach jedem Zug wandern sie weiter.',sections:[
    {title:'Dein Zug',text:'Wähle eine deiner zwei Karten, dann einen eigenen Knuddel und ein markiertes Zielfeld. Das helle Ausgangsfeld auf der Karte ist deine Figur; die goldenen Felder sind ihre Ziele. Pfeile zeigen nach vorn zum gegnerischen Tempel. Du darfst über Figuren springen, aber nicht auf eigene Figuren ziehen.'},
    {title:'Die Karten wechseln',text:'Die ausgespielte Karte wird zur Wechselkarte. Die bisherige Wechselkarte kommt auf denselben Platz in deiner Hand. Alle fünf Karten liegen offen. Die gegnerischen Muster werden auf dem Bildschirm bereits in ihrer tatsächlichen Zugrichtung gezeigt.'},
    {title:'Gewinnen',text:'Schlage den gegnerischen Meister, indem du auf sein Feld ziehst. Oder ziehe deinen eigenen Meister auf das gegenüberliegende goldene Tempelfeld. Beide Wege beenden die Partie sofort. Schüler dürfen Tempelfelder betreten, gewinnen dadurch aber nicht.'},
    {title:'Keine Bewegung möglich',text:'Wenn mit beiden Karten keine Figur legal ziehen kann, musst du eine deiner Karten mit der Wechselkarte tauschen. Nur dann ist ein Zug ohne Figurenbewegung erlaubt. Eine einzelne unbrauchbare Karte erlaubt kein Passen, solange die andere einen Zug bietet.'},
    {title:'Beginn und Spielseiten',text:'Pro Partie werden fünf verschiedene Karten zufällig aus 16 gezogen. Die Eröffnungsmarkierung der Wechselkarte bestimmt die beginnende Seite. Türkis spielt auf dem ursprünglichen Brett nach oben, Orange nach unten. Deine eigenen Figuren stehen in deiner Ansicht immer unten.'},
    {title:'Zugzeit und Abschluss',text:'Mit aktivierter Zugzeit bleiben 30 Sekunden pro Entscheidung. Aufgabe, abgelaufene Zugzeit oder Verlassen geben den Sieg der anderen Seite. Computerpartien bieten Leicht, Mittel und Schwer; menschliche Duelle zählen zur gemeinsamen Spielstatistik.'}
  ]};
}());
