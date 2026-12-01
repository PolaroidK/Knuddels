const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname,'../..');
const sdk = path.join(process.env.LOCALAPPDATA,'Android/Sdk');
const adb = path.join(sdk,'platform-tools/adb.exe'), serial = 'emulator-5586';
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
const android = (...args) => execFileSync(adb,['-s',serial,...args],{windowsHide:true,encoding:'utf8',timeout:120_000,stdio:['ignore','pipe','pipe']});
exports.check = async ({ auth, db, Timestamp, work }) => {
  assert.ok(process.env.GCLOUD_PROJECT?.startsWith('demo-'));
  const devices = execFileSync(adb,['devices'],{encoding:'utf8',windowsHide:true});
  assert.ok(!devices.includes(serial),'Der eigene Prüfport muss frei sein.');
  const emulator = spawn(path.join(sdk,'emulator/emulator.exe'),['-avd','Pixel_9_Pro_XL','-port','5586',
    '-read-only','-no-window','-no-audio','-no-snapshot','-no-boot-anim','-memory','4096','-cores','2','-gpu','swiftshader_indirect'],{windowsHide:true,stdio:'ignore'});
  let stationTimer;
  try {
    const deadline = Date.now()+120_000;
    while(Date.now()<deadline){try{if(android('shell','getprop','sys.boot_completed').trim()==='1')break;}catch{}await wait(500);}
    assert.equal(android('shell','getprop','sys.boot_completed').trim(),'1');
    android('install','-r',path.join(root,'../../build/android-radio/android/outputs/apk/debug/android-debug.apk'));
    android('install','-r',path.join(root,'../../build/android-radio/android/outputs/apk/androidTest/debug/android-debug-androidTest.apk'));
    android('shell','pm','clear','de.solvex.radiomischwerk');
    await db.doc('listenerChartSettings/homepage').set({visible:true});
    const station = () => db.doc('station/current').set({wishboxOpen:true,onAir:false,updatedAt:Timestamp.now(),serverTime:Timestamp.now(),moderatorNick:'Emulatorstudio',topic:'Nur lokale Prüfung'});
    await station(); stationTimer=setInterval(()=>station().catch(()=>{}),10_000);
    const initial = (await auth.listUsers()).users.length;
    for(const phase of ['first','restored','removed']){
      if(phase==='removed'){
        const uid = android('shell','run-as','de.solvex.radiomischwerk','cat','files/listener-lifecycle-identity.txt').trim();
        assert.equal((await auth.getUser(uid)).providerData.length,0);
        await auth.deleteUser(uid); // Ausschließlich synthetischer Fehlerfall im Demo-Emulator.
      }
      const output = await new Promise((resolve,reject)=>{
        const child=spawn(adb,['-s',serial,'shell','am','instrument','-w','-r','-e','class','de.solvex.radiomischwerk.FirebaseListenerLifecycleTest',
          '-e','listenerLifecyclePhase',phase,'de.solvex.radiomischwerk.test/de.solvex.radiomischwerk.PlaybackTestRunner'],{windowsHide:true});
        let output='';const timer=setTimeout(()=>{child.kill();reject(new Error('Die Android-Prüfung hat die Frist überschritten.'));},120_000);
        child.stdout.on('data',value=>output+=value);child.stderr.on('data',value=>output+=value);
        child.on('error',error=>{clearTimeout(timer);reject(error);});child.on('close',code=>{clearTimeout(timer);if(code===0)resolve(output);else reject(new Error('Android-Prüfprozess fehlgeschlagen: '+code));});
      });
      fs.writeFileSync(path.join(work,`android-listener-${phase}.log`),output);
      if(!/OK \(1 test\)/.test(output)) fs.writeFileSync(path.join(work,`android-listener-${phase}-logcat.log`),android('logcat','-d','-t','600'));
      assert.match(output,/OK \(1 test\)/);assert.doesNotMatch(output,/FAILURES/);
      assert.equal((await auth.listUsers()).users.length,initial+1,'Prozessneustart erzeugt kein zusätzliches Konto');
      console.log(`Android-Hörersitzung ${phase}: bestanden.`);
    }
  } finally {
    clearInterval(stationTimer);
    try{android('emu','kill');}catch{emulator.kill();}
  }
};
