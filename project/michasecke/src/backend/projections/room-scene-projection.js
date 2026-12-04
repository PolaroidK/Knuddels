App._projectRoomScene = function(options) {
  options = options || {};
  var room = options.room || {}, phase = this._roomTimePhase(options.hour);
  var moods = { sleepy: 'MichasCat döst auf dem Sofa.', curious: 'MichasCat schaut neugierig in die Sofaecke.', delighted: 'MichasCat schnurrt zufrieden am Fenster.', mischievous: 'MichasCat ist plötzlich hellwach.' };
  var events = { snackChaos: 'In der Sofaecke wird es lebhaft – MichasCat ist hellwach.', fullSofa: 'Das Sofa ist voll – MichasCat muss zusammenrücken.', coffeeGlow: 'Der Duft der Kaffeetasse erfüllt das Wohnzimmer.' };
  var total = 0, totals = room.totals || {};
  Object.keys(totals).forEach(function(key) { total += Math.max(0, Number(totals[key]) || 0); });
  return {
    phase: phase, catMood: room.catMood || 'sleepy', catLocation: room.catLocation || 'sofa',
    eventId: Number(room.eventUntil) > Number(options.now) ? room.eventId || '' : '',
    status: events[room.eventId] && Number(room.eventUntil) > Number(options.now) ? events[room.eventId] : moods[room.catMood] || moods.sleepy,
    actionCount: total
  };
};
