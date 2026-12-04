// Bewegungen aus Sicht der eigenen Grundreihe: negative y-Werte zeigen nach vorn.
(function () {
  var cards = [
    ['tiger', 'Tiger', 0, [[0,-2],[0,1]]],
    ['dragon', 'Drache', 1, [[-2,-1],[2,-1],[-1,1],[1,1]]],
    ['frog', 'Frosch', 1, [[-2,0],[-1,-1],[1,1]]],
    ['rabbit', 'Hase', 0, [[2,0],[1,-1],[-1,1]]],
    ['crab', 'Krabbe', 0, [[-2,0],[0,-1],[2,0]]],
    ['elephant', 'Elefant', 1, [[-1,0],[1,0],[-1,-1],[1,-1]]],
    ['goose', 'Gans', 0, [[-1,0],[-1,-1],[1,0],[1,1]]],
    ['rooster', 'Hahn', 1, [[-1,0],[-1,1],[1,0],[1,-1]]],
    ['monkey', 'Affe', 0, [[-1,-1],[1,-1],[-1,1],[1,1]]],
    ['mantis', 'Gottesanbeterin', 1, [[-1,-1],[1,-1],[0,1]]],
    ['horse', 'Pferd', 1, [[-1,0],[0,-1],[0,1]]],
    ['ox', 'Ochse', 0, [[1,0],[0,-1],[0,1]]],
    ['crane', 'Kranich', 0, [[0,-1],[-1,1],[1,1]]],
    ['boar', 'Eber', 1, [[-1,0],[1,0],[0,-1]]],
    ['eel', 'Aal', 0, [[-1,-1],[1,0],[-1,1]]],
    ['cobra', 'Kobra', 1, [[1,-1],[-1,0],[1,1]]]
  ].map(function (entry) { return { id: entry[0], name: entry[1], start: entry[2], steps: entry[3] }; });
  var api = { list: function () { return JSON.parse(JSON.stringify(cards)); }, get: function (id) { return cards.filter(function (card) { return card.id === id; })[0] || null; } };
  if (typeof window !== 'undefined') { window.HogMeisterCards = api; } else { HOG.game.MeisterCards = api; }
}());
