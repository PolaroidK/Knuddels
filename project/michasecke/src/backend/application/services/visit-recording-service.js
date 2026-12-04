App._recordVisit = function(user) {
  var now = new Date().getTime(), day = this._dateKey(new Date(now)), profile = this._getProfile(user);
  profile.firstVisit = profile.firstVisit || now; profile.lastVisit = now;
  profile.visitCount = Math.max(0, Number(profile.visitCount) || 0) + 1;
  profile.todayVisits = profile.lastVisitDay === day ? Math.max(0, Number(profile.todayVisits) || 0) + 1 : 1;
  profile.lastVisitDay = day; profile.interactions = Math.max(0, Number(profile.interactions) || 0);
  profile.guestbookEntries = Math.max(0, Number(profile.guestbookEntries) || 0);
  profile.actions = profile.actions && typeof profile.actions === 'object' ? profile.actions : {};
  this._saveProfile(user, profile); this._updateAttendanceProfileHighlight(user, profile.visitCount); this._awardProfilePoints(user, 5);
  var daily = this._loadTodayState(day);
  if (!daily || daily.day !== day || typeof daily.visitors !== 'object') daily = { day: day, visitors: {}, moodVotes: {} };
  daily.visitors[this._userId(user)] = { nick: this._userNick(user), lastVisit: now };
  this._saveTodayState(daily); this._updateVisitorDirectory(user, profile); this._checkAchievements(user, profile);
  return profile;
};
