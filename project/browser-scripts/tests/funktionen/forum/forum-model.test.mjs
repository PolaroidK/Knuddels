import test from 'node:test';
import assert from 'node:assert/strict';
import { createForumModel } from '../../../src/forum-model.mjs';
const model = createForumModel();
test('Forum: Thema nur anhand gültiger gleichursprünglicher Kennung zuordnen', () => {
  const base = 'https://forum.knuddels.de/ubbthreads.php?ubb=postlist&Board=9';
  assert.equal(model.topicId('/ubbthreads.php?ubb=showflat&Number=123&an=9#Post456', base), '123');
  for (const value of ['javascript:alert(1)', '//example.invalid/ubbthreads.php?ubb=showflat&Number=123', '/ubbthreads.php?ubb=like&Number=123', '/ubbthreads.php?ubb=showflat&Number=__proto__', '/ubbthreads.php?ubb=showflat&Number=0']) assert.equal(model.topicId(value, base), null);
});
test('Forum: Sperre, Priorität, Lesestatus und Beliebtheit bleiben getrennt', () => {
  assert.deepEqual(model.flags([{ src: '/images/lock.gif', title: 'gesperrt' }], 'alt-newintopic'), { locked: true, unread: null, announcement: false, pinned: false });
  assert.equal(model.flags([{ src: '/images/nonewfolder.gif', title: 'Keine neuen Beiträge' }]).unread, false);
  assert.equal(model.flags([{ src: '/images/newfolder.gif', title: 'Neue Beiträge' }]).unread, true);
  assert.equal(model.flags([{ title: 'Keine neuen Beiträge' }, { title: 'Neue Beiträge' }]).unread, true);
  assert.equal(model.flags([{ src: '/images/hottopic.gif', title: 'Thema mit mehr als 100 Antworten' }]).announcement, false);
  assert.equal(model.flags([{ src: '/images/supersticky.gif' }]).pinned, true);
  assert.equal(model.flags([], 'alt-topicsubject announce_css alvt').announcement, true);
});
test('Forum: Datum nicht erraten und ungültige Daten abweisen', () => {
  assert.equal(model.date('19.11.26, 14:38:48'), new Date(2026, 10, 19, 14, 38, 48).getTime());
  assert.equal(model.date('19.11.2026, 14:38'), new Date(2026, 10, 19, 14, 38).getTime());
  for (const value of ['31.02.26, 12:00', '01.13.26, 12:00', '19.11.26, 25:00', 'gestern']) assert.equal(model.date(value), null);
});
test('Forum: Einstellungen nur als begrenzte, datensparsame Kennungen übernehmen', () => {
  assert.deepEqual(model.settings('{kaputt'), { version: 1, theme: 'system', bookmarks: [], important: [], importantPosts: [], titles: {}, roots: {} });
  assert.deepEqual(model.settings({ version: 1, theme: 'dark', bookmarks: ['12', '12', '34'], secret: 'verwerfen' }), { version: 1, theme: 'dark', bookmarks: ['12', '34'], important: [], importantPosts: [], titles: {}, roots: {} });
  assert.deepEqual(model.settings({ version: 1, theme: 'dark', bookmarks: ['12'], important: ['34','34'], importantPosts: ['56'] }).important, ['34']);
  assert.deepEqual(model.settings({ version: 1, theme: 'dark', bookmarks: ['12'], importantPosts: ['__proto__'] }).importantPosts, []);
  assert.deepEqual(model.settings({version:1,theme:'dark',bookmarks:['12'],importantPosts:['56'],titles:{12:'Gemerkter Titel',56:'Beitragstitel',99:'Nicht gemerkt',13:42}}).titles,{12:'Gemerkter Titel',56:'Beitragstitel'});
  assert.deepEqual(model.settings({version:1,theme:'dark',bookmarks:['12'],titles:{12:'x'.repeat(241)}}).titles,{});
  for (const bookmarks of [['__proto__'], ['https://example.invalid'], [4], Array.from({ length: 501 }, () => '1')]) assert.deepEqual(model.settings({ version: 1, theme: 'light', bookmarks }).bookmarks, []);
  assert.equal(model.fold('GRÜẞE'), model.fold('Grüße'));
});
test('Forum: eigene Wichtig-Markierung und tatsächlicher Neu-Status bestimmen die Priorität', () => {
  assert(model.priorityRank({unread:false},true)>model.priorityRank({unread:true},false));
  assert(model.priorityRank({unread:true},false)>model.priorityRank({pinned:true,unread:false},false));
  assert.equal(model.priorityRank({locked:true,unread:null},false),0);
});
test('Forum: Zusammenführen übernimmt nur eigene Änderungen und hält die Obergrenze ein', () => {
  const model = createForumModel(), list = (bookmarks, theme = 'system') => model.settings({ version: 1, theme, bookmarks });
  assert.deepEqual(model.merge(list(['1']), list(['1', '2']), list(['1', '3'])).bookmarks, ['1', '3', '2']);
  assert.deepEqual(model.merge(list(['1', '2']), list(['2']), list(['1', '2', '3'])).bookmarks, ['2', '3']);
  assert.deepEqual(model.merge(list(['1', '2']), list(['1', '2']), list(['2'])).bookmarks, ['2'], 'Anderswo Entferntes kehrt nicht zurück.');
  assert.equal(model.merge(list([]), list([]), list([], 'dark')).theme, 'dark');
  assert.equal(model.merge(list([]), list([], 'light'), list([], 'dark')).theme, 'light');
  const full = Array.from({ length: 500 }, (_, index) => String(index + 1));
  assert.deepEqual(model.merge(list([]), list(['900']), list(full)).bookmarks, full);
});

test('Forum: Textkontrast berücksichtigt Alpha und lehnt unbekannte Farbwerte ab', () => {
  const white = model.color('rgb(255, 255, 255)'), black = model.color('rgb(0 0 0)');
  assert.equal(model.contrast(black, white), 21);
  assert.equal(model.contrast(white, white), 1);
  assert.deepEqual(model.over(model.color('rgba(255, 255, 255, 0.5)'), black), [127.5, 127.5, 127.5, 1]);
  assert(model.contrast(model.color('rgba(0, 0, 0, 0.5)'), white) < model.contrast(black, white));
  assert.equal(Math.round(model.color('rgb(100% 0% 0% / 50%)')[0]), 255);
  assert.equal(model.color('rgb(100% 0% 0% / 50%)')[3], .5);
  assert.deepEqual(model.color('color(srgb 1 0.5 0 / 0.2)'), [255, 127.5, 0, .2]);
  for (const invalid of ['transparent', 'url(abc)', 'rgb(999, 0, 0)', 'rgb(1x, 2, 3)', 'rgba(1,2,3,4)', 'color(display-p3 1 0 0)']) assert.equal(model.color(invalid), null);
});
