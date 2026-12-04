App._projectVisitorsView = function(visitors, total) {
  return { visitors: visitors || [], visitorsTotal: Math.max(0, Number(total) || 0) };
};
