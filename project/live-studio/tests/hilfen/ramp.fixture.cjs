"use strict";
const fs=require('node:fs/promises');
const path=require('node:path');
function synchsafe(value) {
  return Buffer.from([
    (value >> 21) & 127,
    (value >> 14) & 127,
    (value >> 7) & 127,
    value & 127,
  ]);
}
function frame(id, data) {
  return Buffer.concat([
    Buffer.from(id),
    synchsafe(data.length),
    Buffer.alloc(2),
    data,
  ]);
}
function tag(ramp, { duplicate = false, largeCover = false } = {}) {
  const text = frame(
    "TXXX",
    Buffer.concat([
      Buffer.from([3]),
      Buffer.from("MISCHWERK_RAMP\0" + JSON.stringify(ramp)),
    ]),
  );
  const cover = largeCover
    ? frame(
        "APIC",
        Buffer.concat([
          Buffer.from([3]),
          Buffer.from("image/png\0"),
          Buffer.from([3, 0]),
          Buffer.alloc(90 * 1024),
        ]),
      )
    : Buffer.alloc(0);
  const body = Buffer.concat([cover, text, duplicate ? text : Buffer.alloc(0)]);
  return Buffer.concat([
    Buffer.from("ID3"),
    Buffer.from([4, 0, 0]),
    synchsafe(body.length),
    body,
  ]);
}


async function appendRampFixture(file,ramp) {
  const allowed=path.resolve(__dirname, '../../../../build/live-studio/test-work')+path.sep;
  if(!path.resolve(file).startsWith(allowed))throw new Error('Ramp-Testdaten dürfen nur im isolierten Prüfbereich geändert werden.');
  const bytes=await fs.readFile(file),hasTag=bytes.toString('ascii',0,3)==='ID3';
  if(hasTag && bytes[3]!==4)throw new Error('Die Testvorlage erwartet ID3v2.4.');
  const size=hasTag?((bytes[6]<<21)+(bytes[7]<<14)+(bytes[8]<<7)+bytes[9]):0;
  const newTag=tag(ramp),newBody=newTag.subarray(10),oldBody=hasTag?bytes.subarray(10,10+size):Buffer.alloc(0);
  const body=Buffer.concat([newBody,oldBody]);
  const header=Buffer.concat([Buffer.from('ID3'),Buffer.from([4,0,0]),synchsafe(body.length)]);
  await fs.writeFile(file,Buffer.concat([header,body,bytes.subarray(hasTag?10+size:0)]));
}
module.exports={synchsafe,tag,appendRampFixture};
