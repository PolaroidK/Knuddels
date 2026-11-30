(function () {
  window.HogMenuAreas = window.HogMenuAreas || {};
  window.HogMenuAreas.settings = function (root, data) {
    var settings = data.settings || {}, controls = {}, select = document.createElement('select');
    root.classList.add('menu-settings');
    intro(root);
    controls.sound = toggle(root, 'sound-effects', 'Spielgeräusche', 'Alle Spieltöne ein- oder ausschalten – auch in einer geöffneten Partie.', settings.sound);
    controls.timeout = toggle(root, 'time-limit', 'Zeitlimit', 'Neue Partien starten mit einer Zugzeit.', settings.timeout);
    controls.private = toggle(root, 'private-games', 'Private Partien', 'Neue Partien sind nur für eingeladene Spieler sichtbar.', settings.private);
    difficulty(root, select);
    ['easy', 'medium', 'hard'].forEach(function (value) { var option = document.createElement('option'); option.value = value; option.textContent = { easy: 'Leicht', medium: 'Mittel', hard: 'Schwer' }[value]; select.appendChild(option); });
    select.value = settings.level || 'medium'; select.addEventListener('change', save);
    function intro(parent) {
      var copy = document.createElement('div'), kicker = document.createElement('p'), text = document.createElement('p');
      copy.className = 'settings-intro'; kicker.className = 'settings-kicker'; kicker.textContent = 'DEINE SPIELEINSTELLUNGEN'; text.textContent = 'Spielgeräusche gelten sofort. Zeitlimit, Privatmodus und Computerstärke werden für neue Partien übernommen.';
      copy.appendChild(kicker); copy.appendChild(text); parent.appendChild(copy);
    }
    function toggle(parent, id, title, detail, checked) {
      var card = document.createElement('section'), copy = document.createElement('div'), heading = document.createElement('strong'), text = document.createElement('small'), label = document.createElement('label'), input = document.createElement('input'), track = document.createElement('span');
      card.className = 'settings-card'; copy.className = 'settings-copy'; heading.textContent = title; text.textContent = detail; label.className = 'menu-switch'; label.htmlFor = id; label.setAttribute('aria-label', title); input.type = 'checkbox'; input.id = id; input.checked = !!checked; input.addEventListener('change', save); track.className = 'menu-switch-track';
      copy.appendChild(heading); copy.appendChild(text); label.appendChild(input); label.appendChild(track); card.appendChild(copy); card.appendChild(label); parent.appendChild(card);
      return input;
    }
    function difficulty(parent, input) {
      var card = document.createElement('section'), copy = document.createElement('div'), heading = document.createElement('strong'), text = document.createElement('small'), label = document.createElement('label');
      card.className = 'settings-card settings-card--select'; copy.className = 'settings-copy'; heading.textContent = 'Computer-Gegner'; text.textContent = 'Schwierigkeit für neue Partien gegen den Computer.'; label.className = 'settings-select'; label.htmlFor = 'difficulty-level'; input.id = 'difficulty-level';
      copy.appendChild(heading); copy.appendChild(text); label.appendChild(input); card.appendChild(copy); card.appendChild(label); parent.appendChild(card);
    }
    function save() { HogMenuTransport.send('hog:menu:settings', { timeout: controls.timeout.checked, private: controls.private.checked, sound: controls.sound.checked, level: select.value }); }
  };
}());
