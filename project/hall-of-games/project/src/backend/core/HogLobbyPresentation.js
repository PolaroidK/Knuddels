// Formt die Konfiguration einer Spiellobby für deren Clientansicht.
HOG.core.lobbyHelp = function (help) {
  var source = String(help || 'Erstelle eine Partie oder tritt einem offenen Spiel bei.').replace(/\s+/g, ' ').trim(), parts = source.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [], titles = ['Start der Partie', 'So spielst du', 'Wichtige Regel', 'Gut zu wissen'], used = 0;
  if (help && typeof help === 'object' && Array.isArray(help.sections)) {
    return { intro: String(help.intro || 'So spielst du diese Partie.').slice(0, 600), sections: help.sections.slice(0, 8).map(function (section, index) { return { number: index + 1, title: String(section.title || 'Spielregel').slice(0, 80), text: String(section.text || '').slice(0, 600) }; }).filter(function (section) { return section.text; }) };
  }
  return {
    intro: 'Die Regeln für einen sicheren Start – kompakt und vollständig.',
    sections: parts.map(function (part, index) {
      var text = part.trim().slice(0, Math.max(0, 600 - used));
      used += text.length;
      return { number: index + 1, title: titles[index] || 'Weitere Regel', text: text };
    }).filter(function (section) { return section.text; })
  };
};
HOG.core.lobbyConfig = function (config, user, tools) {
  return {
    gameId: config.gameId,
    soundEffects: config.soundEffects === true,
    title: config.title,
    icon: config.icon,
    image: config.image,
    subtitle: config.subtitle,
    help: HOG.core.lobbyHelp((HOG.core.gameGuides || {})[config.gameId] || config.help),
    roles: config.roles,
    variants: config.variants || [],
    ruleVariants: config.ruleVariants,
    options: config.options || [],
    minPlayers: config.minPlayers,
    maxPlayers: config.maxPlayers,
    solo: config.solo === true,
    privateWhen: config.privateWhen || null,
    eventPrefix: 'hog:lobby:' + config.gameId + ':',
    draining: !!(tools.isDraining && tools.isDraining()),
    settings: tools.settings && user ? tools.settings.get(user) : null
  };
};
