"use strict";
const { randomUUID } = require("node:crypto");
const { createUserError } = require("./user-errors");

function sameTarget(server, access, password) {
  return server.host.toLowerCase() === access.host.toLowerCase()
    && server.port === access.port && server.tls === access.tls
    && server.mountpoint === access.mountpoint
    && server.mountpoint === `/dj${String(Number(access.moderatorId)).padStart(2, "0")}`
    && server.username === access.username && password === access.password;
}

// Ein Eigentümer für private Aufträge; Audio wird durch Cloudfehler niemals neu gestartet.
function createBroadcastControl({ getClient, getStore, getAudio, onChange = () => {},
  now = Date.now, schedule = setTimeout, cancel = clearTimeout, randomId = randomUUID }) {
  let context = null, chain = Promise.resolve(), timer, enabled = false, lastHeartbeat = 0;
  const serial = operation => {
    const result = chain.then(operation);
    chain = result.catch(() => {});
    return result;
  };
  async function current() {
    const client = await getClient(), uid = client.getIdentity()?.uid;
    if (!uid) throw createUserError("Melde dich zuerst bei deinem MischWerk-Konto an.");
    if (context?.uid !== uid) {
      const store = getStore(), saved = (await store.read()).broadcastControl;
      context = { uid, client, store, broadcast: null, candidate: null, mode: false, message: "", pending: null,
        ...(saved?.uid === uid ? { pending: saved.pending, lease: saved.lease } : {}) };
    }
    return context;
  }
  function check(c) {
    if (context !== c || c.client.getIdentity()?.uid !== c.uid)
      throw createUserError("Die Anmeldung hat sich geändert.");
  }
  async function save(c) {
    check(c);
    await c.store.save({ broadcastControl: { uid: c.uid, pending: c.pending, lease: c.lease || null } });
    check(c);
  }
  function accept(c, result, fresh = false) {
    check(c);
    if (fresh && Number.isSafeInteger(result.serverTime)) c.clockOffset = result.serverTime - now();
    if (result.broadcast !== undefined) c.broadcast = result.broadcast;
    c.revision = result.revision ?? result.broadcast?.revision ?? c.revision ?? 0;
    if (result.candidate !== undefined) c.candidate = result.candidate;
  }
  function completed(c, input, result) {
    if (input.operation === "setTopic") c.preparedTopic = input.topic;
    if (input.operation === "setWishbox") c.preparedWishboxOpen = input.open;
    const audio = getAudio();
    if (result.broadcast?.state === "live" && input.connectionGeneration
        && audio?.progress?.connectionGeneration === input.connectionGeneration) c.confirmedAudio = audio;
    if (["acquire", "handoverTransfer"].includes(input.operation) && result.broadcast?.sessionId) {
      c.lease = { sessionId: result.broadcast.sessionId, authorityEpoch: result.broadcast.authorityEpoch };
      if (input.operation === "handoverTransfer") c.incoming = false;
      if (input.operation === "handoverTransfer" && result.introAllowed === true) c.introAllowed = true;
    }
  }
  function view(c = context) {
    const b = c?.broadcast;
    const remaining = b?.validUntil - (now() + (c?.clockOffset || 0));
    const owns = c?.mode && !c.incoming && !c.locallyInterrupted && !c.backendUnavailable && c.lease?.sessionId === b?.sessionId;
    return { enabled: Boolean(c?.mode), state: b?.state || "unknown", topic: (c?.incoming ? c.candidate?.topic : b?.topic) || "",
      wishboxOpen: Boolean(owns && b?.state === "live" && remaining > 0 && b?.wishboxOpen === true),
      confirmed: Boolean(owns && b?.state === "live" && remaining > 0), pending: Boolean(c?.pending),
      validForMs: Math.max(0, remaining || 0),
      canReserveAgain: Boolean(c?.mode && remaining <= 0 && getAudio()?.status === "live" && !getAudio()?.muted),
      canReserveAfterExpiry: Boolean(c?.mode && getAudio()?.status === "live" && !getAudio()?.muted),
      backendUnavailable: c?.backendUnavailable === true,
      message: c?.message || "", handover: b?.handover || null };
  }
  const emit = () => onChange(view());
  async function status(c) {
    let result;
    try { result = await c.client.studioBroadcastRequest({ operation: "status",
      requestIds: c.pending ? [c.pending.requestId] : [] }); }
    catch (error) {
      if (error.backendUnavailable) { check(c); c.backendUnavailable = true; c.message = error.message; emit(); }
      throw error;
    }
    check(c); accept(c, result, true);
    if (c.backendUnavailable) c.message = "";
    c.backendUnavailable = false;
    if (c.pending) {
      const receipt = result.commands.find(command => command.requestId === c.pending.requestId);
      if (receipt) {
        if (c.pending.operation === "handoverTransfer" && receipt.result?.introAllowed !== true)
          throw createUserError("Die Introfreigabe ist noch nicht vollständig bestätigt. Die Übernahme bleibt stumm.");
        completed(c, c.pending, receipt.result);
        c.message = "";
        c.resolved = { requestId: c.pending.requestId, result: receipt.result };
        c.pending = null; await save(c);
      }
    }
    return result;
  }
  async function send(c) {
    const input = c.pending;
    try {
      const result = await c.client.studioBroadcastRequest(input);
      check(c); accept(c, result);
      completed(c, input, result);
      c.resolved = { requestId: input.requestId, result };
      c.pending = null; c.message = "";
      await save(c);
      return result;
    } catch (error) {
      check(c);
      if (Number.isInteger(error.status) && error.status < 500) {
        c.pending = null; await save(c);
      }
      c.message = error.message;
      emit(); throw error;
    }
  }
  async function settle(c) {
    if (!c.pending) return;
    const id = c.pending.requestId;
    await status(c);
    if (c.resolved?.requestId === id) return c.resolved.result;
    return send(c);
  }
  async function mutate(c, operation, fields = {}, candidate = false) {
    if (c.pending) await settle(c);
    const lease = candidate ? c.candidate : c.lease;
    const bound = !["acquire", "handoverAccept"].includes(operation);
    c.pending = { contractVersion: 2, operation, requestId: randomId(),
      ...(bound ? { sessionId: lease?.sessionId, authorityEpoch: lease?.authorityEpoch } : {}),
      ...(["heartbeat", "renewReservation"].includes(operation) ? {} : { expectedRevision: c.revision || 0 }), ...fields };
    try { await save(c); }
    catch (error) { c.pending = null; throw error; }
    emit();
    return send(c);
  }
  async function refresh() {
    return serial(async () => { const c = await current(); await settle(c); await status(c); emit(); return view(c); });
  }
  async function prepareStart({ server, password, handover = false, topic = "", wishboxOpen = true }) {
    return serial(async () => {
      if (server.id !== "default" && !server.isBuiltIn) {
        enabled = false; cancel(timer);
        if (context) context.mode = false;
        emit(); return;
      }
      const c = await current();
      const binding = await c.client.loadDjAccessBinding(); check(c);
      if (!binding || !sameTarget(server, binding.access, password))
        throw createUserError("Das gewählte Encoderziel stimmt nicht mit deinem zentralen MischWerk-Sendezugang überein.");
      c.mode = true;
      await settle(c); await status(c);
      c.preparedWishboxOpen = wishboxOpen;
      c.preparedTopic = topic;
      if (!handover) {
        if (!(c.broadcast?.state === "reserved" && c.lease?.sessionId === c.broadcast.sessionId))
          await mutate(c, "acquire");
        if (topic !== c.broadcast.topic) await mutate(c, "setTopic", { topic });
      } else if (!c.candidate) throw createUserError("Die stumme DJ-Übernahme wurde noch nicht reserviert.");
      const reservation = handover ? c.candidate : c.broadcast;
      if (reservation.targetBindingRevision !== binding.targetBindingRevision)
        throw createUserError("Der zentrale Sendezugang wurde während der Reservierung geändert.");
      c.targetBindingRevision = binding.targetBindingRevision;
      c.incoming = handover;
      c.preparing = true;
      c.lastReservationRenew = now();
      enabled = true; lastHeartbeat = 0;
      emit(); arm();
      return { presenterName: reservation.nick || "Radio MischWerk" };
    });
  }
  async function tick() {
    return serial(async () => {
      if (!enabled) return;
      const c = await current();
      if (!c.mode) return;
      await settle(c);
      await status(c);
      const audio = getAudio();
      let target = c.incoming ? c.candidate : c.broadcast;
      let proof;
      if (!target || ["ended", "expired"].includes(target.state) || target.validUntil && target.validUntil <= now() + (c.clockOffset || 0)) {
        c.locallyInterrupted = true;
        if (c.incoming || !audio || audio !== c.confirmedAudio || audio.status !== "live" || audio.muted
            || !(proof = audio.sampleConnectionEvidence())) {
          c.message = "Verbindung unterbrochen · öffentliche Bestätigung wird automatisch erneuert"; emit(); return;
        }
        const sampledAt = now();
        const binding = await c.client.loadDjAccessBinding(); check(c);
        if (!binding || !sameTarget(audio.serverSettings, binding.access, audio.password))
          throw createUserError("Der aktuelle Sendezugang ist nicht mehr für deine Sendung freigegeben.");
        if (getAudio() !== audio || audio.status !== "live" || audio.stopping)
          throw createUserError("Die Audioverbindung wird gerade wiederhergestellt.");
        c.targetBindingRevision = binding.targetBindingRevision;
        c.recovering = true;
        c.preparing = true; c.lastReservationRenew = now();
        // acquire prüft atomar Rechte und fremde aktive Sendungen. Keine alte Freigabe verlängern.
        await mutate(c, "acquire");
        if (getAudio() !== audio || audio.status !== "live" || audio.stopping)
          throw createUserError("Die Audioverbindung wird gerade wiederhergestellt.");
        proof = { ...proof, evidence: { ...proof.evidence,
          progressAgeMs: proof.evidence.progressAgeMs + Math.max(0, now() - sampledAt) } };
        if (proof.evidence.progressAgeMs > 5000) proof = audio.sampleConnectionEvidence();
        target = c.broadcast;
      } else if (!c.incoming && target.sessionId !== c.lease?.sessionId) {
        c.locallyInterrupted = true;
        c.message = "Eine andere Sendung ist öffentlich bestätigt. Die Wiederverbindung wartet auf eine freie Freigabe.";
        emit(); return;
      }
      // Auch nach verlorener Reservierungsantwort erst das gespeicherte Thema übernehmen.
      if (c.recovering && target.state === "reserved" && target.sessionId === c.lease?.sessionId
          && (c.preparedTopic || "") !== target.topic) {
        const topicStartedAt = now();
        await mutate(c, "setTopic", { topic: c.preparedTopic || "" }); target = c.broadcast;
        if (proof) {
          proof.evidence.progressAgeMs += Math.max(0, now() - topicStartedAt);
          if (proof.evidence.progressAgeMs > 5000) proof = audio.sampleConnectionEvidence();
        }
      }
      if (audio?.status === "live" && target.connectionGeneration === audio.progress?.connectionGeneration
          && now() - lastHeartbeat < 10000) return;
      if (proof === undefined) proof = audio?.sampleConnectionEvidence();
      if (proof) {
        const operation = target.connectionGeneration !== proof.connectionGeneration
          ? c.incoming ? "handoverReady" : "confirmConnection" : "heartbeat";
        await mutate(c, operation, { targetBindingRevision: c.targetBindingRevision, ...proof,
          ...(operation === "confirmConnection" && !target.connectionGeneration ? { wishboxOpen: c.preparedWishboxOpen !== false } : {}),
          ...(operation === "handoverReady" ? { handoverId: c.broadcast.handover.id } : {}) }, c.incoming);
        c.preparing = false;
        c.recovering = false;
        c.locallyInterrupted = false;
        lastHeartbeat = now(); c.message = "";
      } else if (target.state === "reserved" && c.preparing && !c.forceSuspend
          && now() - c.lastReservationRenew >= 10000) {
        await mutate(c, "renewReservation", { targetBindingRevision: c.targetBindingRevision }, c.incoming);
        c.lastReservationRenew = now();
      } else if ((c.forceSuspend || ["live", "reconnecting", "error", "offline"].includes(audio?.status))
          && target.state === "live" && target.connectionGeneration) {
        c.locallyInterrupted = true; emit();
        await mutate(c, "suspend", { connectionGeneration: target.connectionGeneration }, c.incoming);
        c.message = "Audioverbindung nicht frisch bestätigt · öffentliche Wunschannahme gesperrt";
      }
      c.forceSuspend = false;
      emit();
    }).catch(error => { if (context) context.message = error.message; emit(); });
  }
  function arm() {
    cancel(timer);
    if (!enabled) return;
    timer = schedule(async () => { await tick(); arm(); }, 10000);
    timer?.unref?.();
  }
  function connectionChanged(status) {
    // Bewusst deaktivierte Steuerung nicht durch späte Audiomeldungen wieder starten.
    if (!enabled) {
      if (context?.mode) emit();
      return;
    }
    if (enabled) {
      if (context && ["reconnecting", "error"].includes(status?.status)) {
        context.forceSuspend = true; context.locallyInterrupted = true; emit();
      }
      lastHeartbeat = 0; void tick();
    }
  }
  async function confirmConnected() {
    const deadline = now() + 5000;
    do {
      await tick();
      if (!context?.mode || (context.incoming ? context.candidate : context.broadcast)?.connectionGeneration === getAudio()?.progress?.connectionGeneration) return;
      await new Promise(resolve => setTimeout(resolve, 100));
    } while (now() < deadline && enabled);
    if (context?.mode) { context.message = "Audio läuft · öffentliche Verbindung noch nicht bestätigt"; emit(); }
  }
  function assertReservation() {
    return serial(async () => {
      if (!context?.mode) return;
      const c = await current();
      if (!c.mode) return;
      await settle(c); await status(c);
      const target = c.incoming ? c.candidate : c.broadcast;
      const lease = c.incoming ? c.candidate : c.lease;
      if (!enabled || !c.preparing || target?.state !== "reserved" || target.sessionId !== lease?.sessionId
          || target.validUntil <= now() + (c.clockOffset || 0))
        throw createUserError("Die Reservierung ist nicht mehr gültig. Bitte starte die Sendung ausdrücklich erneut.");
      await mutate(c, "renewReservation", { targetBindingRevision: c.targetBindingRevision }, c.incoming);
      c.lastReservationRenew = now();
    });
  }
  async function disconnected() {
    return serial(async () => {
      enabled = false; cancel(timer);
      const c = await current(); if (!c.mode) return;
      c.preparing = false;
      c.locallyInterrupted = true; emit();
      await settle(c);
      const h = c.broadcast?.handover;
      if (h?.fromUid === c.uid && h.phase === "outro")
        await mutate(c, "handoverDisconnected", { handoverId: h.id });
      else if (c.incoming && h && !["transferred", "complete"].includes(h.phase))
        await mutate(c, "handoverCancel", { handoverId: h.id }, true);
      else if (c.lease && !["ended", "expired"].includes(c.broadcast?.state)) await mutate(c, "end");
      emit();
    });
  }
  function change(operation, fields) {
    return serial(async () => { const c = await current(); await settle(c); await status(c);
      await mutate(c, operation, fields, c.incoming); emit(); return view(c); });
  }
  function handover(operation, fields = {}) {
    return serial(async () => {
      const c = await current(); await settle(c); await status(c);
      if (operation === "handoverOffer" && (!view(c).confirmed || getAudio()?.status !== "live"))
        throw createUserError("Eine DJ-Übergabe benötigt deine bestätigte MischWerk-Sendeverbindung.");
      if (operation === "handoverTransfer") {
        const proof = getAudio()?.sampleConnectionEvidence();
        if (!proof) throw createUserError("Die stumme Übernahme liefert noch keinen frischen Audiofortschritt.");
        fields = { ...fields, ...proof, targetBindingRevision: c.targetBindingRevision, wishboxOpen: c.preparedWishboxOpen !== false };
      }
      const result = await mutate(c, operation, fields, Boolean(c.candidate) && operation !== "handoverAccept");
      if (operation === "handoverTransfer") {
        if (result.introAllowed !== true) throw createUserError("Die Introfreigabe wurde nicht bestätigt.");
        c.incoming = false;
        c.lease = { sessionId: c.broadcast.sessionId, authorityEpoch: c.broadcast.authorityEpoch };
        await save(c);
      }
      emit(); return result;
    });
  }
  function loadHandover() {
    return serial(async () => { const c = await current(); await settle(c); await status(c); emit();
      const h = c.broadcast?.handover;
      if (!h) return null;
      return { requestId: h.id, status: ({ disconnected: "outro-complete", transferred: "intro", cancelled: "cancelled" })[h.phase] || h.phase,
        fromUid: h.fromUid, toUid: h.toUid, fromName: h.fromNick || "Bisheriger DJ", toName: h.toNick || "Nächster DJ",
        expiresAt: new Date(h.expiresAt || Math.max(c.candidate?.validUntil || 0, c.broadcast.validUntil || 0)).toISOString() };
    });
  }
  async function wishBinding() {
    return serial(async () => { const c = await current(); await settle(c); await status(c);
      if (!c.lease || c.broadcast?.sessionId !== c.lease.sessionId || c.broadcast.state !== "live" || c.broadcast.validUntil <= now() + (c.clockOffset || 0))
        throw createUserError("Die Wunschregie benötigt deine aktuell bestätigte MischWerk-Sendung.");
      return { ...c.lease }; });
  }
  async function reserveAgain(topic, wishboxOpen = true) {
    const audio = getAudio();
    if (!audio || audio.status !== "live" || audio.muted || !context?.mode)
      throw createUserError("Für die erneute öffentliche Reservierung fehlt deine laufende MischWerk-Sendeverbindung.");
    await prepareStart({ server: audio.serverSettings, password: audio.password, topic, wishboxOpen });
    if (getAudio() !== audio || audio.status !== "live") throw createUserError("Die Sendeverbindung hat sich während der Reservierung geändert.");
    await confirmConnected();
    return view();
  }
  return { refresh, prepareStart, tick, connectionChanged, confirmConnected, disconnected, handover, loadHandover, wishBinding,
    assertReservation,
    reserveAgain,
    claimIntro() {
      if (!context?.introAllowed || context.incoming) throw createUserError("Das neue Intro ist noch nicht durch die bestätigte DJ-Übergabe freigegeben.");
      context.introAllowed = false;
    },
    setTopic: topic => change("setTopic", { topic }), setWishbox: open => change("setWishbox", { open }),
    view, reset() { enabled = false; cancel(timer); context = null; emit(); } };
}
module.exports = { createBroadcastControl, sameTarget };
