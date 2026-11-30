// Gemessene Punktzentren der unveränderten Brettgrafik und ihre zugänglichen Namen.
(function () {
  var positions = [[5.18,5.18],[50,5.18],[94.82,5.18],[94.82,47.68],[94.82,90.71],[50,90.71],[5.18,90.71],[5.18,47.68],[19.82,18.93],[50,18.93],[80.36,18.93],[80.36,47.68],[80.36,76.61],[50,76.61],[19.82,76.61],[19.82,47.68],[34.29,32.86],[50,32.86],[65.71,32.86],[65.71,47.68],[65.71,62.68],[50,62.68],[34.29,62.68],[34.29,47.68]];
  window.HogMuehlePoints = {
    position: function (point) { return positions[point].slice(); },
    label: function (point) {
      var names = ['oben links','oben Mitte','oben rechts','rechts Mitte','unten rechts','unten Mitte','unten links','links Mitte'];
      return 'Punkt ' + names[point % 8] + ', Ring ' + ['außen','Mitte','innen'][Math.floor(point / 8)];
    }
  };
}());
