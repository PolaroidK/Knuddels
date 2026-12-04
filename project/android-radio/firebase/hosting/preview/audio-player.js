export function initAudioPlayer() {
  var playButton = document.querySelector(".play-button");
  var radioShell = document.querySelector(".radio-shell");
  var playerStatus = document.getElementById("player-status");
  var streamUrl = "https://mischwerk.sp.radio.fm/stream";
  var stream = new Audio();
  var volumeRange = document.getElementById("volume-range");
  var volumeValue = document.getElementById("volume-value");
  var volumeMute = document.getElementById("volume-mute");
  var volumeControl = document.querySelector(".volume-control");
  var startVolume = 10;
  var highVolumeThreshold = 60;
  var lastAudibleVolume = startVolume;
  var stoppedByUser = false;
  var playRequested = false;
  var playbackRequest = 0;

  stream.preload = "none";
  function setPlayerVolume(percent, savePreference) {
    var level = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
    var warningStart = Math.min(highVolumeThreshold, level);
    stream.volume = level / 100;
    volumeRange.value = String(level);
    volumeRange.style.setProperty("--volume-low", warningStart + "%");
    volumeRange.style.setProperty("--volume-warning-start", warningStart + "%");
    volumeRange.style.setProperty("--volume-high", level + "%");
    volumeValue.value = level + " %";
    volumeValue.textContent = level + " %";
    volumeControl.classList.toggle("is-high", level > highVolumeThreshold);
    var warning = level > highVolumeThreshold
      ? " Hohe Lautstärke – prüfe die Lautstärke deines Geräts und deiner Kopfhörer."
      : "";
    volumeRange.setAttribute("aria-valuetext", level + " Prozent." + warning);
    volumeRange.title = "Lautstärke: " + level + " %" + warning;
    volumeValue.title = volumeRange.title;
    volumeMute.setAttribute("aria-pressed", String(level === 0));
    volumeMute.setAttribute("aria-label", level === 0 ? "Ton einschalten" : "Ton ausschalten");
    volumeMute.title = level === 0 ? "Ton einschalten" : "Ton ausschalten";
    if (level > 0) lastAudibleVolume = level;
    if (savePreference) {
      try {
        localStorage.setItem("radioMischWerkVolume", String(Math.min(level, startVolume)));
      } catch (_) {}
    }
  }

  var initialVolume = startVolume;
  try {
    var storedVolume = localStorage.getItem("radioMischWerkVolume");
    if (storedVolume !== null && storedVolume !== "" && Number.isFinite(Number(storedVolume))) {
      initialVolume = Math.max(0, Math.min(startVolume, Math.round(Number(storedVolume))));
    }
  } catch (_) {}
  setPlayerVolume(initialVolume, false);
  volumeRange.addEventListener("input", function () {
    setPlayerVolume(volumeRange.value, true);
  });
  volumeMute.addEventListener("click", function () {
    if (stream.volume === 0) setPlayerVolume(lastAudibleVolume || startVolume, true);
    else setPlayerVolume(0, true);
  });

  function preparePlaybackVolume() {
    lastAudibleVolume = Math.min(lastAudibleVolume, startVolume);
    setPlayerVolume(Math.min(Math.round(stream.volume * 100), startVolume), true);
  }

  function setPlayButton(showStop) {
    playButton.innerHTML = showStop
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="5" height="18" rx="1"/><rect x="14" y="3" width="5" height="18" rx="1"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/></svg>';
    playButton.setAttribute("aria-label", showStop ? "Radio stoppen" : "Radio abspielen");
    playButton.title = showStop ? "Radio stoppen" : "Radio abspielen";
    playButton.setAttribute("aria-pressed", String(showStop));
    playButton.classList.toggle("is-playing", showStop);
  }

  function setActualPlayback(playing) {
    radioShell.dataset.playing = String(playing);
  }

  playButton.addEventListener("click", function () {
    if (!playRequested) {
      var attempt = ++playbackRequest;
      preparePlaybackVolume();
      stoppedByUser = false;
      playRequested = true;
      setPlayButton(true);
      setActualPlayback(false);
      playerStatus.textContent = "";
      if (!stream.getAttribute("src")) stream.setAttribute("src", streamUrl);
      stream.load();
      stream.play().catch(function () {
        if (attempt !== playbackRequest) return;
        playRequested = false;
        playerStatus.textContent = "Der Stream konnte nicht gestartet werden. Bitte prüfe deine Verbindung und versuche es erneut.";
        setPlayButton(false);
        setActualPlayback(false);
      });
    } else {
      playbackRequest++;
      stoppedByUser = true;
      playRequested = false;
      setPlayButton(false);
      setActualPlayback(false);
      stream.pause();
      stream.removeAttribute("src");
      stream.load();
    }
  });

  stream.addEventListener("playing", function () {
    if (stoppedByUser || stream.paused) {
      setPlayButton(false);
      setActualPlayback(false);
      return;
    }
    playRequested = true;
    setPlayButton(true);
    setActualPlayback(true);
    playerStatus.textContent = "";
  });
  stream.addEventListener("pause", function () {
    playRequested = false;
    setPlayButton(false);
    setActualPlayback(false);
    if (stoppedByUser) playerStatus.textContent = "";
  });
  stream.addEventListener("waiting", function () {
    setActualPlayback(false);
    playerStatus.textContent = "";
  });
  stream.addEventListener("error", function () {
    if (stoppedByUser) return;
    playbackRequest++;
    playRequested = false;
    setPlayButton(false);
    setActualPlayback(false);
    playerStatus.textContent = "Der Stream ist gerade nicht erreichbar.";
  });
  var trackTitle = document.getElementById("track-title");
  var trackArtist = document.getElementById("track-artist");
  window.addEventListener("radio:current-track", function (event) {
    var value = event.detail || {};
    if (value.source !== "statistics") return;
    trackTitle.toggleAttribute("data-placeholder", !value.available);
    trackTitle.textContent = value.available ? value.title : "Titel derzeit nicht verfügbar";
    trackArtist.textContent = value.available ? value.artist : "";
  });
}
