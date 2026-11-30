// Erklärt die eigenen Regeln von Knuddelpfade für die HOG-Lobby.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelpfade = { intro: 'Ihr dreht und legt Wegkacheln direkt vor euren Knuddel. Danach folgt die Figur dem neuen Pfad automatisch – bis sie ein freies Feld erreicht, mit einer anderen Figur zusammentrifft oder das Brett verlässt.', sections: [
    { title: 'Kachel wählen, drehen und setzen', text: 'Wähle eine deiner drei Wegkacheln per Antippen oder ziehe sie auf das leuchtende freie Feld deines Knuddels. Der türkis markierte Weg ist genau die Verbindung, die dein Knuddel benutzt. Mit „Drehen“ richtest du die Kachel aus; „Weg setzen“ bestätigt den Zug. Am PC kannst du auch per Rechtsklick drehen.' },
    { title: 'Dem Weg folgen', text: 'Der Knuddel folgt allen verbundenen Kacheln ohne anzuhalten. Eine neue Kachel kann einen sicheren Umweg öffnen, dich an eine fremde Route anschließen oder direkt an den Rand führen.' },
    { title: 'Vorausschauend drehen', text: 'Achte nicht nur auf deine nächste Kachel: Bereits liegende Wege können einen langen Zug auslösen. Bewahre dir eine passende Drehung, wenn dein Knuddel auf den Rand zuläuft.' },
    { title: 'Ausscheiden und gewinnen', text: 'Wer über eine offene Kante vom Brett läuft, scheidet aus. Treffen Knuddel auf demselben freien Feld zusammen, scheiden beide aus. Der letzte Knuddel auf dem Brett gewinnt.' }
  ] };
}());
