// Material, Figuren und Treffer gehören zum Rätselbrett; der Controller besitzt die Auswahl.
(function () {
  var names = { red:'Rot', orange:'Orange', yellow:'Gelb', green:'Grün', blue:'Blau', purple:'Lila' };
  function el(id) { return document.getElementById(id); }
  function figure(colour) {
    var image = document.createElement('img'), path = '../../assets/figures/full/knuddel-' + colour + '.png';
    image.src = window.HogAssetUrl ? HogAssetUrl(path) : path; image.alt = names[colour]; image.draggable = false; return image;
  }
  function slots(code, options) {
    var row = document.createElement('div'); row.className = 'guess-code'; options = options || {};
    for (var index = 0; index < 4; index += 1) {
      (function (position) {
        var colour = code[position], slot = document.createElement(colour && options.remove ? 'button' : 'span');
        slot.className = 'code-slot' + (colour ? '' : ' empty');
        if (colour) { slot.appendChild(figure(colour)); } else { slot.setAttribute('aria-hidden', 'true'); }
        if (colour && options.remove) {
          slot.type = 'button'; slot.classList.add('selected-figure'); slot.disabled = !!options.locked;
          slot.setAttribute('aria-label', names[colour] + ' an Stelle ' + (position + 1) + ' entfernen');
          slot.addEventListener('click', function () { options.remove(position); });
        }
        row.appendChild(slot);
      }(index));
    }
    return row;
  }
  function feedback(value) {
    var result = document.createElement('div'); result.className = 'feedback';
    result.setAttribute('aria-label', value.exact + ' richtig platziert, ' + value.colors + ' richtige Farbe am falschen Platz');
    [['exact',value.exact,'richtig platziert'],['colour',value.colors,'Farbe, falscher Platz']].forEach(function (entry) {
      var line = document.createElement('span'), peg = document.createElement('i'), count = document.createElement('b'), label = document.createElement('span');
      line.className = 'feedback-item'; peg.className = 'peg ' + entry[0]; peg.setAttribute('aria-hidden', 'true'); count.textContent = entry[1]; label.textContent = entry[2];
      line.appendChild(peg); line.appendChild(count); line.appendChild(label); result.appendChild(line);
    });
    return result;
  }
  function render(state, selection, options) {
    var root = el('guess-board'), scroll = root.scrollTop, shown = options.shown === undefined ? state.guesses.length : options.shown, setting = state.canSetSecret, count = setting ? 1 : state.maxAttempts;
    root.textContent = ''; root.classList.toggle('code-board--setup', setting);
    for (var index = 0; index < count; index += 1) {
      var row = document.createElement('article'), number = document.createElement('span'), entry = state.guesses[index], current = index === shown && (state.canSetSecret || state.canGuess);
      row.className = 'guess-row' + (current ? ' current' : index >= shown ? ' future' : ''); row.setAttribute('data-attempt', index + 1);
      number.className = 'guess-number'; number.textContent = setting ? 'Code' : index + 1 + '.'; row.appendChild(number);
      row.appendChild(slots(index < shown ? entry.code : current ? selection : [], current ? { remove:options.remove, locked:options.locked } : {}));
      if (index < shown) { row.appendChild(feedback(entry.feedback)); }
      else if (current) { var pending = document.createElement('span'); pending.className = 'unchecked'; pending.textContent = setting ? 'Geheimcode' : 'Ungeprüft'; row.appendChild(pending); }
      row.setAttribute('aria-label', setting ? 'Dein Geheimcode' : 'Versuch ' + (index + 1) + (index >= shown ? ', noch ungeprüft' : ''));
      root.appendChild(row);
    }
    root.scrollTop = scroll;
  }
  function focusRow(index) {
    var root = el('guess-board'), row = root.querySelector('[data-attempt="' + (index + 1) + '"]');
    if (!row || !root.clientHeight) { return; }
    // offsetTop kann sich auf den äußeren Brettcontainer beziehen; beide Rechtecke teilen denselben Viewport.
    var bounds = root.getBoundingClientRect(), target = row.getBoundingClientRect();
    if (target.bottom > bounds.bottom - 12) { root.scrollTop += target.bottom - bounds.bottom + 12; }
    else if (target.top < bounds.top + 12) { root.scrollTop -= bounds.top + 12 - target.top; }
  }
  function animate(index) {
    var row = el('guess-board').querySelector('[data-attempt="' + (index + 1) + '"]'), images = row.querySelectorAll('img'), result = row.querySelector('.feedback'), elapsed = 0;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    result.style.visibility = 'hidden'; result.setAttribute('aria-hidden', 'true');
    Array.prototype.forEach.call(images, function (image) { image.style.opacity = '0'; }); focusRow(index);
    return new Promise(function (resolve) {
      var motion = HogRuntimeActivity.animation(function (_, delta) {
        elapsed += delta * (reduced ? 8 : 1);
        Array.prototype.forEach.call(images, function (image, position) {
          var progress = Math.max(0, Math.min(1, (elapsed - position * 60) / 550)), eased = 1 - Math.pow(1 - progress, 3);
          image.style.opacity = String(progress); image.style.transform = 'translateY(' + (-14 * (1 - eased)) + 'px) scale(' + (.76 + .24 * eased) + ')';
        });
        if (elapsed >= 760) { result.style.visibility = ''; result.style.opacity = String(Math.min(1, (elapsed - 760) / 200)); result.setAttribute('aria-hidden', 'false'); }
        if (elapsed < 960) { return true; }
        Array.prototype.forEach.call(images, function (image) { image.style.transform = ''; image.style.opacity = ''; }); result.style.opacity = ''; resolve(); return false;
      }); motion.start();
    });
  }
  window.HogCodeBoard = { render:render, animate:animate, focusRow:focusRow, slots:slots, figure:figure, names:names };
}());
