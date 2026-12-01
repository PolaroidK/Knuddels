const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
async function main() {
  const { dayTimeline, slotTimeText } = await import(pathToFileURL(path.join(root, 'firebase/hosting/preview/schedule-calendar.js')));
  const present = (entries, day) => dayTimeline(entries, day).map(slot =>
    [String(slot.start), String(slot.end), slot.entry ? String(slot.entry.id) : '-', slot.entry ? slot.entry.timing : '-', slotTimeText(slot)].join('\t'));
  let item, count=0;
  for (const line of fs.readFileSync(path.join(root,'firebase/test-support/schedule-display.tsv'),'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const [kind,...v] = line.split('\t');
    if (kind==='CASE') item={name:v[0],day:v[1],entries:[],expected:[]};
    else if (kind==='ENTRY') item.entries.push({id:v[0],date:v[1],start:v[2],end:v[3],kind:v[4],timing:v[5],until:v[6]==='-'?null:Number(v[6])});
    else if (kind==='EXPECT') item.expected.push(v.join('\t'));
    else if (kind==='END') { assert.deepEqual(present(item.entries,item.day),item.expected,item.name); count++; }
    else throw new Error('Unbekannter gemeinsamer Fall: '+kind);
  }
  assert(count >= 13);
  console.log(`${count} gemeinsame Sendeplanfälle gegen den tatsächlichen Webrenderer geprüft.`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
