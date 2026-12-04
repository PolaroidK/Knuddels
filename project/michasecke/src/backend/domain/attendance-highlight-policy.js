App._attendanceHighlightLabel = function(visitCount) {
  var visits = Math.max(0, Number(visitCount) || 0);
  if (visits >= 100) return 'Eckpfeiler von Michasecke';
  if (visits >= 50) return 'Wohnzimmer-Inventar';
  if (visits >= 25) return 'Fester Sofaplatz';
  if (visits >= 10) return 'Stammgast';
  return '';
};

App._attendanceProgress = function(visitCount) {
  var visits = Math.max(0, Number(visitCount) || 0);
  var levels = [
    { at: 10, label: 'Stammgast' }, { at: 25, label: 'Fester Sofaplatz' },
    { at: 50, label: 'Wohnzimmer-Inventar' }, { at: 100, label: 'Eckpfeiler von Michasecke' }
  ];
  for (var i = 0; i < levels.length; i++) {
    if (visits < levels[i].at) return { current: visits, nextAt: levels[i].at, nextLabel: levels[i].label, remaining: levels[i].at - visits };
  }
  return { current: visits, nextAt: 100, nextLabel: '', remaining: 0 };
};
