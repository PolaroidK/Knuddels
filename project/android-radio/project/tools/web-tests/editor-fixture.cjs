const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {expect}=require('@playwright/test');
// Der Server meldet jedes Seitenrecht ausdrücklich; homepageEdit allein gewährt keine Seitentexte mehr.
const PAGE_EDIT=Object.freeze({pageStartEdit:true,pageTeamEdit:true,pageWishEdit:true,pageScheduleEdit:true,pageHistoryEdit:true,pageChartsEdit:true});
async function editorFixture(context,{visibilitySnapshot=true,capabilities=null,manageModerators=null,ownProfileId=null,ownNick=null}={}){
  const contract=await import(pathToFileURL(path.resolve(__dirname,'../../firebase/hosting/preview/content-contract.generated.mjs')).href);
  const errors=[],outside=[],writes=[];context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());
  const pages=Object.fromEntries(contract.PAGE_IDS.map(id=>[id,contract.publicPage(id,null)]));
  const team={ready:true,revision:1,profileRevision:1,contentRevision:1,moderators:[{nick:'MaraDJ'},{nick:'JonasDJ'}],profiles:[
    {id:'mara',nick:'Mara',functions:['Moderator'],gender:'female',about:'Musik für deinen Feierabend.',music:'Pop und Rock',aboutContent:contract.fromPlain('Musik für deinen Feierabend.'),musicContent:contract.fromPlain('Pop und Rock'),photo:''},
    {id:'jonas',nick:'Jonas',functions:['Redakteur'],gender:'male',about:'Musikgeschichten aus dem Studio.',music:'Klassiker',photo:''}]};
  const weeks=new Map(),failures=new Set(),held=new Map(),lost=new Set(),commands=new Map(),requests=[],responses=new Map(),submissions=[];let failSave=false,gate,visible=true;
  function week(id){if(!weeks.has(id))weeks.set(id,{ready:true,week:id,revision:4,entries:[{id:'show-a',date:today,kind:'live',timing:'fixed',start:'12:00',end:'14:00',moderator:'MaraDJ',topic:'Musik am Mittag'}]});return weeks.get(id);}
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith('/firebase-client.js'))return route.fulfill({contentType:'text/javascript',body:`
      let user={uid:'guest',isAnonymous:true};const listeners=new Set();
      const client={db:{},auth:{get currentUser(){return user;}},ensureAnonymousUser:async()=>user,
        onUserChanged:fn=>{listeners.add(fn);fn(user);return()=>listeners.delete(fn);},
        signInEditor:async(email,password)=>{if(password!=='Testpasswort')throw{code:'auth/invalid-credential'};user={uid:email.toLowerCase(),email,displayName:({'alex.klewer@example.invalid':'Alex','yves.klewer@example.invalid':'Yves'})[email.toLowerCase()]||'Redaktion',isAnonymous:false,emailVerified:true};for(const fn of listeners)fn(user);return{user};},
        signOut:async()=>{user={uid:'guest',isAnonymous:true};for(const fn of listeners)fn(user);},
        callable:name=>async payload=>{const response=await fetch('/preview/inline-editor-test/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:user.email||'',payload:payload||{}})});const data=await response.json();if(data.error)throw data.error;return{data};}};
      export async function getRadioFirebaseClient(){return client;}`});
    if(url.pathname.endsWith('/firebase-firestore.js'))return route.fulfill({contentType:'text/javascript',body:`
      export const getFirestore=()=>({}),doc=(db,...parts)=>({path:parts.join('/')}),collection=(db,...parts)=>({path:parts.join('/')}),query=x=>x,orderBy=()=>null,limit=()=>null;
      export function onSnapshot(ref,next,handler){if(typeof next!=='function')next=handler;if(ref.path==='appearanceSettings/current'){window.inlineAppearanceSignal=appearance=>next({exists:()=>appearance!==null,data:()=>({appearance}),metadata:{}});window.inlineAppearanceSignal(null);}else if(ref.path?.endsWith('wishStatuses'))next({docs:[]});else if(ref.path==='listenerChartSettings/homepage'){window.inlineVisibilitySignal=(visible,metadata={})=>next({exists:()=>true,data:()=>({visible}),metadata});${visibilitySnapshot?"window.inlineVisibilitySignal(true);":""}}else if(ref.path?.startsWith('accountPermissions/')){window.inlinePermissionSignal=value=>next({exists:()=>true,data:()=>({revision:value})});window.inlinePermissionSignal(1);}else{window.inlineRevisionSignal=value=>next({exists:()=>true,data:()=>value});next({exists:()=>false});}return()=>{};}`});
    if(url.hostname==='127.0.0.1'&&url.pathname.startsWith('/preview/inline-editor-test/')){
      const name=url.pathname.split('/').pop(),{email,payload}=route.request().postDataJSON(),lower=email.toLowerCase();
      const role=['admin@example.invalid','alex.klewer@example.invalid'].includes(lower)?'admin':['editor@example.invalid','yves.klewer@example.invalid'].includes(lower)?'scheduleEditor':null;
      const denied=()=>route.fulfill({json:{error:{code:'functions/permission-denied',message:'Nicht berechtigt'}}});
      requests.push({name,payload:structuredClone(payload)});
      if(held.has(name)){const wait=held.get(name);held.delete(name);await wait;}
      if(failures.has(name))return route.fulfill({json:{error:{code:'functions/unavailable',message:'Testverbindung unterbrochen.'}}});
      if(responses.has(name)){const result=responses.get(name);responses.delete(name);return route.fulfill({json:result});}
      const mutation=['savePageContent','submitModeratorChange','submitScheduleChange'].includes(name);
      if(mutation&&(!role||(name!=='submitScheduleChange'&&role!=='admin')))return denied();
      const commandKey=mutation?[lower,name,payload.commandId].join('|'):null,signature=JSON.stringify(payload);
      if(commandKey&&commands.has(commandKey)){const stored=commands.get(commandKey);if(stored.signature!==signature)return route.fulfill({json:{error:{code:'functions/already-exists',message:'Der Auftrag wurde mit anderem Inhalt verwendet.'}}});return route.fulfill({json:{...stored.result,replayed:true}});}
      let result;
      if(name==='getScheduleEditorAccess')result={allowed:capabilities?capabilities.scheduleEdit===true||capabilities.scheduleDraft===true||(capabilities.scheduleOwnEdit===true||capabilities.scheduleOwnDraft===true)&&!!ownNick:!!role,role,moderatorOptions:ownNick?[ownNick]:team.moderators.map(value=>value.nick),...(ownNick?{ownOnly:true,ownNick}:{}),...(capabilities&&!capabilities.scheduleEdit&&(capabilities.scheduleDraft||capabilities.scheduleOwnDraft&&!capabilities.scheduleOwnEdit)?{draftOnly:true}:{})};
      else if(name==='getModeratorEditorAccess')result={allowed:role==='admin',role:role==='admin'?'admin':null,
        canManageModerators:manageModerators??(capabilities?false:role==='admin'),ownProfileId,capabilities:capabilities||{scheduleEdit:!!role,homepageEdit:role==='admin',...(role==='admin'?PAGE_EDIT:{}),designManage:role==='admin',teamProfilesEdit:role==='admin',chartsView:role==='admin',chartsManage:role==='admin'}};
      else if(name==='getPublicPageContent')result=pages[payload.pageId];
      else if(name==='submitEditorialDraft'){submissions.push({id:payload.id,kind:payload.kind,payload:payload.payload,own:true,canReview:false});result={id:payload.id,state:'pending'};}
      else if(name==='listEditorialDrafts')result={items:submissions.map(item=>({...item,canReview:item.kind==='page'?capabilities?.[{start:'pageStartEdit',team:'pageTeamEdit',wunschbox:'pageWishEdit',sendeplan:'pageScheduleEdit',historie:'pageHistoryEdit',hoerercharts:'pageChartsEdit'}[item.payload.pageId]]===true:item.kind==='team'?capabilities?.teamProfilesEdit===true:capabilities?.scheduleEdit===true})),nextCursor:null};
      else if(name==='reviewEditorialDraft'){const index=submissions.findIndex(item=>item.id===payload.id);if(index>=0)submissions.splice(index,1);result={id:payload.id,state:payload.decision==='approve'?'approved':'rejected'};}
      else if(name==='getPublicTeam')result=team;
      else if(name==='getPublicSchedule')result=week(payload.week);
      else if(name==='getSongRatingSettings')result={visible};
      else if(name==='getRecentSongRatings')result={month:'2026-11',songs:[]};
      else if(name==='getSongRatingMonths'){if(role!=='admin')return denied();result={months:['2026-11']};}
      else if(name==='getMonthlySongRatings'){if(role!=='admin')return denied();result={month:'2026-11',rows:[],totalVotes:0,closed:false};}
      else if(name==='setSongRatingVisibility'){if(role!=='admin')return denied();visible=payload.visible;writes.push({name,payload});result={saved:true,visible};}
      else if(name==='savePageContent'){
        if(role!=='admin')return denied();if(gate){const wait=gate;gate=null;await wait;}
        if(failSave)return route.fulfill({json:{error:{code:'functions/unavailable',message:'Testverbindung unterbrochen.'}}});
        const current=pages[payload.pageId];if(current.revision!==payload.expectedRevision)return route.fulfill({json:{error:{code:'functions/aborted',message:'Diese Texte wurden inzwischen geändert. Bitte verwerfen und neu laden.'}}});
        pages[payload.pageId]={...contract.pageContent(payload.pageId,payload.content),pageId:payload.pageId,revision:current.revision+1};writes.push({name,payload});result={saved:true,pageId:payload.pageId,revision:current.revision+1};
      }else if(name==='submitModeratorChange'){
        if(role!=='admin')return denied();
        const profile=payload.operation==='saveProfile'||payload.operation==='removeProfile';const revision=profile?team.profileRevision:team.revision;
        if(payload.expectedRevision!==revision)return route.fulfill({json:{error:{code:'functions/aborted',message:'Das Profil wurde inzwischen geändert. Bitte verwerfen und neu laden.'}}});
        if(payload.operation==='saveProfile'){team.profiles=team.profiles.filter(item=>item.id!==payload.profile.id);team.profiles.push(payload.profile);team.profileRevision++;team.contentRevision++;}
        else if(payload.operation==='removeProfile'){team.profiles=team.profiles.filter(item=>item.id!==payload.profileId);team.profileRevision++;team.contentRevision++;}
        else if(payload.operation==='add'){team.moderators.push({nick:payload.nick});team.revision++;}
        writes.push({name,payload});result={state:'applied'};
      }else if(name==='submitScheduleChange'){
        if(!role)return denied();const current=week(payload.week);
        if(current.revision!==payload.expectedRevision)return route.fulfill({json:{error:{code:'functions/aborted',message:'Der Sendeplan wurde inzwischen geändert. Bitte verwerfen und neu laden.'}}});
        const entries=current.entries.filter(item=>item.id!==payload.id);if(payload.operation==='save')entries.push({...payload.entry,id:payload.id||'new-show',moderator:payload.entry.nick});current.entries=entries;current.revision++;writes.push({name,payload});result={commandId:payload.commandId,saved:true,state:'applied',delivery:'public-json',firebaseRevision:current.revision};
      }else if(name==='getScheduleChangeStatus'||name==='getModeratorChangeStatus')result={state:'applied',resultMessage:'Änderung übernommen.'};
      else return route.fulfill({json:{error:{code:'functions/not-found',message:'Unbekannter Testaufruf.'}}});
      if(commandKey)commands.set(commandKey,{signature,result:structuredClone(result)});
      if(lost.has(name)){lost.delete(name);return route.abort('failed');}
      return route.fulfill({json:structuredClone(result)});
    }
    if(url.hostname==='127.0.0.1')return route.continue();
    if(url.pathname.endsWith('/getPublicStationState'))return route.fulfill({json:{updatedAt:Date.now(),wishboxOpen:true,onAir:true,moderatorNick:'MaraDJ',topic:'Musik am Mittag'}});
    if(url.href==='https://mischwerk.sp.radio.fm/statistics?json=1')return route.fulfill({json:{totalstreams:1,activestreams:1,streams:[{id:1,streampath:'/stream',serverurl:'https://mischwerk.spcast.eu',streamstatus:1,backupstatus:0,songtitle:'Beispielband - Abendlicht'}]}});
    if(url.pathname.endsWith('/history.json'))return route.fulfill({json:[]});if(url.pathname.endsWith('/whoIsLive.php'))return route.fulfill({body:'autodj'});
    outside.push(url.origin+url.pathname);return route.abort();
  });
  return {pages,team,weeks,writes,requests,week,permissions:value=>capabilities=value,visibility:value=>visible=value,failSave:value=>failSave=value,fail:(name,value)=>value?failures.add(name):failures.delete(name),respondOnce:(name,value)=>responses.set(name,value),loseNext:name=>lost.add(name),holdNext:name=>{let release;held.set(name,new Promise(resolve=>release=resolve));return()=>release();},holdSave:()=>{let release;gate=new Promise(resolve=>release=resolve);return()=>release();},verify:()=>{expect(errors).toEqual([]);expect(outside).toEqual([]);}};
}
async function login(page,email='ALEX.KLEWER@example.invalid'){
  await expect(page.locator('body')).not.toHaveAttribute('inert');
  await page.keyboard.press('Control+Backquote');await page.locator('#editor-email').fill(email);await page.locator('#editor-password').fill('Testpasswort');await page.locator('#editor-login-form button[type=submit]').click();await expect(page.locator('#editor-drawer')).toHaveAttribute('aria-hidden','true');await expect(page.locator('body')).toHaveAttribute('data-editor-role',/admin|scheduleEditor/);
}
async function openEditing(page){
  if(await page.locator('body').getAttribute('data-editor-mode')==='preview')await page.keyboard.press('Escape');
  else if(await page.locator('#editor-edit').isVisible())await page.locator('#editor-edit').click();
  else if(await page.locator('.schedule-entry-edit:not([hidden])').count())await page.locator('.schedule-entry-edit:not([hidden])').first().click();
  else await page.locator('#schedule-add').click();
  await expect(page.locator('body')).toHaveAttribute('data-editor-mode','edit');
}
module.exports={editorFixture,login,openEditing,PAGE_EDIT};
