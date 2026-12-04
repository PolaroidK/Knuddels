const { test, expect } = require('../../hilfen/browser.cjs');
const path = require('node:path');
const fs = require('node:fs/promises');
const { randomUUID, createHash } = require('node:crypto');
const model = require('../../../listener-charts-model.cjs');
const work = path.resolve(__dirname, '../../../..', '../../build/android-radio/web-screenshots');
async function fixture(page) {
  const errors = [], external = [];
  page.on('pageerror', error => errors.push(error.message));
  const state = model.initialState();
  let now = Date.parse('2026-11-10T12:00:00Z'), failRecent = false, loseVoteResponse = false, reportReads = 0, visible = true, failVisibility = false;
  let voteGate, recentGate, monthsGate, failVote = false, corruptRecent = false, recentReads=0;
  const voteRequests = [];
  let songs = Array.from({length:10}, (_, i) => {
    const song = { artist: i ? `Beispielband ${i + 1}` : 'Beispielband', title: i ? `Lieblingssong ${i + 1}` : 'Abendlicht - Live', timestamp: now / 1000 - i * 240 };
    return {...song,id:model.songKey(song)};
  });
  const voter = name => createHash('sha256').update(name).digest('hex');
  const owner = voter('test-browser');
  for (let i = 0; i < 3; i++) {
    model.castVote(state, {voter:voter(`october-${i}`),commandId:randomUUID(),month:'2026-10',songId:songs[i].id,stars:5-i}, songs, Date.parse('2026-10-15T12:00:00Z'));
    model.castVote(state, {voter:voter(`other-${i}`),commandId:randomUUID(),month:'2026-11',songId:songs[i].id,stars:5-i}, songs, now);
  }
  model.closeMonths(state, now);
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/firebase-client.js')) return route.fulfill({contentType:'text/javascript',body:'export async function getRadioFirebaseClient(){return null;}'});
    if (url.hostname === '127.0.0.1' && url.pathname.startsWith('/preview/listener-charts/')) {
      model.closeMonths(state, now);
      const month = model.monthKey(now);
      if (url.pathname.endsWith('/settings')) return route.fulfill({json:{visible}});
      if (url.pathname.endsWith('/visibility')) {
        if (failVisibility) return route.fulfill({status:503,json:{error:'Die Änderung konnte nicht gespeichert werden.'}});
        visible = route.request().postDataJSON().visible;
        return route.fulfill({json:{saved:true,visible}});
      }
      if (url.pathname.endsWith('/recent')) {
        recentReads++;
        if (corruptRecent) return route.fulfill({json:{month,songs:null}});
        if (failRecent) return route.fulfill({status:503,json:{error:'Die zuletzt gespielten Songs sind gerade nicht erreichbar.'}});
        const snapshot={month,songs:songs.map(song=>({...song,stars:state.months[month]?.votes[`${owner}:${song.id}`]?.stars || 0}))};
        if(recentGate){const gate=recentGate;recentGate=null;await gate;}
        return route.fulfill({json:snapshot});
      }
      if (url.pathname.endsWith('/months')) { if(monthsGate){const gate=monthsGate;monthsGate=null;await gate;}return route.fulfill({json:{months:[...new Set([month,...Object.keys(state.months)])].sort().reverse()}}); }
      if (url.pathname.endsWith('/report')) { reportReads++; return route.fulfill({json:model.report(state,url.searchParams.get('month'),now)}); }
      if (url.pathname.endsWith('/vote')) {
        voteRequests.push(route.request().postDataJSON());
        if(voteGate){const gate=voteGate;voteGate=null;await gate;}
        if(failVote)return route.fulfill({status:503,json:{error:'Die Änderung konnte nicht gespeichert werden.'}});
        let value;
        try { value = model.castVote(state,{...route.request().postDataJSON(),voter:owner},songs,now); }
        catch(error) { return route.fulfill({status:error.status || 400,json:{error:error.message}}); }
        if (loseVoteResponse) { loseVoteResponse = false; return route.abort('failed'); }
        return route.fulfill({json:value});
      }
      throw new Error('Unbekannte lokale Charts-Anfrage.');
    }
    if (url.hostname === '127.0.0.1') return route.continue();
    if (url.hostname === 'www.gstatic.com' && url.pathname.endsWith('/firebase-firestore.js')) return route.fulfill({contentType:'text/javascript',body:'export const doc=()=>({});export const getFirestore=()=>({});export const onSnapshot=()=>()=>{};'});
    if (url.pathname.endsWith('/getPublicStationState')) return route.fulfill({json:{updatedAt:Date.now(),wishboxOpen:true,onAir:true,moderatorNick:'Beispielmoderation',topic:'MischWerk Radio Show'}});
    if (url.href === 'https://mischwerk.sp.radio.fm/statistics?json=1') return route.fulfill({json:{totalstreams:1,activestreams:1,streams:[{id:1,streampath:'/stream',serverurl:'https://mischwerk.spcast.eu',streamstatus:1,backupstatus:0,songtitle:'Beispielband - Abendlicht'}]}});
    if (url.pathname.endsWith('/history.json')) return route.fulfill({json:songs.map(song=>({timestamp:song.timestamp,metadata:{song:`${song.artist} - ${song.title}`}}))});
    if (url.pathname.endsWith('/whoIsLive.php')) return route.fulfill({body:'autodj'});
    external.push(url.origin+url.pathname); return route.abort();
  });
  return { songs, state, owner, voteRequests, get reportReads(){return reportReads;},get recentReads(){return recentReads;},
    holdMonths(){let release;monthsGate=new Promise(resolve=>release=resolve);return()=>release();},
    failVote(value){failVote=value;},
    corruptRecent(value){corruptRecent=value;},
    holdNextVote(){let release;voteGate=new Promise(resolve=>{release=resolve;});return()=>release();},
    holdNextRecent(){let release;recentGate=new Promise(resolve=>{release=resolve;});return()=>release();},
    visibility(value){visible=value;}, failVisibility(value){failVisibility=value;},
    failRecent(value){failRecent=value;}, loseNextResponse(){loseVoteResponse=true;}, month(value){now=Date.parse(value);},
    verify(){expect(errors).toEqual([]);expect(external).toEqual([]);} };
}
async function role(page, value) {
  await expect(page.locator('body')).not.toHaveAttribute('inert');
  await page.keyboard.press('Control+Backquote');
  await page.locator(`button[data-preview-role="${value}"]`).click();
  if(value==='unauthorized')await page.locator('#editor-close').click();
}

test('Weihnachtskugeln färben Vorschau und bestätigte Bewertung ein', async ({ page }, testInfo) => {
  await page.clock.install({time:new Date('2026-11-10T12:00:00Z')});
  const f = await fixture(page);
  await page.goto('/preview/?appearance=christmas#hoerercharts');
  const card = page.locator('.chart-song').first();
  const balls = card.locator('.chart-star-label');
  const ballAppearance = index => balls.nth(index).evaluate(label => {
    const style = getComputedStyle(label, '::before');
    return { image: style.backgroundImage, filter: style.filter };
  });
  const three = card.getByRole('radio', { name: '3 Weihnachtskugeln', exact: true });
  await expect(three).toBeEnabled();
  await expect(card.locator('.chart-rating-star').first()).toBeHidden();
  const muted = 'saturate(0.12) brightness(1.2)';
  const empty = await ballAppearance(0);
  expect(empty.image).toContain('xmas-kugel.png');
  expect(empty.filter).toBe(muted);
  if (testInfo.project.name === 'desktop') {
    await three.hover();
    await expect.poll(async () => (await ballAppearance(2)).filter).toBe('brightness(1.16)');
    expect((await ballAppearance(3)).filter).toBe(muted);
    expect(f.voteRequests).toEqual([]);
  }
  await three.check();
  await expect(card.locator('.chart-song-status')).toHaveText('3 von 5 Weihnachtskugeln');
  await expect(three).toBeChecked();
  await expect.poll(async () => (await ballAppearance(2)).filter).toBe('none');
  expect((await ballAppearance(3)).filter).toBe(muted);
  expect(f.voteRequests.map(request => request.stars)).toEqual([3]);
  await card.screenshot({ path: testInfo.outputPath('weihnachtskugeln.png') });
  if (testInfo.project.name === 'mobile') {
    const size = page.viewportSize();
    await page.setViewportSize({ ...size, width: 320 });
    expect(await page.locator('html').evaluate(root => root.scrollWidth === root.clientWidth)).toBe(true);
    const rating = await card.locator('.chart-stars').boundingBox();
    const song = await card.boundingBox();
    expect(rating.x + rating.width).toBeLessThanOrEqual(song.x + song.width);
    await page.setViewportSize(size);
  }

  await role(page, 'admin');
  await page.evaluate(() => location.hash = 'designs');
  await page.locator('#seasonal-appearance').uncheck();
  await page.evaluate(() => location.hash = 'hoerercharts');
  await expect(card.getByRole('radio', { name: '3 Sterne', exact: true })).toBeChecked();
  await expect(card.locator('.chart-song-status')).toHaveText('3 von 5 Sternen');
  expect((await ballAppearance(0)).image).toBe('none');
  await expect(card.locator('.chart-rating-star').first()).toBeVisible();
  expect(f.voteRequests.map(request => request.stars)).toEqual([3]);
  f.verify();
});

test('Songliste lädt schon auf Start vor; Seitenwechsel behalten bestätigte Songs ohne doppelte Abrufe',async({page})=>{
  await page.clock.install();await page.clock.pauseAt(new Date());
  const f=await fixture(page),release=f.holdNextRecent();
  await page.goto('/preview/');
  await expect.poll(()=>f.recentReads).toBe(1);
  await expect(page.locator('#page-hoerercharts')).toBeHidden();
  await page.evaluate(()=>location.hash='hoerercharts');
  await expect(page.locator('#page-hoerercharts')).toBeVisible();
  expect(f.recentReads).toBe(1);
  release();await expect(page.locator('.chart-song')).toHaveCount(10);
  const card=page.locator('.chart-song').first();
  await card.getByRole('radio',{name:'3 Sterne',exact:true}).check();
  await expect(card.locator('.chart-song-status')).toHaveText('3 von 5 Sternen');
  await page.evaluate(()=>{window.chartBefore=document.querySelector('.chart-song');location.hash='start';});
  await expect(page.locator('#page-hoerercharts')).toBeHidden();
  await page.clock.fastForward(15000);expect(f.recentReads).toBe(1);
  const refresh=f.holdNextRecent();
  await page.evaluate(()=>location.hash='hoerercharts');
  await expect.poll(()=>f.recentReads).toBe(2);
  await expect(card.getByRole('radio',{name:'3 Sterne',exact:true})).toBeChecked();
  await expect(page.locator('#charts-feedback')).toBeEmpty();
  expect(await page.evaluate(()=>chartBefore===document.querySelector('.chart-song'))).toBe(true);
  refresh();await expect(card.getByRole('radio',{name:'3 Sterne',exact:true})).toBeEnabled();f.verify();
});

test('Ungültige Listenantworten behalten bestätigte Songs und erlauben eine sichere Wiederholung',async({page})=>{
  await page.clock.install();await page.clock.pauseAt(new Date());
  const f=await fixture(page);await page.goto('/preview/#hoerercharts');
  await expect(page.locator('.chart-song')).toHaveCount(10);
  f.corruptRecent(true);await page.evaluate(()=>window.dispatchEvent(new Event('radio:pagechange')));
  await expect(page.locator('#charts-feedback')).toHaveText('Die Songliste konnte nicht geladen werden. Bitte versuche es erneut.');
  await expect(page.locator('.chart-song')).toHaveCount(10);
  await expect(page.locator('.chart-song input:disabled')).toHaveCount(50);
  f.corruptRecent(false);await page.locator('#charts-retry').click();
  await expect(page.locator('#charts-feedback')).toBeEmpty();
  await expect(page.locator('.chart-song input:disabled')).toHaveCount(0);f.verify();
});

test('Ausgeblendete Chartstürmer laden im Hintergrund keine Songliste',async({page})=>{
  await page.clock.install();await page.clock.pauseAt(new Date());
  const f=await fixture(page);f.visibility(false);await page.goto('/preview/');
  await expect(page.locator('.nav [data-page-link="hoerercharts"]')).toBeHidden();
  await page.clock.fastForward(15000);expect(f.recentReads).toBe(0);f.verify();
});

test('Vorgeladene Sterne sind kontogebunden; verspätete Antworten eines früheren Kontos werden verworfen',async({page})=>{
  await page.clock.install();await page.clock.pauseAt(new Date());const f=await fixture(page);
  await page.route('**/firebase-client.js',route=>route.fulfill({contentType:'text/javascript',body:`
    const listeners=new Set();let user={uid:'first'},reads=0,hold=false,release,releaseVote;
    window.chartAccount={change:value=>{user=value;for(const fn of listeners)fn(user);},hold:()=>hold=true,release:()=>release(),reads:()=>reads,votePending:()=>!!releaseVote,finishVote:()=>releaseVote()};
    const client={auth:{get currentUser(){return user;}},db:{},ensureAnonymousUser:async()=>user,
      onUserChanged:fn=>{listeners.add(fn);fn(user);return()=>listeners.delete(fn);},callable:name=>async payload=>{
        if(name==='getSongRatingSettings')return{data:{visible:true}};
        if(name==='getRecentSongRatings'){
          reads++;const owner=user?.uid;
          if(hold){hold=false;await new Promise(resolve=>release=resolve);}
          return{data:{month:'2026-11',songs:[{id:'${f.songs[0].id}',title:'Abendlicht',artist:'Beispielband',stars:owner==='first'?4:1}]}};
        }
        if(name==='submitSongRating'){await new Promise(resolve=>releaseVote=resolve);return{data:{saved:true,month:payload.month,songId:payload.songId,stars:payload.stars}};}
        return{data:{ready:false,entries:[],profiles:[],moderators:[]}};
      }};
    export async function getRadioFirebaseClient(){return client;}
  `}));
  await page.goto('/preview/?firebase=live');
  await expect(page.locator('.chart-song')).toHaveCount(1);
  await page.evaluate(()=>location.hash='hoerercharts');
  await expect(page.locator('.chart-song input[value="4"]')).toBeChecked();
  const reads=await page.evaluate(()=>chartAccount.reads());
  await page.evaluate(()=>{chartAccount.hold();window.dispatchEvent(new Event('radio:pagechange'));});
  await expect.poll(()=>page.evaluate(()=>chartAccount.reads())).toBe(reads+1);
  await page.evaluate(()=>chartAccount.change({uid:'second'}));
  await expect(page.locator('.chart-song input[value="1"]')).toBeChecked();
  await page.evaluate(()=>chartAccount.release());
  await expect(page.locator('.chart-song input[value="1"]')).toBeChecked();
  await expect(page.locator('.chart-song input[value="4"]')).not.toBeChecked();
  await page.locator('.chart-song input[value="3"]').check();
  await expect.poll(()=>page.evaluate(()=>chartAccount.votePending())).toBe(true);
  await page.evaluate(()=>chartAccount.change({uid:'third'}));
  await expect(page.locator('.chart-song input[value="1"]')).toBeChecked();
  await page.evaluate(()=>chartAccount.finishVote());
  await expect(page.locator('.chart-song input[value="1"]')).toBeChecked();
  await expect(page.locator('.chart-song input[value="3"]')).not.toBeChecked();
  await page.evaluate(()=>chartAccount.change(null));await expect(page.locator('.chart-song')).toHaveCount(0);f.verify();
});

test('Bewertung entfernen benötigt keinen Dialog, wartet auf Bestätigung und erlaubt direkt neue Sterne',async({page})=>{
  await page.clock.install();await page.clock.pauseAt(new Date());
  const f=await fixture(page);let dialogs=0;page.on('dialog',dialog=>{dialogs++;dialog.dismiss();});
  await page.goto('/preview/#hoerercharts');await expect(page.locator('.chart-song')).toHaveCount(10);
  const card=page.locator('.chart-song').first(),second=page.locator('.chart-song').nth(1),remove=card.getByRole('button',{name:'Bewertung entfernen',exact:true});
  await expect(remove).toBeHidden();
  await card.getByRole('radio',{name:'3 Sterne',exact:true}).check();await expect(remove).toBeVisible();
  await second.getByRole('radio',{name:'2 Sterne',exact:true}).check();await expect(second.locator('.chart-song-status')).toHaveText('2 von 5 Sternen');
  const release=f.holdNextVote();await remove.click();
  await expect(card.locator('.chart-song-status')).toHaveText('Wird entfernt …');
  await expect(card.getByRole('radio',{name:'3 Sterne',exact:true})).toBeChecked();
  await expect(remove).toBeDisabled();await expect(card.locator('input:disabled')).toHaveCount(5);
  expect(model.report(f.state,'2026-11').totalVotes).toBe(5);release();
  await expect(card.locator('.chart-song-status')).toHaveText('Bewertung entfernt');
  await expect(card.locator('input:checked')).toHaveCount(0);await expect(remove).toBeHidden();
  await expect(card.getByRole('radio',{name:'1 Stern',exact:true})).toBeFocused();
  expect(model.report(f.state,'2026-11').totalVotes).toBe(4);
  await expect(second.getByRole('radio',{name:'2 Sterne',exact:true})).toBeChecked();
  await page.reload();await expect(card.locator('input:checked')).toHaveCount(0);await expect(remove).toBeHidden();
  await card.getByRole('radio',{name:'5 Sterne',exact:true}).check();await expect(remove).toBeEnabled();
  await remove.focus();await page.keyboard.press('Enter');
  await expect(card.locator('.chart-song-status')).toHaveText('Bewertung entfernt');
  expect(dialogs).toBe(0);expect(f.voteRequests.filter(value=>value.stars===0)).toHaveLength(2);f.verify();
});

test('Fehlgeschlagene und verlorene Rücknahmen behalten denselben Auftrag für sichere Wiederholung',async({page})=>{
  await page.clock.install();await page.clock.pauseAt(new Date());
  const f=await fixture(page);await page.goto('/preview/#hoerercharts');
  const card=page.locator('.chart-song').first();await card.getByRole('radio',{name:'4 Sterne',exact:true}).check();
  await expect(card.locator('.chart-song-status')).toHaveText('4 von 5 Sternen');f.failVote(true);
  await card.getByRole('button',{name:'Bewertung entfernen'}).click();
  await expect(card.locator('.chart-song-status')).toHaveText('Die Änderung konnte nicht gespeichert werden.');
  await expect(card.getByRole('radio',{name:'4 Sterne',exact:true})).toBeChecked();
  expect(model.report(f.state,'2026-11').totalVotes).toBe(4);
  f.failVote(false);f.loseNextResponse();await card.getByRole('button',{name:'Erneut versuchen'}).click();
  await expect(card.locator('.chart-song-status')).toContainText('erneut versuchen');
  expect(model.report(f.state,'2026-11').totalVotes).toBe(3);
  await card.getByRole('button',{name:'Erneut versuchen'}).click();
  await expect(card.locator('.chart-song-status')).toHaveText('Bewertung entfernt');
  await expect(card.getByRole('button',{name:'Erneut versuchen'})).toBeHidden();
  expect(new Set(f.voteRequests.slice(1).map(value=>value.commandId)).size).toBe(1);
  expect(f.voteRequests.slice(1).every(value=>value.stars===0)).toBe(true);
  expect(model.report(f.state,'2026-11').totalVotes).toBe(3);f.verify();
});

test('Eine wiederholte Rücknahmequittung überschreibt keine inzwischen neu gesetzte eigene Bewertung',async({page})=>{
  await page.clock.install();await page.clock.pauseAt(new Date());
  const f=await fixture(page);await page.goto('/preview/#hoerercharts');
  const card=page.locator('.chart-song').first();await card.getByRole('radio',{name:'2 Sterne',exact:true}).check();
  await expect(card.locator('.chart-song-status')).toHaveText('2 von 5 Sternen');f.loseNextResponse();
  await card.getByRole('button',{name:'Bewertung entfernen'}).click();
  await expect(card.locator('.chart-song-status')).toContainText('erneut versuchen');
  model.castVote(f.state,{voter:f.owner,commandId:randomUUID(),month:'2026-11',songId:f.songs[0].id,stars:5},f.songs,Date.parse('2026-11-10T12:00:00Z'));
  await card.getByRole('button',{name:'Erneut versuchen'}).click();
  await expect(card.locator('.chart-song-status')).toHaveText('5 von 5 Sternen');
  await expect(card.getByRole('radio',{name:'5 Sterne',exact:true})).toBeChecked();
  await expect(card.getByRole('button',{name:'Bewertung entfernen'})).toBeVisible();
  expect(model.report(f.state,'2026-11').totalVotes).toBe(4);f.verify();
});

test('Eine verspätete Listenantwort stellt entfernte Sterne nicht wieder her',async({page})=>{
  await page.clock.install();await page.clock.pauseAt(new Date());
  const f=await fixture(page);await page.goto('/preview/#hoerercharts');
  const card=page.locator('.chart-song').first();await card.getByRole('radio',{name:'3 Sterne',exact:true}).check();
  await expect(card.locator('.chart-song-status')).toHaveText('3 von 5 Sternen');
  const reads=f.recentReads,release=f.holdNextRecent();
  await page.evaluate(()=>window.dispatchEvent(new Event('radio:pagechange')));
  await expect.poll(()=>f.recentReads).toBe(reads+1);
  await card.getByRole('button',{name:'Bewertung entfernen'}).click();
  await expect(card.locator('.chart-song-status')).toHaveText('Bewertung entfernt');
  const staleResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/preview/listener-charts/recent');
  release();
  await (await staleResponse).finished();
  await page.clock.runFor(1);
  await expect(card.locator('input:checked')).toHaveCount(0);
  await expect.poll(async()=>{await page.clock.runFor(5000);return f.recentReads;}).toBeGreaterThan(reads+1);
  await expect(card.locator('input:checked')).toHaveCount(0);
  await expect(card.getByRole('button',{name:'Bewertung entfernen'})).toBeHidden();f.verify();
});
test('Alle zehn Songs sind einzeln bewertbar; Änderungen und Neuladen behalten genau eine eigene Stimme pro Song', async({page})=>{
  const f = await fixture(page);
  await page.goto('/preview/#hoerercharts');
  await expect(page.locator('.chart-song')).toHaveCount(10);
  await expect(page).toHaveTitle('Chartstürmer · Radio MischWerk');
  const player = await page.locator('#player').elementHandle();
  for (let i=0;i<10;i++) {
    const card = page.locator('.chart-song').nth(i);
    await card.getByRole('radio',{name:'5 Sterne',exact:true}).check();
    await expect(card.locator('.chart-song-status')).toHaveText('5 von 5 Sternen');
  }
  expect(model.report(f.state,'2026-11').totalVotes).toBe(13);
  const first=page.locator('.chart-song').first();
  await first.getByRole('radio',{name:'2 Sterne',exact:true}).check();
  await expect(first.locator('.chart-song-status')).toHaveText('2 von 5 Sternen');
  expect(model.report(f.state,'2026-11').totalVotes).toBe(13);
  expect(await player.evaluate(el=>el===document.getElementById('player'))).toBe(true);
  await page.reload();
  await expect(page.locator('.chart-song').first().getByRole('radio',{name:'2 Sterne',exact:true})).toBeChecked();
  await expect(page.locator('.chart-song').last().getByRole('radio',{name:'5 Sterne',exact:true})).toBeChecked();
  f.verify();
});
test('Ein verlorener Speicherbeleg lässt sich ohne Doppelzählung wiederholen; ein neuer Monat beginnt ohne eigene Sterne', async({page})=>{
  await page.clock.install(); await page.clock.pauseAt(new Date());
  const f=await fixture(page);
  await page.goto('/preview/#hoerercharts');
  await expect(page.locator('.chart-song')).toHaveCount(10);
  f.loseNextResponse();
  const card=page.locator('.chart-song').first();
  // Nach einer verlorenen Antwort stellt die Oberfläche sofort die bestätigten Sterne wieder her.
  await card.getByRole('radio',{name:'4 Sterne',exact:true}).click();
  await expect(card.locator('.chart-song-status')).toContainText('erneut versuchen');
  expect(model.report(f.state,'2026-11').totalVotes).toBe(4);
  await card.getByRole('button',{name:'Erneut versuchen'}).click();
  await expect(card.locator('.chart-song-status')).toHaveText('4 von 5 Sternen');
  expect(model.report(f.state,'2026-11').totalVotes).toBe(4);
  f.month('2026-12-01T12:00:00Z');
  await page.clock.fastForward(5000);
  await expect(page.locator('#charts-month')).toHaveText('Dezember 2026');
  await expect(card.getByRole('radio',{name:'4 Sterne',exact:true})).not.toBeChecked();
  await card.getByRole('radio',{name:'1 Stern',exact:true}).check();
  await expect(card.locator('.chart-song-status')).toHaveText('1 von 5 Sternen');
  expect(model.report(f.state,'2026-11',Date.parse('2026-12-01T12:00:00Z')).totalVotes).toBe(4);
  expect(model.report(f.state,'2026-12',Date.parse('2026-12-01T12:00:00Z')).totalVotes).toBe(1);
  f.verify();
});
test('Monatsauswertung und Export erscheinen nur in der Adminansicht; vergangene Monate bleiben auswählbar',async({page})=>{
  const f=await fixture(page);
  await page.goto('/preview/#hoerercharts');
  await expect(page.locator('.chart-song')).toHaveCount(10);
  await expect(page.locator('#charts-admin')).toBeHidden(); expect(f.reportReads).toBe(0);
  await role(page,'scheduleEditor');
  await expect(page.locator('#charts-admin')).toBeHidden(); expect(f.reportReads).toBe(0);
  await role(page,'admin');
  await expect(page.locator('#charts-admin-link')).not.toHaveAttribute('hidden');
  await expect(page.locator('#charts-admin')).toBeHidden();await expect.poll(()=>f.reportReads).toBeGreaterThan(0);
  await page.evaluate(()=>location.hash='auswertung');
  await expect(page.locator('#charts-admin')).toBeVisible();
  await expect(page.locator('#charts-report-rows tr')).toHaveCount(3);
  await page.locator('#charts-report-month').selectOption('2026-10');
  await expect(page.locator('#charts-report-status')).toContainText('Abgeschlossener Monat');
  const downloadPromise=page.waitForEvent('download'); await page.locator('#charts-export').click();
  const download=await downloadPromise;
  expect(download.suggestedFilename()).toBe('MischWerk-Hoerercharts_2026-10.csv');
  const csvFile=path.resolve(__dirname,'../../../..','../../build/android-radio/web-tests/charts-export.csv');
  await download.saveAs(csvFile);
  const text=await fs.readFile(csvFile,'utf8'); expect(text.startsWith('\uFEFF')).toBe(true); expect(text).toContain('"Stimmen"'); expect(text).toContain('Abendlicht - Live');
  await role(page,'unauthorized');
  await expect(page.locator('#charts-admin')).toBeHidden(); await expect(page.locator('#charts-report-rows tr')).toHaveCount(0);
  f.verify();
});
test('Monat steht beim Öffnen fest; Admin lädt Bericht und Monatsliste parallel ohne Erklärungstext',async({page})=>{
  await page.clock.install({time:new Date('2026-11-10T12:00:00Z')});await page.clock.pauseAt(new Date('2026-11-10T12:00:01Z'));
  const f=await fixture(page),release=f.holdMonths();await page.goto('/preview/');
  await role(page,'admin');await expect.poll(()=>f.reportReads).toBeGreaterThan(0);
  await expect(page.locator('#charts-report-rows tr')).toHaveCount(3);
  expect(await page.locator('#charts-report-month').inputValue()).toBe('2026-11');
  await page.evaluate(()=>location.hash='auswertung');
  await expect(page.locator('#charts-report-month option:checked')).toHaveText('November 2026');
  await expect(page.locator('#charts-report-status')).toContainText('3 Stimmen');
  await expect(page.locator('#charts-visibility-scope')).toHaveCount(0);
  await expect(page.locator('#charts-admin')).not.toContainText('Gilt für Homepage und Android.');
  release();await expect(page.locator('#charts-report-month option')).toHaveCount(2);
  await expect(page.locator('#charts-report-month')).toHaveValue('2026-11');
  await role(page,'unauthorized');await expect(page.locator('#charts-report-rows')).toBeEmpty();f.verify();
});

test('Fehler verhindern weitere Bewertungen bis zur Erholung; Sterne bleiben mit der Tastatur bedienbar',async({page})=>{
  const f=await fixture(page); f.failRecent(true);
  await page.goto('/preview/#hoerercharts');
  await expect(page.locator('#charts-feedback')).toContainText('nicht erreichbar');
  await expect(page.locator('.chart-song')).toHaveCount(0);
  f.failRecent(false); await page.locator('#charts-retry').click();
  await expect(page.locator('.chart-song')).toHaveCount(10);
  const first=page.locator('.chart-song').first();
  await first.getByRole('radio',{name:'1 Stern',exact:true}).focus(); await page.keyboard.press('Space');
  await expect(first.locator('.chart-song-status')).toHaveText('1 von 5 Sternen');
  await first.getByRole('radio',{name:'1 Stern',exact:true}).focus(); await page.keyboard.press('ArrowRight');
  await expect(first.getByRole('radio',{name:'2 Sterne',exact:true})).toBeChecked();
  await expect(first.locator('.chart-song-status')).toHaveText('2 von 5 Sternen');
  f.verify();
});
test('Goldleiste hält Normalzeilen kompakt; sichtbare Aktionen und echte Fehler bekommen ihren nötigen Platz',async({page},testInfo)=>{
  await page.clock.install();await page.clock.pauseAt(new Date());
  const f=await fixture(page);await page.goto('/preview/#hoerercharts');
  await expect(page.locator('.chart-song')).toHaveCount(10);await page.evaluate(()=>document.fonts.ready);
  const card=page.locator('.chart-song').first(),status=card.locator('.chart-song-status');
  const geometry=()=>card.evaluate(el=>({height:el.getBoundingClientRect().height,nextTop:el.nextElementSibling.offsetTop,starsHeight:el.querySelector('.chart-stars').getBoundingClientRect().height}));
  const baseline=await geometry();
  const normal=await card.evaluate(el=>{
    const text=el.querySelector('.chart-song-meta').getBoundingClientRect(),rating=el.querySelector('.chart-song-rating').getBoundingClientRect();
    return {height:el.getBoundingClientRect().height,actionsHeight:el.querySelector('.chart-song-actions').getBoundingClientRect().height,
      statusHeight:el.querySelector('.chart-song-status').getBoundingClientRect().height,alignment:Math.abs(text.y+text.height/2-rating.y-rating.height/2)};
  });
  expect(normal.actionsHeight).toBe(0);expect(normal.statusHeight).toBe(17);
  if(testInfo.project.name==='desktop'){expect(normal.height).toBe(120);expect(normal.alignment).toBeLessThanOrEqual(1);}
  const capture=async stars=>{if(process.env.CAPTURE_WEB_SCREENSHOTS==='true')await card.screenshot({path:path.join(work,`charts-${testInfo.project.name}-rating-${stars}.png`),animations:'disabled'});};
  await expect(status).toHaveText('Noch nicht bewertet');await expect(status).toHaveAttribute('data-rated','false');
  await expect(card.locator('input:checked')).toHaveCount(0);await expect(card.locator('.chart-star-label svg')).toHaveCount(5);
  await expect(card.locator('.chart-star-label svg').first()).toHaveCSS('fill','none');
  await expect(card.locator('.chart-stars')).toHaveCSS('border-radius','999px');
  await expect(card.locator('.chart-star-label').first()).toHaveCSS('border-width','0px');
  await expect(card.locator('.chart-star-label svg').first()).toHaveCSS('stroke-width','1.65px');
  await expect(card.locator('.chart-star-label svg').first()).toHaveCSS('width','25px');
  await expect(card.locator('.chart-star-label svg').first()).toHaveCSS('transition-duration','0s');await capture(0);
  await page.keyboard.press('Tab');await card.getByRole('radio',{name:'1 Stern',exact:true}).focus();
  await expect(card.locator('.chart-star-label').first()).toHaveCSS('outline-width','2px');
  await page.keyboard.press('Space');
  for(let stars=1;stars<=5;stars++){
    if(stars>1)await card.getByRole('radio',{name:`${stars} Sterne`,exact:true}).check();
    await expect(status).toHaveText(`${stars} von 5 Sternen`);await expect(status).toHaveAttribute('data-rated','true');
    await expect(card.locator('.chart-star-label[data-active="true"]')).toHaveCount(stars);
    await expect(status).toHaveCSS('color','rgb(230, 199, 123)');
    if(testInfo.project.name==='desktop')expect(await geometry()).toEqual(baseline);
    if(stars===3||stars===5)await capture(stars);
  }
  const rated=await geometry();
  const release=f.holdNextVote();await card.getByRole('radio',{name:'2 Sterne',exact:true}).check();
  await expect(status).toHaveText('Wird gespeichert …');await expect(status).toHaveAttribute('data-rated','false');
  expect(await geometry()).toEqual(rated);expect(f.state.months['2026-11'].votes[`${f.owner}:${f.songs[0].id}`].stars).toBe(5);await capture('pending');
  release();await expect(status).toHaveText('2 von 5 Sternen');
  f.failVote(true);await card.getByRole('button',{name:'Bewertung entfernen',exact:true}).click();
  await expect(status).toHaveText('Die Änderung konnte nicht gespeichert werden.');
  await expect(card.getByRole('radio',{name:'2 Sterne',exact:true})).toBeChecked();
  await expect(card.getByRole('button',{name:'Erneut versuchen'})).toBeVisible();
  expect(await card.locator('.chart-song-feedback').evaluate(el=>el.scrollHeight<=el.clientHeight&&el.scrollWidth<=el.clientWidth)).toBe(true);
  expect(await card.locator('.chart-song-status').evaluate(el=>el.scrollHeight<=el.clientHeight)).toBe(true);await capture('error');
  f.failVote(false);await card.getByRole('button',{name:'Erneut versuchen'}).click();
  await expect(status).toHaveText('Bewertung entfernt');await expect(card.locator('input:checked')).toHaveCount(0);
  await expect(card.locator('.chart-star-label[data-active="true"]')).toHaveCount(0);expect(await geometry()).toEqual(baseline);
  await expect(card.locator('.chart-song-actions')).toBeHidden();
  if(testInfo.project.name==='mobile'){
    await card.getByRole('radio',{name:'3 Sterne',exact:true}).tap();await expect(status).toHaveText('3 von 5 Sternen');
    await expect(card.locator('.chart-stars')).toHaveAttribute('data-preview','false');
  }
  f.verify();
});

test('Schweben füllt alle Sterne bis zur Auswahl und verändert die gespeicherte Bewertung nicht',async({page})=>{
  const f=await fixture(page);
  await page.goto('/preview/#hoerercharts'); await expect(page.locator('.chart-song')).toHaveCount(10);
  const card=page.locator('.chart-song').first();
  await expect(card.locator('.chart-song-status')).toHaveText('Noch nicht bewertet');
  await card.getByRole('radio',{name:'3 Sterne',exact:true}).hover();
  await expect(card.locator('.chart-star-label[data-active="true"]')).toHaveCount(3);
  await expect(card.locator('.chart-stars')).toHaveAttribute('data-preview','true');
  await expect(card.locator('.chart-star-label[data-active="true"]').first()).toHaveCSS('color','rgb(255, 226, 161)');
  await expect(card.locator('.chart-song-status')).toHaveText('Noch nicht bewertet');
  expect(model.report(f.state,'2026-11').totalVotes).toBe(3);
  await page.locator('#charts-title').hover();
  await expect(card.locator('.chart-star-label[data-active="true"]')).toHaveCount(0);
  await card.getByRole('radio',{name:'2 Sterne',exact:true}).check();
  await expect(card.locator('.chart-song-status')).toHaveText('2 von 5 Sternen');
  await card.getByRole('radio',{name:'4 Sterne',exact:true}).hover();
  await expect(card.locator('.chart-star-label[data-active="true"]')).toHaveCount(4);
  await expect(card.locator('.chart-song-status')).toHaveText('2 von 5 Sternen');
  await page.locator('#charts-title').hover();
  await expect(card.locator('.chart-star-label[data-active="true"]')).toHaveCount(2);
  await expect(card.getByRole('radio',{name:'2 Sterne',exact:true})).toBeChecked();
  expect(model.report(f.state,'2026-11').totalVotes).toBe(4);f.verify();
});
test('Hörercharts und Monatsauswertung bleiben auf schmalen Geräten vollständig erreichbar',async({page},testInfo)=>{
  await page.clock.install({time:new Date('2026-11-10T12:00:00Z')});
  const f=await fixture(page);
  f.songs[9].title='Ein langer Songtitel mit vielen Worten und einem besonderen Live-Zusatz '.repeat(4);
  f.songs[9].artist='Beispielband mit Orchester und vielen musikalischen Gästen '.repeat(3);
  f.songs[9].id=model.songKey(f.songs[9]);
  await page.goto('/preview/#hoerercharts'); await expect(page.locator('.chart-song')).toHaveCount(10);
  await page.evaluate(()=>document.fonts.ready);
  await page.locator('.chart-song').first().getByRole('radio',{name:'4 Sterne',exact:true}).check();
  await expect(page.locator('.chart-song-status').first()).toHaveText('4 von 5 Sternen');
  for(const width of testInfo.project.name==='desktop'?[320,390,640,768,861,900,960,1024,1440,1920]:[390]){
    await page.setViewportSize({width,height:900});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),{message:`${width}: keine horizontale Seite`}).toBeLessThanOrEqual(0);
    expect(await page.locator('.chart-star-label').first().evaluate(el=>el.getBoundingClientRect().width)).toBeGreaterThanOrEqual(44);
    expect(await page.locator('.chart-star-input').first().evaluate(el=>Math.min(el.getBoundingClientRect().width,el.getBoundingClientRect().height))).toBeGreaterThanOrEqual(44);
    expect(await page.locator('.chart-song-remove').first().evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    const readLayout = () => page.locator('#page-hoerercharts .charts-layout').evaluate(el => {
      const intro = el.querySelector('.charts-heading').getBoundingClientRect(), content = el.querySelector('.charts-content').getBoundingClientRect();
      return {gap:content.left-intro.right,below:content.top-intro.bottom};
    });
    // CSS-Medienabfragen dürfen nach einem Resize erst im nächsten Layoutdurchlauf greifen.
    if(width>1000)await expect.poll(async()=>(await readLayout()).gap,{message:`${width}: Liste rechts neben der Einleitung`}).toBeGreaterThanOrEqual(40);
    else await expect.poll(async()=>(await readLayout()).below,{message:`${width}: Liste unter der Einleitung`}).toBeGreaterThanOrEqual(28);
    expect(await page.locator('.chart-song-artist').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
    expect(await page.locator('.chart-song').first().evaluate(el=>[...el.querySelectorAll('.chart-star-label')].every(star=>star.getBoundingClientRect().right<=el.getBoundingClientRect().right))).toBe(true);
    expect(await page.locator('.chart-song').last().evaluate(el=>[...el.querySelectorAll('h3,.chart-song-artist')].every(copy=>copy.scrollWidth<=copy.clientWidth&&copy.scrollHeight<=copy.clientHeight+1))).toBe(true);
  }
  await page.setViewportSize(testInfo.project.name==='desktop'?{width:1440,height:900}:{width:390,height:844});
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true')await page.screenshot({path:path.join(work,`charts-${testInfo.project.name}.png`),fullPage:true,animations:'disabled'});
  await role(page,'admin');await page.evaluate(()=>location.hash='auswertung'); await expect(page.locator('#charts-report-rows tr')).toHaveCount(3);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true')await page.locator('#charts-admin').screenshot({path:path.join(work,`charts-${testInfo.project.name}-admin.png`),animations:'disabled'});
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true'&&testInfo.project.name==='desktop') {
    await expect(page.locator('#charts-visible')).toBeEnabled();
    await page.locator('#charts-visibility').scrollIntoViewIfNeeded();
    await page.locator('#charts-visibility').screenshot({path:path.join(work,`charts-${testInfo.project.name}-settings.png`),animations:'disabled'});
  }
  f.verify();
});

test('Admin blendet den Reiter dauerhaft aus; Besucher verlieren die Ansicht und Bewertungen bleiben erhalten',async({page})=>{
  test.skip(test.info().project.name==='mobile','Der redaktionelle Sichtbarkeitsschalter ist ausschließlich im PC-Browser bedienbar.');
  await page.clock.install(); await page.clock.pauseAt(new Date());
  const f=await fixture(page);
  await page.goto('/preview/#hoerercharts');
  const nav=page.locator('.nav [data-page-link="hoerercharts"]');
  await expect(page.locator('.chart-song')).toHaveCount(10);
  await page.locator('.chart-song').first().getByRole('radio',{name:'4 Sterne',exact:true}).check();
  await expect(page.locator('.chart-song-status').first()).toHaveText('4 von 5 Sternen');
  await role(page,'scheduleEditor'); await expect(page.locator('#charts-visibility')).toBeHidden();
  await role(page,'admin');await page.evaluate(()=>location.hash='auswertung'); await expect(page.locator('#charts-visible')).toBeEnabled();
  f.failVisibility(true);
  await page.locator('#charts-visible').click();
  await expect(page.locator('#charts-visibility-status')).toContainText('nicht gespeichert');
  await expect(page.locator('#charts-visible')).toBeChecked();
  f.failVisibility(false);
  await page.locator('#charts-visible').uncheck();
  await expect(page.locator('#charts-visibility-status')).toHaveText('Reiter für Besucher ausgeblendet.');
  await expect(nav).not.toHaveAttribute('hidden');
  await role(page,'unauthorized');
  await expect(page.locator('#start')).toBeVisible();
  await expect(nav).toHaveAttribute('hidden','');
  await page.reload();
  await expect(nav).toHaveAttribute('hidden','');
  await page.evaluate(()=>{location.hash='hoerercharts';});
  await expect(page.locator('#start')).toBeVisible();
  f.visibility(true); await page.clock.fastForward(5000);
  await expect(nav).not.toHaveAttribute('hidden');
  await page.evaluate(()=>{location.hash='hoerercharts';});
  await expect(page.locator('.chart-song').first().getByRole('radio',{name:'4 Sterne',exact:true})).toBeChecked();
  expect(model.report(f.state,'2026-11').totalVotes).toBe(4);
  f.verify();
});
