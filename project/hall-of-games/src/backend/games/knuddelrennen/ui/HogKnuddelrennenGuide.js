// Hält alle Knuddelrennen-Texte im eigenen Spielpaket.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelrennen = { intro: 'Wähle eine Rennbahn und hoffe auf deine Würfelsumme: Nur dann rückt dein Knuddel vor.', sections: [
    { title: 'Bahn-Draft', text: 'Alle wählen reihum genau eine freie Bahn. Jede Summe von zwei bis zwölf kommt nur einmal vor.' },
    { title: 'Das Rennen', text: 'Zwei Würfel bestimmen die Bahn. Gehört die Summe dir, rückt dein Knuddel einen Platz vor.' },
    { title: 'Sieg', text: 'Seltene Summen haben weniger, häufige Summen mehr Trefferfelder. Alle Bahnen brauchen im Mittel gleich viele Würfe. Wer seine Ziellinie zuerst erreicht, gewinnt.' }
  ] };
}());
