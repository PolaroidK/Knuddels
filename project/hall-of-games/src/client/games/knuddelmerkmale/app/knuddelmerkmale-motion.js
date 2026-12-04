// Animiert jede Vorgabe und Platzierung aus dem sichtbaren Quellfeld heraus.
(function () {
  function play(before, after, done) { var piece = after.last.piece, source = document.querySelector('.piece[data-piece="' + piece + '"]'), destination = after.last.type === 'place' ? document.querySelector('.board-cell[data-field="' + after.last.field + '"]') : document.getElementById('selection-title'), sourceRect, destRect, image, finished = false, finish;
    if (!source || !destination) { done(); return; } sourceRect = source.getBoundingClientRect(); destRect = destination.getBoundingClientRect(); image = document.createElement('img'); image.className = 'move-ghost'; image.src = HogMerkmaleView.asset(piece); image.alt = ''; image.style.left = sourceRect.left + 'px'; image.style.top = sourceRect.top + 'px'; image.style.width = sourceRect.width + 'px'; image.style.height = sourceRect.height + 'px'; image.style.setProperty('--move-x', (destRect.left + destRect.width / 2 - sourceRect.left - sourceRect.width / 2) + 'px'); image.style.setProperty('--move-y', (destRect.top + destRect.height / 2 - sourceRect.top - sourceRect.height / 2) + 'px'); document.body.appendChild(image);
    finish = function () { if (finished) { return; } finished = true; if (image.parentNode) { image.parentNode.removeChild(image); } done(); }; image.addEventListener('animationend', finish, { once: true }); window.setTimeout(finish, 850);
  }
  window.HogMerkmaleMotion = { play: play };
}());
