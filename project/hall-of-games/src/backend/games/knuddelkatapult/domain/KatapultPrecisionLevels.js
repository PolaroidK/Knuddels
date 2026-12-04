// Flugkunst: Höhenwechsel, getrennte Ziele und erste verankerte Hindernisse.
(function (root) {
  root.HogKatapultPrecisionLevels = [
    { id: 'shard-court', title: 'Der Scherbenhof', difficulty: 'Getrennte Ziele', throws: 3, pieces: [
      ['glass',665,425,24,110], ['wood',765,425,24,110], ['wood',715,360,155,20], ['target',715,456,'green'],
      ['target',715,326,'pink'], ['wood',684,336,12,28], ['wood',746,336,12,28],
      ['stone',850,430,56,100,true], ['glass',930,420,22,120], ['wood',1050,420,24,120],
      ['wood',990,350,175,20], ['target',990,456,'orange']
    ] },
    { id: 'stepping-stones', title: 'Der Stufenweg', difficulty: 'Drei Höhen', throws: 3, pieces: [
      ['stone',690,370,110,220,true], ['target',690,236,'green'], ['wood',659,246,12,28], ['wood',721,246,12,28],
      ['stone',840,415,110,130,true], ['target',840,326,'pink'], ['wood',809,336,12,28], ['wood',871,336,12,28],
      ['stone',990,460,110,40,true], ['target',990,416,'purple'], ['wood',959,426,12,28], ['wood',1021,426,12,28]
    ] },
    { id: 'shelter-wall', title: 'Hinter dem Wall', difficulty: 'Hoher Bogen', throws: 2, pieces: [
      ['stone',690,380,75,200,true], ['glass',810,430,24,100], ['wood',960,430,24,100],
      ['wood',885,370,210,20], ['target',885,456,'orange'], ['target',885,336,'pink'],
      ['wood',854,346,12,28], ['wood',916,346,12,28], ['stone',960,346,28,28]
    ] },
    { id: 'glass-organ', title: 'Die Glasorgel', difficulty: 'Fallende Lasten', throws: 3, pieces: [
      ['glass',658,420,18,120], ['glass',702,420,18,120], ['glass',798,390,18,180], ['glass',842,390,18,180], ['glass',938,360,18,240], ['glass',982,360,18,240],
      ['wood',680,350,90,20], ['wood',820,290,90,20], ['wood',960,230,90,20],
      ['target',680,316,'yellow'], ['target',820,256,'pink'], ['target',960,196,'purple'],
      ['wood',649,326,12,28], ['wood',711,326,12,28], ['wood',789,266,12,28], ['wood',851,266,12,28],
      ['wood',929,206,12,28], ['wood',991,206,12,28], ['stone',1085,445,70,70], ['target',1085,386,'turquoise']
    ] },
    { id: 'far-shores', title: 'Ferne Ufer', difficulty: 'Nah und fern', throws: 2, pieces: [
      ['glass',645,430,22,100], ['wood',725,430,22,100], ['wood',685,370,125,20], ['target',685,456,'green'],
      ['stone',850,410,100,140,true], ['glass',1010,420,26,120], ['wood',1130,420,26,120],
      ['wood',1070,350,170,20], ['target',1070,456,'pink'], ['target',1070,316,'purple'],
      ['wood',1039,326,12,28], ['wood',1101,326,12,28]
    ] },
    { id: 'twin-summits', title: 'Die Zwillingsgipfel', difficulty: 'Zwei Flugbahnen', throws: 2, pieces: [
      ['stone',730,410,100,140,true], ['target',730,316,'green'], ['wood',699,326,12,28], ['wood',761,326,12,28],
      ['stone',870,440,50,80,true], ['stone',1000,440,110,80,true], ['target',1000,376,'pink'],
      ['wood',969,386,12,28], ['wood',1031,386,12,28]
    ] }
  ];
}(typeof window === 'undefined' ? HOG.game : window));
