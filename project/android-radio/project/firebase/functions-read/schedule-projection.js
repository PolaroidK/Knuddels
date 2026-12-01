// Gemeinsamer öffentlicher Wochenplan für Homepage und Android; keine zusätzlichen Schreibvorgänge.
function fillAutoDJ(week, entries) {
  const firstDay = Date.parse(`${week}T00:00:00.000Z`) / 60000;
  const minute = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  const clock = value => `${String(Math.floor(value / 60) % 24).padStart(2,'0')}:${String(value % 60).padStart(2,'0')}`;
  const occupied = entries.map(entry => {
    const day = Date.parse(`${entry.date}T00:00:00.000Z`) / 60000;
    const start = day + (entry.timing === 'allDay' ? 0 : minute(entry.start));
    const end = entry.timing === 'allDay' ? day + 1440 : entry.timing === 'openEnd' ? entry.until ?? day + 1440
      : day + minute(entry.end) + (minute(entry.end) < minute(entry.start) ? 1440 : 0);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start % 60 || end % 60 || end <= start) throw new Error('schedule_time_invalid');
    return { start, end };
  });
  const result = [...entries];
  for (let offset = 0; offset < 7; offset++) {
    const dayStart = firstDay + offset * 1440, dayEnd = dayStart + 1440;
    const date = new Date(dayStart * 60000).toISOString().slice(0,10);
    let cursor = dayStart;
    const gaps = [];
    for (const slot of occupied.filter(slot=>slot.end>dayStart&&slot.start<dayEnd).sort((a,b)=>a.start-b.start||a.end-b.end)) {
      const start = Math.max(dayStart,slot.start), end = Math.min(dayEnd,slot.end);
      if (start > cursor) gaps.push([cursor,start]);
      cursor = Math.max(cursor,end);
    }
    if (cursor < dayEnd) gaps.push([cursor,dayEnd]);
    for (const [start,end] of gaps) result.push({
      id:`autodj_${date.replaceAll('-','')}_${start-dayStart}_${end-dayStart}`, date, week,
      start:clock(start-dayStart),end:clock(end-dayStart),until:null,kind:'autodj',
      timing:start===dayStart&&end===dayEnd?'allDay':'fixed',moderator:'MischWerk am Pult',
      topic:'MischWerk Radio Show',generated:true,
    });
  }
  if (result.length > 240 || new Set(result.map(entry=>entry.id)).size !== result.length) throw new Error('schedule_entries_invalid');
  return result.sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start)||a.id.localeCompare(b.id));
}
module.exports={fillAutoDJ};
