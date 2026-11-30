App._roomTimePhase = function(hour) {
  var value = Math.max(0, Math.min(23, Number(hour) || 0));
  if (value >= 5 && value < 10) return 'morning';
  if (value >= 10 && value < 18) return 'day';
  if (value >= 18 && value < 23) return 'evening';
  return 'night';
};
