// Einzige Quelle der Levelgeometrie. Reihenfolge und Materialien bilden eigenständige Aufgaben.
(function (root) {
  var levels = [
    { id: 'lantern-garden', title: 'Der Laternengarten', difficulty: 'Einstieg', throws: 3, pieces: [
      ['glass',730,430,22,100], ['wood',830,430,22,100], ['wood',780,370,154,20], ['target',780,456,'green'],
      ['wood',746,322,20,76], ['glass',814,322,20,76], ['wood',780,274,126,20], ['target',780,240,'pink'],
      ['wood',749,250,12,28], ['wood',811,250,12,28], ['wood',950,430,24,100], ['glass',1050,430,24,100],
      ['wood',1000,370,150,20], ['target',1000,336,'yellow'], ['wood',969,346,12,28], ['wood',1031,346,12,28], ['stone',1050,346,28,28]
    ] },
    { id: 'glass-bridge', title: 'Die Glasbrücke', difficulty: 'Brückenlast', throws: 3, pieces: [
      ['glass',690,420,22,120], ['glass',850,420,22,120], ['glass',1010,420,22,120],
      ['wood',850,350,350,20],
      ['target',770,456,'orange'], ['target',930,456,'turquoise'],
      ['stone',770,326,28,28], ['stone',930,326,28,28],
      ['wood',850,302,100,24], ['wood',810,326,16,24], ['wood',890,326,16,24],
      ['target',850,266,'purple'], ['wood',819,280,12,20], ['wood',881,280,12,20]
    ] },
    { id: 'twin-forts', title: 'Die Doppelfestung', difficulty: 'Zwei Fronten', throws: 3, pieces: [
      ['wood',675,430,26,100], ['glass',775,430,22,100], ['wood',725,370,155,20], ['target',725,456,'green'],
      ['wood',690,320,20,80], ['wood',760,320,20,80], ['wood',725,270,125,20], ['target',725,336,'pink'],
      ['glass',965,430,24,100], ['wood',1075,430,26,100], ['wood',1020,370,170,20], ['target',1020,456,'yellow'],
      ['wood',982,320,20,80], ['glass',1058,320,20,80], ['wood',1020,270,130,20], ['target',1020,336,'purple']
    ] },
    { id: 'sky-tower', title: 'Hoch hinaus', difficulty: 'Drei Etagen', throws: 3, pieces: [
      ['glass',720,430,36,100], ['wood',940,430,36,100], ['wood',830,370,300,20], ['target',830,456,'green'],
      ['wood',760,320,30,80], ['glass',900,320,30,80], ['wood',830,270,195,20], ['target',830,336,'orange'],
      ['glass',790,220,24,80], ['wood',870,220,24,80], ['wood',830,170,130,20], ['target',830,236,'purple'],
      ['target',830,136,'pink'], ['wood',799,146,12,28], ['wood',861,146,12,28]
    ] },
    { id: 'stone-arch', title: 'Der Steinbogen', difficulty: 'Schwere Last', throws: 4, pieces: [
      ['stone',740,415,60,130], ['stone',1000,415,60,130],
      ['wood',870,340,310,20], ['target',820,456,'blue'], ['target',920,456,'pink'],
      ['wood',790,290,30,80], ['glass',950,290,30,80], ['wood',870,240,230,20],
      ['target',840,306,'orange'], ['target',900,306,'turquoise'], ['stone',870,215,38,30]
    ] },
    { id: 'crown-castle', title: 'Die Kronenburg', difficulty: 'Erste Krone', throws: 4, pieces: [
      ['wood',650,430,24,100], ['glass',730,430,22,100], ['wood',690,370,130,20], ['target',690,456,'green'], ['stone',690,346,28,28],
      ['wood',840,430,24,100], ['glass',940,430,22,100], ['wood',890,370,150,20], ['target',890,456,'orange'],
      ['glass',850,320,20,80], ['wood',930,320,20,80], ['wood',890,270,125,20], ['target',890,336,'pink'],
      ['glass',1050,430,20,100], ['wood',1120,430,20,100], ['wood',1085,370,110,20], ['target',1085,456,'turquoise'],
      ['wood',1050,320,20,80], ['glass',1120,320,20,80], ['wood',1085,270,110,20], ['target',1085,336,'purple']
    ] }
  ].concat(root.HogKatapultPrecisionLevels, root.HogKatapultBastionLevels, root.HogKatapultMasterLevels);
  var chapters = ['Einstieg', 'Flugkunst', 'Befestigungen', 'Meisterstücke'];
  levels.forEach(function (level, index) {
    level.number = index + 1;
    level.chapter = chapters[Math.floor(index / 6)];
    level.targets = level.pieces.filter(function (piece) { return piece[0] === 'target'; }).length;
    level.pieces.forEach(Object.freeze); Object.freeze(level.pieces); Object.freeze(level);
  });
  function get(id) {
    var level = levels.filter(function (entry) { return entry.id === (id || levels[0].id); })[0];
    if (!level) { throw new Error('Unbekanntes Katapult-Level.'); }
    return level;
  }
  function list() {
    return levels.map(function (level) { return { id: level.id, number: level.number, title: level.title,
      chapter: level.chapter, difficulty: level.difficulty, throws: level.throws, targets: level.targets }; });
  }
  root.HogKatapultLevelCatalog = { get: get, list: list };
}(typeof window === 'undefined' ? HOG.game : window));
