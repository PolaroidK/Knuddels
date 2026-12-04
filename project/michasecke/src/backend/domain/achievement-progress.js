App._achievementProgress = function(profile, id) {
  profile = profile || {};
  var actions = profile.actions && typeof profile.actions === 'object' ? profile.actions : {}, current = 0, target = 1;
  var visits = { first_visit: 1, five_visits: 5, regular: 10, twentyfive_visits: 25, fifty_visits: 50, hundred_visits: 100 };
  var interactions = { first_interaction: 1, ten_interactions: 10, twentyfive_interactions: 25, fifty_interactions: 50, hundred_interactions: 100 };
  var guestbook = { first_guestbook: 1, five_guestbook_entries: 5, ten_guestbook_entries: 10 }, legacy = { first_track: 1, five_tracks: 5 };
  if (visits[id]) { current = Math.max(0, Number(profile.visitCount) || 0); target = visits[id]; }
  else if (interactions[id]) { current = Math.max(0, Number(profile.interactions) || 0); target = interactions[id]; }
  else if (guestbook[id]) { current = Math.max(0, Number(profile.guestbookEntries) || 0); target = guestbook[id]; }
  else if (legacy[id]) { current = legacy[id]; target = legacy[id]; }
  else if (id === 'first_coffee' || id === 'coffee_regular') { current = Math.max(0, Number(actions.coffee) || 0); target = id === 'coffee_regular' ? 5 : 1; }
  else if (id === 'first_chocolate') current = Math.max(0, Number(actions.chocolate) || 0);
  else if (id === 'first_sofa') current = Math.max(0, Number(actions.sofa) || 0);
  else if (id === 'first_snack') current = Math.max(0, Number(actions.snack) || 0);
  else if (id === 'all_living_actions') { current = (actions.coffee >= 1 ? 1 : 0) + (actions.chocolate >= 1 ? 1 : 0) + (actions.sofa >= 1 ? 1 : 0) + (actions.snack >= 1 ? 1 : 0); target = 4; }
  current = Math.min(current, target);
  return { current: current, target: target, percent: Math.min(100, Math.round((current / target) * 100)), label: current + ' / ' + target };
};
