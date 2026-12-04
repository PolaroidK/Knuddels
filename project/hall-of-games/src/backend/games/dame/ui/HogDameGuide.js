// Erklärt die verbindlichen Regeln der 8-mal-8-Damevariante.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides.dame = { intro: 'Ziehe deine Steine diagonal nach vorn, schlage gegnerische Steine und kröne sie auf der letzten Reihe zur Dame.', sections: [
    { title: 'Schlagpflicht', text: 'Kannst du einen gegnerischen Stein überspringen, musst du schlagen. Die möglichen Züge sind am Brett markiert.' },
    { title: 'Schlagkette', text: 'Kann derselbe Stein nach einem Schlag erneut schlagen, setzt du die Kette zwingend fort. Übersprungene Steine werden sofort vom Brett genommen.' },
    { title: 'Zur Dame werden', text: 'Erreicht ein normaler Stein die gegnerische Grundreihe, wird er zur Dame. Damen ziehen und schlagen diagonal in beide Richtungen.' },
    { title: 'Gewinnen', text: 'Du gewinnst, wenn dein Gegenüber keine Steine mehr besitzt oder keinen erlaubten Zug mehr machen kann.' }
  ] };
}());
