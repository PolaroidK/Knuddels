(function (root) {
  'use strict';
  const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
  const wishId = value => typeof value === 'string' && /^(?:[A-Za-z0-9_-]{1,80}|knuddels:[A-Za-z0-9_-]{1,84})$/.test(value);
  const trackId = value => typeof value === 'string' && value.length > 0 && value.length <= 100;
  const clone = value => JSON.parse(JSON.stringify(value));
  function createWishQueue({ randomId = () => root.crypto.randomUUID() } = {}) {
    const ids = [];
    let entries = [], handledRequestIds = [], pendingAction = null, departedWishIds = [], localWishPlan = false;
    const sync = () => ids.splice(0, ids.length, ...entries.map(entry => entry.trackId));
    function snapshot() { return clone({ version: 1, entries, handledRequestIds, pendingAction, departedWishIds, localWishPlan }); }
    function restore(savedIds, state) {
      if (!Array.isArray(savedIds) || savedIds.length > 1000 || savedIds.some(id => !trackId(id))) throw new Error('Die gespeicherte Warteschlange ist ungültig.');
      // Altdaten-Lesekompatibilität: frühere Warteschlangen bestehen nur aus Titelkennungen ohne Wunschzustand.
      if (state == null) {
        entries = savedIds.map(id => ({ id: randomId(), trackId: id, wishId: null })); handledRequestIds = []; pendingAction = null; departedWishIds = []; localWishPlan = false; sync(); return;
      }
      if (state.version !== 1 || !Array.isArray(state.entries) || state.entries.length !== savedIds.length
          || state.entries.some((entry, index) => !entry || !UUID.test(entry.id) || entry.trackId !== savedIds[index]
            || !(entry.wishId === null || wishId(entry.wishId)))
          || new Set(state.entries.map(entry => entry.id)).size !== state.entries.length
          || new Set(state.entries.filter(entry => entry.wishId).map(entry => entry.wishId)).size !== state.entries.filter(entry => entry.wishId).length
          || !Array.isArray(state.handledRequestIds) || state.handledRequestIds.length > 256
          || state.handledRequestIds.some(id => !UUID.test(id))) throw new Error('Die Wunschzuordnung der Warteschlange ist ungültig.');
      const nextPending = state.pendingAction;
      const departed = state.departedWishIds ?? []; // Altdaten: Feld fehlt in frühen Zustandsständen.
      if (!Array.isArray(departed) || departed.length > 1000 || departed.some(id => !wishId(id))
          || new Set(departed).size !== departed.length || departed.some(id => state.entries.some(entry => entry.wishId === id))
          || departed.length + state.entries.filter(entry => entry.wishId).length > 1000) throw new Error('Die übernommenen Wünsche sind ungültig.');
      if (nextPending !== null) validatePending(nextPending);
      entries = state.entries.map(entry => ({ id: entry.id, trackId: entry.trackId, wishId: entry.wishId }));
      handledRequestIds = [...state.handledRequestIds]; pendingAction = clone(nextPending); departedWishIds = [...departed]; sync();
      localWishPlan = state.localWishPlan === true || departed.length > 0 || entries.some(entry => entry.wishId) || Boolean(nextPending?.input.action === 'accept' && nextPending.trackId !== null);
    }
    function validatePending(value) {
      const input = value?.input;
      if (!input || input.operation !== 'submit' || !UUID.test(input.requestId) || !wishId(input.submissionId)
          // Altdaten: defer, playing und discard nur für gespeicherte frühere Aufträge.
          || !['accept', 'prepare', 'defer', 'playing', 'done', 'discard'].includes(input.action)
          || !['queued', 'received', 'preparing', 'playing'].includes(input.expectedState)
          || !Number.isSafeInteger(input.expectedPosition) || input.expectedPosition < 1
          || !Number.isSafeInteger(input.expectedSourceUpdatedAt) || input.expectedSourceUpdatedAt <= 0
          || !Number.isSafeInteger(input.issuedAt) || input.issuedAt <= 0
          || input.beforeSubmissionId != null
          || !(value.trackId === null || trackId(value.trackId))
          || (value.placement !== undefined && value.placement?.kind !== 'end')) throw new Error('Der gespeicherte Wunschauftrag ist ungültig.');
    }
    function insert(trackIds, index = entries.length, wish = null) {
      if (!Array.isArray(trackIds) || trackIds.some(id => !trackId(id)) || entries.length + trackIds.length > 1000) throw new Error('Die Warteschlange kann höchstens 1.000 Titel enthalten.');
      if (wish !== null && (!wishId(wish) || trackIds.length !== 1 || hasWish(wish))) throw new Error('Dieser Wunsch wurde bereits eingeplant.');
      if (wish && departedWishIds.length + entries.filter(entry => entry.wishId).length >= 1000)
        throw new Error('Schließe zuerst übernommene Wünsche ab, bevor du weitere einplanst.');
      entries.splice(Math.max(0, Math.min(entries.length, index)), 0,
        ...trackIds.map(id => ({ id: randomId(), trackId: id, wishId: wish })));
      if (wish) localWishPlan = true;
      sync();
    }
    function remove(index) { const item = entries.splice(index, 1)[0]; sync(); return item; }
    function consumeHead() {
      const item = remove(0);
      if (item?.wishId && !departedWishIds.includes(item.wishId)) departedWishIds.push(item.wishId);
      return item;
    }
    // Legt einen entnommenen Eintrag nach einem Startfehler samt Wunschzuordnung wieder an den Anfang.
    function returnHead(item) {
      if (!item || entries.length >= 1000 || entries.some(entry => entry.id === item.id)) return false;
      if (item.wishId) {
        if (entries.some(entry => entry.wishId === item.wishId)) return false;
        departedWishIds = departedWishIds.filter(id => id !== item.wishId);
      }
      entries.unshift({ id: item.id, trackId: item.trackId, wishId: item.wishId }); sync();
      return true;
    }
    const hasWish = id => entries.some(entry => entry.wishId === id) || departedWishIds.includes(id);
    function move(from, to) {
      if (from < 0 || to < 0 || from >= entries.length || to >= entries.length) return;
      if (entries[from].wishId) return;
      entries.splice(to, 0, entries.splice(from, 1)[0]); sync();
    }
    function replace(trackIds) {
      if (!Array.isArray(trackIds) || trackIds.length > 1000 || trackIds.some(id => !trackId(id))) throw new Error('Die Warteschlange ist ungültig.');
      const previous = [...entries];
      entries = trackIds.map(id => {
        const index = previous.findIndex(entry => entry.trackId === id);
        return index < 0 ? { id: randomId(), trackId: id, wishId: null } : previous.splice(index, 1)[0];
      });
      sync();
    }
    function setPending(value) {
      if (pendingAction) throw new Error('Ein Wunschauftrag wartet noch auf Firebase.');
      validatePending(value); pendingAction = clone(value);
      if (value.input.action === 'accept' && value.trackId !== null) localWishPlan = true;
    }
    function applyPending({ wishActive = true } = {}) {
      if (!pendingAction) return;
      const { input, trackId: selectedTrack } = pendingAction;
      if (!handledRequestIds.includes(input.requestId)) {
        if (input.action === 'accept' && selectedTrack !== null && wishActive && !hasWish(input.submissionId)) {
          if (!trackId(selectedTrack)) throw new Error('Die gewählte Musikdatei ist nicht mehr verfügbar.');
          insert([selectedTrack], entries.length, input.submissionId);
        } else if (['done', 'discard'].includes(input.action)) {
          entries = entries.filter(entry => entry.wishId !== input.submissionId); sync();
        }
        if (['done', 'discard', 'defer'].includes(input.action)) departedWishIds = departedWishIds.filter(id => id !== input.submissionId);
        handledRequestIds = [...handledRequestIds, input.requestId].slice(-256);
      }
      pendingAction = null;
    }
    function reconcile(wishes) {
      const remote = new Map(wishes.map(wish => [wish.submissionId, wish]));
      const previous = JSON.stringify([entries, departedWishIds]);
      // Nur noch nicht abgespielte Einträge ändern; die Decks besitzen eigene Zustände.
      entries = entries.filter(entry => !entry.wishId || remote.has(entry.wishId));
      departedWishIds = departedWishIds.filter(id => remote.has(id));
      sync(); return JSON.stringify([entries, departedWishIds]) !== previous;
    }
    return { ids, snapshot, restore, insert, remove, consumeHead, returnHead, hasWish, move, replace, setPending, applyPending, reconcile,
      clearPending() { pendingAction = null; },
      // Leert Warteschlange, Wunschzuordnung und offene Aufträge vollständig (Abmelden).
      reset() { entries = []; handledRequestIds = []; pendingAction = null; departedWishIds = []; localWishPlan = false; sync(); },
      get prefersLocalQueue() { return localWishPlan; },
      get entries() { return clone(entries); }, get pending() { return pendingAction && clone(pendingAction); } };
  }
  const api = { createWishQueue };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MischwerkWishQueue = api;
})(typeof window === 'object' ? window : globalThis);
