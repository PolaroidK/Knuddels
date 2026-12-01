(function (root) {
  'use strict';
  const currentActions = new Set(['accept', 'prepare', 'done']);
  const reasons = {
    stale_wish: 'Der Wunsch wurde inzwischen in der Wunschliste geändert. Prüfe den aktualisierten Stand.',
    moderation_changed: 'Die Freigabe für die Wunschregie hat sich geändert. Der Auftrag konnte nicht mehr bestätigt werden; prüfe den aktuellen Wunschstand.',
    not_allowed: 'Die Wunschregie erlaubt diese Aktion im aktuellen Moderationszustand nicht.',
    not_found: 'Dieser Wunsch ist in der Wunschliste nicht mehr offen.',
    storage_failed: 'Firebase konnte die Änderung nicht speichern. Bitte versuche es erneut.',
  };
  function createStudioWishActions({ api, queue, persist, refreshWishes, getWishes, getTrack,
    onChange, onQueueChange, randomId = () => root.crypto.randomUUID(), schedule = setTimeout, cancel = clearTimeout }) {
    let identity = '', generation = 0, timer, polling = null, available = false, serverTime = 0;
    let message = '', error = false, starting = false, connectionFailed = false, needsPersistence = false;
    let messageWishId = '', messageWishText = '';
    const feedbacks = new Map();
    const emit = () => {
      const pending = starting || Boolean(queue.pending);
      if (messageWishId && message) {
        feedbacks.set(messageWishId, { submissionId: messageWishId, text: messageWishText, message, error, pending });
        if (feedbacks.size > 256) feedbacks.delete(feedbacks.keys().next().value);
      }
      const active = new Set(getWishes().map(wish => wish.submissionId));
      for (const id of feedbacks.keys()) if (!active.has(id) && id !== messageWishId && id !== queue.pending?.input.submissionId) feedbacks.delete(id);
      onChange({ available, message, error, pending, submissionId: messageWishId,
        feedbacks: [...feedbacks.values()].map(value => ({ ...value })) });
    };
    function messageFor(submissionId) {
      messageWishId = submissionId;
      messageWishText = getWishes().find(wish => wish.submissionId === submissionId)?.text
        || feedbacks.get(submissionId)?.text || '';
    }
    function later(current) {
      cancel(timer);
      if (identity && current === generation) timer = schedule(() => void poll(current), queue.pending ? 1000 : 30000);
    }
    async function finish(receipt, current) {
      const pending = queue.pending;
      if (!pending || pending.input.requestId !== receipt.requestId || current !== generation) return;
      messageFor(pending.input.submissionId);
      let missingTrack = false;
      if (receipt.state === 'applied') {
        if (!receipt.projectionReady) { message = 'Firebase hat bestätigt · Wunschliste wird aktualisiert …'; return; }
        if (!await refreshWishes()) {
          if (!available) { message = 'Firebase hat den Auftrag bestätigt. Die lokale Übernahme wird bei deiner nächsten bestätigten Sendung geprüft.'; error = false; return; }
          throw new Error('Firebase hat bestätigt. Die aktuelle Wunschliste konnte noch nicht geladen werden; die lokale Übernahme wird erneut versucht.');
        }
        if (current !== generation) return;
        missingTrack = pending.input.action === 'accept' && pending.trackId !== null && !getTrack(pending.trackId);
      }
      const before = queue.snapshot(), ids = [...queue.ids];
      if (receipt.state === 'applied') queue.applyPending({ wishActive: receipt.wishActive && !missingTrack });
      else queue.clearPending();
      queue.reconcile(getWishes());
      const applied = JSON.stringify(queue.snapshot());
      if (!await persist()) {
        if (current === generation) {
          if (JSON.stringify(queue.snapshot()) === applied) queue.restore(ids, before);
          else needsPersistence = true;
          message = 'Die lokale Übernahme konnte nicht gespeichert werden. Der bestätigte Auftrag bleibt zur Wiederaufnahme vorgemerkt.'; error = true;
        }
        return;
      }
      if (current !== generation) return;
      onQueueChange();
      error = receipt.state !== 'applied' || missingTrack;
      message = missingTrack ? 'Firebase hat den Wunsch angenommen. Die gewählte Musikdatei ist hier nicht mehr verfügbar; wähle sie nach dem Einlesen erneut.'
        : receipt.state === 'applied' ? 'Firebase hat die Änderung bestätigt.'
        : receipt.state === 'expired' ? 'Der Wunschauftrag ist abgelaufen. Prüfe den aktuellen Stand und versuche es erneut.'
        : receipt.message || reasons[receipt.reason] || 'Firebase hat den Wunschauftrag abgelehnt. Prüfe den aktuellen Stand.';
    }
    async function sendPending(current) {
      const pending = queue.pending;
      if (!pending || current !== generation) return;
      // Altdaten: gespeicherte offene Aufträge früherer Aktionen werden nur anhand ihres Belegs geklärt.
      if (!currentActions.has(pending.input.action)) {
        message = 'Der frühere Wunschauftrag wartet auf seinen historischen Beleg. Er wird nicht erneut gesendet.';
        error = false;
        return;
      }
      const result = await api.submitStudioWishAction(pending.input);
      if (current !== generation) return;
      if (['applied', 'rejected', 'expired'].includes(result.state)) await finish(result, current);
    }
    async function poll(current) {
      if (current !== generation || !identity || polling === current || !api.loadStudioWishActions) return;
      polling = current;
      const pendingId = queue.pending?.input.requestId;
      if (pendingId) messageFor(queue.pending.input.submissionId);
      try {
        if (needsPersistence) {
          const saved = await persist();
          if (current !== generation) return;
          if (saved) { needsPersistence = false; error = false; message = 'Die aktuelle Warteschlange wurde gespeichert.'; }
        }
        const status = await api.loadStudioWishActions(pendingId ? [pendingId] : []);
        if (current !== generation) return;
        available = status.available; serverTime = status.serverTime;
        if (connectionFailed) { connectionFailed = false; error = false; message = ''; }
        if (status.backendUnavailable) {
          error = false;
          message = status.message || 'Die neue Wunschsteuerung ist noch nicht verfügbar. Offene Wunschaufträge bleiben gespeichert.';
          return;
        }
        if (pendingId && pendingId === queue.pending?.input.requestId) {
          const receipt = status.commands.find(item => item.requestId === pendingId);
          if (receipt && receipt.submissionId !== queue.pending.input.submissionId) throw new Error('Die Wunschbestätigung passt nicht zum offenen Auftrag.');
          if (receipt && receipt.action !== queue.pending.input.action) throw new Error('Die Wunschbestätigung passt nicht zur offenen Aktion.');
          if (receipt && receipt.state !== 'pending') await finish(receipt, current);
          else if (!receipt) {
            if (!available) {
              message = 'Der offene Wunschauftrag bleibt gespeichert und wird bei deiner nächsten bestätigten Sendung geprüft.';
              error = false;
            } else if (queue.pending.input.contractVersion !== 2) {
              // Altdaten: gespeicherter offener Auftrag aus Vertrag 1 ohne contractVersion.
              message = 'Der alte Wunschauftrag wartet auf seinen migrierten Beleg. Er wird nicht erneut gesendet.';
              error = true;
            } else if (status.serverTime - queue.pending.input.issuedAt > 120000)
              await finish({ requestId: pendingId, state: 'expired' }, current);
            else await sendPending(current);
          }
        }
        if (queue.pending && !error && (!message || message === 'Wunschauftrag wird gespeichert …')) message = 'Warte auf die Bestätigung von Firebase …';
        else if (!available && !queue.pending && !starting) { messageWishId = ''; message = ''; error = false; feedbacks.clear(); }
        else if (available && message === 'Wunschregie benötigt eine bestätigte MischWerk-Sendung.') message = '';
      } catch (failure) {
        if (current !== generation) return;
        available = false; error = true; connectionFailed = true;
        if (queue.pending) messageFor(queue.pending.input.submissionId);
        else messageWishId = '';
        message = failure.message || 'Die Wunschsteuerung ist gerade nicht erreichbar.';
      } finally {
        if (polling === current) polling = null;
        if (current === generation) { emit(); later(current); }
      }
    }
    async function begin(submissionId, action, trackId = null, expectedWish = null) {
      if (!currentActions.has(action)) return;
      if (!identity || !available || starting || queue.pending) return;
      const wish = expectedWish || getWishes().find(item => item.submissionId === submissionId);
      if (!wish || !Number.isSafeInteger(wish.position) || wish.position < 1) return;
      if (action === 'accept' && trackId !== null && (!getTrack(trackId) || queue.hasWish(submissionId))) return;
      const current = ++generation;
      messageFor(submissionId);
      cancel(timer); starting = true; error = false; message = 'Wunschauftrag wird gespeichert …'; emit();
      try {
        const fresh = await api.loadStudioWishActions([]);
        if (current !== generation) return;
        available = fresh.available; serverTime = fresh.serverTime;
        if (!available) throw new Error('Die Wunschregie benötigt deine aktuell bestätigte MischWerk-Sendung.');
        queue.setPending({ input: { operation: 'submit', requestId: randomId(), submissionId, action,
          contractVersion: 2, expectedWishRevision: wish.wishRevision ?? wish.sourceUpdatedAt,
          expectedState: wish.state, expectedPosition: wish.position, expectedSourceUpdatedAt: wish.sourceUpdatedAt,
          issuedAt: serverTime }, trackId });
        if (!await persist()) { queue.clearPending(); throw new Error('Der Wunschauftrag konnte auf diesem PC nicht gespeichert werden und wurde nicht übermittelt.'); }
        if (current !== generation) return;
        await sendPending(current);
        if (current !== generation) return;
        if (queue.pending) message = 'Warte auf die Bestätigung von Firebase …';
      } catch (failure) {
        if (current === generation) { error = true; message = failure.message || 'Die Wunschaktion konnte nicht übermittelt werden.'; }
      } finally {
        if (current === generation) { starting = false; emit(); later(current); }
      }
    }
    return {
      begin,
      setIdentity(uid) {
        if (identity === uid) return;
        identity = uid; generation++; cancel(timer); polling = null; available = false; serverTime = 0;
        messageWishId = ''; messageWishText = ''; feedbacks.clear();
        message = ''; error = false; starting = false; connectionFailed = false; needsPersistence = false; emit();
        if (uid && api.loadStudioWishActions) void poll(generation);
      },
      refresh() { cancel(timer); return poll(generation); },
    };
  }
  const api = { createStudioWishActions };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MischwerkStudioWishActions = api;
})(typeof window === 'object' ? window : globalThis);
