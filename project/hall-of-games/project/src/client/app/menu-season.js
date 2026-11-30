// Rendert Saisonstatus und die freiwillige Unterstützung der nächsten Saison.
window.HogMenuSeason = {
  render: function (root, data) {
    var value = data.season, support = data.seasonSupport || {}, intro = document.createElement('p'), style = document.createElement('link');
    function amount(cents) { return (Number(cents || 0) / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function date(value) { return value ? new Date(value).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'offen'; }
    function openKnuddelAccess() {
      var channel = String(data.channelName || '').trim();
      if (window.Client && typeof Client.executeSlashCommand === 'function') {
        Client.executeSlashCommand('/knuddelzugriff' + (channel ? ' ' + channel : ''));
      }
    }
    function limitHelp(required) {
      var copy = document.createElement('p');
      copy.className = 'season-limit-help';
      copy.textContent = 'Dein verfügbares Tageslimit ist aktuell zu niedrig. Öffne die Knuddelzugriff-Einstellungen für diesen Channel, setze es auf mindestens ' + amount(required) + ' Knuddel und aktualisiere diese Ansicht danach.';
      return copy;
    }
    function limitActions(parent) {
      var settings = document.createElement('button'), refresh = document.createElement('button');
      settings.type = 'button'; settings.className = 'season-limit-settings'; settings.textContent = 'Knuddelzugriff öffnen';
      settings.addEventListener('click', openKnuddelAccess);
      refresh.type = 'button'; refresh.className = 'season-limit-refresh'; refresh.textContent = 'Tageslimit aktualisieren';
      refresh.addEventListener('click', function () { refresh.disabled = true; refresh.textContent = 'Tageslimit wird aktualisiert…'; HogMenuTransport.send('hog:menu:show', { area: 'season', refreshed: true }); });
      parent.appendChild(settings); parent.appendChild(refresh);
    }
    function supportCard() {
      var section = document.createElement('section'), heading = document.createElement('h3'), copy = document.createElement('p'), input = document.createElement('input'), button = document.createElement('button'), limit = document.createElement('p'), limited = support.availableCents >= 0 && support.availableCents < 100, pending = support.pending === true, target = value ? 'die folgende Saison' : 'die nächste Saison';
      section.className = 'season-support'; heading.textContent = 'Nächste Saison unterstützen';
      copy.textContent = 'Starttopf für ' + target + ': ' + amount(support.potCents) + ' Knuddel. Deine Spende ist freiwillig, meldet dich nicht zur Saison an und wird erst nach erfolgreichem Einzug öffentlich mit deinem Nick bedankt.';
      limit.className = 'season-limit' + (limited ? ' season-limit-low' : '');
      limit.textContent = 'Heute für Apps verfügbar: ' + amount(support.availableCents) + ' Knuddel';
      input.type = 'number'; input.className = 'season-support-amount'; input.min = '1'; input.step = '1'; input.value = '1'; input.disabled = limited || pending;
      button.type = 'button'; button.className = 'season-join'; button.disabled = limited || pending; button.textContent = pending ? 'Spende wird verarbeitet…' : limited ? 'Tageslimit zu niedrig' : 'Nächste Saison unterstützen';
      button.addEventListener('click', function () { HogMenuTransport.send('hog:menu:season-donate', { cents: Math.round(Number(input.value || 0) * 100) }); });
      section.appendChild(heading); section.appendChild(copy); section.appendChild(limit); section.appendChild(input); section.appendChild(button);
      if (limited) { section.appendChild(limitHelp(100)); limitActions(section); }
      return section;
    }
    if (!document.getElementById('menu-season-style')) { style.id = 'menu-season-style'; style.rel = 'stylesheet'; style.href = window.HogAssetUrl ? HogAssetUrl('styles/menu-season.css') : 'styles/menu-season.css'; document.head.appendChild(style); }
    root.classList.add('menu-season'); intro.className = 'season-intro';
    if (!value) { root.classList.add('menu-season-empty'); intro.textContent = 'Aktuell ist keine Saison zur Anmeldung geöffnet. Schau bald wieder vorbei.'; root.appendChild(intro); root.appendChild(supportCard()); return; }
    intro.textContent = value.phase === 'registration' ? 'Die Anmeldung läuft bis ' + date(value.registrationEndsAt) + '.' : 'Diese Saison ist bereits gestartet.';
    root.appendChild(intro);
    if (value.phase === 'registration' && value.entryFeeCents && !value.joined) {
      var card = document.createElement('section'), title = document.createElement('h3'), rule = document.createElement('p'), join = document.createElement('button'), low = value.availableCents >= 0 && value.availableCents < value.entryFeeCents;
      card.className = 'season-card'; title.textContent = value.name || 'Saison'; rule.className = 'season-rule'; rule.textContent = 'Teilnahmebeitrag: ' + amount(value.entryFeeCents) + ' Knuddel.';
      join.type = 'button'; join.className = 'season-join'; join.disabled = low; join.textContent = low ? 'Tageslimit zu niedrig' : 'Zur Saison anmelden';
      join.addEventListener('click', function () { HogMenuTransport.send('hog:menu:season-register'); });
      card.appendChild(title); card.appendChild(rule); card.appendChild(join);
      if (low) { card.appendChild(limitHelp(value.entryFeeCents)); limitActions(card); }
      root.appendChild(card);
    } else {
      var details = document.createElement('section'), title = document.createElement('h3'), list = document.createElement('dl');
      details.className = 'season-card'; title.textContent = value.name || 'Saison'; [['Phase', value.phase === 'registration' ? 'Anmeldung' : 'Läuft'], ['Teilnehmende', String((value.participants || []).length)], ['Start', date(value.startsAt)]].forEach(function (entry) { var term = document.createElement('dt'), definition = document.createElement('dd'); term.textContent = entry[0]; definition.textContent = entry[1]; list.appendChild(term); list.appendChild(definition); });
      details.appendChild(title); details.appendChild(list); root.appendChild(details);
    }
    root.appendChild(supportCard());
  }
};
