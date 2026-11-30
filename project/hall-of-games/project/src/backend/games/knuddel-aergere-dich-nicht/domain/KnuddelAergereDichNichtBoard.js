// Beschreibt die feste 40er-Aussenbahn und die vier Zielbahnen.
HOG.game.createKnuddelAergereDichNichtBoard = function () {
  var starts = [0, 10, 20, 30];
  function outer(seat, progress) { return (starts[seat] + progress) % 40; }
  return {
    outer: outer,
    start: function (seat) { return starts[seat]; },
    isTrack: function (progress) { return progress >= 0 && progress < 40; },
    isGoal: function (progress) { return progress >= 40 && progress < 44; },
    destination: function (progress, dice) { return progress < 0 ? (dice === 6 ? 0 : null) : progress + dice <= 43 ? progress + dice : null; }
  };
};
