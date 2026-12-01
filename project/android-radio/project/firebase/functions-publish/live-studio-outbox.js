// Dauerhafte Wunsch-Outbox zum Live Studio: Verlustschutz für Wunschpakete aus
// dem Knuddels-Status. Der Trigger überträgt im gemeinsamen Projekt direkt
// transaktional, ohne HTTP-/OIDC-Umweg, und entfernt danach private Wunschtexte.
const { parseEvent, applyEvent } = require("./live-studio-wishes");

const TERMINAL_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

function outboxEvent(eventId, outbox) {
  return parseEvent(Buffer.from(JSON.stringify({
    schemaVersion: 1,
    eventId,
    sourceUpdatedAt: outbox.sourceUpdatedAt,
    wishUpdates: outbox.wishUpdates,
  })));
}

function createLiveStudioOutbox({ db, Timestamp }) {
  async function forward(event) {
    const snapshot = event.data;
    if (!snapshot?.exists) return;
    if ((await db.doc('studioProtocol/current').get()).data()?.authority === 'studio') return;
    const outbox = snapshot.data();
    await applyEvent(db, outboxEvent(event.params.eventId, outbox));
    await snapshot.ref.update({
      state: "delivered",
      wishUpdates: outbox.wishUpdates.map((item) => {
        const { text, displayName, origin, ...status } = item;
        return status;
      }),
      deliveredAt: Timestamp.now(),
      expiresAt: Timestamp.fromMillis(Date.now() + TERMINAL_RETENTION_MS),
    });
  }
  return { forward };
}

module.exports = { TERMINAL_RETENTION_MS, outboxEvent, createLiveStudioOutbox };
