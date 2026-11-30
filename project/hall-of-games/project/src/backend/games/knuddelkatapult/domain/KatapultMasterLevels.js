// Meisterstücke: abgeschirmte Zielräume und mehrere präzise Flugbahnen pro Aufgabe.
(function (root) {
  root.HogKatapultMasterLevels = [
    { id: 'hidden-courtyard', title: 'Der verborgene Hof', difficulty: 'Hinter zwei Wällen', throws: 2, pieces: [
      ['stone',655,370,65,220,true], ['stone',905,430,45,100,true],
      ['wood',760,420,22,120], ['glass',850,420,22,120], ['wood',805,350,140,20], ['target',805,456,'green'],
      ['stone',1000,450,100,60,true], ['target',1000,396,'pink'], ['wood',969,406,12,28], ['wood',1031,406,12,28]
    ] },
    { id: 'needle-peaks', title: 'Die Nadelspitzen', difficulty: 'Drei genaue Treffer', throws: 3, pieces: [
      ['stone',665,405,85,150,true], ['target',665,306,'green'], ['wood',634,316,12,28], ['wood',696,316,12,28],
      ['stone',795,375,85,210,true], ['target',795,246,'pink'], ['wood',764,256,12,28], ['wood',826,256,12,28],
      ['stone',1000,450,85,60,true], ['target',1000,396,'purple'], ['wood',969,406,12,28], ['wood',1031,406,12,28]
    ] },
    { id: 'stone-labyrinth', title: 'Das Steinlabyrinth', difficulty: 'Drei getrennte Höfe', throws: 3, pieces: [
      ['stone',640,390,45,180,true], ['stone',800,370,45,220,true], ['stone',980,400,45,160,true],
      ['target',720,456,'green'], ['target',890,456,'pink'], ['target',1090,456,'purple'],
      ['wood',720,380,120,20], ['glass',684,435,16,90], ['wood',756,435,16,90],
      ['glass',890,350,125,20], ['wood',850,420,18,120], ['wood',930,420,18,120],
      ['wood',1090,380,125,20], ['wood',1050,435,18,90], ['glass',1130,435,18,90]
    ] },
    { id: 'crown-and-cellar', title: 'Krone und Keller', difficulty: 'Oben und unten', throws: 2, pieces: [
      ['stone',700,400,60,160,true], ['stone',950,400,60,160,true], ['wood',825,310,320,20],
      ['target',825,456,'green'], ['wood',755,260,26,80], ['glass',895,260,26,80],
      ['wood',825,210,210,20], ['target',825,276,'pink'], ['target',825,176,'purple'],
      ['wood',794,186,12,28], ['wood',856,186,12,28], ['stone',1050,410,45,140,true], ['target',1130,456,'turquoise']
    ] },
    { id: 'last-bastions', title: 'Die letzten Bastionen', difficulty: 'Drei geschützte Ziele', throws: 3, pieces: [
      ['stone',640,395,40,170,true], ['stone',790,385,40,190,true], ['stone',980,410,40,140,true],
      ['stone',715,450,65,60,true], ['target',715,396,'green'], ['wood',684,406,12,28], ['wood',746,406,12,28],
      ['stone',885,430,65,100,true], ['target',885,356,'pink'], ['wood',854,366,12,28], ['wood',916,366,12,28],
      ['stone',1095,440,65,80,true], ['target',1095,376,'purple'], ['wood',1064,386,12,28], ['wood',1126,386,12,28]
    ] },
    { id: 'royal-rescue', title: 'Die Königsrettung', difficulty: 'Das große Finale', throws: 4, pieces: [
      ['stone',650,385,50,190,true], ['stone',825,375,45,210,true], ['stone',1010,400,45,160,true],
      ['glass',700,430,18,100], ['wood',770,430,18,100], ['wood',735,370,110,20], ['target',735,456,'green'],
      ['target',735,336,'orange'], ['wood',704,346,12,28], ['wood',766,346,12,28],
      ['wood',880,425,18,110], ['glass',950,425,18,110], ['glass',915,360,110,20], ['target',915,456,'pink'],
      ['target',915,326,'purple'], ['wood',884,336,12,28], ['wood',946,336,12,28],
      ['stone',1110,440,85,80,true], ['target',1110,376,'turquoise'], ['wood',1079,386,12,28], ['wood',1141,386,12,28]
    ] }
  ];
}(typeof window === 'undefined' ? HOG.game : window));
