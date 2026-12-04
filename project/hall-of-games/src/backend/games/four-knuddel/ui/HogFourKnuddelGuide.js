// Spielanleitung von 4 Knuddel Gewinnt.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides['four-knuddel'] = { intro: 'Setze deine Knuddel in die sieben Spalten des Bretts. Die Figur fällt immer auf den tiefsten freien Platz der gewählten Spalte.', sections: [
    { title: 'Ziel der Partie', text: 'Du gewinnst, sobald vier deiner Knuddel ohne Unterbrechung waagerecht, senkrecht oder diagonal verbunden sind. Sind alle 42 Felder belegt, ohne dass jemand vier verbindet, endet die Partie unentschieden.' },
    { title: 'Züge setzen', text: 'Klicke eine noch nicht volle Spalte an. Auf einem Touchscreen zeigt das erste Antippen die Vorschau; erneutes Antippen wirft den Knuddel ein. Nach deinem Zug ist der Gegner an der Reihe. Volle Spalten können nicht mehr gewählt werden.' },
    { title: 'So liest du das Brett', text: 'Baue gleichzeitig Angriff und Verteidigung auf: Drohen drei gegnerische Knuddel mit einem freien vierten Feld, blockiere sie sofort. Achte besonders auf diagonale Reihen, denn sie entstehen oft über mehrere Züge hinweg.' },
    { title: 'Zeit und Computer', text: 'Mit aktivem Zeitlimit stehen pro Zug 30 Sekunden zur Verfügung. Beim Computer wählst du Leicht, Mittel oder Schwer; der Beginn wird für jede Partie zufällig ausgelost. Schwer rechnet mehrere Züge voraus und ist sehr schwer zu schlagen.' }
  ] };
}());
