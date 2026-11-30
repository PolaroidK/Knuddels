'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..','..','src','client');
const living=fs.readFileSync(path.join(root,'views','living-room.js'),'utf8');
const events=fs.readFileSync(path.join(root,'api','events.js'),'utf8');
assert(living.includes('if(scene.className!==className)scene.className=className'));
assert(!events.includes('if(!M.isOverlay&&!M.isPopup)M.renderLivingRoom()'));
