// Spielanleitung von Knuddelzehn.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelzehn = { intro: 'Sechs Würfel, ein Risikotopf und das Ziel 10.000: Sichere Punkte rechtzeitig, bevor ein Knuddelzehn alles nimmt.', sections: [
    { title: 'Punkte wählen', text: 'Einser zählen 100, Fünfer 50. Drillinge und höhere gleiche Würfel, drei Paare oder die Straße 1–6 bringen deutlich mehr.' },
    { title: 'Risiko oder sicher?', text: 'Markiere eine gültige Punkte-Kombination. Mit Würfel sichern behältst du diese Würfel und würfelst die übrigen erneut; der Risikotopf bleibt gefährdet. Wenn alle sechs Würfel gewertet sind, stehen wieder sechs Würfel zur Verfügung.' },
    { title: 'Knuddelzehn', text: 'Zeigt ein Wurf keinen einzigen Wertungswürfel, ist es ein Knuddelzehn: Dein gesamter Risikotopf dieses Zuges verfällt sofort.' },
    { title: 'Gewinnen', text: 'Mit Punkte in die Bank legst du die gewählte Kombination und den Risikotopf auf dein Konto und beendest deinen Zug. Wer zuerst 10.000 Punkte erreicht, gewinnt. Die vollständige Wertung steht unter Wertung ansehen.' }
  ] };
}());
