// Erstellt die konfigurierten Auswahlfelder; Werte und Bedingungen stammen vom Spielvertrag.
window.HogLobbyOptionFields = {
  create: function (config, root, ruleRoot, updateVisibility) {
    var hasRules = false;
    function opponentField(option) {
      var group = document.createElement('fieldset');
      var legend = document.createElement('legend');
      var controls = document.createElement('div');
      var value = document.createElement('input');
      group.className = 'lobby-option opponent-choice';
      legend.textContent = option.label;
      controls.className = 'opponent-options';
      value.type = 'hidden'; value.id = 'option-' + option.id; value.value = option.default;
      group.appendChild(legend); group.appendChild(value);
      (option.values || []).forEach(function (choice) {
        var label = document.createElement('label');
        var radio = document.createElement('input');
        var title = document.createElement('span');
        radio.type = 'radio'; radio.name = 'lobby-opponent'; radio.value = choice;
        radio.checked = choice === value.value;
        label.className = radio.checked ? 'selected' : '';
        title.textContent = HogLobbyOptions.optionLabel(option, choice);
        label.appendChild(radio); label.appendChild(title); controls.appendChild(label);
        radio.addEventListener('change', function () {
          if (!radio.checked) { return; }
          value.value = choice;
          Array.prototype.forEach.call(controls.children, function (item) {
            item.classList.toggle('selected', item === label);
          });
          updateVisibility();
        });
      });
      group.appendChild(controls);
      return group;
    }
    (config.options || []).forEach(function (option) {
      var direct = option.id === 'opponent' && (option.values || []).length === 2 &&
        option.values.indexOf('Spieler') >= 0 && option.values.indexOf('Computer') >= 0;
      var label = direct ? opponentField(option) : document.createElement('label'), input;
      if (!direct) {
        label.className = option.type === 'toggle' ? 'lobby-option lobby-toggle-option' : 'lobby-option lobby-choice';
        label.textContent = option.label;
        input = document.createElement(option.type === 'toggle' ? 'input' : 'select');
        input.id = 'option-' + option.id;
        if (option.type === 'toggle') { input.type = 'checkbox'; input.checked = !!option.default; }
        else {
          (option.values || []).forEach(function (value) {
            var choice = document.createElement('option');
            choice.value = value; choice.textContent = HogLobbyOptions.optionLabel(option, value);
            input.appendChild(choice);
          });
          input.value = option.default;
        }
        label.appendChild(input);
      }
      if (option.when) { label.dataset.when = option.when.id + ':' + option.when.value; }
      if (option.type === 'toggle' || option.rule) { ruleRoot.appendChild(label); hasRules = true; }
      else { root.appendChild(label); }
    });
    return hasRules;
  }
};
