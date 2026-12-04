(function(document, window) {
  var form = document.getElementById('newsletterPreferencesForm'), choices = document.getElementById('newsletterChoices'), notice = document.getElementById('newsletterNotice'), button = document.getElementById('saveNewsletterPreferences'), toggle = document.getElementById('newsletterEnabled'), unsubscribe = document.getElementById('newsletterUnsubscribe'), content = document.querySelector('.newsletter-content'), ready = false, dirty = false, busy = false, timer;
  function overflow() { document.getElementById('newsletterOverflowHint').hidden = content.scrollHeight <= content.clientHeight + content.scrollTop + 8; }
  function update() {
    toggle.disabled = busy || !ready; button.disabled = busy || !ready; unsubscribe.disabled = busy || !ready;
    document.getElementById('newsletterEnabledText').textContent = toggle.checked ? 'Ja, ich möchte Neuigkeiten zu meinen gewählten Themen.' : 'Nein, ich möchte keine Newsletter erhalten.';
    toggle.parentNode.classList.toggle('is-on', toggle.checked); choices.classList.toggle('is-disabled', !toggle.checked);
    Array.prototype.forEach.call(choices.querySelectorAll('input'), function(input) { input.disabled = busy || !toggle.checked; input.parentNode.classList.toggle('is-selected', input.checked); }); overflow();
  }
  function request(topics) {
    busy = true; update(); notice.textContent = 'Deine Auswahl wird gespeichert …';
    timer = window.setTimeout(function() { busy = false; notice.textContent = 'Noch keine Serverbestätigung. Deine Auswahl bleibt sichtbar; bitte prüfe die Verbindung.'; update(); }, 20000);
    try { Client.sendEvent('saveNewsletterPreferences', { enabled: toggle.checked, topics: topics }); }
    catch (error) { window.clearTimeout(timer); busy = false; notice.textContent = 'Die Auswahl konnte nicht gesendet werden. Bitte versuche es erneut.'; update(); }
  }
  Client.addEventListener('newsletterPreferences', function(event) {
    var data = event.data; window.clearTimeout(timer); busy = false;
    if (!ready || data.success === true || !dirty && data.success !== false) {
      choices.textContent = ''; toggle.checked = data.selected.length > 0;
      data.topics.forEach(function(topic) {
        var label = document.createElement('label'), input = document.createElement('input'), copy = document.createElement('span'), title = document.createElement('strong'), description = document.createElement('small');
        label.className = 'newsletter-topic'; input.type = 'checkbox'; input.value = topic.id; input.checked = data.selected.indexOf(topic.id) >= 0; title.textContent = topic.label; description.textContent = topic.description;
        copy.appendChild(title); copy.appendChild(description); label.appendChild(input); label.appendChild(copy); choices.appendChild(label);
      }); dirty = false;
    }
    ready = true; notice.textContent = data.message || 'Deine Auswahl ist freiwillig und jederzeit änderbar.'; update();
  });
  form.oninput = function() { dirty = true; notice.textContent = 'Ungespeicherte Auswahl'; update(); };
  form.onsubmit = function(event) { event.preventDefault(); if (!ready || busy) { return; } var selected = toggle.checked ? Array.prototype.filter.call(choices.querySelectorAll('input'), function(input) { return input.checked; }).map(function(input) { return input.value; }) : []; request(selected); };
  unsubscribe.onclick = function() { toggle.checked = false; dirty = true; request([]); };
  content.addEventListener('scroll', overflow); window.addEventListener('resize', overflow); Client.sendEvent('refreshNewsletterPreferences', {});
})(document, window);
