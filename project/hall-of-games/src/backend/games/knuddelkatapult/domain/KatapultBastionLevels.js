// Befestigungen: tragende Steinmauern und gezielt zu öffnende Kammern.
(function (root) {
  root.HogKatapultBastionLevels = [
    { id: 'stone-watch', title: 'Die Steinwache', difficulty: 'Über die Mauer', throws: 2, pieces: [
      ['stone',680,365,60,230,true], ['stone',940,420,60,120,true], ['glass',800,420,24,120],
      ['wood',860,350,150,20], ['target',860,456,'green'], ['wood',1030,430,24,100],
      ['wood',1130,430,24,100], ['wood',1080,370,150,20], ['target',1080,456,'pink']
    ] },
    { id: 'double-arch', title: 'Die Doppelarkade', difficulty: 'Zwei Kammern', throws: 2, pieces: [
      ['stone',610,360,40,240,true],
      ['stone',670,420,45,120,true], ['stone',850,420,45,120,true], ['stone',1080,420,45,120,true],
      ['wood',760,350,180,20], ['wood',965,350,230,20], ['target',760,456,'green'], ['target',965,456,'pink'],
      ['glass',760,310,55,60], ['glass',965,310,55,60], ['stone',760,265,60,30], ['stone',965,265,60,30]
    ] },
    { id: 'narrow-gate', title: 'Das schmale Tor', difficulty: 'Gezielter Auszug', throws: 2, pieces: [
      ['stone',675,370,65,220,true], ['stone',960,435,65,90,true],
      ['wood',805,430,24,100], ['glass',885,430,24,100], ['wood',845,370,130,20], ['target',845,456,'orange'],
      ['stone',1060,450,100,60,true], ['target',1060,396,'pink'], ['wood',1029,406,12,28], ['wood',1091,406,12,28]
    ] },
    { id: 'three-islands', title: 'Die drei Inseln', difficulty: 'Jeder Wurf zählt', throws: 3, pieces: [
      ['stone',660,440,90,80,true], ['target',660,376,'green'], ['wood',629,386,12,28], ['wood',691,386,12,28],
      ['stone',860,375,100,210,true], ['target',860,246,'pink'], ['wood',829,256,12,28], ['wood',891,256,12,28],
      ['stone',1090,420,110,120,true], ['target',1090,336,'purple'], ['wood',1059,346,12,28], ['wood',1121,346,12,28]
    ] },
    { id: 'glass-cathedral', title: 'Die Glaskathedrale', difficulty: 'Vier Etagen', throws: 2, pieces: [
      ['stone',620,360,40,240,true],
      ['glass',730,430,36,100], ['wood',970,430,36,100], ['wood',850,370,300,20], ['target',850,456,'green'],
      ['glass',775,320,30,80], ['glass',925,320,30,80], ['wood',850,270,220,20], ['target',850,336,'orange'],
      ['wood',810,220,24,80], ['glass',890,220,24,80], ['wood',850,170,140,20], ['target',850,236,'pink'],
      ['target',850,136,'purple'], ['wood',819,146,12,28], ['wood',881,146,12,28],
      ['stone',1035,440,45,80,true], ['target',1120,456,'turquoise']
    ] },
    { id: 'heavy-crowns', title: 'Die schweren Kronen', difficulty: 'Drei Brennpunkte', throws: 3, pieces: [
      ['stone',760,375,36,210,true], ['stone',960,420,36,120,true],
      ['stone',660,440,80,80,true], ['target',660,376,'green'], ['wood',624,350,12,100], ['glass',696,350,12,100], ['stone',660,290,95,20],
      ['stone',860,405,80,150,true], ['target',860,306,'pink'], ['glass',824,280,12,100], ['wood',896,280,12,100], ['stone',860,220,95,20],
      ['stone',1080,430,80,100,true], ['target',1080,356,'purple'], ['wood',1044,330,12,100], ['glass',1116,330,12,100], ['stone',1080,270,95,20]
    ] }
  ];
}(typeof window === 'undefined' ? HOG.game : window));
