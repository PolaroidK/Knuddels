import { editorMay, permissionSignature, pagePermissionKeys, pageDraftPermissionKeys } from './editor-permissions.js';
import { PAGE_IDS, DEFAULT_PAGES, publicPage, pageContent, revisions, richPlain, fromPlain } from './content-contract.generated.mjs';
import { getRadioFirebaseClient } from './firebase-client.js';
import { isLocalTeamPreview } from './team-preview-data.js';
import { usesFirebaseEmulator, emulatorProject, allowsBrowserEditing } from './firebase-environment.js';
import { renderRich, richEditor } from './rich-content.js';
import { revisionLoader } from './content-refresh.mjs';
import { registerDrafts, openDrafts, editorBusy, draftsChanged, resumePage } from './editor-drafts.js';

const byId=id=>document.getElementById(id);
const targets={start:['#hero-title','.hero-copy > p'],team:['#team-title','.team-heading > p'],wunschbox:['#wunschbox-title','.wishbox-heading > p'],sendeplan:['#sendeplan-title','.schedule-head p'],historie:['#history-title','.history-head > p'],hoerercharts:['#charts-title','.charts-heading > p']};
const names={start:'Start',team:'Das Team',wunschbox:'Wunschbox',sendeplan:'Sendeplan',historie:'Historie',hoerercharts:'Chartstürmer'};
const demoKey='radio-mischwerk.page-content-demo.v1';
const cacheKey='radio-mischwerk.page-content-cache.v1.'+(usesFirebaseEmulator?emulatorProject:'firebase');
const values=new Map(PAGE_IDS.map(id=>[id,publicPage(id,null)])),fresh=new Set(),drafts=new Map(),modes=new Map(),messages=new Map(),saving=new Set(),discarding=new Set();
const toolbar=byId('editor-toolbar'),form=byId('page-content-form'),message=byId('page-content-message');
const textEdit=byId('editor-edit');
let client,stopSignal,interval,connecting=0,wanted=revisions(),previousRole=null,accessGeneration=0;
const role=()=>isLocalTeamPreview?document.body.dataset.previewRole:document.body.dataset.editorRole;
const mayEdit=(id=active())=>allowsBrowserEditing&&(editorMay(pagePermissionKeys[id])||editorMay(pageDraftPermissionKeys[id]));
const maySchedule=()=>allowsBrowserEditing&&editorMay('scheduleEdit');
const mayBegin=id=>allowsBrowserEditing&&(mayEdit(id)||id==='team'&&(editorMay('teamProfilesEdit')||editorMay('teamDraft')||(editorMay('teamOwnEdit')||editorMay('teamOwnDraft'))&&!!document.body.dataset.editorOwnProfile)||id==='sendeplan'&&maySchedule());
const active=()=>PAGE_IDS.includes(document.body.dataset.page)?document.body.dataset.page:'start';
const mode=()=>modes.get(active())||'view';
const pageBusy=id=>saving.has(id)||discarding.has(id);
const workspaceBusy=()=>active()==='team'?(editorBusy('team')||editorBusy('nick')):active()==='sendeplan'&&editorBusy('schedule');
registerDrafts('pages',()=>({busy:saving.size>0||discarding.size>0,drafts:[...drafts].filter(([,draft])=>draft.dirty).map(([id])=>({key:'page:'+id,label:names[id]+' · Seitentexte',busy:pageBusy(id),resume:()=>resumePage(id)}))}));
const draftIndex=document.createElement('details'),draftSummary=document.createElement('summary'),draftList=document.createElement('div');
draftIndex.id='editor-draft-index';draftIndex.className='editor-draft-index';draftList.className='editor-draft-list';draftIndex.append(draftSummary,draftList);form.querySelector('.editor-actions').append(draftIndex);
let draftIndexSignature='';
function renderDraftIndex(){
  const entries=openDrafts(),signature=JSON.stringify(entries.map(({key,label,busy})=>[key,label,!!busy]));
  draftIndex.hidden=!entries.length;draftSummary.textContent=`Entwürfe (${entries.length})`;
  if(signature===draftIndexSignature)return;draftIndexSignature=signature;draftList.replaceChildren(...entries.map(entry=>{const button=document.createElement('button');button.type='button';button.textContent=entry.label;button.disabled=!!entry.busy;button.addEventListener('click',()=>{const current=openDrafts().find(item=>item.key===entry.key);if(current&&!current.busy){draftIndex.open=false;current.resume();}});return button;}));
}
const previewAnnouncement=document.createElement('p');previewAnnouncement.className='editor-announcement';previewAnnouncement.setAttribute('role','status');document.body.append(previewAnnouncement);
byId('editor-preview').title='Eigene Vorschau ohne Bearbeitungsoberfläche. Mit Esc zurück zur Bearbeitung.';
byId('editor-preview').setAttribute('aria-description','Mit Escape kehrst du aus der Vorschau zur Bearbeitung zurück.');
const messageTimers=new Map();
function notify(text,id=active(),duration=0){
  clearTimeout(messageTimers.get(id));messageTimers.delete(id);
  messages.set(id,text);if(id===active())message.textContent=text;
  if(duration)messageTimers.set(id,setTimeout(()=>{messageTimers.delete(id);messages.delete(id);if(id===active())message.textContent='';},duration));
}
function readDemo(){const text=localStorage.getItem(demoKey);return text?JSON.parse(text):{};}
function contentOf(value){const {revision,pageId,...content}=value;return content;}
const welcomeBody=byId('welcome-body');welcomeBody.setAttribute('aria-label','Begrüßungstext');
const welcomeEditor=richEditor(welcomeBody,6000,()=>changed('start'));
welcomeBody.classList.add('inline-rich');
const welcomeToolbar=welcomeBody.previousElementSibling;
function editable(element,enabled,label){
  element.classList.toggle('editor-inline',enabled);
  if(enabled){element.contentEditable='plaintext-only';element.setAttribute('role','textbox');element.setAttribute('aria-label',label);}
  else{element.removeAttribute('contenteditable');element.removeAttribute('role');element.removeAttribute('aria-label');}
}
function renderPage(id,value){
  const [heading,intro]=targets[id].map(selector=>document.querySelector(selector));
  if(id!=='start'||value.heading!==DEFAULT_PAGES.start.heading)heading.textContent=value.heading;
  else{heading.replaceChildren(document.createTextNode('Die Mischung '));const accent=document.createElement('span');accent.textContent='macht’s.';heading.append(accent);}
  intro.textContent=value.intro;
  if(id==='start'){byId('welcome-heading').textContent=value.welcomeHeading||'';renderRich(welcomeBody,value.welcomeContent||fromPlain(''));}
}
function paint(id){renderPage(id,mayEdit(id)&&drafts.has(id)?drafts.get(id).content:values.get(id));}
function update(){
  const id=active(),admin=mayEdit(),canSchedule=maySchedule(),canArea=mayBegin(id),editing=mode()==='edit',draft=drafts.get(id),adminPage=['auswertung','designs'].includes(document.body.dataset.page);
  toolbar.hidden=!canArea||adminPage||mode()==='preview';toolbar.dataset.mode=mode();
  byId('editor-page-name').textContent=names[id];byId('editor-greeting').textContent=document.body.dataset.editorName==='Redaktionsvorschau'?'Redaktionsvorschau':document.body.dataset.editorName?`Willkommen, ${document.body.dataset.editorName}!`:'Redaktion';
  const textParent=document.querySelector(targets[id][1]).parentElement;
  if(textEdit.parentElement!==textParent)textParent.append(textEdit);
  textEdit.hidden=adminPage||!admin||mode()==='preview'||!!draft;
  textEdit.textContent='Seitentexte bearbeiten';
  byId('editor-preview').hidden=adminPage||!editing;
  byId('page-content-editor').hidden=adminPage||!admin||!draft;
  const busy=pageBusy(id)||workspaceBusy();
  byId('content-save').disabled=!draft?.dirty||busy||(!isLocalTeamPreview&&!fresh.has(id));
  byId('content-save').textContent=isLocalTeamPreview||editorMay(pagePermissionKeys[id])?'Speichern':'Zur Freigabe einreichen';
  byId('content-discard').disabled=busy;
  for(const buttonId of ['editor-edit','editor-preview','team-edit-new','schedule-add'])byId(buttonId).disabled=busy;
  byId('team-edit-new').hidden=!(allowsBrowserEditing&&(editorMay('teamProfilesEdit')||editorMay('teamDraft'))&&id==='team'&&mode()!=='preview');
  byId('schedule-add').hidden=!(canSchedule&&id==='sendeplan'&&mode()!=='preview');
  form.setAttribute('aria-busy',String(busy));message.textContent=messages.get(id)||'';renderDraftIndex();
  document.body.dataset.editorMode=canArea&&!adminPage?mode():'view';
  document.body.dataset.editorDirectSchedule=String(!adminPage&&id==='sendeplan'&&canSchedule&&mode()!=='preview');
  for(const pageId of PAGE_IDS){const enabled=!adminPage&&admin&&pageId===id&&editing&&!!draft&&!busy;const [heading,intro]=targets[pageId].map(selector=>document.querySelector(selector));editable(heading,enabled,'Überschrift bearbeiten');editable(intro,enabled,'Einleitung bearbeiten');}
  const welcomeValue=admin&&drafts.has('start')?drafts.get('start').content:values.get('start');
  const welcomeEditing=!adminPage&&admin&&id==='start'&&editing&&!!draft;
  const hasWelcome=!!(welcomeValue.welcomeHeading||richPlain(welcomeValue.welcomeContent||fromPlain('')).trim());
  byId('page-welcome').hidden=adminPage||id!=='start'||(!hasWelcome&&!welcomeEditing);
  byId('welcome-heading').hidden=!welcomeValue.welcomeHeading&&!welcomeEditing;
  byId('welcome-heading').dataset.placeholder='Begrüßungsüberschrift (optional)';
  welcomeBody.dataset.placeholder='Begrüßungstext (optional)';
  editable(byId('welcome-heading'),welcomeEditing&&!pageBusy('start'),'Begrüßungsüberschrift bearbeiten');
  welcomeEditor.disabled(!welcomeEditing||pageBusy('start'));welcomeToolbar.hidden=!welcomeEditing;
  welcomeBody.classList.toggle('editor-inline',welcomeEditing);
  if(!welcomeEditing){welcomeBody.removeAttribute('role');welcomeBody.removeAttribute('aria-disabled');}
  else{welcomeBody.setAttribute('role','textbox');welcomeBody.setAttribute('aria-label','Begrüßungstext');}
  document.body.dataset.welcomeVisible=String(hasWelcome||welcomeEditing);
  window.dispatchEvent(new CustomEvent('radio:editingchange',{detail:{page:id,mode:canArea&&!adminPage?mode():'view',role:role()||null}}));
}
function begin(texts=true){
  if(!allowsBrowserEditing||pageBusy(active())||workspaceBusy()||!mayBegin(active()))return;
  const id=active();if(texts&&mayEdit()&&!drafts.has(id))drafts.set(id,{content:structuredClone(contentOf(values.get(id))),revision:values.get(id).revision,dirty:false,command:null});
  modes.set(id,'edit');paint(id);update();
  if(texts&&mayEdit())document.querySelector(targets[id][0]).focus({preventScroll:true});
}
function changed(id){
  if(!mayEdit()||pageBusy(id)||workspaceBusy()||active()!==id||mode()!=='edit')return;
  const draft=drafts.get(id);if(!draft)return;
  const [heading,intro]=targets[id].map(selector=>document.querySelector(selector));
  draft.content.heading=heading.innerText.replace(/[\r\n]+/g,' ');draft.content.intro=intro.innerText;
  if(id==='start'){draft.content.welcomeHeading=byId('welcome-heading').innerText.replace(/[\r\n]+/g,' ');try{draft.content.welcomeContent=welcomeEditor.get();}catch(error){notify(error.message);draft.dirty=true;return;}}
  draft.dirty=true;draft.command=null;notify('Entwurf – noch nicht gespeichert.');
  byId('content-save').disabled=saving.has(id)||(!isLocalTeamPreview&&!fresh.has(id));
  renderDraftIndex();
}
for(const [id,selectors] of Object.entries(targets))for(const [index,selector] of selectors.entries()){
  const element=document.querySelector(selector);element.addEventListener('input',()=>changed(id));
  element.addEventListener('keydown',event=>{if(index===0&&event.key==='Enter'&&element.isContentEditable)event.preventDefault();});
  element.addEventListener('paste',event=>{if(!element.isContentEditable)return;event.preventDefault();document.execCommand('insertText',false,event.clipboardData.getData('text/plain').replace(index===0?/[\r\n]+/g:/\r\n?/g,index===0?' ':'\n'));});
}
byId('welcome-heading').addEventListener('input',()=>changed('start'));
byId('welcome-heading').addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.isContentEditable)event.preventDefault();});
byId('page-welcome').addEventListener('rich:error',event=>notify(event.detail));
function apply(id,value){
  const old=values.get(id);if(old&&old.revision>value.revision)return;
  values.set(id,value);fresh.add(id);const draft=drafts.get(id);
  if(draft&&mayEdit(id)){
    if(!draft.dirty&&!saving.has(id)){draft.content=structuredClone(contentOf(value));draft.revision=value.revision;paint(id);}
    else if(value.revision>draft.revision&&!saving.has(id))notify('Diese Texte wurden inzwischen geändert. Dein Entwurf bleibt erhalten. Bitte verwerfen und neu laden.',id);
  }else renderPage(id,value);
  if(!isLocalTeamPreview)try{localStorage.setItem(cacheKey,JSON.stringify(Object.fromEntries(values)));}catch{/* Die öffentliche Seite bleibt ohne Cache bedienbar. */}
  update();
}
async function load(id){
  if(isLocalTeamPreview)return publicPage(id,readDemo()[id]||null);
  client ||= await getRadioFirebaseClient();if(!client)throw new Error('Die Firebase-Verbindung ist nicht verfügbar.');
  const result=(await client.callable('getPublicPageContent')({pageId:id})).data;
  if(result?.pageId!==id)throw new Error('Die Antwort gehört nicht zu dieser Seite.');return publicPage(id,result);
}
const refresh=revisionLoader({load,apply});
function reconcile(){if(document.hidden)return;refresh(active(),wanted.pages[active()]).catch(()=>{if(mayEdit())notify('Die Texte konnten nicht neu geladen werden. Dein Entwurf bleibt erhalten.');});if(active()==='team'&&!isLocalTeamPreview)window.dispatchEvent(new Event('radio:team-refresh'));}
async function connect(){
  const generation=++connecting;stopSignal?.();stopSignal=null;clearInterval(interval);interval=null;
  if(document.hidden)return;reconcile();interval=setInterval(reconcile,10000);if(isLocalTeamPreview)return;
  try{client ||= await getRadioFirebaseClient();if(!client||generation!==connecting)return;
    const {doc,onSnapshot}=await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js');if(generation!==connecting||document.hidden)return;
    stopSignal=onSnapshot(doc(client.db,'publicContent','revisions'),snapshot=>{try{const next=revisions(snapshot.exists()?snapshot.data():{});for(const id of PAGE_IDS)wanted.pages[id]=Math.max(wanted.pages[id],next.pages[id]);wanted.team=Math.max(wanted.team,next.team);reconcile();}catch{/* Fehler löschen keinen bestätigten Stand. */}},()=>{if(generation===connecting)setTimeout(()=>{if(!document.hidden&&generation===connecting)connect();},2000);});
  }catch{/* Der bestehende Abgleich bleibt aktiv. */}
}
function access(){
  const next=(role()||'')+':'+permissionSignature();if(next!==previousRole){accessGeneration++;if(previousRole!==null){drafts.clear();modes.clear();messages.clear();for(const timer of messageTimers.values())clearTimeout(timer);messageTimers.clear();for(const id of PAGE_IDS)renderPage(id,values.get(id));}previousRole=next;}
  update();reconcile();
}
textEdit.addEventListener('click',()=>begin(true));
window.addEventListener('radio:editor-begin-workspace',()=>begin(false));
function preview(){if(!allowsBrowserEditing||pageBusy(active())||workspaceBusy()||!mayBegin(active()))return;modes.set(active(),'preview');paint(active());update();previewAnnouncement.textContent='Deine Vorschau. Mit Esc zurück zur Bearbeitung. Es wurde nichts gespeichert.';}
byId('editor-preview').addEventListener('click',preview);window.addEventListener('radio:editor-preview-request',preview);
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&mode()==='preview'&&document.body.dataset.drawerOpen!=='true'&&!document.querySelector('dialog[open]')){event.preventDefault();event.stopImmediatePropagation();previewAnnouncement.textContent='';begin(drafts.has(active()));}},true);
window.addEventListener('radio:editor-resume',event=>{const id=event.detail?.pageId;if(!PAGE_IDS.includes(id)||!allowsBrowserEditing||!mayBegin(id)||pageBusy(id))return;modes.set(id,'edit');window.dispatchEvent(new CustomEvent('radio:editor-navigate',{detail:{pageId:id}}));paint(id);update();});
byId('content-discard').addEventListener('click',async()=>{
  const id=active(),generation=accessGeneration;if(!mayEdit()||pageBusy(id)||workspaceBusy())return;
  discarding.add(id);notify('Gespeicherten Stand laden …',id);update();
  try{await refresh(id,wanted.pages[id]);if(generation!==accessGeneration)return;if(values.get(id).revision<wanted.pages[id])throw new Error('revision_pending');drafts.delete(id);modes.set(id,'view');renderPage(id,values.get(id));notify('Entwurf verworfen.',id,4000);}catch{if(generation===accessGeneration)notify('Der Entwurf bleibt erhalten. Erneut laden ist gerade nicht möglich.',id);}finally{discarding.delete(id);update();}
});
form.addEventListener('submit',async event=>{
  event.preventDefault();const id=active(),draft=drafts.get(id),generation=accessGeneration;
  if(!mayEdit()||!draft?.dirty||pageBusy(id)||workspaceBusy())return;
  let content;try{content=pageContent(id,draft.content);}catch(error){notify(error.message);return;}
  const payload={pageId:id,expectedRevision:draft.revision,content};const key=JSON.stringify(payload);
  if(!draft.command||draft.command.key!==key)draft.command={key,payload:{...payload,commandId:crypto.randomUUID()}};
  saving.add(id);notify('Wird gespeichert …',id);update();
  try{
    if(isLocalTeamPreview){const stored=readDemo(),current=publicPage(id,stored[id]||null);if(current.revision!==draft.revision)throw new Error('Diese Texte wurden inzwischen geändert. Bitte verwerfen und neu laden.');const next={...content,revision:current.revision+1};stored[id]=next;localStorage.setItem(demoKey,JSON.stringify(stored));apply(id,publicPage(id,next));}
    else{client ||= await getRadioFirebaseClient();if(!editorMay(pagePermissionKeys[id])){
      const result=(await client.callable('submitEditorialDraft')({id:draft.command.payload.commandId,kind:'page',payload})).data;
      if(result?.state!=='pending')throw new Error('Die Einreichung wurde nicht bestätigt.');
    }else{const result=(await client.callable('savePageContent')(draft.command.payload)).data;if(result?.saved!==true||result.pageId!==id)throw new Error('Die Speicherung wurde nicht bestätigt.');wanted.pages[id]=Math.max(wanted.pages[id],result.revision);await refresh(id,result.revision);if(values.get(id).revision<result.revision)throw new Error('Gespeichert, aber noch nicht neu geladen. Bitte erneut versuchen.');}}
    if(generation!==accessGeneration)return;drafts.delete(id);modes.set(id,'view');renderPage(id,values.get(id));notify(isLocalTeamPreview?'Texte lokal gespeichert.':editorMay(pagePermissionKeys[id])?'Texte gespeichert.':'Zur Freigabe eingereicht.',id,4000);
  }catch(error){if(generation===accessGeneration)notify(error instanceof TypeError?'Die Speicherung konnte nicht bestätigt werden. Dein Entwurf bleibt erhalten. Bitte erneut versuchen.':error.message||'Die Texte konnten nicht gespeichert werden.',id);}
  finally{saving.delete(id);update();}
});
try{const stored=JSON.parse(localStorage.getItem(isLocalTeamPreview?demoKey:cacheKey)||'{}');for(const id of PAGE_IDS)if(stored[id]){const value=publicPage(id,stored[id]);values.set(id,value);renderPage(id,value);}}catch{/* Ungültige Caches ersetzen keine bestätigten Inhalte. */}
window.addEventListener('storage',event=>{if(isLocalTeamPreview&&event.key===demoKey)reconcile();});
window.addEventListener('online',connect);document.addEventListener('visibilitychange',connect);
window.addEventListener('radio:pagechange',()=>{paint(active());update();reconcile();});
window.addEventListener('radio:editor-access',access);new MutationObserver(access).observe(document.body,{attributes:true,attributeFilter:['data-preview-role','data-editor-role','data-editor-name']});
window.addEventListener('radio:draft-state',update);
access();connect();
