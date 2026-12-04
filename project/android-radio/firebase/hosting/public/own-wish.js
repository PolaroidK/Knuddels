// Nur die eigene vorhandene Statussammlung lesen; keine zweite Queue oder öffentliche Wunschdaten.
import { getRadioFirebaseClient } from './firebase-client.js';
import { observeOwnWishStatus } from './own-wish-status.js';
const area = document.getElementById('own-wish');
const rank = document.getElementById('own-wish-rank');
const title = document.getElementById('own-wish-title');
const stage = document.getElementById('own-wish-stage');
const labels = { pending:'Wird übermittelt …',received:'Beim Sender angekommen',queued:'Wartet',preparing:'Wird vorbereitet',playing:'Wird vorbereitet' };
const activeState = value => typeof value?.state === 'string' && Object.hasOwn(labels,value.state);
let stopStatus, stopAuth, userId = null, generation = 0, lifetime = 0, started = false;
let confirmed = new Map(), current = null;
let stopCanonical, canonicalId = null;
const millis = value => typeof value?.toMillis === 'function' ? value.toMillis()
  : typeof value?.seconds === 'number' ? value.seconds * 1000 : typeof value === 'number' ? value : 0;
function paint(value, unavailable = false) {
  const active = activeState(value) && !(millis(value.expiresAt) > 0 && millis(value.expiresAt) <= Date.now());
  area.hidden = !active;
  const position = active && value.state !== 'pending' && Number.isSafeInteger(value.position) && value.position > 0 && !unavailable ? value.position : null;
  rank.textContent = position ? `Platz ${position}` : '';
  rank.hidden = !position;
  // Ältere Dienste liefern keinen Songtext. Dafür weder öffentliche Titel noch lokale Vermutungen einsetzen.
  const text = active && !unavailable && typeof value.text === 'string' && value.text.length <= 300 ? value.text.trim() : '';
  title.textContent = text; title.title = text; title.hidden = !text;
  stage.textContent = !active ? '' : unavailable ? 'Wunschstatus gerade nicht erreichbar.' : labels[value.state];
  area.dataset.state = active ? unavailable ? 'unknown' : value.state : 'none';
}
async function selectUser(client,user) {
  const nextId = typeof user?.uid === 'string' ? user.uid : null;
  if (nextId === userId) return;
  const version = ++generation;
  stopStatus?.(); stopStatus = null;
  stopCanonical?.(); stopCanonical = null; canonicalId = null;
  userId = nextId; confirmed = new Map(); current = null; paint(null);
  if (!nextId) return;
  try {
    const {collection,query,orderBy,limit,onSnapshot} = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js');
    if (version !== generation) return;
    const source = query(collection(client.db,'users',nextId,'wishStatuses'),orderBy('createdAt','desc'),limit(10));
    stopStatus = onSnapshot(source,async snapshot => {
      if (version !== generation || client.auth.currentUser?.uid !== nextId) return;
      const values = [];
      for (const doc of snapshot.docs) {
        let value = doc.data();
        const previous = confirmed.get(doc.id);
        if (previous && millis(value.updatedAt) < millis(previous.updatedAt)) value = previous;
        confirmed.set(doc.id,value); values.push({id:doc.id,...value});
      }
      const ids = new Set(snapshot.docs.map(doc=>doc.id));
      for (const id of confirmed.keys()) if (!ids.has(id)) confirmed.delete(id);
      current = values.find(value => activeState(value) && !(millis(value.expiresAt) > 0 && millis(value.expiresAt) <= Date.now())) || null;
      if (current?.wishRevision !== undefined) {
        if (canonicalId !== current.id) {
          stopCanonical?.(); canonicalId = current.id;
          const selectedId = canonicalId;
          const stop = await observeOwnWishStatus(client,nextId,selectedId,value => {
            if(version===generation&&canonicalId===selectedId)paint(value);
          },()=>{if(version===generation&&canonicalId===selectedId)paint(current,true);});
          if(version!==generation||canonicalId!==selectedId)stop();else stopCanonical=stop;
        }
      } else { stopCanonical?.();stopCanonical=null;canonicalId=null;paint(current); }
    },() => { if (version === generation) paint(current,true); });
  } catch { if (version === generation) paint(current,true); }
}
async function start() {
  if (started) return;
  started = true;
  const run = ++lifetime;
  try {
    const client = await getRadioFirebaseClient();
    if (!client || run !== lifetime) return;
    if (client.onUserChanged) stopAuth = client.onUserChanged(user=>selectUser(client,user));
    if (run === lifetime) await selectUser(client,client.auth.currentUser);
  } catch { if (run === lifetime) paint(null); }
}
window.addEventListener('pagehide',()=>{ ++generation; ++lifetime; stopStatus?.(); stopCanonical?.();stopCanonical=null;canonicalId=null; stopAuth?.(); stopStatus=stopAuth=null; started=false; userId=null; current=null; confirmed.clear(); paint(null); });
window.addEventListener('pageshow',start);
start();
