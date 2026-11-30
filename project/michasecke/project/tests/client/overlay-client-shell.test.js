'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..','..','src','client'),html=fs.readFileSync(path.join(root,'overlay.html'),'utf8'),loader=fs.readFileSync(path.join(root,'app','overlay-module-loader.js'),'utf8');
assert(!html.includes('michaseckeHeader')&&!html.includes('primaryNavigation'));
assert(!loader.includes('living-room-template.js')&&!loader.includes('living-room.js')&&!loader.includes('admin-template.js'));
assert(loader.includes('overlay-navigation.js')&&loader.includes('overlay-bootstrap.js'));
