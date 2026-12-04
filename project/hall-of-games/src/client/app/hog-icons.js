(function () {
  var names = ['settings', 'newsletter', 'leaderboard', 'bug-report', 'news', 'info', 'menu', 'favourite', 'favourite-filled', 'close', 'back', 'open-lobbies', 'game-fallback', 'billiard', 'four-knuddel', 'knuddelmory', 'game-knuno'];
  window.HogIcons = {
    create: function (name, size) {
      var icon;
      if (names.indexOf(name) === -1) { console.warn('Unbekanntes HOG-Icon: ' + name); name = 'game-fallback'; }
      icon = document.createElement('span');
      icon.className = 'hog-icon hog-icon--' + name; icon.style.width = (size || 24) + 'px'; icon.style.height = (size || 24) + 'px'; icon.setAttribute('aria-hidden', 'true');
      return icon;
    }
  };
}());
