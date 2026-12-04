"use strict";
// Kontrast aktiver Schalter und Schaltflächen in allen dunklen Farbwelten.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");

// Liefert die gemessenen Kontrastwerte für die Abschlussübersicht.
async function checkActiveContrasts(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  const activeContrasts = await evaluate(`(() => {
    const root=document.documentElement, originalAccent=root.style.getPropertyValue('--theme-color'), originalMode=root.dataset.mode;
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
    const context=canvas.getContext('2d',{willReadFrequently:true});
    const luminance=color=>{context.clearRect(0,0,1,1);context.fillStyle=color;context.fillRect(0,0,1,1);
      const rgb=[...context.getImageData(0,0,1,1).data].slice(0,3).map(value=>{const v=value/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
      return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
    const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
    const results=[];
    try {
      for(const theme of window.MischwerkColorThemes.themes) {
        root.style.setProperty('--theme-color',theme.accent);root.dataset.mode='dark';
        const probe=document.createElement('div');probe.hidden=true;document.body.append(probe);
        try {
          for(const selector of ['#crossfade-toggle','#public-wishbox-toggle']) {
            const on=document.querySelector(selector).cloneNode(true),off=on.cloneNode(true);
            on.removeAttribute('id');off.removeAttribute('id');on.classList.add('is-on');off.classList.remove('is-on');probe.append(on,off);
            const active=getComputedStyle(on),inactive=getComputedStyle(off),thumb=getComputedStyle(on.querySelector('span'));
            results.push({theme:theme.id,control:selector,kind:'thumb',ratio:contrast(thumb.backgroundColor,active.backgroundColor)});
            results.push({theme:theme.id,control:selector,kind:'on-off',ratio:contrast(active.backgroundColor,inactive.backgroundColor)});
            root.dataset.mode='light';
            const lightThumb=getComputedStyle(on.querySelector('span'));
            if(contrast(lightThumb.backgroundColor,theme.accent)!==1) throw new Error('Der helle Modus wurde verändert: '+theme.id);
            root.dataset.mode='dark';
          }
          for(const selector of ['.settings-tabs button[aria-selected="true"]','.collection-tab.is-active','.theme-option[aria-pressed="true"]','.mode-option[aria-pressed="true"]','.talk-button','.mute-button','.hotkey-record','.password-visibility']) {
            const button=document.querySelector(selector).cloneNode(true);button.removeAttribute('id');
            if(button.classList.contains('talk-button'))button.classList.add('is-speaking');
            if(button.classList.contains('mute-button'))button.classList.add('is-muted');
            if(button.matches('.hotkey-record,.password-visibility'))button.setAttribute('aria-pressed','true');
            const holder=document.createElement('div');if(selector.startsWith('.settings-tabs'))holder.className='settings-tabs';holder.append(button);probe.append(holder);
            const style=getComputedStyle(button);
            results.push({theme:theme.id,control:selector,kind:'text',ratio:contrast(style.color,style.backgroundColor)});
          }
        } finally {probe.remove();}
      }
      return results;
    } finally {if(originalAccent)root.style.setProperty('--theme-color',originalAccent);else root.style.removeProperty('--theme-color');root.dataset.mode=originalMode;}
  })()`);
  for(const result of activeContrasts) assert.ok(result.ratio >= (result.kind==='text'?4.5:3), 'Aktiver Zustand muss deutlich erkennbar sein: '+JSON.stringify(result));
  console.log('Aktive Schalter und Schaltflächen: Kontrast in allen acht dunklen Farbwelten geprüft; heller Modus unverändert.');
  return activeContrasts;
}

module.exports = { checkActiveContrasts };
