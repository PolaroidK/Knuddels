const TOOLS = require('node:path').resolve(__dirname, '../..');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { localConfigResponse, readLocalConfig, configPath } = require('../../local-firebase-preview.cjs');
const data = { projectId: 'radio-mischwerk', projectNumber: '123', appId: '1:123:web:test',
  debugToken: '11111111-1111-4111-8111-111111111111', tokenResource: 'projects/123/apps/1:123:web:test/debugTokens/test' };
const request = overrides => ({ method:'GET', socket:{remoteAddress:'127.0.0.1'},
  headers:{host:'127.0.0.1:18765','sec-fetch-site':'same-origin'}, ...overrides });

test('Private lokale Konfiguration wird nur mit nicht zwischenspeicherbaren Modulantworten ausgeliefert', () => {
  const result=localConfigResponse(request(),()=>data);
  assert.equal(result.status,200);
  assert.equal(result.headers['Cache-Control'],'no-store');
  assert.equal(result.headers['Cross-Origin-Resource-Policy'],'same-origin');
  assert.equal(result.headers['Access-Control-Allow-Origin'],undefined);
  assert.equal(result.body.includes('export const debugToken'),true);
  assert.equal(result.body.includes('tokenResource'),false);
});
test('Fremde Webseiten, fremde Hosts und fremde Netzwerkadressen erhalten keine lokale Freigabe', () => {
  for(const r of [request({headers:{host:'127.0.0.1:18765',origin:'https://example.invalid'}}),
    request({headers:{host:'127.0.0.1:18765','sec-fetch-site':'cross-site'}}),
    request({headers:{host:'example.invalid:18765'}}),request({socket:{remoteAddress:'192.0.2.1'}})]) {
    let read=false;
    const result=localConfigResponse(r,()=>{read=true;return data;});
    assert.equal(result.status,403);assert.equal(result.body,'');assert.equal(read,false);
  }
});
test('POST und fehlende lokale Einrichtung geben keinen geheimen Inhalt aus', () => {
  assert.equal(localConfigResponse(request({method:'POST'}),()=>data).status,405);
  const result=localConfigResponse(request(),()=>{throw new Error('synthetischer interner Fehler');});
  assert.equal(result.status,503);assert.equal(result.body.includes('synthetischer interner Fehler'),false);
});
test('Lokale Konfiguration liegt außerhalb des Repositorys und akzeptiert nur den Radio-Vertrag', () => {
  const relative=path.relative(path.resolve(TOOLS,'..'),configPath());
  assert.ok(relative.startsWith('..')||path.isAbsolute(relative));
  const directory=path.resolve(TOOLS,'../../../build/android-radio/local-firebase-config-tests');fs.mkdirSync(directory,{recursive:true});
  const file=path.join(directory,'synthetic.json');
  fs.writeFileSync(file,JSON.stringify(data));assert.equal(readLocalConfig(file).appId,data.appId);
  fs.writeFileSync(file,JSON.stringify({...data,projectId:'another-project'}));assert.throws(()=>readLocalConfig(file));
});
