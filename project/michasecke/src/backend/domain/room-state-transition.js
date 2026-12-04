App._transitionRoomState = function(options) {
  options = options || {};
  var source = options.state && typeof options.state === 'object' ? options.state : {};
  var sameDay = source.day === options.day, now = Number(options.now) || 0;
  var state = {
    day: options.day || '', catMood: source.catMood || 'sleepy', catLocation: source.catLocation || 'sofa',
    eventId: Number(source.eventUntil) > now ? source.eventId || '' : '', eventUntil: Number(source.eventUntil) > now ? Number(source.eventUntil) : 0,
    recent: sameDay && Object.prototype.toString.call(source.recent) === '[object Array]' ? source.recent.slice(0) : [],
    totals: sameDay && source.totals ? source.totals : {}, participants: sameDay && source.participants ? source.participants : {}, updatedAt: now
  };
  var actionId = options.actionId, mood = { coffee: 'curious', chocolate: 'delighted', sofa: 'sleepy', snack: 'mischievous' };
  var location = { coffee: 'sofa', chocolate: 'window', sofa: 'sofa', snack: 'sofa' };
  state.catMood = mood[actionId] || state.catMood; state.catLocation = location[actionId] || state.catLocation;
  state.totals[actionId] = Math.max(0, Number(state.totals[actionId]) || 0) + 1;
  state.participants[actionId] = state.participants[actionId] && typeof state.participants[actionId] === 'object' ? state.participants[actionId] : {};
  if (Object.keys(state.participants[actionId]).length < 80) state.participants[actionId][String(options.userId || '')] = String(options.nick || 'Gast');
  state.recent.unshift({ action: actionId, userId: String(options.userId || ''), nick: String(options.nick || 'Gast'), at: now });
  state.recent = state.recent.filter(function(item) { return item && now - Number(item.at) <= 1800000; }).slice(0, 30);
  var recentSnackUsers = {}, recentSofaUsers = {};
  state.recent.forEach(function(item) {
    if (now - item.at <= 600000 && item.action === 'snack') recentSnackUsers[item.userId] = true;
    if (now - item.at <= 900000 && item.action === 'sofa') recentSofaUsers[item.userId] = true;
  });
  if (Object.keys(recentSnackUsers).length >= 3) { state.eventId = 'snackChaos'; state.eventUntil = now + 600000; }
  else if (Object.keys(recentSofaUsers).length >= 4) { state.eventId = 'fullSofa'; state.eventUntil = now + 600000; }
  else if (actionId === 'coffee' && state.totals.coffee % 5 === 0) { state.eventId = 'coffeeGlow'; state.eventUntil = now + 600000; }
  return state;
};
