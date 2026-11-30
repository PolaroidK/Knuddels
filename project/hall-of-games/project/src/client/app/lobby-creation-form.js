// Baut die gemeinsame Lobby-Konfiguration, ohne Eingaben bei Listenupdates neu anzulegen.
(function () {
  function playerCountLabel(config) { if (config.solo) { return 'Gegen Computer'; } return config.minPlayers === 2 && config.maxPlayers === 2 ? 'Für zwei Personen' : 'Für ' + config.minPlayers + '–' + config.maxPlayers + ' Personen'; }
  function variantLabel(config, id) { var match = (config.variants || []).filter(function (entry) { return entry.id === id; })[0]; return match ? match.label : id; }
  function applyPreferredDifficulty(byId, preference) {
    var values = { easy: ['easy', 'Leicht', 'Anfänger'], medium: ['medium', 'Mittel'], hard: ['hard', 'Schwer', 'Stark', 'Meister'] };
    ['option-level', 'option-strength'].forEach(function (id) { var input = byId(id), allowed = values[preference] || [], selected; if (!input) { return; } selected = allowed.filter(function (value) { return Array.prototype.some.call(input.options, function (option) { return option.value === value; }); })[0]; if (selected) { input.value = selected; } });
  }
  function initialize(config, helpers) {
    var byId = helpers.byId, text = helpers.text, request = helpers.request, selectedVariant = '', hasRules = false;
    function isSoloVariant() { var variant = (config.variants || []).filter(function (entry) { return entry.id === selectedVariant; })[0]; return config.solo || !!(variant && variant.solo); }
    function computer() { var input = byId('option-opponent'); return !!input && input.value === 'Computer'; }
    function canInvite() { var when=config.privateWhen,input=when && byId('option-'+when.id);return !isSoloVariant() && !computer() && (!when || !!input && input.value===when.value); }
    function showField(id, visible) { var input = byId(id), label = input && (input.closest('.lobby-option') || input.closest('label')); if (label) { label.hidden = !visible; } }
    function updateInviteVisibility() { var visible = canInvite() && byId('private-game').checked; byId('invite-field').hidden = !visible; byId('invite-nick').hidden = !visible; if (!visible) { text('invite-error', ''); byId('invite-nick').setAttribute('aria-invalid', 'false'); } }
    function updateOptionVisibility() {
      Array.prototype.forEach.call(document.querySelectorAll('[data-when]'), function (node) { var condition = node.dataset.when.split(':'), input = byId('option-' + condition[0]), show = condition[0] === 'variant' ? selectedVariant === condition[1] : !!input && input.value === condition[1]; node.hidden = !show; });
      byId('rule-options').hidden = !hasRules || !!config.ruleVariants && config.ruleVariants.indexOf(selectedVariant) < 0;
      showField('option-opponent', !isSoloVariant()); if (isSoloVariant()) { showField('option-level', false); } showField('timeout-game', !isSoloVariant()); showField('private-game', canInvite()); updateInviteVisibility();
    }
    function variantTabs() {
      var root = byId('game-variants'); selectedVariant = (config.variants || [])[0] && config.variants[0].id || '';
      (config.variants || []).forEach(function (variant) { var tab = document.createElement('button'); tab.type = 'button'; tab.className = 'ui-tab'; tab.setAttribute('role', 'tab'); tab.textContent = variant.label;
        function select(focus) { selectedVariant = variant.id; Array.prototype.forEach.call(root.querySelectorAll('button'), function (button) { button.setAttribute('aria-selected', String(button === tab)); button.tabIndex = button === tab ? 0 : -1; }); text('create-detail', variant.solo ? 'Solo gegen die Uhr' : playerCountLabel(config)); updateOptionVisibility(); if (focus) { tab.focus(); } }
        tab.setAttribute('aria-selected', String(variant.id === selectedVariant)); tab.tabIndex = variant.id === selectedVariant ? 0 : -1; tab.addEventListener('click', function () { select(false); }); tab.addEventListener('keydown', function (event) { var tabs = Array.prototype.slice.call(root.querySelectorAll('button')), index = tabs.indexOf(tab); if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(event.key) < 0) { return; } event.preventDefault(); index = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length; tabs[index].click(); tabs[index].focus(); }); root.appendChild(tab);
      });
    }
    function createGame() {
      if (byId('create-game').disabled) { return; }
      var privateGame = canInvite() && byId('private-game').checked;
      if (privateGame && !byId('invite-nick').value.trim()) { text('invite-error', 'Bitte gib den eingeladenen Nick an.'); byId('invite-nick').setAttribute('aria-invalid', 'true'); byId('invite-nick').focus(); return; }
      text('invite-error', ''); byId('invite-nick').setAttribute('aria-invalid', 'false'); request(privateGame ? 'invite' : 'create', { timeout: byId('timeout-game').checked, private: privateGame, invitedNick: byId('invite-nick').value, variant: selectedVariant, options: HogLobbyOptions.gameOptions(config, byId) });
    }
    var preferences = config.settings || {}; variantTabs(); hasRules = HogLobbyOptionFields.create(config, byId('game-options'), byId('rule-options').querySelector('span'), updateOptionVisibility); text('create-detail', isSoloVariant() && !config.solo ? 'Solo gegen die Uhr' : playerCountLabel(config)); byId('timeout-game').checked = preferences.timeout !== false; byId('private-game').checked = preferences.private === true; applyPreferredDifficulty(byId, preferences.level); updateOptionVisibility();
    byId('game-options').addEventListener('change', updateOptionVisibility); byId('private-game').addEventListener('change', updateInviteVisibility); byId('invite-nick').addEventListener('input', function () { text('invite-error', ''); byId('invite-nick').setAttribute('aria-invalid', 'false'); }); byId('create-game').addEventListener('click', createGame); byId('lobby-create-form').addEventListener('submit', function (event) { event.preventDefault(); createGame(); });
    return { variantLabel: function (id) { return variantLabel(config, id); }, setBusy: function (busy, action) { byId('create-game').disabled = busy; byId('create-game').textContent = busy && (action === 'create' || action === 'invite') ? 'Wird eröffnet …' : 'Partie eröffnen'; }, focus: function () { var input = Array.prototype.filter.call(byId('lobby-create-form').querySelectorAll('input,select'), function (field) { return field.type !== 'hidden' && !field.disabled && !field.closest('[hidden]'); })[0]; if (input) { input.focus(); } } };
  }
  window.HogLobbyCreationForm = { initialize: initialize };
}());
