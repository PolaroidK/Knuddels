// Rendert einzelne französische Knuddelkarten ohne Spiel- oder Auswahlregeln.
(function () {
  function asset(path) { return window.HogAssetUrl ? HogAssetUrl(path) : path; }
  function card(entry, selected, enabled, click) {
    var button = document.createElement('button'), image = document.createElement('img');
    button.type = 'button'; button.className = 'knack-card' + (selected ? ' selected' : ''); button.disabled = !enabled; button.setAttribute('data-card-id', entry.id); button.setAttribute('aria-label', HogFrenchCards.label(entry)); button.setAttribute('aria-pressed', String(!!selected)); image.src = HogFrenchCards.imagePath(entry); image.alt = ''; button.appendChild(image); button.addEventListener('click', click); return button;
  }
  window.HogKnackCards = { card: card, asset: asset };
}());
