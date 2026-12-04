(function () {
  function create(width, height) {
    var schedule = [], kinds = ['ball', 'ring', 'heart', 'star', 'ball', 'ring', 'star', 'heart', 'ball', 'ring'], area = Math.min(1, width * height / 630000), at;
    schedule.push({ at: 0, type: 'cannon', side: -1 }, { at: 0, type: 'cannon', side: 1 });
    kinds.forEach(function (kind, index) { schedule.push({ at: .15 + index * .38, type: 'rocket', kind: kind }); });
    [.3, .8, 1.4, 2.1, 2.8].forEach(function (time) { schedule.push({ at: time, type: 'rain', count: Math.round(26 * area + 10) }); });
    schedule.push({ at: 3.1, type: 'cannon', side: -1 }, { at: 3.1, type: 'cannon', side: 1 });
    for (at = 3; at < 4.6; at += .3) { schedule.push({ at: at, type: 'rain', count: Math.round(90 * area + 30) }); }
    schedule.sort(function (left, right) { return left.at - right.at; });
    function emit(elapsed, handler) { while (schedule.length && schedule[0].at <= elapsed) { handler(schedule.shift()); } }
    return { emit: emit };
  }
  window.HogVictoryTimeline = { create: create };
}());
