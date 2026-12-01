// Autorisierter Startstand aus derselben Quelle wie die Android-Ansichtsbeispiele.
const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { createHomepagePreviewSnapshot } = require('./export-android-preview.cjs');
const root = path.resolve(__dirname, '../..'), work = path.join(root, '../../build/android-radio/firebase-preview-data');
const base = 'projects/radio-mischwerk/databases/(default)/documents';
function encode(value) {
  if (value === null) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (Number.isSafeInteger(value)) return { integerValue: String(value) };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  if (value && typeof value === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k,v]) => [k,encode(v)])) } };
  throw new Error('Ungültiger Startstand.');
}
function decode(value) {
  for (const key of ['stringValue','booleanValue','timestampValue']) if (key in value) return value[key];
  if ('integerValue' in value) return Number(value.integerValue);
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decode);
  if ('mapValue' in value) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([k,v]) => [k,decode(v)]));
  throw new Error('Unbekannter Firestore-Wert.');
}
const fields = data => encode(data).mapValue.fields;
function makePlan(snapshot, existing, clock = new Date().toISOString()) {
  const writes = [], profiles = snapshot.team.profiles;
  if (!Array.isArray(profiles) || profiles.length !== 2 || profiles.some(p => !p.id || !p.nick || p.photo)) throw new Error('Unerwartete Profilvorlage.');
  const teamPath = 'editorialTeam/current', priorTeam = existing.get(teamPath);
  const priorProfiles = priorTeam?.data.profiles || [];
  if (priorProfiles.length && !isDeepStrictEqual(priorProfiles,profiles)) throw new Error('Vorhandene Teamprofile werden nicht überschrieben.');
  if (!priorProfiles.length) {
    if (priorTeam && (!Number.isSafeInteger(priorTeam.data.revision) || !Array.isArray(priorTeam.data.moderators))) throw new Error('Unvollständiger vorhandener Teamstand.');
    const data = priorTeam ? { profiles, profileRevision: (priorTeam.data.profileRevision || 0) + 1 }
      : { version: 1, revision: 0, moderators: [], profiles, profileRevision: 1 };
    const values = fields(data); values.updatedAt = { timestampValue: clock };
    writes.push({ update: { name: `${base}/${teamPath}`, fields: values }, ...(priorTeam ? {
      updateMask: { fieldPaths: [...Object.keys(data),'updatedAt'] }, currentDocument: { updateTime: priorTeam.updateTime },
    } : { currentDocument: { exists: false } }) });
  }
  for (const week of snapshot.weeks) {
    const docPath = `publicSchedules/${week.week}`, prior = existing.get(docPath);
    if (prior?.data.source === 'firebase') {
      if (!Array.isArray(prior.data.entries) || !Number.isSafeInteger(prior.data.revision)) throw new Error(`Vorhandener Plan ${week.week} wird nicht überschrieben.`);
      continue;
    }
    if (prior && (prior.data.source !== undefined || prior.data.entries !== undefined)) throw new Error(`Vorhandener Plan ${week.week} wird nicht überschrieben.`);
    const entries = week.entries.map(entry => ({ ...entry, id: `mw_${week.week.replaceAll('-','')}_${entry.id}`, week: week.week, until: null }));
    const values = fields({ source:'firebase', week:week.week, revision:0, entries }); values.updatedAt = { timestampValue:clock };
    writes.push({ update:{name:`${base}/${docPath}`,fields:values},...(prior?{updateMask:{fieldPaths:['source','week','revision','entries','updatedAt']},currentDocument:{updateTime:prior.updateTime}}:{currentDocument:{exists:false}}) });
    for (const entry of entries) {
      const registryPath = `scheduleEntryIds/${entry.id}`;
      if (existing.has(registryPath)) throw new Error('Eine Eintragskennung ist bereits vergeben.');
      const registry = fields({state:'active',week:week.week}); registry.createdAt = registry.updatedAt = {timestampValue:clock};
      writes.push({update:{name:`${base}/${registryPath}`,fields:registry},currentDocument:{exists:false}});
    }
  }
  return { writes, summary:{profiles:profiles.length,weeks:snapshot.weeks.map(w=>({week:w.week,templateEntries:w.entries.length})),writes:writes.length} };
}
async function main() {
  const mode=process.argv[2];
  if (!['inspect','plan','apply','verify'].includes(mode)) throw new Error('Aufruf: node project/tools/initialize-homepage-firebase.cjs inspect|plan|apply|verify');
  const auth=require('firebase-tools/lib/auth'), account=auth.getProjectDefaultAccount(path.join(root,'project/firebase'));
  if (!account?.tokens?.refresh_token) throw new Error('Die bestehende Firebase-Anmeldung fehlt.');
  const token=await auth.getAccessToken(account.tokens.refresh_token,[]);
  async function request(url,options={}) {
    const r=await fetch(url,{...options,headers:{Authorization:`Bearer ${token.access_token}`,'content-type':'application/json',...options.headers},signal:AbortSignal.timeout(30000)});
    if(r.status===404)return null;
    if(!r.ok)throw new Error(`Firebase-Anfrage: HTTP ${r.status} bei ${new URL(url).pathname}`);
    return r.json();
  }
  const snapshot=await createHomepagePreviewSnapshot();
  const paths=['editorialTeam/current',...snapshot.weeks.map(w=>`publicSchedules/${w.week}`),...snapshot.weeks.flatMap(w=>w.entries.map(e=>`scheduleEntryIds/mw_${w.week.replaceAll('-','')}_${e.id}`))];
  const existing=new Map();
  await Promise.all(paths.map(async p=>{const d=await request(`https://firestore.googleapis.com/v1/${base}/${p}`);if(d)existing.set(p,{data:decode({mapValue:{fields:d.fields}}),updateTime:d.updateTime});}));
  if(mode==='inspect'){console.log(JSON.stringify([...existing].map(([p,d])=>({path:p,fields:Object.keys(d.data),source:d.data.source,revision:d.data.revision,entries:d.data.entries?.length,profiles:d.data.profiles?.length,moderators:d.data.moderators?.length}))));return;}
  const plan=makePlan(snapshot,existing);fs.mkdirSync(work,{recursive:true});
  if(mode==='plan'){fs.writeFileSync(path.join(work,'plan.json'),JSON.stringify(plan,null,2));console.log(JSON.stringify(plan.summary));return;}
  if(mode==='apply'&&plan.writes.length){
    await request('https://firestore.googleapis.com/v1/projects/radio-mischwerk/databases/(default)/documents:commit',{method:'POST',body:JSON.stringify({writes:plan.writes})});
    console.log(`Startstand atomar übernommen: ${plan.writes.length} Dokumente.`);
  }
  const local=require('./local-firebase-preview.cjs').readLocalConfig();
  const config=fs.readFileSync(path.join(root,'project/firebase/hosting/preview/firebase-config.js'),'utf8'),apiKey=config.match(/apiKey:\s*"([^"]+)"/)?.[1];
  const appResponse=await fetch(`https://firebaseappcheck.googleapis.com/v1/projects/${local.projectNumber}/apps/${encodeURIComponent(local.appId)}:exchangeDebugToken?key=${encodeURIComponent(apiKey)}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({debugToken:local.debugToken}),signal:AbortSignal.timeout(30000)});
  if(!appResponse.ok)throw new Error(`Lokale Firebase-Freigabe: HTTP ${appResponse.status}`);
  const appCheck=await appResponse.json();
  async function call(name,data={}) {
    const r=await fetch(`https://europe-west3-radio-mischwerk.cloudfunctions.net/${name}`,{method:'POST',headers:{'content-type':'application/json','X-Firebase-AppCheck':appCheck.token},body:JSON.stringify({data}),signal:AbortSignal.timeout(30000)});
    if(!r.ok)throw new Error(`Öffentliche Schnittstelle ${name}: HTTP ${r.status}`);
    return(await r.json()).result;
  }
  const team=await call('getPublicTeam');
  const weeks=await Promise.all(snapshot.weeks.map(async w=>{
    const d=await call('getPublicSchedule',{week:w.week});if(!d.ready)throw new Error(`Sendeplan ${w.week} ist nicht lesbar.`);
    const response=await fetch(`https://europe-west3-radio-mischwerk.cloudfunctions.net/getPublicScheduleHttp?week=${w.week}`,{cache:'no-store',signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw new Error(`Öffentlicher HTTP-Sendeplan: HTTP ${response.status}`);
    const http=await response.json();
    if(!isDeepStrictEqual(http.entries,d.entries))throw new Error('HTTP und Callable liefern verschiedene Pläne.');
    return{week:w.week,revision:d.revision,entries:d.entries.length,autoDJ:d.entries.filter(e=>e.kind==='autodj').length,httpMatchesCallable:true};
  }));
  if(!team.ready||team.profiles?.length!==2)throw new Error('Die gemeinsamen Teamprofile sind nicht lesbar.');
  const proof={project:'radio-mischwerk',at:new Date().toISOString(),profiles:team.profiles.length,profileRevision:team.profileRevision,weeks,noHostingDeployment:true,noKnuddelsCommandsCreated:true};
  fs.writeFileSync(path.join(work,'verified.json'),JSON.stringify(proof,null,2));console.log(JSON.stringify(proof));
}
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={makePlan,encode,decode};
