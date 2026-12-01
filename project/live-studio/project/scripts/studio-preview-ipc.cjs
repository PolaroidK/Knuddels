"use strict";
// Synthetische Preload-Schnittstelle (window.mischwerk) für die isolierte Studio-Simulation.
// installPreviewIpc wird als Quelltext in die Seite eingesetzt und läuft dort vor renderer.js;
// sie öffnet weder Geräte noch Netzverbindungen. Testschalter liegen in window.qa.
// holdStartup hält Anmeldung und Profil zurück und lässt den ersten Profilabruf scheitern,
// damit die Startsperre geprüft werden kann; die Vorschau startet ohne diese Hürden.
function installPreviewIpc({ holdStartup }) {
    window.qa = { holdInitialAuthentication: holdStartup, holdInitialProfile: holdStartup, initialProfileFailure: holdStartup, errors: [], commands: [], playOrder: [], native: {}, analyses: {}, liveStartMetrics: [], failPlay: '', failMicrophone: false, loadDelay: 0, analysisDelay: 120, decoderOffset: .25, handshakeStarts: 0 };
    window.addEventListener('error', event => qa.errors.push(event.message));
    window.addEventListener('unhandledrejection', event => qa.errors.push(String(event.reason)));
    const empty = deck => ({ deck, loaded: false, playing: false, position: 0, duration: 0 });
    qa.native = { A: empty('A'), B: empty('B') };
    window.mischwerk = {
      openLiveInfo: value => window.previewLiveInfo.open(value),
      updateLiveInfoTheme: value => window.previewLiveInfo.theme(value),
      onApplicationNotice(callback) { qa.applicationNotice = callback; },
      onBroadcastEvent(callback) { qa.broadcast = callback; }, onLibraryProgress(callback) { qa.libraryProgress = callback; },
      onLibraryChanged(callback) { qa.libraryChanged = callback; }, onLibraryWatchError(callback) { qa.libraryError = callback; },
      onAudioEvent(callback) { (qa.audioListeners ||= []).push(callback); qa.audio = message => qa.audioListeners.forEach(listener => listener(message)); }, onMicrophoneHotkey(callback) { qa.hotkey = callback; },
      onBroadcastControl(callback) { (qa.controlListeners ||= []).push(callback); },
      onTrackAnalysis(callback) { qa.analysis = callback; },
      async getServerSettings() { return qa.serverState || { activeServerId: 'test', profiles: [{ id: 'test', name: 'Lokaler Test', host: '127.0.0.1', port: 8000, mountpoint: '/test', username: 'source', hasPassword: true }] }; },
      async saveServerSettings(input) {
        qa.serverSaveCalls = (qa.serverSaveCalls || 0) + 1;
        const { password, clearPassword, moderatorId, ...profile } = input;
        profile.mountpoint = window.MischwerkSpcastAccess.mountpointForModeratorId(moderatorId);
        profile.hasPassword = !clearPassword && (!!password || qa.serverState.profiles[0].hasPassword);
        qa.savedTestPassword = clearPassword ? '' : password || qa.savedTestPassword;
        profile.isBuiltIn = true;
        qa.serverState = { activeServerId: profile.id, profiles: [profile] };
        return qa.serverState;
      },
      async revealServerPassword() {
        qa.revealCalls = (qa.revealCalls || 0) + 1;
        if (qa.deferReveal) await new Promise(resolve => { qa.releaseReveal = resolve; });
        return { password: qa.savedTestPassword || '' };
      },
      async getMicrophoneSettings() { return qa.savedMicrophone || { deviceId: qa.useSystemDefault ? 'system-default' : 'synthetic', volume: 1, ducking: .45, voiceProfile: 'radio', hotkey: 'F9' }; },
      async saveMicrophoneSettings(input) { qa.savedMicrophone = input; return input; },
      async getProfiles() { const id=qa.accountIdentity?.uid==='second-dj'?'second-profile':'default';return { activeProfileId:id, profiles:[{id,name:'Studiotest'}] }; },
      async getCloudStatus() { if(qa.holdInitialAuthentication) await new Promise(resolve=>{qa.releaseInitialAuthentication=()=>{qa.holdInitialAuthentication=false;resolve();};});return { configured: true, email: 'studio@example.test', displayName: 'Studio Test', cloudEncryptionReady: true, ...qa.accountIdentity, signedIn: !qa.signedOut, uid:qa.signedOut?'':qa.accountIdentity?.uid||'studio-test-dj' }; },
      async signInCloudAccount() { qa.signInCalls=(qa.signInCalls||0)+1;if(qa.rejectSignIn)throw new Error('Test-Anmeldung abgelehnt');qa.signedOut=false;return {}; },
      async signOutCloudAccount() { qa.signOutCalls=(qa.signOutCalls||0)+1;if(qa.failSignOut)throw new Error('Isolierte Abmeldung fehlgeschlagen.');qa.signedOut=true;return {}; },
      async updateCloudAccountName(input) { qa.accountIdentity={...qa.accountIdentity,displayName:input.firstName+' '+input.lastName};return {}; },
      async resetCloudPassword() { qa.passwordResetCalls=(qa.passwordResetCalls||0)+1;return {}; },
      async loadCloudProfile() { if(qa.holdInitialProfile) await new Promise(resolve=>{qa.releaseInitialProfile=()=>{qa.holdInitialProfile=false;resolve();};});if(qa.initialProfileFailure)throw new Error('Das Testprofil ist gerade nicht erreichbar.');return qa.cloudProfile || null; }, async saveCloudProfile() { if(qa.failCloudSave)throw new Error('Test: Cloud nicht erreichbar');return null; },
      async loadDjHandover() { return null; },
      async listDjAccounts() {
        qa.djListCalls = (qa.djListCalls || 0) + 1;
        if (qa.deferDjList) await new Promise(resolve => { qa.releaseDjList = resolve; });
        if (qa.failDjList) throw new Error('Die DJ-Liste konnte nicht geladen werden.');
        return qa.djAccounts || [{uid:'dialog-dj',username:'Eigenes Konto'}, {uid:'next-dj',username:'DJ Abendklang'}];
      },
      async loadLiveStudioWishes() { if(qa.failWishes)throw new Error('Wünsche nicht erreichbar');return qa.wishes || []; },
      async loadStudioWishActions(ids=[]) { return { available: !!qa.wishControlEnabled, serverTime: Date.now(),
        commands: ids.map(id => (qa.wishCommands || []).find(item => item.requestId === id)).filter(Boolean) }; },
      async submitStudioWishAction(input) { const receipt = { requestId: input.requestId, submissionId: input.submissionId,
        action: input.action, state: 'pending', reason: null }; (qa.wishCommands ||= []).push(receipt); return receipt; },
      async loadMusicLibrary() { if (qa.holdInitialLibrary) await new Promise(resolve => { qa.releaseInitialLibrary = resolve; }); return null; }, async loadJingleLibrary() { return null; },
      async loadPlaylists() { return []; }, async loadQueue() { return []; },
      async loadShowPreparation() {
        if (qa.deferShowLoad) await new Promise(resolve=>{qa.releaseShowLoad=resolve;});
        return qa.showSelection || { introTrackId: null, outroTrackId: null };
      },
      async setBroadcastTopic(topic) { (qa.topicCalls||=[]).push(topic);if(qa.failTopic)throw new Error('Das Sendethema konnte nicht bestätigt werden.');return {}; },
      async saveShowPreparation(input) {
        if (qa.deferShowSave) await new Promise(resolve=>{qa.releaseShowSave=resolve;});
        if (qa.failShowSave) throw Error('Die Sendevorbereitung konnte nicht gespeichert werden.');
        qa.showSelection = { ...input }; return input;
      },
      async saveQueue(snapshot) { return { saved: snapshot.length }; },
      async updateBroadcastMetadata(title) {
        (qa.metadataCalls ||= []).push(title);
        if (qa.holdMetadata) await new Promise((resolve,reject) => (qa.metadataResponses ||= []).push({resolve,reject}));
        if (qa.failMetadata) throw new Error('Isolierter Metadatenfehler');
        return { updated: true };
      },
      async startBroadcast(options) {
        qa.lastBroadcastOptions=options;
        if (qa.broadcastFailure) throw new Error(qa.broadcastFailure);
        const token = qa.startGeneration || 0;
        if (qa.waitForAutoDj && !options?.handover) {
          qa.broadcast({ status: 'connecting', autoDjWait: { remainingSeconds: 83, title: 'Testinterpret – Grüße vom AutoDJ' } });
          await new Promise(resolve => { qa.finishAutoDj = resolve; });
          if (token !== qa.startGeneration) return { status: 'offline' };
          if (qa.failAutoDj) throw new Error('Die AutoDJ-Restlaufzeit konnte nicht zuverlässig gelesen werden.');
          qa.broadcast({ status: 'connecting', text: 'AutoDJ-Titel beendet · verbinde mit Sendeserver …' });
        }
        qa.handshakeStarts += 1;
        qa.handshakeAt = performance.now();
        qa.emitBroadcast('live');
        return { status: 'live' };
      },
      async stopBroadcast(options) { qa.startGeneration=(qa.startGeneration||0)+1; qa.lastStopOptions = options; qa.emitBroadcast('offline'); return { drained: true }; },
      async audioCommand(command) {
        qa.commands.push({ ...command });
        if (command.action === 'microphone-prepare') {
          if (qa.holdMicrophonePrepare) await new Promise(resolve => { qa.releaseMicrophonePrepare = resolve; });
          if (qa.failMicrophonePrepare) throw new Error('Das Mikrofon konnte nicht gestartet werden.');
        }
        if (command.action === 'jingle-prepare') {
          if (qa.missingJingle === command.trackId) throw new Error('Die Jingle-Datei fehlt.');
          return { trackId: command.trackId, duration: .2, playing: false, prepared: true };
        }
        if (command.action === 'jingle-play') {
          qa.showJingle = { ...command };
          if (!qa.manualJingleEnd) setTimeout(() => qa.endJingle(), 200);
          return { trackId: command.trackId, duration: .2, playing: true };
        }
        if (command.action === 'jingle-stop' && qa.showJingle) {
          const current = qa.showJingle; qa.showJingle = null;
          qa.audio({ type: 'jingle-stopped', ...current });
        }
        if (command.action === 'music-fade' && command.fadeId) setTimeout(() => qa.audio({type:'music-fade-ended',...command}), 15);
        if (command.action === 'analysis-prioritize' && command.waitMs > 0 && qa.analysisDelay)
          await new Promise(resolve => setTimeout(resolve, qa.analysisDelay));
        if (command.action === 'analysis-prioritize') return { audioAnalysis: qa.analyses[command.trackId] || null };
        const native = qa.native[command.deck];
        if (command.action === 'load') {
          if (qa.loadDelay) await new Promise(resolve => setTimeout(resolve, qa.loadDelay));
          Object.assign(native, { loaded: true, playing: false, position: qa.decoderOffset, duration: qa.testTrackDurations?.[command.trackId] || 10, trackId: command.trackId });
        }
        if (command.action === 'play') {
          if (qa.failPlay === command.deck) throw new Error('Simulierter Startfehler');
          if (qa.startClickAt && !qa.firstLiveAudioAt) qa.firstLiveAudioAt = performance.now();
          native.playing = true;
          qa.playOrder.push(native.trackId);
        }
        if (command.action === 'pause') native.playing = false;
        if (command.action === 'seek') native.position = command.seconds;
        if (command.action === 'unload') Object.assign(native, empty(command.deck), { trackId: null });
        if (command.action === 'crossfade') {
          if (qa.failPlay === command.incoming) throw new Error('Simulierter Startfehler');
          qa.native[command.incoming].playing = true;
          qa.native[command.incoming].position = command.cueIn;
          qa.playOrder.push(qa.native[command.incoming].trackId);
          qa.nativeFade = { ...command, startedAt: performance.now() };
          qa.fadeTimer = setTimeout(() => {
            if (qa.nativeFade?.fadeId !== command.fadeId) return;
            qa.native[command.outgoing].playing = false; qa.nativeFade = null;
            qa.audio({ type: 'crossfade-ended', ...command }); qa.tick();
          }, command.durationMs);
        }
        if (command.action === 'crossfade-cancel') {
          clearTimeout(qa.fadeTimer); const fade = qa.nativeFade; qa.nativeFade = null;
          if (!fade) return {};
          const keptDeck = performance.now() - fade.startedAt >= fade.durationMs / 2 ? fade.incoming : fade.outgoing;
          qa.native[keptDeck === 'A' ? 'B' : 'A'].playing = false;
          return { keptDeck };
        }
        if (command.action === 'microphone-devices') return { devices: [{ id: 'synthetic', name: 'Testmikrofon' }], defaultDeviceId: 'synthetic' };
        if (command.action === 'microphone-start' && qa.failMicrophone)
          throw new Error("Error invoking remote method 'audio:command': Error: Testfehler beim Mikrofonstart.");
        return command.action === 'load' ? { audioAnalysis: qa.analyses[command.trackId] || null } : {};
      },
    };
    const publicFactory=window.MischwerkPublicBroadcastUi.createPublicBroadcastUi;
    window.MischwerkPublicBroadcastUi.createPublicBroadcastUi=options=>publicFactory({...options,window:{
      setTimeout:window.setTimeout.bind(window),clearTimeout:window.clearTimeout.bind(window),dispatchEvent:event=>window.dispatchEvent(event),
      mischwerk:{...window.mischwerk,onBroadcastControl:callback=>{qa.publicBroadcast=callback;},
        setBroadcastWishbox:async open=>{(qa.wishboxCalls||=[]).push(open);if(qa.deferWishbox)await new Promise(resolve=>{qa.releaseWishbox=resolve;});if(qa.failWishbox)throw Error('Die Änderung wurde nicht bestätigt.');qa.publicState={...qa.publicState,wishboxOpen:open};return qa.publicState;}}
    }});
}

module.exports = { installPreviewIpc };
