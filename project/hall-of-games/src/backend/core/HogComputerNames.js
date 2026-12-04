// Vergibt für jede Computerpartie einen freundlichen, innerhalb der Partie eindeutigen KI-Namen.
HOG.core.computerNames = (function () {
  var names = ['Ari', 'Caro', 'Daria', 'Jona', 'Lumi', 'Mika', 'Milo', 'Nika', 'Nina', 'Nora', 'Romy', 'Suri', 'Taro'];
  function suffix(level) {
    var labels = { easy: 'leicht', medium: 'mittel', hard: 'schwer', Anfänger: 'Anfänger', Leicht: 'leicht', Mittel: 'mittel', Stark: 'stark', Meister: 'Meister' };
    return labels[level] ? ', ' + labels[level] : '';
  }
  function plain(nick) { return String(nick || '').replace(/ \(KI.*$/, ''); }
  function pick(level, used) {
    var reserved = (used || []).map(function (entry) { return plain(entry.nick || entry); }), available = names.filter(function (name) { return reserved.indexOf(name) < 0; });
    return HOG.core.random.pick(available.length ? available : names) + ' (KI' + suffix(level) + ')';
  }
  function assign(players) {
    (players || []).forEach(function (entry) {
      if (entry.computer && !entry.computerNameAssigned) { entry.nick = pick(entry.level || entry.strength, players); entry.computerNameAssigned = true; }
    });
  }
  return { pick: pick, assign: assign, names: names.slice() };
}());
