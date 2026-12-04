import { editorMay, pagePermissionKeys, pageDraftPermissionKeys } from './editor-permissions.js';
import { getRadioFirebaseClient } from './firebase-client.js';
import { allowsBrowserEditing } from './firebase-environment.js';
import { richPlain } from './content-contract.generated.mjs';

const button=document.getElementById('editor-submissions');
const dialog=document.createElement('dialog');dialog.className='editorial-review-dialog';
const title=document.createElement('h2');title.textContent='Eingereichte Entwürfe';
const status=document.createElement('p');status.setAttribute('role','status');
const list=document.createElement('div');
const more=document.createElement('button');more.type='button';more.className='panel-button panel-button-secondary';more.textContent='Weitere laden';more.hidden=true;
const close=document.createElement('button');close.type='button';close.className='panel-button panel-button-secondary';close.textContent='Schließen';close.addEventListener('click',()=>dialog.close());
dialog.append(title,status,list,more,close);document.body.append(dialog);
const labels={start:'Startseite',team:'Teamseite',wunschbox:'Wunschboxseite',sendeplan:'Sendeplanseite',historie:'Historienseite',hoerercharts:'Chartseite'};
const dateLabel=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')?new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z')):value;
let generation=0,nextCursor=null;
function failure(error){
  const code=error?.code||'';
  if(code.includes('aborted'))return 'Der veröffentlichte Stand hat sich geändert. Bitte den Entwurf erneut einreichen.';
  if(code.includes('permission-denied'))return 'Für diese Freigabe ist dein Konto nicht berechtigt.';
  if(code.includes('failed-precondition'))return 'Der Entwurf kann gerade nicht freigegeben werden. Bitte prüfe den aktuellen Stand.';
  return 'Die Entwürfe konnten nicht verarbeitet werden. Bitte versuche es erneut.';
}
function refreshAccess(){
  const may=allowsBrowserEditing&&['scheduleEdit','teamProfilesEdit','teamOwnEdit','teamDraft','teamOwnDraft',...Object.values(pagePermissionKeys),...Object.values(pageDraftPermissionKeys)].some(editorMay);
  button.hidden=!may;
  if(!may&&dialog.open){generation++;list.replaceChildren();dialog.close();}
}
async function load(cursor=null){
  const current=++generation;status.textContent='Entwürfe werden geladen …';more.hidden=true;if(!cursor)list.replaceChildren();
  try{
    const client=await getRadioFirebaseClient();if(!client)throw new Error('Die Verbindung ist nicht verfügbar.');
    const result=(await client.callable('listEditorialDrafts')(cursor?{cursor}:{})).data;
    if(current!==generation||!dialog.open)return;
    if(!Array.isArray(result.items))throw new Error('Die Entwürfe konnten nicht gelesen werden.');
    nextCursor=result.nextCursor||null;more.hidden=!nextCursor;
    status.textContent=result.items.length?'':nextCursor?'Weitere Entwürfe können geladen werden.':list.children.length?'':'Keine offenen Entwürfe.';
    for(const item of result.items){
      if(!['schedule','team'].includes(item.kind)&&(item.kind!=='page'||!Object.hasOwn(labels,item.payload?.pageId)))continue;
      const section=document.createElement('section'),heading=document.createElement('h3'),description=document.createElement('p');
      heading.textContent=(item.kind==='schedule'?'Sendeplan':item.kind==='team'?'Teamprofil':labels[item.payload.pageId])+(item.own?' · eigener Entwurf':'');
      const content=item.payload.content, entry=item.payload.entry;
      const profile=item.payload.command?.profile;
      const original=item.context?.entry, gender={female:'Weiblich',male:'Männlich',unspecified:'Keine Angabe'}[profile?.gender];
      description.textContent=item.kind==='schedule' ? (item.payload.operation==='delete'?`Sendung entfernen: ${[dateLabel(original?.date),original?.moderator,original?.topic].filter(Boolean).join(' · ')||'Sendung nicht mehr vorhanden'}`: [dateLabel(entry?.date),entry?.start+'–'+entry?.end,entry?.nick,entry?.topic].filter(Boolean).join(' · ')) : item.kind==='team' ? (item.payload.command?.operation==='removeProfile'?`Profil ${item.context?.nick||'nicht mehr vorhanden'} entfernen`:[profile?.nick,profile?.functions?.join(' · '),gender,profile?.about,profile?.music].filter(Boolean).join('\n\n')) : [content?.heading,content?.intro,content?.welcomeHeading,content?.welcomeContent?richPlain(content.welcomeContent):''].filter(Boolean).join('\n\n');description.style.whiteSpace='pre-wrap';
      section.append(heading,description);
      const photo=item.kind==='team'&&item.payload.asset?.photo;
      if(photo){const img=document.createElement('img');img.src=photo;img.alt='Eingereichtes Profilbild';img.style.maxWidth='180px';section.append(img);}
      const expected=item.kind==='team'?item.payload.command?.expectedRevision:item.payload.expectedRevision;
      const stale=Number.isSafeInteger(item.context?.revision)&&item.context.revision!==expected;
      if(stale){const notice=document.createElement('p');notice.textContent='Der veröffentlichte Stand hat sich geändert. Dieser Entwurf muss erneut eingereicht werden.';section.append(notice);}
      if(item.canReview){
        for(const [decision,label] of [['approve','Freigeben'],['reject','Ablehnen']]){
          const action=document.createElement('button');action.type='button';action.className='panel-button panel-button-secondary';action.textContent=label;
          if(decision==='approve'&&stale)action.disabled=true;
          action.addEventListener('click',async()=>{action.disabled=true;status.textContent='Wird bearbeitet …';try{
            await client.callable('reviewEditorialDraft')({id:item.id,decision});await load();
          }catch(error){status.textContent=failure(error);action.disabled=false;}});
          section.append(action);
        }
      }
      list.append(section);
    }
  }catch(error){if(current===generation)status.textContent=failure(error);}
}
button.addEventListener('click',()=>{dialog.showModal();load();});
more.addEventListener('click',()=>{if(nextCursor)load(nextCursor);});
dialog.addEventListener('close',()=>{generation++;list.replaceChildren();});
window.addEventListener('radio:editor-access',()=>{generation++;list.replaceChildren();refreshAccess();if(dialog.open)load();});
window.addEventListener('radio:demo-access',refreshAccess);refreshAccess();
