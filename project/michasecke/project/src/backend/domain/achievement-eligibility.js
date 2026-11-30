App._eligibleAchievements = function(profile) {
  var actions = profile.actions && typeof profile.actions === 'object' ? profile.actions : {};
  var checks = [
    ['first_visit', profile.visitCount >= 1], ['five_visits', profile.visitCount >= 5], ['regular', profile.visitCount >= 10],
    ['twentyfive_visits', profile.visitCount >= 25], ['fifty_visits', profile.visitCount >= 50], ['hundred_visits', profile.visitCount >= 100],
    ['first_interaction', profile.interactions >= 1], ['first_coffee', actions.coffee >= 1], ['coffee_regular', actions.coffee >= 5],
    ['first_chocolate', actions.chocolate >= 1], ['first_sofa', actions.sofa >= 1], ['first_snack', actions.snack >= 1],
    ['ten_interactions', profile.interactions >= 10], ['twentyfive_interactions', profile.interactions >= 25],
    ['fifty_interactions', profile.interactions >= 50], ['hundred_interactions', profile.interactions >= 100],
    ['all_living_actions', actions.coffee >= 1 && actions.chocolate >= 1 && actions.sofa >= 1 && actions.snack >= 1],
    ['first_guestbook', profile.guestbookEntries >= 1], ['five_guestbook_entries', profile.guestbookEntries >= 5],
    ['ten_guestbook_entries', profile.guestbookEntries >= 10]
  ], result = [];
  for (var i = 0; i < checks.length; i++) if (checks[i][1]) result.push(checks[i][0]);
  return result;
};
