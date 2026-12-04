const { createHash } = require('node:crypto');
const { monthKey, songKey, validMonth, rankRows } = require('./song-rating-contract');
const { parseHistoryTracks } = require('./song-rating-history.generated');
const hash = value => createHash('sha256').update(value).digest('hex');
const historyURL = 'https://mischwerk.spcast.eu:9000/sp/cache/history/history.json';

function createSongRatings({ db, Timestamp, HttpsError, canViewCharts, canManageCharts, now = Date.now, loadHistory } ) {
  let cached, loading;
  async function auth(request, capability = null) {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Bitte melde dich erneut an.');
    if (capability && (request.auth.token?.email_verified !== true || !await (capability === 'view' ? canViewCharts(uid) : canManageCharts(uid)))) throw new HttpsError('permission-denied', 'Nicht berechtigt');
    return uid;
  }
  function fields(data, allowed) {
    if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).some(key => !allowed.includes(key))) throw new HttpsError('invalid-argument', 'Die Anfrage ist ungültig.');
  }
  async function recentSongs() {
    if (cached && now() >= cached.at && now() - cached.at < 5000) return cached.songs;
    if (loading) return loading;
    loading = (async () => {
      let rows;
      try {
        if (loadHistory) rows = await loadHistory();
        else {
          const response = await fetch(historyURL, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(10000) });
          if (!response.ok) throw new Error('history_http');
          rows = await response.json();
        }
      } catch { throw new HttpsError('unavailable', 'Die zuletzt gespielten Songs sind gerade nicht erreichbar.'); }
      const parsed = parseHistoryTracks(rows, now());
      if (!parsed) throw new HttpsError('unavailable', 'Die Titelhistorie konnte nicht gelesen werden.');
      const seen = new Set();
      const songs = parsed.map(song => ({...song,id:songKey(song)})).filter(song => {
        if (seen.has(song.id)) return false;
        seen.add(song.id); return true;
      });
      cached = { at: now(), songs };
      return songs;
    })().finally(() => { loading = null; });
    return loading;
  }
  const root = month => db.doc(`listenerChartMonths/${month}`);
  const visibilityRef = () => db.doc('listenerChartSettings/homepage');
  async function getSettings(request) {
    fields(request.data, []);
    const snapshot = await visibilityRef().get();
    const visible = snapshot.exists ? snapshot.data().visible : true;
    if (typeof visible !== 'boolean') throw new HttpsError('failed-precondition', 'Die Sichtbarkeit konnte nicht gelesen werden.');
    return { visible };
  }
  async function setVisibility(request) {
    await auth(request, 'manage'); fields(request.data, ['visible']);
    if (typeof request.data.visible !== 'boolean') throw new HttpsError('invalid-argument', 'Bitte wähle, ob die Hörercharts angezeigt werden sollen.');
    const visible = request.data.visible;
    await db.runTransaction(async transaction => {
      transaction.set(visibilityRef(), { visible, updatedAt: Timestamp.fromMillis(now()) });
    });
    return { saved: true, visible };
  }
  const voteRef = (month, uid, songId) => db.doc(`listenerChartMonths/${month}/votes/${hash(uid + '\0' + songId)}`);
  function result(month, songId, stars, replayed = false) { return { saved: true, month, songId, stars, replayed }; }
  function replay(snapshot, uid, data) {
    if (!snapshot.exists) return null;
    const prior = snapshot.data();
    if (prior.owner !== hash(uid) || prior.songId !== data.songId || prior.stars !== data.stars) throw new HttpsError('already-exists', 'Diese Bewertung wurde bereits anders übermittelt.');
    return result(data.month, data.songId, data.stars, true);
  }
  function checkedRow(data, id) {
    if (!data || typeof data.title !== 'string' || typeof data.artist !== 'string' || songKey(data) !== id ||
        !Number.isSafeInteger(data.votes) || data.votes < 1 || !Number.isSafeInteger(data.total) ||
        !Array.isArray(data.counts) || data.counts.length !== 5 || data.counts.some(count=>!Number.isSafeInteger(count)||count<0) ||
        data.counts.reduce((sum,count)=>sum+count,0)!==data.votes ||
        data.counts.reduce((sum,count,i)=>sum+count*(i+1),0)!==data.total) throw new HttpsError('failed-precondition','Die gespeicherte Auswertung ist unvollständig.');
    return { id, title:data.title, artist:data.artist, votes:data.votes, total:data.total, counts:data.counts };
  }
  async function getRecent(request) {
    const uid = request.auth?.uid; fields(request.data, []);
    const month = monthKey(now()), songs = await recentSongs();
    const votes = uid ? await Promise.all(songs.map(song => voteRef(month, uid, song.id).get()))
      : songs.map(() => ({ exists: false }));
    if (votes.some(vote => vote.exists && (!Number.isInteger(vote.data().stars) || vote.data().stars < 1 || vote.data().stars > 5))) throw new HttpsError('failed-precondition','Deine gespeicherte Bewertung ist unvollständig.');
    return { month, serverTime: now(), songs: songs.map((song, i) => ({ ...song, stars: votes[i].exists ? votes[i].data().stars : 0 })) };
  }
  async function submit(request) {
    const uid = await auth(request), data = request.data;
    fields(data, ['commandId','month','songId','stars']);
    if (!/^[a-f0-9-]{36}$/i.test(data.commandId || '') || !validMonth(data.month) ||
        !/^[a-f0-9]{64}$/.test(data.songId || '') || !Number.isInteger(data.stars) || data.stars<0 || data.stars>5) throw new HttpsError('invalid-argument','Bitte wähle einen bis fünf Sterne oder entferne die Bewertung.');
    if (data.month !== monthKey(now())) throw new HttpsError('failed-precondition','Ein neuer Bewertungsmonat hat begonnen. Bitte lade die Songs erneut.');
    const commandRef = db.doc(`listenerChartMonths/${data.month}/commands/${hash(uid+'\0'+data.commandId)}`);
    const prior = replay(await commandRef.get(), uid, data);
    if (prior) return prior;
    const songs = await recentSongs(), song = songs.find(song=>song.id===data.songId);
    if (!song) throw new HttpsError('failed-precondition','Dieser Song gehört nicht mehr zu den letzten zehn Titeln. Bitte aktualisiere die Auswahl.');
    const monthRef = root(data.month), ownRef = voteRef(data.month,uid,data.songId);
    const songRef = db.doc(`listenerChartMonths/${data.month}/songs/${data.songId}`);
    const limitRef = db.doc(`listenerChartLimits/${hash(uid)}`);
    return db.runTransaction(async transaction => {
      const [command, month, own, total, limit] = await Promise.all([commandRef,monthRef,ownRef,songRef,limitRef].map(ref=>transaction.get(ref)));
      const existing = replay(command,uid,data); if (existing) return existing;
      const clock = now();
      if (data.month !== monthKey(clock) || (month.exists && month.data().state !== 'open')) throw new HttpsError('failed-precondition','Dieser Bewertungsmonat ist abgeschlossen. Bitte lade die Songs erneut.');
      const limits = limit.exists ? limit.data() : {};
      const start = typeof limits.windowStart === 'number' && clock-limits.windowStart<60000 && clock>=limits.windowStart ? limits.windowStart : clock;
      const count = start===limits.windowStart ? limits.count || 0 : 0;
      if (count>=60) throw new HttpsError('resource-exhausted','Zu viele Bewertungsänderungen. Bitte versuche es in einer Minute erneut.');
      const row = total.exists ? checkedRow(total.data(), data.songId) : { id:data.songId,artist:song.artist,title:song.title,votes:0,total:0,counts:[0,0,0,0,0] };
      const oldStars = own.exists ? own.data().stars : 0;
      if (own.exists && (!Number.isInteger(oldStars)||oldStars<1||oldStars>5||!total.exists)) throw new HttpsError('failed-precondition','Deine gespeicherte Bewertung ist unvollständig.');
      const counts = [...row.counts];
      if (oldStars) counts[oldStars-1]--;
      if (data.stars) counts[data.stars-1]++;
      const updated = { ...row, votes:row.votes+(data.stars?1:0)-(oldStars?1:0),total:row.total-oldStars+data.stars,counts,updatedAt:Timestamp.fromMillis(clock) };
      if (updated.votes === 0) {
        if (updated.total !== 0 || counts.some(count=>count!==0)) throw new HttpsError('failed-precondition','Die gespeicherte Auswertung ist unvollständig.');
      } else checkedRow(updated,data.songId);
      if (!month.exists) transaction.set(monthRef,{state:'open',createdAt:Timestamp.fromMillis(clock)});
      // Keine Nullstimmen speichern: Das leere Aggregat verschwindet mit der letzten Stimme.
      if (updated.votes) transaction.set(songRef,updated); else transaction.delete(songRef);
      if (data.stars) transaction.set(ownRef,{songId:data.songId,stars:data.stars,updatedAt:Timestamp.fromMillis(clock)});
      else transaction.delete(ownRef);
      transaction.set(commandRef,{owner:hash(uid),songId:data.songId,stars:data.stars,createdAt:Timestamp.fromMillis(clock)});
      transaction.set(limitRef,{windowStart:start,count:count+1,updatedAt:Timestamp.fromMillis(clock)});
      return result(data.month,data.songId,data.stars);
    });
  }
  async function closeMonth(month) {
    if (month>=monthKey(now())) return false;
    return db.runTransaction(async transaction=>{
      const ref=root(month), snapshot=await transaction.get(ref);
      if (!snapshot.exists || snapshot.data().state!=='open') return false;
      transaction.update(ref,{state:'closed',closedAt:Timestamp.fromMillis(now())});
      return true;
    });
  }
  async function months(request) {
    await auth(request,'view'); fields(request.data,[]);
    const snapshot=await db.collection('listenerChartMonths').get();
    const current=monthKey(now());
    return {months:[...new Set([current,...snapshot.docs.map(doc=>doc.id).filter(id=>validMonth(id)&&id<=current)])].sort().reverse()};
  }
  async function monthlyReport(request) {
    await auth(request,'view'); fields(request.data,['month']);
    const month=request.data.month;
    if (!validMonth(month) || month>monthKey(now())) throw new HttpsError('invalid-argument','Bitte wähle einen aktuellen oder vergangenen Monat.');
    await closeMonth(month);
    const [metadata,songs]=await Promise.all([root(month).get(),db.collection(`listenerChartMonths/${month}/songs`).get()]);
    const rows=rankRows(songs.docs.map(doc=>checkedRow(doc.data(),doc.id)));
    return {month,closed:month<monthKey(now())||metadata.data()?.state==='closed',closedAt:metadata.data()?.closedAt?.toMillis?.()||null,
      rows,totalVotes:rows.reduce((sum,row)=>sum+row.votes,0)};
  }
  async function close() {
    const open=await db.collection('listenerChartMonths').where('state','==','open').get();
    let closed=0;
    for (const document of open.docs) if (validMonth(document.id)&&await closeMonth(document.id)) closed++;
    return {closed};
  }
  return {getRecent,submit,months,monthlyReport,close,getSettings,setVisibility};
}
module.exports={createSongRatings};
