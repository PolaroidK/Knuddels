"use strict";
const path = require("node:path");
const { spawn } = require("node:child_process");
const { Cdp, endpoint, freePort, until, sleep } = require("./cdp-test-client.cjs");

async function launchStudio({ packageDirectory, directory, account, fixture, music, jingles, harnessUrl,
  firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:18080" }) {
  if (!fixture.project.startsWith("demo-") || !/^studio-v2-/.test(account.uid)) throw Error("Nur synthetische Emulatorprofile zulässig.");
  if (!/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(harnessUrl)) throw Error("Nur lokaler Handleradapter zulässig.");
  if (!/^127\.0\.0\.1:\d+$/.test(firestoreHost)) throw Error("Nur lokaler Firestore-Emulator zulässig.");
  const inspectorPort = await freePort(), pagePort = await freePort();
  const child = spawn(path.join(packageDirectory, "MischWerk Live Studio.exe"), [
    `--user-data-dir=${path.join(directory,"profile")}`, `--inspect-brk=127.0.0.1:${inspectorPort}`,
    `--remote-debugging-port=${pagePort}`, "--remote-debugging-address=127.0.0.1", "--disable-gpu",
  ], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.resume();child.stderr.resume();
  let inspector, page;
  try {
    inspector = await Cdp.connect((await endpoint(inspectorPort, t => Boolean(t.webSocketDebuggerUrl))).webSocketDebuggerUrl);
    await inspector.send("Runtime.enable"); await inspector.send("Debugger.enable");
    await inspector.send("Debugger.setBreakpointByUrl", { lineNumber: 0, urlRegex: "app\\.asar[/\\\\]src[/\\\\]main\\.js$" });
    await inspector.send("Runtime.runIfWaitingForDebugger");
    let frame;
    while (!frame) {
      const paused = await until(() => inspector.paused.shift(), "Paket startet nicht am isolierten Einstieg");
      frame = paused.callFrames.find(f => /app\.asar[/\\]src[/\\]main\.js$/.test(inspector.scripts.get(f.location.scriptId)||f.url));
      if (!frame) await inspector.send("Debugger.resume");
    }
    const bootstrap = `(() => {
      const electron=require('electron'), Module=require('node:module'), originalLoad=Module._load;
      const account=${JSON.stringify(account)}, fixture=${JSON.stringify(fixture)};
      const identity={uid:account.uid};
      globalThis.integrationFaults={offline:false,loseOperation:null};
      globalThis.integrationWire=[];
      let signedOut=false;
      const sessionIdentity=()=>signedOut?null:identity;
      const requestJson=originalLoad.call(Module,'./firebase-request',module).createFirebaseRequest(async(input,options)=>{
        if(integrationFaults.offline)throw Error('Isolierter Cloudausfall');
        const url=new URL(input), local=new URL(${JSON.stringify(harnessUrl)});
        if(url.hostname==='firestore.googleapis.com') {
          local.host=${JSON.stringify(firestoreHost)};local.pathname=url.pathname;local.search=url.search;
        } else if(url.hostname.endsWith('.cloudfunctions.net')) local.pathname='/'+url.pathname.split('/').at(-1);
        else throw Error('Nur lokale Emulatorgrenzen sind zulässig');
        const body=options.body?JSON.parse(options.body):null;
        if(body?.operation==='status'&&integrationFaults.holdStatus)
          await new Promise(resolve=>{integrationFaults.releaseStatus=resolve;});
        const response=await fetch(local,options);
        if(body?.operation){
          const queueReply=body.operation==='queuePage'&&response.ok?await response.clone().json():null;
          integrationWire.push({operation:body.operation,status:response.status,...(queueReply?{unchanged:queueReply.unchanged,items:queueReply.items?.length,firstPage:body.cursor===null}:{} )});
        }
        if(body?.operation===integrationFaults.loseOperation&&response.ok){integrationFaults.loseOperation=null;
          if(body.operation==='handoverTransfer')integrationFaults.holdStatus=true;
          await response.text();throw Error('Isoliert verlorene Antwort');}
        return response;
      });
      const boundary={projectId:fixture.project,requestJson,getIdToken:async()=>account.idToken,getSessionIdentity:sessionIdentity,requireConfiguration:()=>{}};
      const profiles=originalLoad.call(Module,'./firebase-profile-data-client',module).createFirebaseProfileDataClient(boundary);
      const studio=originalLoad.call(Module,'./firebase-studio-client',module).createFirebaseStudioClient(boundary);
      const OriginalWindow=electron.BrowserWindow;
      const HiddenWindow=new Proxy(OriginalWindow,{construct(target,[options]){return new target({...options,show:false,webPreferences:{...options.webPreferences,offscreen:true}});}});
      const workers=originalLoad.call(Module,'node:worker_threads');
      const TestWorker=new Proxy(workers.Worker,{construct(target,[file,options]){return new target(file,{...options,execArgv:[]});}});
      process.execArgv=process.execArgv.filter(arg=>!arg.startsWith('--inspect'));
      Module._load=function(name,...args){
        if(name==='electron')return {...electron,BrowserWindow:HiddenWindow};
        if(name==='node:worker_threads')return {...workers,Worker:TestWorker};
        const loaded=originalLoad.call(this,name,...args);
        if(name==='./firebase-profile-client')return {...loaded,createFirebaseProfileClient:options=>({
          ...loaded.createFirebaseProfileClient(options),...profiles,...studio,getIdentity:sessionIdentity,
          getSession:async()=>({configured:true,signedIn:!signedOut,uid:account.uid,email:account.uid+'@example.invalid',displayName:account.nick}),
          signOut:async()=>{signedOut=true;return {signedIn:false};},
          requireDjPermission:async()=>{
            const value=await requestJson('https://firestore.googleapis.com/v1/projects/'+fixture.project+'/databases/(default)/documents/accountPermissions/'+account.uid,{method:'GET',bearerToken:account.idToken});
            if(value.fields?.enabled?.booleanValue!==true||value.fields?.permissions?.mapValue?.fields?.djBroadcast?.booleanValue!==true)throw Error('DJ-Freigabe fehlt');
          },
          listDjAccounts:async()=>fixture.accounts.filter(a=>a.uid!==account.uid).map(a=>({uid:a.uid,username:a.nick})),
        })};
        if(name==='./auto-dj-start')return {...loaded,usesAutoDjStart:()=>Boolean(globalThis.integrationCountdown),
          waitForAutoDjEnd:options=>{
            const deadline=performance.now()+83000;
            return loaded.waitForAutoDjEnd({...options,readStatus:async()=>({key:'integration-autodj',title:'Synthetischer laufender AutoDJ',deadline})});
          }};
        return loaded;
      };
      electron.dialog.showOpenDialog=async options=>({canceled:false,filePaths:[options.title.startsWith('Musik')?${JSON.stringify(music)}:${JSON.stringify(jingles)}]});
      const register=electron.ipcMain.handle.bind(electron.ipcMain);
      electron.ipcMain.handle=(channel,handler)=>register(channel,async(event,input,...rest)=>{
        if(channel==='audio:command'&&['microphone-start','microphone-prepare'].includes(input?.action))return {prepared:false,playing:false};
        if(channel==='audio:command'&&input?.action==='microphone-devices')return {devices:[]};
        return handler(event,input,...rest);
      });
    })()`;
    const injected = await inspector.send("Debugger.evaluateOnCallFrame", { callFrameId: frame.callFrameId, expression: bootstrap, returnByValue: true });
    if (injected.exceptionDetails) throw Error(injected.exceptionDetails.exception?.description || "Paketadapter konnte nicht starten");
    await inspector.send("Debugger.resume"); await inspector.send("Debugger.disable");
    page=await Cdp.connect((await endpoint(pagePort,t=>t.type==='page'&&t.url.endsWith('/src/index.html'))).webSocketDebuggerUrl);
    await until(()=>page.evaluate("typeof studio!=='undefined'&&document.querySelector('#auth-gate').hidden&&!document.querySelector('#app-shell').inert"),"Emulatorprofil wird im Paket nicht freigegeben");
    await page.evaluate("for(const d of document.querySelectorAll('dialog[open]'))d.close();window.integrationAudio=[];window.mischwerk.onAudioEvent(e=>integrationAudio.push(e))");
    return { child, inspector, page, async close() {
      try { await inspector.evaluate("require('electron').app.exit(0)"); } catch {}
      page.close();inspector.close();
      await sleep(300);if(child.exitCode===null)child.kill();
    } };
  } catch(error) { page?.close();inspector?.close();child.kill();throw error; }
}
module.exports={launchStudio};
