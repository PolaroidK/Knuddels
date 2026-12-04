App._getDailyMoodState = function(userId, daily) {
  var votes = daily && daily.moodVotes && typeof daily.moodVotes === 'object' ? daily.moodVotes : {};
  var selected = userId && votes[String(userId)] ? String(votes[String(userId)]).substring(0, 20) : '';
  var result = [], total = 0, leading = null;
  for (var i = 0; i < this.dailyMoodChoices.length; i++) {
    var choice = this.dailyMoodChoices[i], count = 0;
    for (var userId in votes) if (Object.prototype.hasOwnProperty.call(votes, userId) && votes[userId] === choice.id) count++;
    total += count;
    var item = { id: choice.id, icon: choice.icon, label: choice.label, count: count };
    result.push(item);
    if (!leading || count > leading.count) leading = item;
  }
  return { choices: result, selected: selected, total: total, leadingLabel: total && leading ? leading.label : '' };
};
