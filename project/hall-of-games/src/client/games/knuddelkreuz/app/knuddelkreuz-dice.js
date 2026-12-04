// Verwendet den gemeinsamen Würfelvertrag; Entscheidungen warten bis zur echten Landung.
(function () {
  var root = document.getElementById('dice'), rollId = null, dice = null;
  var tones = ['white','white','red','yellow','green','blue'], names = {white:'weiß',red:'rot',yellow:'gelb',green:'grün',blue:'blau'};
  function values() { return [dice.white[0],dice.white[1],dice.colours.red,dice.colours.yellow,dice.colours.green,dice.colours.blue]; }
  function render(faces, rolling) {
    root.textContent = ''; if (!dice) { return; }
    (faces || values()).forEach(function (value, index) {
      var node = document.createElement('img'), path = '../../assets/dice/hog-classic-3d/hog-classic-3d-' + tones[index] + '-' + value + '.png';
      node.className = 'cross-die ' + tones[index] + (rolling ? ' rolling' : ''); node.src = window.HogAssetUrl ? HogAssetUrl(path) : path;
      node.alt = names[tones[index]] + ', ' + value + (value === 1 ? ' Auge' : ' Augen'); node.setAttribute('data-dice-index', index); node.setAttribute('data-dice-value', value); root.appendChild(node);
    });
  }
  window.HogCrossDice = { update:function (nextDice, nextRollId) {
    var changed = nextRollId !== rollId; dice = nextDice; rollId = nextRollId;
    document.querySelector('.dice-table').hidden = !dice;
    if (!dice) { render(); return Promise.resolve(); }
    if (!changed || !window.HogDiceRoll) { render(); if (window.HogDiceRoll) { HogDiceRoll.show(values()); } return Promise.resolve(); }
    return new Promise(function (resolve) { HogDiceRoll.play(values(), render, function () {}, { onSettled:resolve }); });
  } };
}());
