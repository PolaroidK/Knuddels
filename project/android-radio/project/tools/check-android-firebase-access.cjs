// Lesender Konfigurationsabgleich. Keine Registrierung, keine Policyänderung und keine Inhaltsänderung.
// Aufruf: node project/tools/check-android-firebase-access.cjs [--config-only] [--device-model <Modell aus adb devices -l>]; ohne --device-model wird kein Gerät gelesen.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const auth=require('firebase-tools/lib/auth');
const root=path.resolve(__dirname,'../..'),work=path.join(root,'../../build/android-radio/android-firebase-access');
const packageName='de.solvex.radiomischwerk';
const configOnly=process.argv.includes('--config-only');
// Optionales Gerätemodell (getprop ro.product.model mit _ statt Leerzeichen, wie adb devices -l es meldet).
const modelIndex=process.argv.indexOf('--device-model'),deviceModel=modelIndex>0?process.argv[modelIndex+1]:undefined;
if(modelIndex>0&&!/^[A-Za-z0-9_.-]{1,64}$/.test(deviceModel||''))throw new Error('--device-model erwartet ein Gerätemodell wie SM_S938B.');
// Maßgebliche Produktversion: release.versionName in project/gradle.properties.
const versionName=fs.readFileSync(path.join(root,'project/gradle.properties'),'utf8').match(/^release\.versionName=([0-9][0-9A-Za-z.-]*)\s*$/m)?.[1];
if(!versionName)throw new Error('release.versionName fehlt in project/gradle.properties.');
// Aktuelle Montagwoche nach Berliner Kalender, wie getPublicSchedule sie erwartet.
function currentMondayWeek(now=new Date()){
  const [year,month,day]=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(now).split('-').map(Number);
  const date=new Date(Date.UTC(year,month-1,day));date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
  return date.toISOString().slice(0,10);
}
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function run(file,args){return execFileSync(file,args,{encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:20*1024*1024,stdio:['ignore','pipe','pipe']});}
async function main(){
  fs.mkdirSync(work,{recursive:true});
  const source=JSON.parse(fs.readFileSync(path.join(root,'project/android/google-services.json'),'utf8'));
  const client=source.client.find(item=>item.client_info.android_client_info.package_name===packageName);
  if(!client||source.project_info.project_id!=='radio-mischwerk')throw new Error('Unerwartete lokale Android-Konfiguration.');
  const projectId=source.project_info.project_id,projectNumber=source.project_info.project_number,appId=client.client_info.mobilesdk_app_id;
  const account=auth.getProjectDefaultAccount(path.join(root,'project/firebase'));
  if(!account?.tokens?.refresh_token)throw new Error('Firebase-CLI-Anmeldung fehlt.');
  const access=await auth.getAccessToken(account.tokens.refresh_token,[]);
  async function get(url){const response=await fetch(url,{headers:{Authorization:'Bearer '+access.access_token},signal:AbortSignal.timeout(20000)});const value=await response.json();return{status:response.status,value:response.ok?value:{error:value.error?.status||'UNKNOWN'}};}
  const prefix=`projects/${projectNumber}/apps/${appId}`,management=`https://firebase.googleapis.com/v1beta1/projects/${projectId}`;
  const [apps,sha,integrity,firestoreEnforcement]=await Promise.all([
    get(management+'/androidApps'),get(management+`/androidApps/${encodeURIComponent(appId)}/sha`),
    get('https://firebaseappcheck.googleapis.com/v1/'+prefix+'/playIntegrityConfig'),
    get(`https://firebaseappcheck.googleapis.com/v1/projects/${projectNumber}/services/firestore.googleapis.com`),
  ]);
  const debugTokens=[];let cursor,debugStatus;
  do{const result=await get('https://firebaseappcheck.googleapis.com/v1/'+prefix+'/debugTokens?pageSize=100'+(cursor?'&pageToken='+encodeURIComponent(cursor):''));debugStatus=result.status;if(result.status!==200)break;debugTokens.push(...(result.value.debugTokens||[]));cursor=result.value.nextPageToken;}while(cursor);
  const normalize=value=>String(value).replaceAll(':','').toUpperCase();
  const certificates=(sha.value.certificates||[]).map(item=>({type:item.certType,sha:normalize(item.shaHash)}));
  const report={at:new Date().toISOString(),readOnlyConfiguration:true,projectId,projectNumber,appId,packageName,
    appRegistration:{http:apps.status,matches:apps.value.apps?.some(item=>item.appId===appId&&item.packageName===packageName)===true},
    certificates:{http:sha.status,registered:certificates},
    playIntegrity:{http:integrity.status,config:integrity.value},firestoreEnforcement:{http:firestoreEnforcement.status,enforcementMode:firestoreEnforcement.value.enforcementMode||null},
    debugRegistration:{http:debugStatus,count:debugTokens.length,labels:debugTokens.map(item=>item.displayName||'Ohne Namen'),secretValuesReturned:debugTokens.some(item=>!!item.token)},
    artifacts:[],device:{connected:false,requestedModel:deviceModel||null},productionWritesPerformed:false};
  const needed=['getPublicTeam','getPublicSchedule','getPublicPageContent','getSongRatingSettings','getRecentSongRatings',
    'getScheduleEditorAccess','submitScheduleChange','getScheduleChangeStatus'];
  const [authConfig,functions]=await Promise.all([get(`https://identitytoolkit.googleapis.com/admin/v2/projects/${projectId}/config`),get(`https://cloudfunctions.googleapis.com/v2/projects/${projectId}/locations/europe-west3/functions`)]);
  report.authentication={http:authConfig.status,anonymousEnabled:authConfig.value.signIn?.anonymous?.enabled??null};
  report.functions={http:functions.status,items:needed.map(name=>{const item=functions.value.functions?.find(item=>item.name.endsWith('/'+name));return{name,exists:!!item,state:item?.state||null,region:'europe-west3'};})};
  const docBase=`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/`;
  const paths=['editorialTeam/current','publicSchedules/'+currentMondayWeek(),'publicContent/revisions','listenerChartSettings/homepage',...['start','team','sendeplan','historie','hoerercharts','wunschbox'].map(id=>'editorialContent/'+id)];
  report.data=[];for(const resource of paths){const result=await get(docBase+resource),fields=result.value.fields||{};report.data.push({path:resource,http:result.status,profileCount:fields.profiles?.arrayValue?.values?.length,entryCount:fields.entries?.arrayValue?.values?.length,revision:fields.revision?.integerValue,profileRevision:fields.profileRevision?.integerValue,chartsVisible:fields.visible?.booleanValue});}
  const sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT||path.join(process.env.LOCALAPPDATA,'Android/Sdk');
  const java=path.join(process.env.JAVA_HOME||path.join(process.env.ProgramFiles,'Android/Android Studio/jbr'),'bin/java.exe');
  const versions=fs.readdirSync(path.join(sdk,'build-tools')).sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}));
  const buildTools=versions.map(version=>path.join(sdk,'build-tools',version)).find(directory=>fs.existsSync(path.join(directory,'lib/apksigner.jar')));
  function artifact(relative,label){
    const file=path.resolve(root,relative);if(!fs.existsSync(file))return;
    try{const signing=run(java,['-jar',path.join(buildTools,'lib/apksigner.jar'),'verify','--print-certs',file]);const signer=signing.match(/certificate SHA-256 digest:\s*([a-f0-9]+)/i)?.[1]?.toUpperCase();
      const badging=run(path.join(buildTools,'aapt2.exe'),['dump','badging',file]);const identity=badging.match(/package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'/);
      const resources=run(path.join(buildTools,'aapt2.exe'),['dump','resources',file]);const resource=name=>resources.match(new RegExp('string/'+name+'[^\\r\\n]*[\\r\\n]+[^\\r\\n]*"([^"\\r\\n]+)"'))?.[1]||null;
      report.artifacts.push({label,path:relative.replaceAll('\\','/'),sha256:hash(file),packageName:identity?.[1],versionCode:identity?.[2],versionName:identity?.[3],certificateSha256:signer,certificateRegistered:signer?certificates.some(item=>item.type==='SHA_256'&&item.sha===signer):null,googleAppId:resource('google_app_id'),projectId:resource('project_id'),debuggable:/application-debuggable/.test(badging)});
    }catch{report.artifacts.push({label,path:relative.replaceAll('\\','/'),sha256:hash(file),inspectionFailed:true});}
  }
  artifact('../../build/android-radio/android/outputs/apk/debug/android-debug.apk','Aktueller lokaler Debug-Build');
  artifact('../../build/android-radio/android/outputs/apk/release/android-release.apk','Vorhandener lokaler Release-Build');
  artifact(`../../build/android-radio/dist/android/Radio MischWerk_${versionName}_APP.apk`,'Vorhandene fertige APK');
  const adb=path.join(sdk,'platform-tools/adb.exe');let deviceSecret;
  if(!configOnly&&deviceModel)try{
    const devices=run(adb,['devices','-l']).split(/\r?\n/).filter(line=>/^\S+\s+device\s/.test(line));
    const device=devices.find(line=>line.split(/\s+/).includes('model:'+deviceModel));
    if(device){const serial=device.split(/\s/)[0];const shell=(...args)=>run(adb,['-s',serial,'shell',...args]);
      report.device={connected:true,model:shell('getprop','ro.product.model').trim(),android:shell('getprop','ro.build.version.release').trim(),debugSecretReadable:false};
      try{const files=shell('run-as',packageName,'ls','shared_prefs').split(/\r?\n/).filter(name=>/^com\.google\.firebase\.appcheck\.debug\.store\.[A-Za-z0-9_.=+-]+\.xml$/.test(name));
        for(const file of files){const value=shell('run-as',packageName,'cat','shared_prefs/'+file);deviceSecret=value.match(/<string name="com\.google\.firebase\.appcheck\.debug\.DEBUG_SECRET">([a-f0-9-]{36})<\/string>/i)?.[1];if(deviceSecret)break;}
      }catch{/* Ein nicht debuggbarer Build gibt keine privaten App-Dateien frei. */}
      if(!deviceSecret){const logs=run(adb,['-s',serial,'logcat','-d','-v','brief','-s','DebugAppCheckProvider']);deviceSecret=[...logs.matchAll(/debug secret[^\r\n]*?([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/gi)].at(-1)?.[1];}
      report.device.debugSecretReadable=!!deviceSecret;
      const apk=shell('pm','path',packageName).split(/\r?\n/).find(line=>line.startsWith('package:')&&line.endsWith('/base.apk'))?.slice(8);
      if(apk&&/^\/[A-Za-z0-9_./=+~-]+$/.test(apk)){run(adb,['-s',serial,'pull',apk,path.join(work,'device.apk')]);artifact('../../build/android-radio/android-firebase-access/device.apk','Auf dem Gerät installierte APK');}
    }
  }catch{report.device.readFailed=true;}
  // Der einmalige Austausch prüft den vorhandenen Gerätewert; er registriert keinen Token.
  if(deviceSecret){try{const apiKey=client.api_key?.[0]?.current_key;if(!apiKey)throw new Error('missing_key');
    const response=await fetch('https://firebaseappcheck.googleapis.com/v1/'+prefix+':exchangeDebugToken?key='+encodeURIComponent(apiKey),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({debugToken:deviceSecret}),signal:AbortSignal.timeout(20000)});const value=await response.json();
    report.device.debugExchange={http:response.status,valid:response.ok&&typeof value.token==='string',error:response.ok?null:value.error?.status||'UNKNOWN',attestationFailed:!response.ok&&/attestation failed/i.test(value.error?.message||'')};
  }catch{report.device.debugExchange={requestFailed:true};}}
  deviceSecret=undefined;
  fs.writeFileSync(path.join(work,configOnly?'configuration-report.json':'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}
main().catch(()=>{console.error('Der lesende Android-/Firebase-Abgleich konnte nicht abgeschlossen werden. Es wurde keine Konfiguration geändert.');process.exitCode=1;});
