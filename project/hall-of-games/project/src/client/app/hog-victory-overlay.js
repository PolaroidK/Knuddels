(function () {
  // container begrenzt die Effekte auf eine eigene Ergebnisszene mit deren sichtbarem Text.
  function create(reason, options) {
    var container = options && options.container;
    var root = document.createElement('div'), confetti = document.createElement('canvas'), fireworks = document.createElement('canvas'), title = document.createElement('div'), detail = document.createElement('div'), confettiContext = confetti.getContext('2d'), fireworksContext = fireworks.getContext('2d'), width, height, scale;
    root.setAttribute('aria-hidden', 'true');
    root.style.cssText = 'position:fixed;inset:0;z-index:9999;pointer-events:none;overflow:hidden';
    if (container) { root.style.position = 'absolute'; }
    confetti.style.cssText = fireworks.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    title.style.cssText = 'position:absolute;top:36%;left:0;right:0;color:#ffd34d;font:800 clamp(44px,13vw,96px)/1 Segoe UI,sans-serif;letter-spacing:-.02em;text-align:center;text-shadow:0 4px 0 #3a1f7a,0 0 22px #ffcf4a99;opacity:0;transform:scale(.2) rotate(-6deg)';
    title.textContent = 'GEWONNEN!';
    detail.style.cssText = 'position:absolute;top:53%;left:50%;max-width:min(86vw,660px);padding:10px 18px;border:1px solid #ffe18b99;border-radius:999px;background:#0a173de8;color:#fff6d7;font:700 clamp(14px,3vw,20px)/1.25 Segoe UI,sans-serif;text-align:center;box-shadow:0 10px 30px #0008;opacity:0;transform:translateX(-50%) translateY(10px)';
    detail.textContent = String(reason || ''); detail.hidden = !detail.textContent;
    root.appendChild(confetti); root.appendChild(fireworks);
    if (!container) { root.appendChild(title); root.appendChild(detail); }
    (container || document.body).appendChild(root);
    function resize() {
      scale = Math.min(2, devicePixelRatio || 1); width = container ? container.clientWidth : innerWidth; height = container ? container.clientHeight : innerHeight;
      [confetti, fireworks].forEach(function (canvas) { canvas.width = width * scale; canvas.height = height * scale; });
      confettiContext.setTransform(scale, 0, 0, scale, 0, 0); fireworksContext.setTransform(scale, 0, 0, scale, 0, 0);
    }
    function showTitle(elapsed) {
      if (container) { return; }
      var visible = Math.min(1, elapsed / .55), fade = elapsed > 5 ? Math.max(0, 1 - (elapsed - 5) / 1.2) : 1;
      title.style.opacity = visible * fade;
      title.style.transform = 'scale(' + (.2 + Math.min(1, elapsed / .45) * .8) + ') rotate(' + (elapsed < .5 ? -6 + elapsed * 12 : 0) + 'deg)';
      if (!detail.hidden) { detail.style.opacity = Math.min(1, Math.max(0, (elapsed - .3) / .45)) * fade; detail.style.transform = 'translateX(-50%) translateY(' + Math.max(0, 10 - elapsed * 16) + 'px)'; }
    }
    function destroy() { removeEventListener('resize', resize); root.remove(); }
    resize(); addEventListener('resize', resize);
    return { confetti: confettiContext, fireworks: fireworksContext, size: function () { return { width: width, height: height }; }, showTitle: showTitle, destroy: destroy };
  }
  window.HogVictoryOverlay = { create: create };
}());
