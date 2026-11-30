'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const clientRoot = path.resolve(__dirname, '..', '..', 'src', 'client');
const shell = fs.readFileSync(path.join(clientRoot, 'index.html'), 'utf8');
const living = fs.readFileSync(path.join(clientRoot, 'templates', 'living-room-template.js'), 'utf8');
const presentation = fs.readFileSync(path.join(clientRoot, 'styles', 'presentation.css'), 'utf8');

assert.ok(shell.includes('class="primaryNavigation"'), 'Die Bereichsreiter müssen Teil der festen Headerbar sein.');
assert.ok(!shell.includes('michaseckeHeader') && !shell.includes('data-view="living"'), 'Die entfernte Markenleiste und der Wohnzimmer-Reiter dürfen nicht zurückkehren.');
assert.ok(shell.indexOf('primaryNavigation') < shell.indexOf('viewRoot'), 'Die Bereichsreiter müssen oberhalb der Wohnzimmer-Szene stehen.');
assert.ok(living.includes('assets/room/living-background-panorama.png'), 'Die Wohnzimmer-Headerbar muss ein vorhandenes Michasecke-Asset verwenden.');
assert.ok(presentation.includes('html.overlayMode'), 'Overlay-Ansichten benötigen einen gemeinsamen Präsentationsrahmen.');
assert.ok(presentation.includes('html.overlayMode .view .viewHead{text-align:center}'), 'Overlay-Titel sollen zentriert ausgerichtet werden.');
assert.ok(presentation.includes('html.overlayMode .view .profileStats .card'), 'Overlay-Kennzahlen sollen zentriert ausgerichtet werden.');
assert.ok(presentation.includes('html.overlayMode .app>#viewRoot,html.popupMode .app>#viewRoot{inset:0}'), 'Der Overlay-Rahmen muss bis an die App-Kante reichen.');
assert.ok(presentation.includes('@media(max-width:620px)'), 'Die Präsentation benötigt eine schmale, bedienbare Navigation.');
assert.ok(presentation.length <= 9500, 'Ausgelieferte Styles dürfen die Plattformgrenze nicht überschreiten.');
