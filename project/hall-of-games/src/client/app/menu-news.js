// Neuigkeiten und Navigation im gemeinsamen News-Bereich.
(function () {
  function ensureStyle() {
    var link;
    if (document.getElementById('menu-news-style')) { return; }
    link = document.createElement('link'); link.id = 'menu-news-style'; link.rel = 'stylesheet'; link.href = window.HogAssetUrl ? HogAssetUrl('styles/menu-news.css') : 'styles/menu-news.css'; document.head.appendChild(link);
  }
  function renderItem(entry) {
    var row = document.createElement('div'), tag = document.createElement('span'), copy = document.createElement('p'), title = document.createElement('strong'), text = document.createElement('span');
    row.className = 'news-item'; tag.className = 'news-item-tag news-item-tag-' + entry.tone; tag.textContent = entry.tag;
    title.textContent = entry.title; text.textContent = ' ' + entry.text; copy.appendChild(title); copy.appendChild(text); row.appendChild(tag); row.appendChild(copy); return row;
  }
  function renderStory(cardData, latest) {
    var card = document.createElement('article'), header = document.createElement('header'), title = document.createElement('h3'), meta = document.createElement('div'), date = document.createElement('time'), status = document.createElement('span'), list = document.createElement('div');
    card.className = 'news-story' + (latest ? ' is-latest' : ''); title.textContent = cardData.title; date.textContent = cardData.date; date.dateTime = cardData.date.split('.').reverse().join('-'); status.className = 'news-story-status news-story-status-' + cardData.badge.toLowerCase(); status.textContent = latest ? 'Aktuell · ' + cardData.badge : cardData.badge;
    header.className = 'news-card-header'; meta.className = 'news-story-meta'; meta.appendChild(date); meta.appendChild(status); header.appendChild(title); header.appendChild(meta); card.appendChild(header); list.className = 'news-items'; cardData.items.forEach(function (entry) { list.appendChild(renderItem(entry)); }); card.appendChild(list); return card;
  }
  function stories() {
    return window.HogMenuNewsCurrent || [];
  }
  function renderArchiveHint() {
    var hint = document.createElement('aside'), copy = document.createElement('span'), command = document.createElement('code');
    hint.className = 'news-archive-hint'; copy.textContent = 'Alle Update-News privat erhalten:'; command.textContent = '/new'; hint.appendChild(copy); hint.appendChild(command); return hint;
  }
  window.HogMenuNews = {
    renderNavigation: function (root, area, navigate) {
      var navigation = document.createElement('nav');
      ensureStyle(); navigation.className = 'news-navigation'; navigation.setAttribute('aria-label', 'News-Bereiche');
      [['news', 'Neuigkeiten', 'news'], ['newsletter', 'Newsletter', 'newsletter']].forEach(function (entry) {
        var button = document.createElement('button');
        button.type = 'button'; button.dataset.newsArea = entry[0]; button.textContent = entry[1]; button.setAttribute('aria-pressed', String(area === entry[0])); button.classList.toggle('active', area === entry[0]); button.insertBefore(HogIcons.create(entry[2], 16), button.firstChild);
        button.addEventListener('click', function () { if (area !== entry[0]) { navigate(entry[0]); } }); navigation.appendChild(button);
      });
      root.appendChild(navigation);
    }
  };
  window.HogMenuAreas = window.HogMenuAreas || {};
  window.HogMenuAreas.news = function (root) {
    var feed = document.createElement('section');
    ensureStyle(); root.classList.add('menu-news'); feed.className = 'news-feed';
    stories().slice(0, 2).forEach(function (cardData, index) { feed.appendChild(renderStory(cardData, index === 0)); }); feed.appendChild(renderArchiveHint()); root.appendChild(feed);
  };
}());
