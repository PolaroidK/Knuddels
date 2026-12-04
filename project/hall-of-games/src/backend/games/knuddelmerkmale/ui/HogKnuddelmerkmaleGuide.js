// Spielanleitung von Knuddelmerkmalen.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.knuddelmerkmale = { intro: 'Dein Gegner wählt die Figur, die du setzen musst. Danach entscheidest du, welche der übrigen Figuren er bekommt. Vier Figuren mit einem gemeinsamen Merkmal gewinnen.', sections: [
    { title: 'Figur vorgeben', text: 'Wähle eine der 16 Figuren für deinen Gegner. Achte auf die vier binären Merkmale: hell oder dunkel, hoch oder niedrig, rund oder eckig, voll oder hohl.' },
    { title: 'Setzen', text: 'Setze die vorgegebene Figur auf ein freies Feld des 4×4-Bretts. Nach dem Setzen wählst du direkt die nächste Figur für die andere Seite.' },
    { title: 'Gewinnen', text: 'Eine vollständige Reihe, Spalte oder Diagonale gewinnt, wenn ihre vier Figuren mindestens ein gemeinsames Merkmal besitzen. Ist das Brett voll, ohne dass eine solche Linie entsteht, endet die Partie remis.' }
  ] };
}());
