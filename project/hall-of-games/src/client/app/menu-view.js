(function () {
  var page = window.Client && Client.pageData || {}, data = {}, content = document.getElementById('menu-content'), message = document.getElementById('menu-message'), fixedTitle = null, titles = { settings: 'Einstellungen', newsletter: 'News', leaderboard: 'Bestenliste', season: 'Saison', 'bug-report': 'Bug melden', news: 'News', 'player-help': 'Hilfe' };
  function isNewsArea(area) { return area === 'news' || area === 'newsletter'; }
  function showNewsArea(area) {
    data.area = area; data.message = ''; render(data);
    content.querySelector('[data-news-area="' + area + '"]').focus();
  }
  function playerHelp(root) {
    var intro = document.createElement('p'), guide = document.createElement('section'), steps = [['Spiele finden', 'Öffne /games oder „Alle Spiele“ und wähle deine nächste Partie.'], ['Direkt beitreten', 'Nutze einen Einladungslink im Chat oder öffne eine passende Lobby.'], ['Neuigkeiten lesen', 'Mit /new bekommst du die vollständige Update-Chronik privat vom HOG-Bot.']];
    root.classList.add('menu-player-help'); intro.className = 'player-help-intro'; intro.textContent = 'Die wichtigsten Wege auf einen Blick.'; guide.className = 'player-help-guide';
    steps.forEach(function (entry) { var card = document.createElement('article'), copy = document.createElement('div'), heading = document.createElement('strong'), text = document.createElement('small'); card.className = 'player-help-step'; heading.textContent = entry[0]; text.textContent = entry[1]; copy.appendChild(heading); copy.appendChild(text); card.appendChild(copy); guide.appendChild(card); });
    root.appendChild(intro); root.appendChild(guide);
  }
  function season(root, next) { var script; if (window.HogMenuSeason) { window.HogMenuSeason.render(root, next); return; } script = document.createElement('script'); script.src = window.HogAssetUrl ? HogAssetUrl('app/menu-season.js') : 'app/menu-season.js'; script.onload = function () { render(data); }; document.head.appendChild(script); }
  function updateFixedTitle(area) { if (!fixedTitle) { fixedTitle = document.createElement('h2'); fixedTitle.id = 'menu-area-title'; fixedTitle.className = 'menu-fixed-area-title'; document.querySelector('.hog-menu > header').insertAdjacentElement('afterend', fixedTitle); } fixedTitle.hidden = area !== 'bug-report'; fixedTitle.textContent = fixedTitle.hidden ? '' : titles[area]; }
  function render(next) {
    var area, heading;
    data = next || data; area = data.area || 'settings'; content.className = ''; content.textContent = ''; content.setAttribute('aria-busy', 'false'); message.textContent = data.message || ''; message.style.textAlign = area === 'season' ? 'center' : ''; message.hidden = (area === 'bug-report' || isNewsArea(area)) && !message.textContent; updateFixedTitle(area);
    if (area !== 'bug-report' && !isNewsArea(area)) { heading = document.createElement('h2'); heading.className = 'menu-area-title'; heading.textContent = titles[area]; content.appendChild(heading); }
    if (isNewsArea(area)) { HogMenuNews.renderNavigation(content, area, showNewsArea); }
    if (area === 'player-help') { playerHelp(content); } else if (area === 'season') { season(content, data); } else if (HogMenuAreas[area]) { HogMenuAreas[area](content, data, render); }
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-icon]'), function (node) { node.insertBefore(HogIcons.create(node.dataset.icon, 18), node.firstChild); });
  document.getElementById('menu-close').addEventListener('click', function () { HogMenuTransport.send('hog:menu:close'); });
  HogMenuTransport.on(render);
  if (window.HogClientTransport) { HogClientTransport.listen('hog:menu:view', function (event) { data.area = event && event.area || 'settings'; data.message = ''; render(data); }); }
  if (page.initialMenuState) { render(page.initialMenuState); } else { HogMenuTransport.start(page.area || 'settings'); }
}());
