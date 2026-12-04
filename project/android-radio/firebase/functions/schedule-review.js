"use strict";

const { cleanScheduleCommand, mondayOfDate } = require('./schedule-command');

function createScheduleReview({ db, HttpsError, permissions, identity, save }) {
  function validate(data) {
    const source=data && typeof data==='object' && data.id===null ? { ...data, id:undefined } : data;
    const command=cleanScheduleCommand(source);
    if(!command || command.operation==='save' && (!command.entry.topic || command.entry.kind==='live' && !command.entry.nick))
      throw new HttpsError('invalid-argument','Bitte prüfe die Sendeplandaten.');
    return command;
  }
  async function authorizeSubmit(uid, command, tx) {
    const rights=await permissions.get(uid,tx);
    if(rights.scheduleDraft || rights.scheduleEdit) return;
    const capability=rights.scheduleOwnDraft?'scheduleOwnDraft':'scheduleOwnEdit';
    const own=await identity.read(uid,tx,capability);
    const match=value=>typeof value==='string'&&value.trim().normalize('NFC').toLowerCase()===own.normalizedNick;
    if(command.operation==='save'&&(command.entry.kind!=='live'||!match(command.entry.nick)))
      throw new HttpsError('permission-denied','Du darfst nur eigene Sendungen einreichen.');
    if(command.id){
      const ref=db.doc('publicSchedules/'+command.week), snapshot=tx?await tx.get(ref):await ref.get();
      const entries=snapshot.data()?.entries;
      const found=Array.isArray(entries)&&entries.find(entry=>String(entry.id)===command.id || Number.isInteger(entry.id)&&`mw_${command.week.replaceAll('-','')}_${entry.id}`===command.id);
      if(!found||!match(found.moderator))throw new HttpsError('permission-denied','Du darfst nur eigene Sendungen einreichen.');
    }
  }
  async function authorizeReview(uid, command, tx) {
    if(!(await permissions.get(uid,tx)).scheduleEdit)throw new HttpsError('permission-denied','Für die Freigabe des Sendeplans ist dein Konto nicht freigegeben.');
  }
  async function apply(command,author,tx) {
    const rights=await permissions.get(author,tx);
    const ownOnly=!rights.scheduleDraft&&!rights.scheduleEdit;
    const actor={uid:author,ownOnly,...(ownOnly?{ownCapability:rights.scheduleOwnDraft?'scheduleOwnDraft':'scheduleOwnEdit'}:{})};
    await save(command,actor,command.operation==='save'?mondayOfDate(command.entry.date):command.week,tx);
  }
  async function describe(command) {
    const snapshot=await db.doc('publicSchedules/'+command.week).get(),data=snapshot.data();
    const entry=Array.isArray(data?.entries)&&data.entries.find(item=>String(item.id)===command.id || Number.isInteger(item.id)&&`mw_${command.week.replaceAll('-','')}_${item.id}`===command.id);
    return {revision:data?.revision||0,entry:entry?{date:entry.date,start:entry.start,end:entry.end,moderator:entry.moderator,topic:entry.topic}:null};
  }
  return {validate,authorizeSubmit,authorizeReview,apply,describe};
}
module.exports={createScheduleReview};
