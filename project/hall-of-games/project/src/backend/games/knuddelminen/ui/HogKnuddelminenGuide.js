// Spielanleitung von Knuddelminen.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelminen = { intro: 'Räume ein Minenfeld allein gegen die Uhr oder gleichzeitig im Duell. Im Duell gewinnt das Feld mit den meisten sicher aufgedeckten Feldern.', sections: [
    { title: 'Sicher starten', text: 'Dein erster Klick ist immer sicher – auch seine direkten Nachbarfelder enthalten keine Mine. Die Zahl auf einem aufgedeckten Feld zeigt, wie viele Minen in den acht angrenzenden Feldern liegen.' },
    { title: 'Markieren und aufdecken', text: 'Wähle am Brett „Aufdecken“ oder „Markieren“. Im Modus „Markieren“ setzt oder entfernst du durch Antippen eine Fahne; am PC geht das auch per Rechtsklick. Markieren ist nach der ersten sicheren Aufdeckung möglich. Fahnen helfen beim Planen und zählen nicht als Punkte. Markierte Felder bleiben beim Aufdecken geschützt.' },
    { title: 'Allein oder im Duell', text: 'Wähle in der Lobby „Allein“ für die klassische Partie gegen die Uhr. Bei „Spieler“ räumt ihr gleichzeitig und seht nur den eigenen Feldinhalt; im Kopfbereich siehst du jederzeit, wie viele sichere Felder dein Gegenüber bereits gefunden hat.' },
    { title: 'Wertung', text: 'Eine Mine beendet dein eigenes Feld sofort, dein Gegenüber räumt weiter. Haben beide Felder ein Ende erreicht, gewinnt die höhere Zahl sicherer Felder. Bei gleich vielen entscheidet die frühere abgeschlossene Partie.' }
  ] };
}());
