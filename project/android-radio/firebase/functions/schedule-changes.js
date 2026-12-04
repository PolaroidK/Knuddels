"use strict";

const { SCHEDULE_COMMAND_ID, mondayOfDate, cleanScheduleCommand } = require("./schedule-command");

// Direkte Sendeplanspeicherung und Abfrage der zugehörigen Speicherbelege.
function createScheduleChanges({ db, HttpsError, scheduleRole, save }) {
  async function submit(request) {
    const actor = await scheduleRole(request);
    const command = cleanScheduleCommand(request.data);
    if (!command) throw new HttpsError("invalid-argument", "Bitte prüfe die Sendeplandaten.");
    if (command.operation === "save" && !command.entry.topic) {
      throw new HttpsError("invalid-argument", "Bitte gib ein Thema für die Sendung ein.");
    }
    if (command.operation === "save" && command.entry.kind === "live" && !command.entry.nick) {
      throw new HttpsError("invalid-argument", "Bitte gib den Knuddels-Nick der Moderation an.");
    }
    const targetWeek = command.operation === "save" ? mondayOfDate(command.entry.date) : command.week;
    return save(command, actor, targetWeek);
  }

  async function status(request) {
    const actor = await scheduleRole(request);
    const commandId = request.data?.commandId;
    if (typeof commandId !== "string" || !SCHEDULE_COMMAND_ID.test(commandId)) {
      throw new HttpsError("invalid-argument", "Die Auftragskennung ist ungültig.");
    }
    const receipt = await db.doc(`scheduleChanges/${commandId}`).get();
    if (receipt.exists && receipt.data().delivery === 'public-json') {
      const owner = await db.doc(`scheduleCommandOwners/${commandId}`).get();
      if (owner.data()?.uid !== actor.uid && actor.role !== 'admin') throw new HttpsError('permission-denied', 'Dieser Speicherbeleg gehört zu einem anderen Konto.');
      return { ...receipt.data().result, resultRevision: receipt.data().result.firebaseRevision };
    }
    return { state: "unknown" };
  }

  return { submit, status };
}

module.exports = { createScheduleChanges };
