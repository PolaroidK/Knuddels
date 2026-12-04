// Spielanleitung von Knuddelturm.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelturm = { intro: 'Zieh einen Klotz aus dem Turm und lege ihn oben ab. Wer ihn kippen lässt, verliert sofort.', sections: [
    { title: 'Klotz auswählen', text: 'Wähle einen markierten Klotz aus einer vollständigen unteren Lage. Die oberste Lage und ein einzelner Restklotz sind geschützt.' },
    { title: 'Klotz ziehen', text: 'Ziehe den gewählten Klotz in seiner Längsrichtung aus dem Turm. Zugrichtung und Zugkraft entstehen direkt aus deiner Geste. Die Simulation berechnet die Kontaktflächen in Zeitschritten; Zwischenräume tragen niemals.' },
    { title: 'Freie Ablage wählen', text: 'Wähle selbst eine goldene Einlegekontur auf der obersten Ebene. Erst dann wechselt der Zug. Auswahl, Ziehen und Ablage werden beiden Spielenden gleichzeitig gezeigt.' },
    { title: 'Einsturz und Zeit', text: 'Verlässt die Last eine reale Auflagefläche oder kippt der Turm während der Simulation zu weit, stürzt er für alle sichtbar ein und die andere Person gewinnt. Mit aktivem Zeitlimit verliert, wer nicht rechtzeitig zieht.' }
  ] };
}());
