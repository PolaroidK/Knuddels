// Spielanleitung von Knuddelpoker.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelpoker = { intro: 'Sieben Poker-Runden, fünf Würfel und bis zu drei Würfe: Wer die stärkste Hand sichert, sammelt Punkte.', sections: [
    { title: 'Würfeln und behalten', text: 'In deinem Zug würfelst du bis zu dreimal. Nach dem ersten Wurf markierst du Würfel zum Behalten; nur die anderen werden erneut gewürfelt.' },
    { title: 'Pokerhand sichern', text: 'Sichere deine Hand jederzeit nach einem Wurf. Von Höchste Zahl über Paar, Zwei Paare, Drilling, Straße, Full House und Vierling bis zum Knuddelpoker zählen die Kombinationen aufwärts.' },
    { title: 'Rundenwertung', text: 'Sobald alle ihre Hand gesichert haben, gewinnt die stärkste Hand die Runde und bringt so viele Punkte wie ihr Rang. Gleiche Hände teilen sich die Punkte.' },
    { title: 'Partie gewinnen', text: 'Nach sieben Runden gewinnt die höchste Gesamtpunktzahl. Bei gleicher Kombination entscheidet zuerst der höhere beteiligte Würfel, dann die übrigen Augen.' }
  ] };
}());
