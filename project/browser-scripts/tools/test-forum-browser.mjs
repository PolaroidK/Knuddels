import assert from 'node:assert/strict';
import { join } from 'node:path';
import { checkForumSurfaces } from './test-forum-surfaces.mjs';
import { checkForumPerformance } from './test-forum-performance-browser.mjs';

// Ausschließlich künstliche Inhalte; die Verschachtelung entspricht dem gelesenen nativen DOM.
const forumShell = (content, title = 'Teamforum', extra = '') => `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${title} – künstliches Forum</title><style>
#bd2{padding-right:13px;background:#fff}#bd3{background:#fff}.navigation a:link,.navigation a:visited{color:#ab030f}.footer{background:#fff;color:#333}.footer a:link{color:#ab030f}.post-content{max-width:300px}.globalmodname{color:#104e8b!important}.accountname{color:#eca7a7!important}.post-buttons{background:#ddd;border:1px solid #999;padding:3px}.post-options a{font-size:8pt}.op5{opacity:.5}#kmain .forum p{padding:7px 0}h1{display:inline;font-size:11px}body{margin:0;background:#ddd;color:red;font:12px Arial}table{border-collapse:separate}#hd{height:150px;background:#900}.forum-content{width:95%;max-width:95%;margin:auto}.t_outer,.t_inner{width:100%}.t_inner th{background:#a00;color:white}.alt-1,.alt-2{background:#ececec!important;color:black}.mblwide{display:none}.fr{float:right}.nw{white-space:nowrap}.small{font-size:11px}.fblock{display:flex}.post-content{width:80%}.author-content{width:20%}
</style>${extra}</head><body><div id="kbody"><div id="kdoc"><div id="hd">Native Kopfzeile</div><div id="bd1"><div id="bd2"><div id="bd3"><div id="yui-main"><div id="yui-main-content"><div id="kmain"><div class="forum"><div id="content"><table class="center forum-content"><tbody><tr><td><table class="t_outer"><tbody><tr><td><table class="t_inner"><tbody><tr><td id="breadcrumbs" class="breadcrumbs"><span class="fr"><span id="myspace_control" onclick="window.__menu=(window.__menu||0)+1"><a class="accountname" href="javascript:void(0)">Prüfprofil</a></span></span><h1><a href="/ubbthreads.php?ubb=cfrm">Knuddels.de-Forum</a></h1><h1>${title}</h1></td></tr><tr><td class="navigation"><span class="navpage"><a href="/ubbthreads.php?ubb=cfrm">Foren</a></span><span class="navpage"><a href="/ubbthreads.php?ubb=activetopics">Aktive Themen</a></span><span class="navpage"><a href="/ubbthreads.php?ubb=hilfe">Hilfe</a></span><span id="search_control" title="Suche" onclick="window.__search=(window.__search||0)+1">Suche</span></td></tr></tbody></table></td></tr></tbody></table></td></tr><tr><td><div class="dtable"><div id="body_col">${content}</div></div></td></tr><tr><td><div id="ft"><a href="/ubbthreads.php?ubb=markallread">Alles gelesen</a></div></td></tr></tbody></table></div></div></div></div></div></div></div></div></div></div></body></html>`;

const topicRow = ({ id, title, prefix = 'alt-', status = 'nonewfolder', pinned = false, announcement = false, replies = 0, date = '19.11.26, 14:38:48' }) => `<tr id="synthetic-topic-${id}"><td class="${prefix}newintopic ${announcement ? 'announce_css' : pinned ? 'sticky_css' : ''}"><img src="/images/${status}.gif" title="${status === 'newfolder' ? 'Neue Beiträge' : status === 'nonewfolder' ? 'Keine neuen Beiträge' : 'gesperrt'}"></td><td class="${prefix}topicicon ${announcement ? 'announce_css' : pinned ? 'sticky_css' : ''}">${announcement ? '<img src="/images/announce.gif" title="Ankündigung">' : pinned ? '<img src="/images/sticky.gif" title="Angepinntes Thema (Sticky)">' : ''}</td><td class="${prefix}topicsubject ${announcement ? 'announce_css' : pinned ? 'sticky_css' : ''}"><div><h1><a href="/ubbthreads.php?ubb=showflat&Number=${id}${announcement ? '&an=9' : ''}">${title}</a></h1><a class="pagenav" href="/ubbthreads.php?ubb=showflat&Number=${id}&page=2">2</a></div><div class="small">von <a href="/ubbthreads.php?ubb=showprofile&User=77">Beispielperson</a><img src="/images/group.gif" title="Moderation"></div><div class="fr"><span id="watchlist_control_${id}" title="Du beobachtest dieses Thema" onclick="window.__watch=(window.__watch||0)+1">Beobachtet</span></div></td><td class="${prefix}topicreplies">${replies}</td><td class="${prefix}topicviews">140</td><td class="${prefix}topictime"><a href="/ubbthreads.php?ubb=showflat&Number=${id}#Post${id}">Letzter Beitrag <span class="date">${date}</span></a><div class="small">von Beispielperson</div></td></tr>`;
const nativeTable = rows => `<table class="t_outer"><tbody><tr><td><table class="t_inner"><tbody><tr><td class="tdheader"></td><td class="tdheader"></td><td class="tdheader"><a href="/ubbthreads.php?ubb=postlist&Board=9&sort=subject">Betreff</a></td><td class="tdheader">Antworten</td><td class="tdheader">Gelesen</td><td class="tdheader">Letzter Beitrag</td></tr>${rows}</tbody></table></td></tr></tbody></table>`;
const topicList = () => forumShell(`<div class="form-button major-button" id="native-new-topic" onclick="window.__newTopic=(window.__newTopic||0)+1">Neues Thema erstellen</div>${nativeTable([
  { id: 100, title: 'Ein neues Forum für den Austausch', announcement: true },
  { id: 101, title: 'Team-FAQ – alles auf einen Blick', pinned: true, status: 'lock' },
  { id: 102, title: 'News aus der Teamleitung', pinned: true, status: 'newfolder', replies: 8 },
  { id: 103, title: 'Willkommen &amp; Neues von euch', status: 'newfolder', prefix: 'new-', replies: '24 (9)', date: '22.11.26, 10:42:00' },
  { id: 104, title: 'Diskussionen zu allgemeinen Themen', replies: 42, date: '21.11.26, 09:00:00' },
  { id: 105, title: 'Eine abgeschlossene Umfrage', prefix: 'alt-new-', status: 'lock', replies: 6 }
].map(topicRow).join(''))}<p><a id="native-next" href="/ubbthreads.php?ubb=postlist&Board=9&page=2">Nächste Seite</a></p><form id="native-sort"><label>Zeitraum<select id="o"><option>Uneingeschränkt</option></select></label><button type="button">Los</button></form>`);
const author = '<div class="fr"><div class="author-registered">Registriert: 01.01.2020</div><div class="author-totalposts">Beiträge: 42</div></div><div class="author-picture"><a class="avatar-none" href="/ubbthreads.php?ubb=showprofile&User=77">M</a></div><div class="author-name"><a class="globalmodname" href="/ubbthreads.php?ubb=showprofile&User=77">Mira Beispiel</a></div><div class="author-title">Teammitglied</div><div class="author-groups"><img src="/images/group.gif" title="Moderation"></div>';
const post = (id, body, fresh = false) => `<table class="t_outer"><tbody><tr><td><table class="t_inner"><tbody><tr><td><table class="fw"><tbody><tr id="Post${id}"><td class="subjecttable" colspan="2"><div class="fblock"><span class="bold">Willkommen &amp; Neues von euch</span>${fresh ? '<img src="/images/newfolder.gif" title="Neuer Beitrag">' : ''}<span class="date">22.11.26, 10:42:00</span><a href="/ubbthreads.php?ubb=showflat&Number=103#Post${id}">#${id}</a><span class="op5"><i id="menu_control_p${id}" title="Beitrag teilen" onclick="window.__share=(window.__share||0)+1"></i></span><span class="op5"><a title="Melden" href="/ubbthreads.php?ubb=notifymod&Number=${id}"><i></i></a></span></div></td></tr><tr><td class="author-content mblwide" colspan="2">${author}</td></tr><tr><td class="author-content mblthin" rowspan="2">${author}</td><td class="post-content"><div class="post_inner"><div id="body${id}">${body}</div><hr class="signature"><div class="signature mblthin">Gemeinsam geht mehr.</div></div></td></tr><tr><td class="post-options"><span class="fr"><span class="post-buttons"><a href="javascript:quickReply(${id})">Antwort</a></span><span class="post-buttons"><a href="javascript:quickReply(${id},1,0)">Zitat</a></span></span></td></tr><tr><td class="post-likes" colspan="2">2 Mitglieder mögen das.</td></tr></tbody></table></td></tr></tbody></table></td></tr></tbody></table>`;
const thread = () => forumShell(`<meta property="og:url" content="https://forum.knuddels.de/ubbthreads.php?ubb=showflat&amp;Number=103"><input type="hidden" name="Main" value="901"><div class="form-button" id="native-options" onclick="window.__options=(window.__options||0)+1">Themenoptionen</div>${post(103, '<p>Hallo zusammen! Hier ist Platz für neue Gesichter und alles, was ihr mit dem Team teilen möchtet.</p><p><strong>Was macht euch an der gemeinsamen Arbeit besonders viel Freude?</strong></p>')}${post(104, '<div class="ubbcode-block"><div class="ubbcode-header">Mira schrieb</div><div class="ubbcode-body">Was macht euch an der gemeinsamen Arbeit besonders viel Freude?</div></div><p>Ich freue mich auf den Austausch und die gemeinsame Planung.</p>', true)}${post(105, '<p>Ein langer Link: <a href="https://example.invalid/">https://example.invalid/' + 'beispiel'.repeat(25) + '</a></p><table style="width:1200px"><tr><td>Breite künstliche Tabelle</td></tr></table><pre>' + 'Beispiel '.repeat(70) + '</pre>')}<table><tbody><tr id="Post0"><td class="alt-1"><form id="quickreply"><label for="texteditor">Deine Antwort</label><textarea id="texteditor" name="Body">Noch nicht gesendeter Entwurf</textarea><button id="native-send" type="submit">Antwort absenden</button></form></td></tr></tbody></table><script>window.quickReply=(id,quote)=>{window.__reply={id,quote};document.querySelector('#texteditor').value=quote?'Zitierter Beispielbeitrag':'Antwort an '+id};document.querySelector('#quickreply').addEventListener('submit',event=>{event.preventDefault();window.__submitted=(window.__submitted||0)+1});</script>`, 'Willkommen &amp; Neues von euch');
const richThread = () => forumShell(post(107, `<section id="rich-paper" style="font-family:Arial,sans-serif;max-width:850px;margin:20px auto;background:#fff;padding:20px;border:1px solid #ddd;border-radius:10px;line-height:1.6"><h1 id="rich-heading" style="background:linear-gradient(90deg,#3b82f6,#8b5cf6);color:white;padding:15px;font-size:28px;border-radius:8px;margin:0 0 25px">Projektübersicht<br><small style="font-size:18px">Hinweise für die gemeinsame Planung</small></h1><div id="rich-light" style="background:#f8faff;border-left:6px solid #3b82f6;padding:18px;border-radius:8px">Dieser direkt eingebettete Text muss auch im dunklen Forum vollständig lesbar sein.<h2 id="rich-blue" style="color:#1e40af;font-size:20px">Beispielbereich</h2><p>Ein weiterer Absatz mit <span id="rich-green" style="color:#166534;font-weight:bold">farbiger Hervorhebung</span> und <code style="background:#dbeafe;color:#1e40af;padding:2px 6px">einem Hinweis</code>.</p><p><a id="rich-link" href="/ubbthreads.php?ubb=hilfe">Mehr Informationen</a></p><p id="rich-white" style="color:white">Auch eine ausdrücklich weiße Schrift darf auf dieser hellen Karte nicht verschwinden.</p></div><div id="rich-dark" style="background:#15151d;padding:18px;margin-top:20px">Diese dunkle Karte benötigt ihre eigene helle Schrift.<p id="rich-black" style="color:black">Eine ausdrücklich schwarze Schrift wird hier korrigiert.</p><p id="rich-alpha" style="background:rgba(255,255,255,.7);padding:8px">Teiltransparenter Hintergrund bleibt lesbar.</p></div><p id="rich-footer" style="background:#ecfdf5;padding:14px">Alle Angaben sind künstlich und dienen ausschließlich der Layoutprüfung.</p><span id="rich-transparent" style="color:transparent">Absichtlich transparenter Text bleibt transparent.</span></section>`), 'Formatierter Beispielbeitrag', '<style>.post_inner h1,.post_inner h2{display:inline;font-size:12px}#rich-blue{display:block;line-height:1.3;margin:.7em 0 .3em}</style>');

const categories = (overview = true) => forumShell(`<table class="t_inner"><tbody>${overview ? '' : '<tr><th class="category" colspan="5"><a href="/ubbthreads.php?ubb=cfrm&c=17">Rund um den Chat</a><span id="native-collapse" onclick="document.getElementById(&quot;native-category-body&quot;).hidden=!document.getElementById(&quot;native-category-body&quot;).hidden">Kategorie umschalten</span></th></tr>'}</tbody><tbody id="native-category-body"><tr><th class="tdheader" style="width:1%"></th><th class="tdheader" width="40%">Kategorie</th>${overview ? '<th class="tdheader mbl" width="9%">Foren</th>' : ''}<th class="tdheader mbl" width="9%">Themen</th><th class="tdheader mblthin" width="9%">Beiträge</th><th class="tdheader" width="32%">Letzter Beitrag</th></tr><tr><td class="alt-1 newinforum"><img width="16" height="16" src="/images/newposts.gif" title="Neue Beiträge" id="native-category" ondblclick="window.__read=(window.__read||0)+1"></td><td class="alt-2 forumtitle"><a href="/ubbthreads.php?ubb=cfrm&c=17">Rund um den Chat</a><div class="forumdescript" style="padding-left:15px">Neuigkeiten, Fragen und gemeinsamer Austausch. Auch längere Beschreibungen mit mehreren Zeilen müssen vollständig lesbar bleiben.</div><div class="forum_extras subforum_moderators"><a href="/ubbthreads.php?ubb=postlist&Board=9">Ein Unterforum</a></div></td>${overview ? '<td class="alt-1 threadtotal mbl" align="center">6</td>' : ''}<td class="alt-2 threadtotal mbl" align="center">123456</td><td class="alt-1 posttotal mblthin" align="center">789012</td><td class="alt-2 posttime" style="max-width:140px"><img class="fl" src="/images/book.gif"><div style="margin-left:20px"><div style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis"><a href="/ubbthreads.php?ubb=showflat&Number=100">Ein neuer Beitrag mit einem längeren Titel</a></div><div class="small">Beispielperson · 22.11.26</div></div></td></tr></tbody></table>`, 'Forenübersicht', '<style>.alt-1,.alt-2{background:#ececec!important}.pf-forum-table .forumtitle{width:40%}@media(max-width:700px){.mbl,.mblthin{display:none!important}}.globalmodname{color:#104e8b!important}</style>');

export async function checkForum({ fixture: makeFixture, passed, output }) {
  const fixture = (file, url, html, options = {}) => makeFixture(file, url, html, { ...options, photoRoute: async route => {
    if (!/\/images\/[^?]+\.(?:gif|png)(?:\?|$)/i.test(route.request().url())) return false;
    await route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aRZsAAAAASUVORK5CYII=', 'base64') }); return true;
  } });
  const file = 'Extended_Forum.js', base = 'https://forum.knuddels.de/ubbthreads.php';
  const view = await fixture(file, base + '?ubb=postlist&Board=9', topicList());
  const page = view.page;
  assert.equal(await page.locator('.pf-brand-mark').count(),0,'Kein künstliches kleines k als Logo.');
  assert.equal(await page.locator('.pf-brand svg').count(),0,'Das Forumlogo ist ein gerendertes PNG.');
  await page.waitForFunction(() => document.querySelector('.pf-brand-icon')?.naturalWidth === 128);
  assert.equal(await page.locator('.pf-brand-icon').getAttribute('aria-hidden'),'true');
  assert.match(await page.locator('.pf-brand-icon').getAttribute('src'),/^data:image\/png;base64,/);
  const alpha = await page.locator('.pf-brand-icon').evaluate(async image => {
    await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d'); context.drawImage(image,0,0,128,128);
    return [context.getImageData(0,0,1,1).data[3],context.getImageData(0,0,128,128).data.some((value,index)=>index%4===3&&value>0)];
  });
  assert.equal(alpha[0],0,'Der PNG-Hintergrund ist tatsächlich transparent.'); assert.equal(alpha[1],true,'Das PNG enthält sichtbare Bildpixel.');
  assert.match(await page.locator('.pf-brand').innerText(),/Knuddels\s+Forum/);
  await page.locator('.pf-topic-row').first().waitFor();
  assert.equal(await page.locator('.pf-topic-row').count(), 6);
  assert.equal(await page.locator('.pf-sort').inputValue(), 'focus');
  await page.locator('#synthetic-topic-104 [data-pf-important]').click();
  assert.equal(await page.locator('#synthetic-topic-104').evaluate(e=>e.classList.contains('pf-priority')),true);
  await page.locator('[data-filter=important]').click();
  assert.equal(await page.locator('.pf-topic-row:visible').count(),4);
  await page.locator('[data-filter=all]').click();
  assert.equal(await page.locator('.pf-announcements .pf-topic-row').count(), 1);
  assert.equal(await page.locator('.pf-pinned .pf-topic-row').count(), 2);
  assert.equal(await page.locator('.pf-pinned').getAttribute('open'), '');
  assert.match(await page.locator('#synthetic-topic-101 .pf-tags').innerText(), /Geschlossen/);
  assert(!/Neu/.test(await page.locator('#synthetic-topic-101 .pf-tags').innerText()), 'Schloss ist kein Ungelesenbeweis.');
  assert.equal(await page.locator('#native-next').getAttribute('href'), '/ubbthreads.php?ubb=postlist&Board=9&page=2');
  await page.locator('[data-filter=unread]').click();
  assert.equal(await page.locator('.pf-topic-row:visible').count(), 2);
  await page.locator('[data-filter=all]').click();
  await page.locator('.pf-search').fill('Willkommen');
  assert.equal(await page.locator('.pf-topic-row:visible').count(), 1);
  await page.locator('#synthetic-topic-103 .pf-bookmark').click();
  const stored = await page.evaluate(() => JSON.parse(GM_getValue('forum.preferences.v1')));
  assert.deepEqual(stored.bookmarks, ['103']); assert.match(stored.titles['103'],/Willkommen/);
  const collectionView=await fixture(file,base+'?ubb=cfrm',categories(),{initialStorage:{'forum.preferences.v1':JSON.stringify(stored)}});
  await collectionView.page.getByRole('button',{name:'Gemerkte Themen (1)',exact:true}).click();
  const collection=collectionView.page.getByRole('dialog',{name:'Deine Sammlung'});
  assert.equal(await collection.getByRole('link').first().getAttribute('href'),'/ubbthreads.php?ubb=showflat&Number=103');
  assert.match(await collection.getByRole('link').first().innerText(),/Willkommen/);
  for(const theme of ['light','dark'])for(const width of [320,1280]){
    await collectionView.page.setViewportSize({width,height:700});
    // Der Darstellungswechsel erfolgt über die normale Oberfläche, außerhalb des Dialogs.
    await collection.getByRole('button',{name:'Schließen',exact:true}).click();await collectionView.page.locator('.pf-theme').selectOption(theme);
    await collectionView.page.getByRole('button',{name:'Gemerkte Themen (1)',exact:true}).click();
    assert(await collection.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  }
  await collectionView.page.keyboard.press('Escape');assert.equal(await collection.isVisible(),false);
  assert.equal(await collectionView.page.getByRole('button',{name:'Gemerkte Themen (1)',exact:true}).evaluate(e=>e===document.activeElement),true);
  await collectionView.page.getByRole('button',{name:'Gemerkte Themen (1)',exact:true}).click();await collection.getByRole('button',{name:'Gemerkte Themen: Eintrag entfernen',exact:true}).click();
  assert.deepEqual(await collectionView.page.evaluate(()=>JSON.parse(GM_getValue('forum.preferences.v1')).bookmarks),[]);
  assert.equal(await collectionView.page.evaluate(()=>JSON.parse(GM_getValue('forum.preferences.v1')).titles['103']),undefined);
  assert(await collectionView.page.evaluate(()=>JSON.parse(GM_getValue('forum.preferences.v1')).titles['104']));
  await page.locator('.pf-search').fill(''); await page.locator('[data-filter=saved]').click();
  assert.equal(await page.locator('.pf-topic-row:visible').count(), 1);
  await page.locator('[data-filter=all]').click(); await page.locator('.pf-sort').selectOption('replies');
  assert.equal(await page.locator('.pf-topic-section > table.pf-topic-table:not(.pf-announcements) .pf-topic-row').first().getAttribute('id'), 'synthetic-topic-104');
  await page.locator('.pf-sort').selectOption('latest');
  assert.equal(await page.locator('.pf-topic-section > table.pf-topic-table:not(.pf-announcements) .pf-topic-row').first().getAttribute('id'), 'synthetic-topic-103');
  await page.locator('#watchlist_control_103').click(); assert.equal(await page.evaluate(() => window.__watch), 1);
  await page.locator('#native-new-topic').focus(); await page.keyboard.press('Enter'); assert.equal(await page.evaluate(() => window.__newTopic), 1);
  await page.locator('#search_control').focus(); await page.keyboard.press(' '); assert.equal(await page.evaluate(() => window.__search), 1);
  await view.inject(); assert.equal(await page.locator('.pf-shell').count(), 1); assert.equal(await page.locator('.pf-bookmark').count(), 6);
  await page.locator('#native-new-topic').focus(); await page.keyboard.press('Enter'); assert.equal(await page.evaluate(() => window.__newTopic), 2, 'Erneute Initialisierung registriert keinen zweiten Tastaturhandler.');
  await page.evaluate(() => { document.querySelector('#synthetic-topic-103 .pf-status-cell img').title='Keine neuen Beiträge';document.querySelector('#synthetic-topic-103 .pf-status-cell img').src='/images/nonewfolder.gif'; });
  await page.waitForFunction(() => !document.querySelector('#synthetic-topic-103').classList.contains('pf-unread'));
  await page.evaluate(row => { document.querySelector('.pf-topic-section > table:not(.pf-announcements) tbody').insertAdjacentHTML('beforeend', row); }, topicRow({ id: 106, title: 'Dynamisch ergänztes Thema' }));
  await page.locator('#synthetic-topic-106 .pf-bookmark').waitFor();
  assert.equal(await page.locator('.pf-bookmark').count(), 7);
  await page.evaluate(() => { document.querySelector('#synthetic-topic-106 h1 a').firstChild.textContent = 'Nachträglich geänderter Titel'; });
  await page.locator('.pf-search').fill('Nachträglich');
  await page.waitForFunction(() => !document.querySelector('#synthetic-topic-106').hidden);
  assert.equal(await page.locator('.pf-topic-row:visible').count(), 1);
  await page.reload(); await view.inject();
  assert.equal(await page.locator('#synthetic-topic-103 .pf-bookmark').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#synthetic-topic-104 [data-pf-important]').getAttribute('aria-pressed'),'true');
  assert(view.requests.every(request => request.method === 'GET'), 'Das Script sendet keine Forum-Aktionen.');
  passed.push('Forum: Themen nach nativen Kennzeichnungen getrennt; Schloss bleibt unbekannter Lesestatus; Seitenfilter, Suche, Sortierung, lokale Merkliste, native Menüs/Tastatur, erneute Initialisierung und nachgeladene Themen geprüft.');

  const detail = await fixture(file, base + '?ubb=showflat&Number=104&page=2', thread());
  const postPage = detail.page;
  await postPage.locator('#Post103 [data-pf-important-post]').click();
  assert.equal(await postPage.locator('#pf-first-important-link').getAttribute('href'),'#Post103');
  assert.deepEqual(await postPage.evaluate(()=>JSON.parse(GM_getValue('forum.preferences.v1')).importantPosts),['103']);
  assert.equal(await postPage.locator('table.pf-post').count(), 3);
  assert.equal(await postPage.locator('#texteditor').inputValue(), 'Noch nicht gesendeter Entwurf');
  assert.equal(await postPage.locator('#Post0').count(), 1); assert(!(await postPage.locator('#Post0').evaluate(node => node.closest('table').classList.contains('pf-post'))));
  assert.equal(await postPage.locator('.pf-signature').count(), 3);
  const share = postPage.getByRole('button',{name:'Beitrag teilen',exact:true}).first();
  await share.focus(); await postPage.keyboard.press('Enter'); assert.equal(await postPage.evaluate(()=>window.__share),1);
  await detail.inject(); await share.focus(); await postPage.keyboard.press(' '); assert.equal(await postPage.evaluate(()=>window.__share),2);
  assert.equal(await postPage.locator('.pf-post-header a[title="Melden"]').first().getAttribute('href'),'/ubbthreads.php?ubb=notifymod&Number=103');
  assert.equal(await postPage.locator('.pf-post-header a[title="Melden"]').first().innerText(),'Melden');
  assert.equal(await postPage.locator('.pf-signature').first().getAttribute('open'), null);
  await postPage.locator('.pf-signature summary').first().click(); assert.equal(await postPage.locator('.pf-signature div.signature').first().isVisible(), true);
  await postPage.getByRole('link', { name: 'Zitat', exact: true }).first().click(); await postPage.waitForFunction(() => window.__reply?.quote === 1); assert.deepEqual(await postPage.evaluate(() => window.__reply), { id: 103, quote: 1 });
  await postPage.getByRole('link', { name: 'Antwort', exact: true }).first().click(); await postPage.waitForFunction(() => window.__reply && !window.__reply.quote); assert.deepEqual(await postPage.evaluate(() => window.__reply), { id: 103, quote: undefined });
  await postPage.locator('#texteditor').fill('Eigene ungesendete Antwort'); await detail.inject();
  assert.equal(await postPage.locator('#texteditor').inputValue(), 'Eigene ungesendete Antwort');
  assert.equal(await postPage.locator('#pf-first-new-link').getAttribute('href'), '#Post104');
  assert.equal(await postPage.locator('#pf-thread-tools').count(), 1);
  assert.equal(await postPage.locator('#pf-thread-tools :is(#pf-first-new-link,#pf-first-important-link,#pf-thread-bookmark,#pf-thread-important)').count(), 4);
  await postPage.locator('#pf-thread-bookmark').click();
  assert.deepEqual(await postPage.evaluate(() => JSON.parse(GM_getValue('forum.preferences.v1')).bookmarks), ['103'], 'Öffentliche Themenstartnummer statt interner Main-Kennung oder Antwortnummer verwenden.');
  const replyIdentity = await fixture(file,base+'?ubb=showflat&Number=104&page=2',thread().replace(/<meta property="og:url"[^>]+>/,'').replace('<input type="hidden" name="Main" value="901">','<input type="hidden" name="Main" value="901"><div class="form-button major-button" onclick="location.href=\'/ubbthreads.php?ubb=newreply&Number=103\'">Antwort schreiben</div>'));
  assert.equal(await replyIdentity.page.locator('#pf-thread-important').getAttribute('data-pf-important'),'103');
  const laterHtml=forumShell('<input name="Main" type="hidden" value="901"><meta property="og:url" content="https://forum.knuddels.de/ubbthreads.php?ubb=showflat&amp;Number=104"><table class="pagination"><tr><td class="page-cur">2</td><td title="Gehe zur Seite 1" onclick="location.href=\'/ubbthreads.php?ubb=showflat&Number=104&page=1\'">1</td></tr></table>'+post(104,'Künstlicher Folgeseitenbeitrag.'),'Ein mehrseitiges Thema');
  const later=await fixture(file,base+'?ubb=showflat&Number=104',laterHtml,{response:thread()});
  assert.equal(await later.page.locator('#pf-thread-important').getAttribute('data-pf-important'),'');
  assert.equal(later.requests.filter(r=>r.url.includes('page=1')).length,0,'Kein Abruf ohne Nutzeraktion.');
  await later.page.locator('#pf-thread-important').click();
  await later.page.waitForFunction(()=>JSON.parse(GM_getValue('forum.preferences.v1','{}')).important?.includes('103'));
  assert.equal(await later.page.locator('#pf-thread-important').getAttribute('data-pf-important'),'103');
  await later.page.locator('#pf-thread-bookmark').click();
  assert.deepEqual(await later.page.evaluate(()=>JSON.parse(GM_getValue('forum.preferences.v1')).bookmarks),['103']);
  assert.equal(later.requests.filter(r=>r.url.includes('page=1')).length,1,'Zuordnung nur einmal und anschließend lokal wiederverwenden.');
  assert.deepEqual(await later.page.evaluate(()=>JSON.parse(GM_getValue('forum.preferences.v1')).roots),{'901':'103'});
  const unavailable=await fixture(file,base+'?ubb=showflat&Number=104',laterHtml,{response:'<html><body>Kein berechtigter Themeninhalt.</body></html>'});
  await unavailable.page.locator('#pf-thread-important').click();
  await unavailable.page.waitForFunction(()=>document.querySelector('.pf-notice').textContent.includes('nicht geladen'));
  assert.equal(await unavailable.page.locator('#pf-thread-important').getAttribute('aria-pressed'),'false');
  assert.deepEqual(await postPage.locator('#body105').evaluate(node => ({ table: node.querySelector('table').parentElement === node,
    code: node.querySelector('pre').parentElement === node })), { table: true, code: true });
  assert.equal(await postPage.locator('#Post103 .pf-post-meta [data-pf-important-post]').count(), 1);
  assert.equal(await postPage.evaluate(() => window.__submitted || 0), 0);
  await postPage.locator('#native-options').focus(); await postPage.keyboard.press('Enter'); assert.equal(await postPage.evaluate(() => window.__options), 1); await postPage.locator('#native-options').blur();
  await postPage.evaluate(() => { window.dispatchEvent(new Event('pagehide')); window.dispatchEvent(new Event('pageshow')); });
  assert.equal(await postPage.locator('.pf-shell').count(), 1);
  passed.push('Forum: native Beiträge, Zitate/Antworten, Rollen, Profilangaben, Signaturen, Editorentwurf, Hauptthemen-Merkliste, positive Neu-Kennzeichnung und Browser-Rückkehr ohne Absenden erhalten.');

  const rich = await fixture(file, base + '?ubb=showflat&Number=107', richThread());
  const richNative = await fixture(file, base + '?ubb=showflat&Number=107', richThread(), { nativeOnly: true });
  assert.equal(await richNative.page.locator('#rich-heading').evaluate(node => getComputedStyle(node).display), 'inline');
  const richText = await rich.page.locator('#rich-paper').textContent();
  const richSourceColors = await richNative.page.locator('#rich-paper').evaluate(card => ({
    paper: card.style.backgroundColor, title: card.querySelector('h1').style.backgroundImage,
    text: card.querySelector('#rich-white').style.color
  }));
  await richNative.context.close();
  const index = await fixture(file, base + '?ubb=cfrm', categories());
  assert.equal(await index.page.locator('.pf-forum-row').count(), 1);
  await index.page.locator('#native-category').dblclick(); assert.equal(await index.page.evaluate(() => window.__read), 1);
  assert.equal(await index.page.getByRole('link', { name: 'Ein Unterforum', exact: true }).count(), 1);
  const combinedHTML = topicList().replace('<div class="form-button major-button"', '<table class="t_inner"><tr><th class="tdheader"></th><th class="tdheader">Unterforum</th><th class="tdheader">Themen</th><th class="tdheader">Beiträge</th><th class="tdheader">Letzter Beitrag</th></tr><tr><td class="newinforum"><img src="/images/newposts.gif" width="16" height="16"></td><td class="forumtitle"><a href="/ubbthreads.php?ubb=postlist&Board=10">Ein Unterforum</a><div class="forumdescript">Eine vollständig sichtbare Beschreibung.</div></td><td class="threadtotal">12</td><td class="posttotal">345</td><td class="posttime">Beispielaktivität</td></tr></table><div class="form-button major-button"');
  const combined = await fixture(file,base+'?ubb=postlist&Board=10',combinedHTML);
  const category = await fixture(file, base + '?ubb=cfrm&c=17', categories(false));
  await category.page.locator('#native-collapse').click();
  assert.equal(await category.page.locator('#native-category-body').isVisible(), false);
  await category.page.locator('#native-collapse').click();
  assert.equal(await category.page.locator('#native-category-body').isVisible(), true);
  for (const theme of ['light', 'dark']) for (const width of [320, 390, 700, 768, 950, 951, 1050, 1093, 1100, 1280, 1920]) {
    for (const current of [page, postPage, index.page, category.page, rich.page, combined.page]) {
      await current.setViewportSize({ width, height: 950 }); await current.locator('.pf-theme').selectOption(theme);
      const size = await current.evaluate(() => ({ viewport: innerWidth, scroll: document.documentElement.scrollWidth }));
      assert(size.scroll <= size.viewport + 1, JSON.stringify({ theme, width, size, url: current.url() }));
      assert.equal(await current.evaluate(() => document.documentElement.dataset.polaroidForum), theme);
      const colors = await current.evaluate(() => ({
        nav: getComputedStyle(document.querySelector('td.navigation .navpage a')).color,
        accent: getComputedStyle(document.documentElement).getPropertyValue('--pf-accent').trim(),
        outer: getComputedStyle(document.querySelector('#bd3')).backgroundColor,
        post: document.querySelector('.pf-post .post-content') ? getComputedStyle(document.querySelector('.pf-post .post-content')).maxWidth : null
      }));
      assert.equal(colors.nav, theme === 'light' ? 'rgb(130, 92, 187)' : 'rgb(187, 161, 231)');
      assert.equal(colors.outer, 'rgba(0, 0, 0, 0)');
      const accountColor = await current.locator('#myspace_control a').evaluate(e=>getComputedStyle(e).color);
      assert.equal(accountColor, colors.nav);
      if (colors.post) assert.equal(colors.post, 'none');
    }
    for (const current of [page, combined.page]) {
      assert.equal(await current.locator('.pf-focus-info,.pf-sidebar,.pf-side-nav').count(),0,'Keine platzraubende Hinweisbox, Seitenleiste oder doppelte Navigation.');
      if (width >= 1093) {
        const compact = await current.evaluate(() => ({ shell: document.querySelector('.pf-shell').getBoundingClientRect().width,
          main: document.querySelector('.pf-main').getBoundingClientRect().width,
          first: document.querySelector('.pf-topic-row').getBoundingClientRect().top,
          rows: [...document.querySelectorAll('.pf-topic-row')].map(row => row.getBoundingClientRect().height) }));
        assert(compact.shell >= width - 22 && compact.main >= width - 24, JSON.stringify({ width, compact }));
        assert(compact.first < 430, 'Themen ohne lange vorgeschaltete Hinweisbereiche direkt erreichbar.');
        assert(compact.rows.every(height => height <= 95), JSON.stringify({ width, compact }));
      }
      assert.equal(await current.locator('.pf-native-page >tbody>tr>td').first().evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
    }
    if(width===1093)await combined.page.screenshot({path:join(output,`forum-kombinierte-uebersicht-${theme}.png`),fullPage:true});
    if(width===1920)await combined.page.screenshot({path:join(output,`forum-kompakt-breit-${theme}.png`),fullPage:true});
    for (const current of [index.page, category.page]) {
      const geometry = await current.locator('.pf-forum-row').evaluate(row => {
        const bounds = row.getBoundingClientRect();
        const cells = [...row.cells].map(cell => { const r = cell.getBoundingClientRect(); return { x:r.x, y:r.y, right:r.right, bottom:r.bottom, width:r.width, height:r.height, cls:cell.className }; });
        const icon=row.querySelector('.pf-forum-icon img').getBoundingClientRect();
        const title=row.querySelector('.forumtitle').getBoundingClientRect();
        return { iconRight:icon.right,titleLeft:title.x,bounds:{x:bounds.x,y:bounds.y,right:bounds.right,bottom:bounds.bottom}, cells };
      });
      assert(geometry.iconRight + 6 <= geometry.titleLeft, JSON.stringify({width, theme, geometry}));
      for (const c of geometry.cells) {
        assert(c.width > 0 && c.height > 0, JSON.stringify({width, theme, c}));
        assert(c.x >= geometry.bounds.x && c.right <= geometry.bounds.right + 1 && c.bottom <= geometry.bounds.bottom + 1, JSON.stringify({width, theme, geometry}));
      }
      for (let i=0;i<geometry.cells.length;i++) for (let j=i+1;j<geometry.cells.length;j++) {
        const a=geometry.cells[i], b=geometry.cells[j];
        assert(a.right <= b.x+1 || b.right <= a.x+1 || a.bottom <= b.y+1 || b.bottom <= a.y+1, JSON.stringify({width,theme,a,b}));
      }
      assert.equal(await current.locator('.pf-forum-stat:visible .pf-stat-label').count(), current === index.page ? 3 : 2);
      assert.equal(await current.locator('.pf-forum-latest:visible').count(), 1);
      const latest = await current.locator('.pf-forum-latest').evaluate(e=>({max:getComputedStyle(e).maxWidth,clipped:[...e.querySelectorAll('div')].some(n=>getComputedStyle(n).overflow==='hidden'||getComputedStyle(n).whiteSpace==='nowrap')}));
      assert.equal(latest.max, 'none'); assert.equal(latest.clipped, false);
    }
    const richColors = await rich.page.evaluate(() => {
      const paper = document.querySelector('#rich-paper');
      const heading = document.querySelector('#rich-heading');
      const style = key => getComputedStyle(document.querySelector('#rich-' + key));
      return {
        paper: style('paper').backgroundColor,
        panels: ['light','dark','footer'].map(key => style(key).backgroundColor),
        translucent: /\/ 0\.7\)$/.test(style('alpha').backgroundColor),
        border: style('light').borderLeftColor,
        text: ['paper','light','dark','black','alpha'].map(key => style(key).color),
        white: style('white').color,
        accent: ['blue','link'].map(key => style(key).color),
        green: style('green').color,
        code: getComputedStyle(paper.querySelector('code')).backgroundColor,
        title: { background: style('heading').backgroundColor, gradient: style('heading').backgroundImage,
          text: style('heading').color, subtitle: getComputedStyle(heading.querySelector('small')).color,
          boxes: heading.getClientRects().length, display: style('heading').display },
        transparent: style('transparent').color,
        clipped: document.querySelector('.post_inner').scrollWidth > document.querySelector('.post_inner').clientWidth + 1
      };
    });
    const [paper, panel, text, accent] = theme === 'light'
      ? ['rgb(255, 255, 255)', 'rgb(245, 242, 250)', 'rgb(0, 0, 0)', 'rgb(130, 92, 187)']
      : ['rgb(36, 33, 44)', 'rgb(48, 44, 56)', 'rgb(242, 242, 242)', 'rgb(187, 161, 231)'];
    assert.deepEqual(richColors, { paper, panels: Array(3).fill(panel), translucent: true, border: accent, text: Array(5).fill(text),
      white: theme === 'light' ? text : 'rgb(255, 255, 255)', accent: [accent, accent],
      green: theme === 'light' ? 'rgb(22, 101, 52)' : text, code: paper,
      title: { background: 'rgb(130, 92, 187)', gradient: 'none', text: 'rgb(255, 255, 255)', subtitle: 'rgb(255, 255, 255)', boxes: 1, display: 'block' },
      transparent: 'rgba(0, 0, 0, 0)', clipped: false }, JSON.stringify({theme,width}));
    assert.equal(await rich.page.locator('#rich-paper').textContent(),richText);
    assert.deepEqual(await rich.page.locator('#rich-paper').evaluate(card => ({
      paper: card.style.backgroundColor, title: card.querySelector('h1').style.backgroundImage,
      text: card.querySelector('#rich-white').style.color
    })), richSourceColors, 'Die ursprünglichen Farbangaben bleiben in den Beitragsstilen erhalten.');
    if (width===1093) await rich.page.screenshot({path:join(output,`forum-formatierter-beitrag-${theme}.png`),fullPage:true});
    const action = await postPage.locator('.post-buttons a').first().evaluate(e=>({bg:getComputedStyle(e).backgroundColor,font:getComputedStyle(e).fontSize,wrapper:getComputedStyle(e.parentElement).backgroundColor}));
    assert.equal(action.bg, theme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(36, 33, 44)');
    assert.equal(action.font,'13px'); assert.equal(action.wrapper,'rgba(0, 0, 0, 0)');
    const headerAction = await postPage.locator('.pf-header-action').first().evaluate(e=>({height:e.getBoundingClientRect().height,opacity:getComputedStyle(e.parentElement).opacity,color:getComputedStyle(e).color}));
    assert(headerAction.height>=32); assert.equal(headerAction.opacity,'1');
    assert.equal(headerAction.color,theme==='light'?'rgb(0, 0, 0)':'rgb(242, 242, 242)');
    const editorBg = await postPage.locator('#texteditor').evaluate(e=>getComputedStyle(e.closest('td')).backgroundColor);
    assert.equal(editorBg, theme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(36, 33, 44)');
    const nickColor = await postPage.locator('.pf-author .author-name a').first().evaluate(e=>getComputedStyle(e).color);
    assert.equal(nickColor, theme === 'light' ? 'rgb(130, 92, 187)' : 'rgb(187, 161, 231)');
    const themed = await postPage.locator('table.pf-post').first().evaluate(post => {
      const quote = document.querySelector('.ubbcode-block');
      const active = post.querySelector('.pf-post-important-control');
      const palette = getComputedStyle(document.documentElement);
      const color = name => {
        const value = palette.getPropertyValue(name).trim().slice(1);
        const channels = value.length === 3 ? [...value].map(digit => digit.repeat(2)) : value.match(/../g);
        return `rgb(${channels.map(channel => parseInt(channel, 16)).join(', ')})`;
      };
      const profile = post.querySelector('.pf-profile-info').getBoundingClientRect();
      const author = post.querySelector('.author-name').getBoundingClientRect();
      return { quote: getComputedStyle(quote).backgroundColor === color('--pf-soft'), active: getComputedStyle(active).color === color('--pf-on-button'),
        compactAuthor: profile.left >= author.right && profile.top === author.top };
    });
    assert.deepEqual(themed, { quote: true, active: true, compactAuthor: true });
    if (width === 1280 && theme === 'light') {
      await index.page.screenshot({ path: join(output, 'forum-kategorien.png'), fullPage: true });
      await page.screenshot({ path: join(output, 'forum-uebersicht.png'), fullPage: true });
      await postPage.screenshot({ path: join(output, 'forum-themenansicht.png'), fullPage: true });
    }
  }
  await page.emulateMedia({ colorScheme: 'dark' }); await page.locator('.pf-theme').selectOption('system');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.polaroidForum), 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => document.documentElement.dataset.polaroidForum === 'light');
  passed.push('Forum: Kategorien und Unterforen mit nativen Handlungen; 132 Layoutfälle für Themenliste, Beiträge, formatierte Beiträge, kombinierte Themen-/Unterforenübersicht, Kategorien und Unterforen bei 320/390/700/768/950/951/1050/1093/1100/1280/1920 Pixeln; alle Kennzahlen sichtbar, kein Zellenüberlappen und lesbare Nicks in Hell/Dunkel sowie Systemthemenwechsel geprüft.');

  await rich.page.evaluate(() => {
    document.querySelector('#rich-light').insertAdjacentHTML('beforeend', '<p id="rich-dynamic" style="background:white;color:black">Dynamisch ergänzter künstlicher Hinweis.</p><div id="rich-image" style="background-image:linear-gradient(white,transparent),url(/images/group.gif)">Synthetischer Bildhintergrund</div>');
  });
  await rich.page.waitForFunction(() => getComputedStyle(document.querySelector('#rich-dynamic')).backgroundColor === 'rgb(48, 44, 56)');
  assert.match(await rich.page.locator('#rich-image').evaluate(node => getComputedStyle(node).backgroundImage), /gradient.*url\(/);
  await rich.inject();
  assert.equal(await rich.page.locator('#rich-paper').count(),1);
  passed.push('Forum: Beitragskarten, Abschnitte, Titel, Code und Links folgen Hell/Dunkel. Der dekorierte native Inline-Titel bildet einen Block; Bildhintergründe und absichtlich transparenter Text bleiben erhalten. Dynamisch ergänzte Flächen folgen derselben Palette.');
  const broken = await fixture(file, base + '?ubb=postlist&Board=9', topicList(), { initialStorage: { 'forum.preferences.v1': '{kaputt' } });
  assert.equal(await broken.page.locator('.pf-theme').inputValue(), 'system');
  await broken.page.evaluate(() => { window.GM_setValue=()=>{throw new Error('Künstlich gesperrter Speicher');}; });
  await broken.page.locator('.pf-theme').selectOption('dark'); assert.match(await broken.page.locator('.pf-notice').innerText(), /nicht dauerhaft gespeichert/);
  const unknown = await fixture(file, base + '?ubb=hilfe', '<html><body><p id="unfamiliar">Unbekanntes Layout bleibt zugänglich.</p></body></html>');
  assert.equal(await unknown.page.locator('#unfamiliar').isVisible(), true); assert.equal(await unknown.page.locator('.pf-shell').count(), 0);
  passed.push('Forum: ungültige Einstellungen und verweigerter Speicher verständlich behandelt; unbekanntes Seitenlayout bleibt zugänglich.');
  await checkForumSurfaces({ fixture, passed, output, forumShell });
  await checkForumPerformance({ fixture, forumShell, topicRow, nativeTable, post, passed, output });
}
