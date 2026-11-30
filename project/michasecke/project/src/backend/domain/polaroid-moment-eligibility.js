App._eligiblePolaroidMoments = function(options) {
  options = options || {};
  var state = options.state || {}, now = Number(options.now) || 0, currentNick = String(options.nick || 'Gast'), found = [];
  function recentContributors(action, windowMilliseconds) {
    var names = {}, items = state.recent || [];
    for (var i = 0; i < items.length; i++) if (items[i].action === action && now - Number(items[i].at) <= windowMilliseconds) names[items[i].userId] = items[i].nick;
    return Object.keys(names).map(function(id) { return names[id]; });
  }
  function dailyContributors(action) {
    var names = state.participants && state.participants[action] ? state.participants[action] : {};
    return Object.keys(names).map(function(id) { return names[id]; });
  }
  function add(type, names) { found.push({ type: type, nicks: (names || [currentNick]).slice(0, 7) }); }
  var sofa = recentContributors('sofa', 900000), snacks = recentContributors('snack', 600000), coffees = dailyContributors('coffee');
  if (options.actionId === 'coffee' && Number(options.hour) < 2) add('midnightCoffee');
  if (sofa.length >= 4) add('fullSofa', sofa);
  if (snacks.length >= 3) add('snackChaos', snacks);
  if (coffees.length >= 7) add('sevenCoffees', coffees);
  var allActions = ['coffee', 'chocolate', 'sofa', 'snack'], eveningNames = {}, complete = Number(options.hour) >= 18;
  allActions.forEach(function(action) {
    var contributors = dailyContributors(action); if (!contributors.length) complete = false;
    contributors.forEach(function(nick) { eveningNames[nick] = true; });
  });
  if (complete) add('perfectEvening', Object.keys(eveningNames));
  return found;
};
