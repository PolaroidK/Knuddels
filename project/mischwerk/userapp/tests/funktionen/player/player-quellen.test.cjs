// Öffentliche STREAMPANEL-Anschlüsse: nur geprüfte HTTPS-Quellen, keine privaten Felder.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('../../hilfen/knuddels.cjs');
const { configureStream } = require('../../hilfen/player.fixture.cjs');
function fixture(active=true) {
 const f=require('../../hilfen/zentrale.fixture.cjs').setup();if(active)f.finish();
 const h=f.h,listener=h.user(1,'Musikfreund'),owner=h.user(2,'Otterchen','owner');
 return {...f,h,listener,owner,ls:h.open(listener),os:h.open(owner)};
}
test('STREAMPANEL gibt nur geprüfte öffentliche HTTPS-Anschlüsse und freigegebene Datenhosts aus',()=>{
  const {h,owner,os}=fixture();
  for(const streamUrl of ['http://stream.example.com/stream','https://user:pass@stream.example.com/stream','https://localhost/stream','https://127.0.0.1/stream','https://stream.example.com:8000/stream','https://stream.example.com/stream?token=secret','https://stream.example.com/stream?%74oken=secret','https://stream.example.com/stream#secret',{},1]){
    h.config.streampanel={streamUrl};const station=h.state(owner,os).station;
    assert.equal(station.configured,false,String(streamUrl));assert.equal(station.streamUrl,'');
    assert.doesNotMatch(JSON.stringify(station),/secret|user:pass/);
  }
  configureStream(h.config);h.config.streampanel.metadata.url='https://other.example.com/metadata';
  assert.equal(h.state(owner,os).station.metadataUrl,'');
  h.config.streampanel.allowedHosts.push('other.example.com');
  assert.equal(h.state(owner,os).station.metadataUrl,'https://other.example.com/metadata');
});
test('Private Zusatzfelder und gefährliche Feldpfade werden niemals veröffentlicht oder ausgewertet',()=>{
  const {h,owner,os}=fixture();configureStream(h.config);
  Object.assign(h.config.streampanel,{password:'private-secret',token:'private-secret'});
  h.config.streampanel.metadata.titleField='__proto__.title';
  h.config.streampanel.metadata.artistField='constructor.name';
  const station=h.state(owner,os).station;
  assert.doesNotMatch(JSON.stringify(station),/private-secret|__proto__|constructor/);
  assert.equal(station.fields.title,'');assert.equal(station.fields.artist,'');
  assert.equal(station.configured,true);
});
