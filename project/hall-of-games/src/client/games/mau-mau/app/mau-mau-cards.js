// Rendert französische Knuddelkarten ohne Spiel- oder Auswahlregeln.
(function () {
  function asset(path) { return window.HogAssetUrl ? HogAssetUrl(path) : path; }
  function image(card) { var result = document.createElement('img'); result.src = HogFrenchCards.imagePath(card); result.alt = HogFrenchCards.label(card); return result; }
  function card(entry, enabled, click) { var button = document.createElement('button'); button.type = 'button'; button.className = 'mau-card'; button.disabled = !enabled; button.setAttribute('aria-label', HogFrenchCards.label(entry)); button.appendChild(image(entry)); button.addEventListener('click', click); return button; }
  function back() { var image = document.createElement('img'); image.src = HogFrenchCards.back(); image.alt = ''; return image; }
  return window.HogMauMauCards = { asset: asset, card: card, image: image, back: back };
}());
