const { createHash } = require('node:crypto');
const monthFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit' });
const validMonth = value => typeof value === 'string' && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(value);
function monthKey(now = Date.now()) {
  const parts = Object.fromEntries(monthFormat.formatToParts(new Date(now)).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}`;
}
function songKey(song) {
  const clean = value => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de');
  return createHash('sha256').update(JSON.stringify([clean(song.artist), clean(song.title)])).digest('hex');
}
function initialState() { return { version: 1, months: {} }; }
function rankRows(rows) {
  return rows.map(row => ({ ...row, average: row.total / row.votes }))
    .sort((a, b) => b.average - a.average || b.votes - a.votes || a.artist.localeCompare(b.artist, 'de') || a.title.localeCompare(b.title, 'de'))
    .map((row, index) => ({ ...row, rank: index + 1 }));
}
function rank(month) {
  const scores = new Map();
  for (const vote of Object.values(month.votes)) {
    const row = scores.get(vote.songId) || { ...month.songs[vote.songId], votes: 0, total: 0, counts: [0, 0, 0, 0, 0] };
    row.votes++;
    row.total += vote.stars;
    row.counts[vote.stars - 1]++;
    scores.set(vote.songId, row);
  }
  return rankRows([...scores.values()]);
}
function validateState(state) {
  if (state?.homepageVisible !== undefined && typeof state.homepageVisible !== 'boolean') throw new Error('Ungültige Sichtbarkeit der Hörercharts.');
  if (!state || state.version !== 1 || !state.months || Array.isArray(state.months)) throw new Error('Ungültiger Hörercharts-Datenstand.');
  for (const [key, month] of Object.entries(state.months)) {
    if (!validMonth(key) || !['open', 'closed'].includes(month.status) || !month.songs || !month.votes || !month.commands) throw new Error('Ungültiger Bewertungsmonat.');
    for (const [id, song] of Object.entries(month.songs)) {
      if (!song || typeof song.title !== 'string' || !song.title || typeof song.artist !== 'string' || songKey(song) !== id || song.id !== id) throw new Error('Ungültiger Song im Bewertungsarchiv.');
    }
    for (const vote of Object.values(month.votes)) {
      if (!month.songs[vote.songId] || !Number.isInteger(vote.stars) || vote.stars < 1 || vote.stars > 5) throw new Error('Ungültige gespeicherte Bewertung.');
    }
    if (month.status === 'closed' && (!Array.isArray(month.results) || JSON.stringify(month.results) !== JSON.stringify(rank(month)))) throw new Error('Beschädigte Monatsauswertung.');
  }
  return state;
}
function closeMonths(state, now = Date.now()) {
  const current = monthKey(now);
  let changed = false;
  for (const [key, month] of Object.entries(state.months)) {
    if (key < current && month.status === 'open') {
      month.status = 'closed';
      month.closedAt = new Date(now).toISOString();
      month.results = rank(month);
      changed = true;
    }
  }
  return changed;
}
function castVote(state, { voter, commandId, month, songId, stars }, recent, now = Date.now()) {
  if (!/^[a-f0-9]{64}$/.test(voter) || !/^[a-f0-9-]{36}$/i.test(commandId || '') ||
      !/^[a-f0-9]{64}$/.test(songId || '') || !Number.isInteger(stars) || stars < 0 || stars > 5) {
    throw Object.assign(new Error('Bitte wähle einen bis fünf Sterne oder entferne die Bewertung.'), { status: 400 });
  }
  if (month !== monthKey(now)) throw Object.assign(new Error('Ein neuer Bewertungsmonat hat begonnen. Bitte lade die Songs erneut.'), { status: 409 });
  const existing = state.months[month];
  const prior = existing?.commands[commandId];
  if (prior) {
    if (prior.voter !== voter || prior.songId !== songId || prior.stars !== stars) throw Object.assign(new Error('Diese Bewertung wurde bereits anders übermittelt.'), { status: 409 });
    return { saved: true, month, songId, stars, replayed: true };
  }
  const song = recent.find(item => item.id === songId);
  if (!song) throw Object.assign(new Error('Dieser Song gehört nicht mehr zu den letzten zehn Titeln. Bitte aktualisiere die Auswahl.'), { status: 409 });
  if (!existing) state.months[month] = { status: 'open', songs: {}, votes: {}, commands: {} };
  const target = state.months[month];
  if (target.status !== 'open') throw Object.assign(new Error('Dieser Bewertungsmonat ist abgeschlossen.'), { status: 409 });
  target.songs[songId] = { id: songId, artist: song.artist, title: song.title };
  if (stars) target.votes[`${voter}:${songId}`] = { songId, stars };
  else delete target.votes[`${voter}:${songId}`];
  target.commands[commandId] = { voter, songId, stars };
  return { saved: true, month, songId, stars, replayed: false };
}
function report(state, month, now = Date.now()) {
  if (!validMonth(month) || month > monthKey(now)) throw Object.assign(new Error('Bitte wähle einen aktuellen oder vergangenen Monat.'), { status: 400 });
  const value = state.months[month];
  const rows = value ? value.status === 'closed' ? value.results : rank(value) : [];
  return { month, closed: month < monthKey(now) || value?.status === 'closed', closedAt: value?.closedAt || null,
    rows, totalVotes: rows.reduce((sum, row) => sum + row.votes, 0) };
}
module.exports = { monthKey, songKey, validMonth, initialState, validateState, closeMonths, castVote, report, rankRows };
