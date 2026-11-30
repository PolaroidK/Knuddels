'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..','..','src','client');
const theme=fs.readFileSync(path.join(root,'app','channel-theme.js'),'utf8');
const style=fs.readFileSync(path.join(root,'styles','channel-theme.css'),'utf8');
assert(theme.includes('channelTheme')&&theme.includes('applyChannelTheme'));
assert(style.includes('--channel-background')&&style.includes('--channel-foreground'));
assert(style.length<=9500);
