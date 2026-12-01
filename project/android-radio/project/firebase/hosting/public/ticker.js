export function initTicker() {
  var ticker = document.querySelector(".ticker");
  var pause = document.querySelector(".ticker-pause");
  var track = document.querySelector(".ticker-track");
  var tickerWindow = document.querySelector(".ticker-window");
  var tickerCopies = Array.prototype.slice.call(track.children);
  var tickerSignature = "__initial__";
  var tickerPaused = false;
  var radioShell = document.querySelector(".radio-shell");

  function updateTickerMotion(speed, direction) {
    ticker.dataset.direction = direction;
    if (ticker.dataset.tickerEnabled !== "true") return;
    track.dataset.speed = String(speed);
    track.style.animationDirection = direction === "right" ? "reverse" : "normal";
    tickerCopies.forEach(function (copy) { copy.style.minWidth = tickerWindow.clientWidth + "px"; });
    var distance = tickerCopies[0].getBoundingClientRect().width;
    track.style.setProperty("--ticker-duration", Math.max(1, distance / speed) + "s");
  }

  function updateTickerMovement() {
    var paused = tickerPaused || document.hidden;
    ticker.classList.toggle("ticker-paused", paused);
    track.style.animationPlayState = paused ? "paused" : "running";
    pause.setAttribute("aria-pressed", String(tickerPaused));
    pause.setAttribute("aria-label", tickerPaused ? "Lauftext fortsetzen" : "Lauftext anhalten");
  }

  function updateTicker(value) {
    var text = value && typeof value.text === "string" ? value.text.trim().replace(/\s+/g, " ")
      .replace(/^(?:[+]{3,}\s*)+/, "").replace(/(?:\s*[+]{3,})+$/, "").trim() : "";
    var show = Boolean(value && value.enabled === true && text);
    var signature = JSON.stringify(show ? [text, value.speed, value.direction] : null);
    if (signature === tickerSignature) return;
    tickerSignature = signature;
    ticker.hidden = !show;
    radioShell.classList.toggle("has-ticker", show);
    ticker.dataset.tickerEnabled = String(show);
    tickerCopies.forEach(function (copy, index) {
      copy.textContent = show ? "+++ " + text + " +++" : "";
    });
    ticker.setAttribute("aria-label", show ? "Information: " + text : "Information: kein aktueller Lauftext");
    if (show) {
      ticker.title = text;
      var speed = [32, 48, 72].indexOf(value.speed) !== -1 ? value.speed : 48;
      var direction = value.direction === "right" ? "right" : "left";
      updateTickerMotion(speed, direction);
    }
    updateTickerMovement();
  }

  pause.addEventListener("click", function () {
    tickerPaused = !tickerPaused;
    updateTickerMovement();
    track.style.animationPlayState = ticker.classList.contains("ticker-paused") ? "paused" : "running";
  });
  document.addEventListener("visibilitychange", updateTickerMovement);

  if ("ResizeObserver" in window) {
    var tickerObserver = new ResizeObserver(function () {
      var height = (ticker.hidden ? 0 : ticker.getBoundingClientRect().height) + "px";
      if (document.documentElement.style.getPropertyValue("--ticker-height") !== height) document.documentElement.style.setProperty("--ticker-height", height);
      var speed = Number(track.dataset.speed) || 48;
      updateTickerMotion(speed, ticker.dataset.direction || "left");
    });
    tickerObserver.observe(tickerWindow);
    tickerObserver.observe(ticker);
    tickerObserver.observe(tickerCopies[0]);
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { updateTickerMotion(Number(track.dataset.speed) || 48, ticker.dataset.direction || "left"); });
  }


  return { update: updateTicker };
}
