"use strict";
// Testadapter der Studio-Simulation: läuft in der Seite direkt nach renderer.js im selben Gültigkeitsbereich.
// Er stellt benannte Prüfnamen als Fenstereigenschaften bereit und ergänzt window.qa-Hilfen.
// Oberflächenelemente werden über ihre Selektoren gefunden, Zustand und Befehle ausschließlich
// über die öffentlichen Komponentenschnittstellen. Der eingesetzte Funktionstext läuft wie zuvor
// im nicht strikten Seitenskript.
function installQaAdapter(studio, rampPreviewFixture) {
    // Die bestehenden manuellen Senderprüfungen verwenden weiterhin ihren unabhängigen Senderadapter.
    delete window.mischwerk.onBroadcastControl;
    const alias = (name, get) => Object.defineProperty(window, name, { configurable: true, get });
    const elements = {
      accountDialog: '#account-dialog', accountMenu: '#account-menu', authGate: '#auth-gate',
      authGateStatus: '#auth-gate-status', autoDjStatus: '#autodj-status', broadcastButton: '#broadcast-button',
      broadcastStatus: '#broadcast-status', cloudAccountStatus: '#cloud-account-status',
      confirmationDialog: '#confirmation-dialog', crossfadeInput: '#crossfade-duration',
      crossfadeToggle: '#crossfade-toggle', libraryIssuesButton: '#library-issues-details',
      libraryIssuesDialog: '#library-issues-dialog', libraryPanel: '.library-panel', libraryStatus: '#library-status',
      locationLabel: '#library-location', microphoneDeviceSelect: '#microphone-device',
      microphoneDeviceStatus: '#microphone-device-status', microphoneDialog: '#settings-dialog',
      microphoneSettingsButton: '#microphone-settings', microphoneSettingsStatus: '#microphone-settings-status',
      playlistSubmitButton: '#playlist-submit', playlistTypeSelect: '#playlist-type', playlistValueSelect: '#playlist-value',
      queueCount: '#queue-count', serverFields: '#server-fields', serverPasswordInput: '#server-password',
      serverPasswordVisibility: '#server-password-visibility', serverProfileAction: '#server-profile-action',
      serverSettingsForm: '#server-settings-form', settingsDialog: '#settings-dialog', trackList: '#track-list',
    };
    for (const [name, selector] of Object.entries(elements)) alias(name, () => document.querySelector(selector));
    const { accounts, appearance, crossfade, library, microphone, playback, playlists, queue: queuePanel,
      settings, show, wishes } = studio;
    // Prüfnaht für die profilbezogenen Schlüssel: überlagert nur die gelesene Profilkennung.
    let profileOverride = null;
    const productProfileId = accounts.profileId;
    accounts.profileId = () => profileOverride ?? productProfileId();
    Object.defineProperty(window, 'activeProfileId', { configurable: true,
      get: () => accounts.profileId(), set: value => { profileOverride = value; } });
    const commands = {
      activateSettingsTab: settings.activateSettingsTab, applyDeckGain: playback.applyDeckGain,
      currentBroadcastMetadata: show.currentBroadcastMetadata, initializeCloudAccount: accounts.initializeCloudAccount,
      loadServerSettings: settings.loadServerSettings, loadTrack: playback.loadTrack,
      // Wie im Produktstart: Darstellung und Überblendung des Profils gemeinsam laden.
      loadProfilePreferences: () => { appearance.loadProfilePreferences(); crossfade.loadProfile(); },
      playPlaylist: playlists.playPlaylist, playlistTracks: playlists.playlistTracks,
      preferenceKey: appearance.preferenceKey, queueChanged: queuePanel.queueChanged,
      renderPlaylists: playlists.renderPlaylists,
      renderQueue: queuePanel.renderQueue, setTheme: appearance.setTheme,
      refreshWishLibrary: wishes.refreshWishLibrary, renderLibrary: library.renderLibrary,
      renderWishes: wishes.renderWishes, restoreMicrophoneSettings: microphone.restoreMicrophoneSettings,
      setLibraryStatus: library.setLibraryStatus, setMode: appearance.setMode,
      startAutoDj: show.startAutoDj, stopAutoDj: show.stopAutoDj, toggleJingle: studio.jingles.toggleJingle,
      unloadDeck: playback.unloadDeck,
    };
    for (const [name, command] of Object.entries(commands)) alias(name, () => command);
    alias('activeDeckName', () => playback.activeDeckName);
    alias('autoDjController', () => show.autoDj);
    alias('autoDjState', () => ({ active: show.isAutoDjActive(), starting: show.isAutoDjStarting(), suspended: show.isHeld() }));
    alias('broadcastController', () => show.broadcast);
    alias('decks', () => playback.decks);
    alias('djHandoverController', () => show.djHandover);
    alias('jingles', () => library.jingles);
    alias('queue', () => queuePanel.queue);
    alias('queueReady', () => queuePanel.isReady());
    alias('signingOut', () => accounts.isSigningOut());
    alias('tracks', () => library.tracks);
    alias('wishActions', () => wishes.wishActions);
    alias('wishController', () => wishes.wishController);
    alias('wishQueue', () => queuePanel.wishQueue);
    qa.ready = () => queueReady && authGate.hidden;
    qa.restoreMicrophone = () => restoreMicrophoneSettings();
    qa.tick = () => qa.audio({ type: 'status', decks: Object.values(qa.native).map(deck => ({...deck})), microphone: { speaking: false } });
    qa.snapshot = () => ({ active: autoDjState.active, starting: autoDjState.starting, activeDeckName,
      fading: !!autoDjController.fadeState, fadeDuration: autoDjController.fadeState?.durationMs,
      preparing: autoDjController.preparingTrackId !== null, queue: [...queue], playOrder: [...qa.playOrder],
      status: autoDjStatus.textContent, decks: JSON.parse(JSON.stringify(decks)), native: JSON.parse(JSON.stringify(qa.native)),
      displayedQueueCount: queueCount.textContent,
      microphone: microphoneDeviceStatus.textContent, settings: microphoneSettingsStatus.textContent, errors: [...qa.errors],
      metadataCalls: [...(qa.metadataCalls || [])],
      metadataStatus: document.querySelector('#broadcast-metadata-notice').hidden ? '' : document.querySelector('#broadcast-metadata-notice').textContent,
      authVisible: !authGate.hidden, appHidden: document.querySelector('#app-shell').hidden, authStatus: authGateStatus.textContent,
      accountMenuOpen:accountMenu.matches(':popover-open'),accountDialogOpen:accountDialog.open,
      accountInitials:document.querySelector('#account-initials').textContent,
      confirmationOpen:confirmationDialog.open,accountStatus:cloudAccountStatus.textContent,accountBusy:signingOut,
      microphonePreparationPending: Boolean(qa.releaseMicrophonePrepare) });
    qa.checkPlaylistSelection = () => {
      const savedTracks = [...tracks];
      const savedType = playlistTypeSelect.value;
      const selectType = type => {
        playlistTypeSelect.value = type;
        playlistTypeSelect.dispatchEvent(new Event('change'));
        const options = type === 'genre' ? document.querySelector('#playlist-genre-values').options : playlistValueSelect.options;
        return [...options].map(option => ({ value: option.value, label: option.textContent }));
      };
      try {
        tracks.clear();
        const emptyGenres = selectType('genre');
        const input = document.querySelector('#playlist-genre-value');
        input.value = 'Dream Pop'; input.dispatchEvent(new Event('input'));
        const emptyEnabled = !playlistSubmitButton.disabled;
        tracks.set('psy', { id: 'psy', genre: 'Psytrance', year: 1997 });
        tracks.set('trance', { id: 'trance', genre: 'Trance', year: 2000 });
        tracks.set('goa', { id: 'goa', genre: 'Goa', year: 1990 });
        tracks.set('unknown', { id: 'unknown', genre: 'Uh La La La' });
        tracks.set('multi', { id: 'multi', genre: 'Dream Pop, Nü Jazz / Ätherklänge', genres: ['Dream Pop', 'Nü Jazz / Ätherklänge'] });
        const populatedGenres = selectType('genre');
        const genreIds = playlistTracks({ type: 'genre', value: 'Psytrance' }).map(track => track.id);
        const dreamIds = playlistTracks({ type: 'genre', value: input.value }).map(track => track.id);
        const decadeOptions = selectType('decade');
        playlistValueSelect.value = '1990';
        const decadeIds = playlistTracks({ type: 'decade', value: playlistValueSelect.value }).map(track => track.id);
        return { emptyGenres, emptyEnabled, populatedGenres, genreIds, dreamIds, decadeOptions, decadeIds };
      } finally {
        tracks.clear();
        for (const [id, track] of savedTracks) tracks.set(id, track);
        selectType(savedType);
      }
    };
    qa.seed = async (count, fade) => {
      await stopAutoDj();
      await unloadDeck('A'); await unloadDeck('B');
      wishQueue.restore([],null); qa.playOrder.length = 0; qa.commands.length = 0; qa.failPlay = ''; qa.analyses = {};
      if (crossfade.isEnabled() !== fade) crossfadeToggle.click();
      crossfadeInput.value = '1';
      for (let i = 1; i <= 60; i++) tracks.set('track-' + i, { id: 'track-' + i, title: 'Prüftitel ' + i, artist: 'Studiotest', duration: 10 });
      for (let i = 1; i <= count; i++) wishQueue.insert(['track-' + i]);
      queueChanged();
    };
    qa.start = startAutoDj;
    qa.receiveWishes = async wishes => {
      qa.wishes = wishes; qa.wishGeneration = (qa.wishGeneration || 0) + 1;
      wishController.setIdentity('wish-test-' + qa.wishGeneration);
      await new Promise(resolve => setTimeout(resolve, 10));
    };
    qa.wishSnapshot = () => ({ all: [...document.querySelector('#wishes-list').children].filter(row=>row.dataset.wishId).map(row=>row.dataset.wishId),
      missing: [...document.querySelector('#missing-wishes-list').children].filter(row=>row.dataset.wishId).map(row=>row.dataset.wishId),
      text: document.querySelector('.wishes-panel').textContent, upperText: document.querySelector('#wishes-list').textContent, queue: [...queue] });
    qa.panelGeometry = () => ['.library-panel','.queue-panel','.wishes-panel'].map(selector => {
      const rect = document.querySelector(selector).getBoundingClientRect();
      return { width: rect.width, height: rect.height, left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
    });
    qa.checkCrossfadePreferences = () => {
      const secondsKey = preferenceKey('crossfade-seconds'), versionKey = preferenceKey('crossfade-dynamic-version');
      const saved = [localStorage.getItem(secondsKey), localStorage.getItem(versionKey)];
      const load = (seconds, version) => {
        if (seconds === null) localStorage.removeItem(secondsKey); else localStorage.setItem(secondsKey, seconds);
        if (version === null) localStorage.removeItem(versionKey); else localStorage.setItem(versionKey, version);
        loadProfilePreferences();
        return crossfadeInput.value;
      };
      try { return { fresh: load(null, null), oldDefault: load('8', null), custom: load('5', null), explicitEight: load('8', '1') }; }
      finally { load(...saved); }
    };
    qa.monitorState = available => qa.audio({type:'status',decks:[],monitor:{available}});
    qa.setMode = setMode;
    qa.emitBroadcast = (status, text = '', presenterName = 'Testmoderator') => qa.broadcast({ status, text, presenterName });
    qa.currentMetadata = currentBroadcastMetadata;
    qa.handover = broadcastController;
    qa.djHandover = djHandoverController;
    qa.refreshMetadata = () => broadcastController.refreshMetadata();
    qa.changeMetadataTitle = title => { tracks.get('track-1').title = title; broadcastController.refreshMetadata(); };
    qa.replacePlaylists = saved => { playlists.replaceAll(saved); renderLibrary(); };
    qa.playlists = () => playlists.list();
    qa.addPlaylist = () => playPlaylist({ type: 'manual', trackIds: ['track-5', 'track-6', 'track-7'] });
    qa.playManually = async () => { await loadTrack('A', 'track-1', true); qa.tick(); };
    qa.startDialog = () => ({ open: document.querySelector('#broadcast-start-dialog').open,
      focused: document.activeElement?.value, count: document.querySelectorAll('dialog[open]').length });
    qa.answerStart = value => document.querySelector('#broadcast-start-dialog button[value="' + value + '"]').click();
    qa.endJingle = () => {
      if (!qa.showJingle) return;
      const current = qa.showJingle; qa.showJingle = null;
      qa.audio({ ...current, type:'jingle-ended' });
    };
    qa.seedJingles = () => { for (const id of ['intro','outro','anderes-outro']) jingles.set(id, {id,title:id,artist:'Studiotest',duration:.2}); };
    qa.tryManualJingle = () => toggleJingle('outro');
    qa.openPreparation = async () => {
      document.querySelector('#broadcast-button').click();
      for (let i = 0; i < 100 && !document.querySelector('#broadcast-start-dialog').open; i++) await new Promise(resolve => setTimeout(resolve, 5));
    };
    qa.prepareShow = async (intro = '', outro = '') => {
      await qa.openPreparation();
      document.querySelector('#show-intro').value = intro;
      document.querySelector('#show-outro').value = outro;
      qa.answerStart('start');
      for (let i = 0; i < 100 && broadcastController.editing; i++) await new Promise(resolve => setTimeout(resolve, 5));
    };
    qa.startShow = async () => {
      await qa.prepareShow();
      qa.startClickAt = performance.now();
      document.querySelector('#broadcast-button').click();
      await new Promise(resolve => setTimeout(resolve, 5));
    };
    qa.showSnapshot = () => ({ phase: broadcastController.phase, state: broadcastController.state, editing: broadcastController.editing,
      held: autoDjState.suspended, label: broadcastButton.textContent.trim(), editLabel: document.querySelector('#show-edit').textContent,
      text: broadcastStatus.textContent,
      selection: qa.showSelection, jingle: qa.showJingle?.trackId, dialog: document.querySelector('#broadcast-start-dialog').open });
    qa.stop = () => autoDjController.stopAutoDj();
    qa.setMonitor = async (a, b, muted) => {
      decks.A.volume = a; decks.B.volume = b; decks.A.muted = muted;
      await applyDeckGain('A'); await applyDeckGain('B');
      return ['A', 'B'].map(name => qa.commands.findLast(command => command.action === 'volume' && command.deck === name));
    };
    qa.end = () => { const name = activeDeckName; qa.native[name].position = 10; qa.native[name].playing = false; qa.audio({type:'ended', deck:name}); qa.tick(); };
    qa.refill = trackId => { wishQueue.insert([trackId]); queueChanged(); };
    qa.clearQueue = () => { wishQueue.replace([]); queueChanged(); };
    qa.nearEnd = (remaining = .5) => { qa.native[activeDeckName].position = 10 - remaining; qa.tick(); };
    qa.talk = async pressed => { qa.hotkey({ pressed }); await new Promise(resolve => setTimeout(resolve, 10)); };
    qa.openMicrophone = async () => { microphoneSettingsButton.click(); await new Promise(resolve => setTimeout(resolve, 10)); };
    qa.selectMicrophoneTab = name => document.querySelector('[data-microphone-tab="' + name + '"]').click();
    qa.microphoneSnapshot = () => ({ device: microphoneDeviceSelect.value,
      deviceLabel: microphoneDeviceSelect.selectedOptions[0]?.textContent,
      selected: document.querySelector('[data-microphone-tab][aria-selected="true"]').dataset.microphoneTab,
      visiblePanels: [...microphoneDialog.querySelectorAll('.microphone-tab-panel')].filter(panel => !panel.hidden).length,
      volume: document.querySelector('#microphone-volume').value,
      hotkeyRecording: document.querySelector('#microphone-hotkey-record').getAttribute('aria-pressed'),
      scrollRequired: microphoneDialog.scrollHeight > microphoneDialog.clientHeight + 2 });
    qa.closeMicrophone = () => microphoneDialog.close();
    qa.showLibraryIssue = () => qa.libraryError({ kind: 'music', incomplete: true, skipped: 1,
      issues: [{name:'Defekter Prüftitel.mp3',kind:'file',reason:'Die Datei konnte nicht als MP3 gelesen oder erkannt werden.'}] });
    qa.libraryIssueSnapshot = () => ({ status: libraryStatus.textContent, detailsVisible: !libraryIssuesButton.hidden,
      textFits: libraryStatus.scrollWidth <= libraryStatus.clientWidth + 1,
      dialogText: libraryIssuesDialog.textContent, dialogOpen: libraryIssuesDialog.open,
      collectionFont: parseFloat(getComputedStyle(document.querySelector('.collection-tab')).fontSize),
      autoDjFont: parseFloat(getComputedStyle(document.querySelector('#autodj-status')).fontSize) });
    qa.clearLibraryIssue = () => qa.libraryChanged({kind:'music',catalog:{folderName:'Testmusik',tracks:[],skipped:0,issues:[]}});
    qa.seedStatusCatalog = () => {
      tracks.clear();
      for (let i=1;i<=1050;i++) tracks.set('status-'+i,{id:'status-'+i,title:'Bibliothekstitel '+i,artist:'Prüfinterpret',genre:'Rock',album:'Prüfung',duration:180});
      qa.statusCatalog={folderName:'Music',tracks:[...tracks.values()].map(track=>({...track})),skipped:0,issues:[]};
      document.querySelector('[data-collection="music"]').click();
      return qa.libraryChanged({kind:'music',catalog:qa.statusCatalog}).then(()=>{
        renderLibrary({resetScroll:true});setLibraryStatus('Bibliothek bereit');
      });
    };
    qa.observeLibrary = () => {
      qa.libraryMutations=0;
      qa.statusRow=trackList.querySelector('.track-row');
      qa.statusAction=qa.statusRow.querySelector('button');qa.statusAction.focus();
      qa.libraryObserver=new MutationObserver(records=>{qa.libraryMutations+=records.length;});
      qa.libraryObserver.observe(libraryPanel,{childList:true,characterData:true,subtree:true,attributes:true});
    };
    qa.backgroundChecks = async () => {
      for (let round=0;round<12;round++) {
        qa.libraryProgress({watched:true,kind:'music',phase:'searching'});
        for (let current=0;current<=1050;current+=20) qa.libraryProgress({watched:true,kind:'music',phase:'reading',current,total:1050,cached:current});
        await qa.libraryChanged({kind:'music',catalog:qa.statusCatalog});
      }
    };
    qa.libraryStability = () => ({text:libraryStatus.textContent.trim(), mutations:qa.libraryMutations,
      sameRow:qa.statusRow===trackList.querySelector('.track-row'),sameFocus:document.activeElement===qa.statusAction,
      footerTop:document.querySelector('.library-footer').getBoundingClientRect().top,
      footerHeight:document.querySelector('.library-footer').getBoundingClientRect().height,
      alignmentError:Math.abs(document.querySelector('.bottom-strip').getBoundingClientRect().right-document.querySelector('.topbar').getBoundingClientRect().right)});
    qa.finishLibraryObservation = () => qa.libraryObserver.disconnect();
    qa.seedReadmePreview = async () => {
      for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
      qa.setMode('dark');
      await qa.libraryChanged({kind:'music',catalog:{folderName:'Beispielbibliothek',skipped:0,issues:[],tracks:[
        {id:'preview-1',title:'Morgenlicht',artist:'Beispielband',genre:'Pop',duration:214},
        {id:'preview-2',title:'Stadtlichter',artist:'Studio Ensemble',genre:'Rock',duration:198},
        {id:'preview-3',title:'Wellenklang',artist:'Beispielband',genre:'Electronic',duration:246},
        {id:'preview-4',title:'Abendwind',artist:'Demo Quartett',genre:'Jazz',duration:232},
        {id:'preview-5',title:'Unterwegs',artist:'Studio Ensemble',genre:'Pop',duration:205},
        {id:'preview-6',title:'Horizont',artist:'Demo Quartett',genre:'Rock',duration:221}
      ]}});
      wishQueue.insert(['preview-3','preview-4','preview-5','preview-6']); queueChanged();
      qa.testTrackDurations=Object.fromEntries([...tracks.values()].map(track=>[track.id,track.duration]));
      tracks.get('preview-1').ramp={...structuredClone(rampPreviewFixture),durationMs:214000};
      tracks.get('preview-2').ramp={...structuredClone(rampPreviewFixture),durationMs:198000,rampMs:32000};
      await loadTrack('A','preview-1',false); await loadTrack('B','preview-2',false);
      await qa.receiveWishes([
        {submissionId:'preview-wish-1',state:'queued',position:1,text:'Beispielband - Morgenlicht',origin:'web',displayName:'Beispielhörer'},
        {submissionId:'preview-wish-2',state:'queued',position:2,text:'Studio Ensemble - Unterwegs',origin:'android',displayName:'Radiogast'},
        {submissionId:'preview-wish-3',state:'received',position:3,text:'Beispielgruppe - Sternenmeer',origin:'knuddels',displayName:'Beispielnick'}
      ]);
      qa.serverState={activeServerId:'default',profiles:[{id:'default',isBuiltIn:true,host:'127.0.0.1',port:8000,mountpoint:'/dj01',username:'synthetic',hasPassword:true}]};
      qa.showSelection={introTrackId:null,outroTrackId:null,topic:'Musik für deinen Feierabend'};
      await broadcastController.refreshAvailability(); await broadcastController.refreshPreparation();
      document.activeElement?.blur();
    };
    qa.openServerSetup = async () => {
      qa.serverState = { activeServerId: 'default', profiles: [{ id: 'default', name: 'Mischwerk · SPCast',
        host: 'mischwerk.spcast.eu', port: 80, mountpoint: '', username: '', hasPassword: false, isBuiltIn: true }] };
      settingsDialog.showModal();
      activateSettingsTab('server');
      await loadServerSettings();
      settingsDialog.scrollTop = settingsDialog.scrollHeight;
    };
    qa.serverSnapshot = () => ({ username: document.querySelector('#server-username').value,
      host: document.querySelector('#server-host').value, mount: document.querySelector('#server-mount').value,
      connectionHidden: document.querySelector('.field-host').hidden, fieldsHidden: serverFields.hidden,
      moderatorId: document.querySelector('#server-moderator-id').value,
      moderatorIdVisible: !document.querySelector('.field-moderator-id').hidden,
      mountPreview: document.querySelector('#server-mount-preview').textContent,
      passwordRequired: serverPasswordInput.required, passwordEmpty: serverPasswordInput.value === '',
      startDisabled: broadcastButton.disabled, status: broadcastStatus.textContent,
      valid: serverSettingsForm.checkValidity(), hint: document.querySelector('#saved-password-hint').textContent });
    qa.saveTestAccess = () => {
      document.querySelector('#server-username').value = 'moderator-test';
      serverPasswordInput.value = 'synthetisches-testpasswort';
      serverSettingsForm.requestSubmit();
    };
    qa.setModeratorId = id => {
      const input = document.querySelector('#server-moderator-id');
      input.value = id;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    qa.editTestAccess = () => serverProfileAction.click();
    qa.toggleTestConnection = () => document.querySelector('#server-connection-toggle').click();
    qa.togglePassword = () => serverPasswordVisibility.click();
    qa.passwordSnapshot = () => ({ visible: serverPasswordInput.type === 'text',
      empty: serverPasswordInput.value === '', matchesSaved: serverPasswordInput.value === qa.savedTestPassword,
      pressed: serverPasswordVisibility.getAttribute('aria-pressed'), label: serverPasswordVisibility.getAttribute('aria-label'),
      revealCalls: qa.revealCalls || 0 });
    qa.selectSettingsTab = name => activateSettingsTab(name);
    qa.refreshAccount = initializeCloudAccount;
    qa.refreshWishActions = () => wishActions.refresh();
    qa.resetWishActions = () => { wishActions.setIdentity(''); wishActions.setIdentity('studio-test-dj'); };
    qa.refreshWishLibrary = refreshWishLibrary;
    qa.setBroadcastState = state => broadcastController.updateUi(state,'Isolierter Prüfzustand');
    qa.tabsSnapshot = () => ({ selected: document.querySelector('[data-settings-tab][aria-selected="true"]')?.dataset.settingsTab,
      visiblePanels: [...document.querySelectorAll('#settings-dialog > .settings-modal > [role="tabpanel"]')].filter(panel => !panel.hidden).map(panel => panel.id),
      selectedCount: document.querySelectorAll('[data-settings-tab][aria-selected="true"]').length,
      scrollRequired: settingsDialog.scrollHeight > settingsDialog.clientHeight + 2 });
    qa.finishServerSetup = async () => { settingsDialog.close(); qa.serverState = null; await broadcastController.refreshAvailability(); };
}

module.exports = { installQaAdapter };
