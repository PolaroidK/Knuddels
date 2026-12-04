// Prüft drei Partnerbereiche und wählt Channel unabhängig von ihrer Textanzahl aus.
HOG.core.partnerChannelContent = (function () {
  function clean(text) { return String(text || '').replace(/\r?\n/g, ' ').replace(/^\s+|\s+$/g, ''); }
  function bind(text, name) {
    function token(label) { return clean(label).toLowerCase() === name.toLowerCase() ? '{Channel}' : '{Channel:' + label + '}'; }
    if (typeof text !== 'string' || !name) { return text; }
    return text.replace(/\{([^{}|]+)\|\/go\s+([^{}|]+)\}/gi, function (match, label, target) { return clean(target).toLowerCase() === name.toLowerCase() ? token(label) : match; }).replace(/°>([^<>|°]+)\|\/go\s+([^<>°]+)<°/gi, function (match, label, target) { return clean(target).toLowerCase() === name.toLowerCase() ? token(label) : match; }).replace(/°>\/go\s+([^<>°]+)<°/gi, function (match, target) { return clean(target).toLowerCase() === name.toLowerCase() ? '{Channel}' : match; });
  }
  function render(text, name) { return text.replace(/\{Channel(?::([^{}|]+))?\}/g, function (token, label) { return '°>' + (label || name) + '|/go ' + name + '<°'; }); }
  function migrate(templates) {
    var groups = [], fallback = false;
    templates.forEach(function (text) {
      var match = typeof text === 'string' && /(?:\|\/go\s+|°>\/go\s+)([^{}<>|]+?)(?:<°|})/i.exec(text), name = match ? clean(match[1]) : '', group = groups.filter(function (item) { return item.name.toLowerCase() === name.toLowerCase(); })[0];
      if (!name || name.length > 64 || /[°|<>{}\x00-\x1f\x7f]/.test(name)) { fallback = true; return; }
      if (!group) { group = { name: name, templates: [] }; groups.push(group); }
      group.templates.push(text); if (groups.length > 3 || group.templates.length > 4) { fallback = true; }
    });
    if (fallback) { groups = []; templates.forEach(function (text, index) { var at = Math.floor(index / 4); if (!groups[at]) { groups[at] = { name: 'Partnerchannel ' + (at + 1), templates: [] }; } groups[at].templates.push(text); }); }
    return groups;
  }
  function normalize(value) {
    var groups = value.channels, names = [], result = [], invalid = false;
    if (!Array.isArray(groups) && Array.isArray(value.templates) && value.templates.length <= 12) { groups = migrate(value.templates); }
    if (!Array.isArray(groups) || groups.length > 3) { return null; }
    groups.forEach(function (group) {
      var name, templates;
      if (!group || typeof group.name !== 'string' || !Array.isArray(group.templates) || group.templates.length > 4) { invalid = true; return; }
      name = clean(group.name); templates = group.templates;
      if (name.length > 64 || /[°|<>{}\x00-\x1f\x7f]/.test(group.name) || (!name && templates.length) || (name && names.indexOf(name.toLowerCase()) >= 0) || !templates.every(function (text) { return typeof text === 'string' && render(clean(text), name).length >= 12 && clean(text).length <= 260; })) { invalid = true; return; }
      if (name) { names.push(name.toLowerCase()); }
      result.push({ name: name, enabled: group.enabled !== false && !!name && templates.length > 0, templates: templates.map(function (text) { return bind(clean(text), name); }) });
    });
    if (invalid || (value.enabled && !result.some(function (group) { return group.enabled && group.templates.length > 0; }))) { return null; }
    return { channels: result };
  }
  function pick(value, random) { var group = random.pick(value.channels.filter(function (item) { return item.enabled && item.templates.length > 0; })); return group ? render(random.pick(group.templates), group.name) : ''; }
  return { normalize: normalize, pick: pick, bind: bind };
}());
