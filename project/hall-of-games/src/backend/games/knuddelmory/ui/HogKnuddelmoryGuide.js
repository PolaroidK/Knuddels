// Spielanleitung von Knuddelmory.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelmory = { intro: 'Finde mehr Paare als dein Gegenüber. Das Feld bleibt bis zum Ende sichtbar; entscheidend sind dein Gedächtnis und die Reihenfolge deiner Züge.', sections: [
    { title: 'Zwei Karten aufdecken', text: 'Decke in deinem Zug zwei verdeckte Karten auf. Stimmen ihre Motive überein, gehört das Paar dir und du bist sofort noch einmal dran. Sind sie verschieden, bleiben sie kurz sichtbar und drehen sich danach wieder um.' },
    { title: 'Züge beobachten', text: 'Präge dir auch die Karten auf, die dein Gegenüber aufdeckt. Jede Fehlpaarung liefert Informationen für spätere Züge. Die Anzeige zeigt fortlaufend, wie viele Paare bereits gefunden wurden.' },
    { title: 'Modi und Feldgröße', text: 'Du kannst gegen eine Person, gegen den Computer oder allein spielen. Klein bietet 8 Paare, Normal 16 und Groß 24. Im Solomodus zählt eine möglichst kurze und fehlerarme Partie; gegen die KI beeinflusst die gewählte Stärke ihr Gedächtnis und ihre Trefferquote.' },
    { title: 'Sieg und Zeitlimit', text: 'Sind alle Karten abgeräumt, gewinnt die Person mit den meisten Paaren. Bei aktivem Zeitlimit musst du deinen Zug rechtzeitig abschließen; die Lobby zeigt dir vor dem Start, ob mit Zeit gespielt wird.' }
  ] };
}());
