"use strict";
const { bumpTeam } = require('./page-content');
const { richText, richPlain, fromPlain } = require('./content-contract');
const PHOTO_PATH = /^team-profiles\/[a-zA-Z0-9_-]{1,80}\/[a-f0-9-]{36}\.webp$/;

function createTeamReview({ db, Timestamp, HttpsError, permissions, identity, editor }) {
  const commandOf=value=>value.command||value;
  function validate(input) { return editor.normalize(input); }
  function validateStored(value) {
    if(!value||typeof value!=='object'||!value.command||!Object.hasOwn(value,'asset')) throw new HttpsError('failed-precondition','Der Teamentwurf ist unvollständig.');
    const c=value.command;
    const request={commandId:c.commandId,operation:c.operation,expectedRevision:c.expectedRevision,
      ...(c.operation==='saveProfile'?{profile:c.profile}:{profileId:c.profileId})};
    const normalized=editor.normalize(request);
    if(value.asset && (!PHOTO_PATH.test(value.asset.photoPath||'') || !value.asset.photoPath.startsWith('team-profiles/'+normalized.profileId+'/') || typeof value.asset.photo!=='string' || !value.asset.photo.includes(encodeURIComponent(value.asset.photoPath))))
      throw new HttpsError('failed-precondition','Das Entwurfsbild ist unvollständig.');
    return {command:normalized,asset:value.asset};
  }
  async function authorizeSubmit(uid, payload, tx) {
    const c=commandOf(payload), rights=await permissions.get(uid,tx);
    if(rights.teamDraft||rights.teamProfilesEdit)return;
    const capability=rights.teamOwnDraft?'teamOwnDraft':'teamOwnEdit';
    const own=await identity.read(uid,tx,capability);
    if(c.operation!=='saveProfile'||c.profileId!==own.profileId)throw new HttpsError('permission-denied','Du darfst nur dein eigenes Teamprofil einreichen.');
  }
  async function authorizeReview(uid,payload,tx) {
    if(!(await permissions.get(uid,tx)).teamProfilesEdit)throw new HttpsError('permission-denied','Für die Freigabe von Teamprofilen ist dein Konto nicht freigegeben.');
  }
  async function prepare(c) {
    const asset=c.profile?.photo.startsWith('data:')?await editor.preparePhoto(c.profile.photo,c.profileId):null;
    const command=asset?{...c,profile:{...c.profile,photo:''}}:c;
    return {command,asset};
  }
  async function cleanupPrepared(payload) { if(payload?.asset?.photoPath)await editor.removeAsset(payload.asset.photoPath); }
  async function cleanupAfterApproval(path) { if(path)await editor.removeAsset(path); }
  async function describe(value) {
    const c=commandOf(value),snapshot=await db.doc('editorialTeam/current').get(),data=snapshot.data()||{};
    const profiles=Array.isArray(data.profiles)?data.profiles:[];
    const profile=profiles.find(item=>item.id===c.profileId);
    return {revision:snapshot.exists?data.profileRevision:0,nick:profile?.nick||''};
  }
  async function apply(value,author,tx) {
    const c=value.command, teamRef=db.doc('editorialTeam/current'), signalRef=db.doc('publicContent/revisions');
    const [snapshot,signal]=await Promise.all([tx.get(teamRef),tx.get(signalRef)]);
    const current=snapshot.exists?snapshot.data():{}, revision=snapshot.exists?current.profileRevision:0;
    if(!Number.isSafeInteger(revision)||!Number.isSafeInteger(snapshot.exists?current.contentRevision:0))throw new HttpsError('failed-precondition','Der gespeicherte Teamstand ist unvollständig. Es wurde nichts geändert.');
    if(revision!==c.expectedRevision)throw new HttpsError('aborted','Das Team wurde inzwischen geändert. Bitte reiche den Entwurf erneut ein.');
    const profiles=Array.isArray(current.profiles)?[...current.profiles]:[];
    const index=profiles.findIndex(p=>p.id===c.profileId), old=profiles[index];
    const rights=await permissions.get(author,tx);
    if(!rights.teamDraft&&!rights.teamProfilesEdit&&!old)throw new HttpsError('not-found','Das eigene Teamprofil ist nicht mehr vorhanden.');
    if(c.operation==='removeProfile'){
      if(!old)throw new HttpsError('not-found','Dieses Teamprofil wurde bereits entfernt.');
      profiles.splice(index,1);
    }else{
      if(index<0&&profiles.length>=50)throw new HttpsError('resource-exhausted','Es sind höchstens 50 Teammitglieder möglich.');
      if(profiles.some(p=>p.id!==c.profileId&&p.nick.toLocaleLowerCase('de')===c.profile.nick.toLocaleLowerCase('de')))
        throw new HttpsError('already-exists','Bitte verwende für jedes Mitglied einen eigenen Namen.');
      let asset=value.asset||{photo:'',photoPath:''};
      if(!value.asset&&c.profile.photo){
        if(!old||c.profile.photo!==old.photo||!PHOTO_PATH.test(old.photoPath||''))throw new HttpsError('invalid-argument','Das vorhandene Bild stimmt nicht mehr überein.');
        asset={photo:old.photo,photoPath:old.photoPath};
      }
      const profile={...c.profile,...asset};
      for(const [field,max] of [['about',1200],['music',300]]){
        const key=field+'Content';
        // Reine Textentwürfe behalten unveränderte Formatierung, sonst entsteht der strukturierte Text aus dem Klartext.
        if(!profile[key])profile[key]=old?.[key]&&profile[field]===old[field].trim()?richText(old[key],max):richText(fromPlain(profile[field]),max);
        profile[field]=richPlain(profile[key]);
      }
      if(index<0)profiles.push(profile);else profiles[index]=profile;
    }
    const oldPhotoPath=old?.photoPath&&old.photoPath!==profiles.find(p=>p.id===c.profileId)?.photoPath?old.photoPath:'';
    const contentRevision=bumpTeam(tx,db,signal,snapshot.exists?current.contentRevision:0);
    tx.set(teamRef,{...(snapshot.exists?{}:{source:'firebase',revision:0,moderators:[]}),profiles,profileRevision:revision+1,contentRevision,profilesUpdatedAt:Timestamp.now()},{merge:true});
    return oldPhotoPath;
  }
  return {validate,validateStored,authorizeSubmit,authorizeReview,prepare,cleanupPrepared,cleanupAfterApproval,apply,describe};
}
module.exports={createTeamReview};
