// Spielanleitung der Billard-Disziplinen.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.billiard = { intro: 'Wähle in der Lobby zuerst deine Disziplin. Am PC zielst du mit Links und hältst Rechts; beim Loslassen stößt du. Auf dem Handy tippst du zum Zielen auf den Tisch, hältst „Stoß halten“, beobachtest die Kraftanzeige und lässt zum Schießen los. Nach jedem Stoß entscheidet die Regelanzeige über Zug, Foul oder Fortsetzung.', sections: [
    { title: '8-Ball · dein Ziel', text: 'Nach dem Anstoß gehören dir die zuerst regelkonform gelochten Volle (1–7) oder Halbe (9–15); die andere Gruppe gehört dem Gegner. Räume deine sieben Kugeln ab und versenke erst dann die schwarze Acht in das korrekte Loch.' },
    { title: 'Zielhilfe und Rückmeldung', text: 'Die durchgezogene Linie reicht bis zum ersten Kontakt. Der Treffkreis zeigt die Position der Weißen beim Kontakt; kurze gestrichelte Linien geben die anschließenden Richtungen an. Nach dem Ausrollen erscheint ein Foul einmal zentral auf dem Tisch. Danach folgen Zugübergabe und neue Zugzeit.' },
    { title: '8-Ball · Zug und Foul', text: 'Triff zuerst eine erlaubte Kugel und versenke eine eigene Kugel, um weiterzuspielen. Weiße versenkt, keine Kugel getroffen oder eine falsche Kugel zuerst getroffen: Foul – der Gegner darf die Weiße frei platzieren. Nach einem Foul beim Anstoß gehört sie ins Kopffeld. Die Acht zu früh, bei einem Foul oder ins falsche Loch beendet die Partie sofort zu deinen Ungunsten.' },
    { title: 'Optionen verstehen', text: 'Mit Ansagepflicht musst du vor dem Stoß Kugel und Loch ansagen. Sicherheitsstöße dürfen den Zug bewusst abgeben. „Bande nach Kontakt“ verlangt nach dem ersten Kontakt eine Bande oder eine gelochte Kugel; „Acht gegenüber“ legt für die Acht das Loch gegenüber deinem letzten Loch fest.' },
    { title: '9-Ball, Snooker und Speedball', text: 'Bei 9-Ball muss immer zuerst die niedrigste noch liegende Kugel getroffen werden; wer die Neun regelkonform locht, gewinnt. Bei Snooker spielst du Rot und Farbe im Wechsel, danach Gelb bis Schwarz. Speedball ist dein 8-Ball-Solorennen gegen die Uhr: Ein Foul kostet fünf Sekunden; nach der Brettmeldung geht es weiter.' }
  ] };
  HOG.core.createBilliardLobbyPresentation = function () {
    return {
      subtitle: '8-Ball, 9-Ball, Snooker oder Speedball',
      variants: [{ id: 'eight-ball', label: '8-Ball' }, { id: 'nine-ball', label: '9-Ball' }, { id: 'snooker', label: 'Snooker' }, { id: 'speedball', label: 'Speedball', solo: true }],
      ruleVariants: ['eight-ball'],
      help: 'Wähle deine Disziplin: Bei 8-Ball räumst du deine Kugelgruppe und danach die Acht ab. Bei 9-Ball wird immer zuerst die niedrigste Kugel gespielt. Im Snooker folgen auf Rote jeweils Farben. Speedball ist 8-Ball allein gegen die Uhr.'
    };
  };
}());
