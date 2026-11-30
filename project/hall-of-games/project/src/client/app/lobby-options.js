(function () {
  function optionLabel(option, value) {
    return option.labels && option.labels[value] || value;
  }

  function isVisible(option, values, variant) {
    var condition = option.when, actual;
    if (!condition) { return true; }
    actual = condition.id === 'variant' ? variant : values && values[condition.id];
    return actual === condition.value;
  }

  function gameOptions(config, byId) {
    var values = {}, index, option, node;
    for (index = 0; index < (config.options || []).length; index += 1) {
      option = config.options[index];
      node = byId('option-' + option.id);
      values[option.id] = node && node.type === 'checkbox' ? node.checked : node && node.value;
    }
    return values;
  }

  function describeOptions(config, values, variant) {
    return (config.options || []).filter(function (option) {
      return isVisible(option, values, variant) && values && values[option.id] !== undefined && values[option.id] !== false;
    }).map(function (option) {
      return option.label + (option.type === 'toggle' ? '' : ': ' + optionLabel(option, values[option.id]));
    });
  }

  function playerOptions(config) {
    return (config.options || []).filter(function (option) { return option.perPlayer; });
  }

  function reserved(entry, option, value) {
    return (entry.playerOptions || []).some(function (selection) {
      return selection && selection[option.id] === value;
    });
  }

  function joinOptions(config, entry, root) {
    var result = {};
    playerOptions(config).forEach(function (option) {
      var label = document.createElement('label');
      var select = document.createElement('select');
      var choices = (option.values || []).filter(function (value) { return !reserved(entry, option, value); });
      label.className = 'lobby-join-choice';
      label.textContent = option.label;
      choices.forEach(function (value) {
        var item = document.createElement('option');
        item.value = value;
        item.textContent = optionLabel(option, value);
        select.appendChild(item);
      });
      select.disabled = !choices.length;
      result[option.id] = select;
      label.appendChild(select);
      root.appendChild(label);
    });
    return result;
  }

  window.HogLobbyOptions = {
    optionLabel: optionLabel,
    gameOptions: gameOptions,
    describeOptions: describeOptions,
    joinOptions: joinOptions
  };
}());
