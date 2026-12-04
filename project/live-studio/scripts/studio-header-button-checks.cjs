"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

module.exports = async function checkHeaderButton({ win, evaluate, delay, work, capture }) {
  const size = win.getSize();
  try {
    for (const mode of ["dark", "light"]) {
      for (const width of [1758, 960]) {
        win.setSize(width,920); await evaluate(`qa.setMode('${mode}')`);
        for (const [state, label] of [["offline","Sendung vorbereiten"],["live","Sendung beenden"],["connecting","Sofort beenden"],["reconnecting","Sendung beenden"]]) {
          await evaluate(`qa.setBroadcastState('${state}')`); await delay(180);
          const button = await evaluate(`(() => {
            const button=document.querySelector('#broadcast-button'),icon=button.querySelector('svg'),r=icon.getBoundingClientRect(),b=button.getBoundingClientRect();
            return {text:button.textContent.trim(),label:button.getAttribute('aria-label'),title:button.title,
              icons:button.querySelectorAll('svg').length,duplicates:button.querySelectorAll('.broadcast-button-marker').length,
              iconVisible:r.width===18&&r.height===18&&r.left>=b.left&&r.right<=b.right&&r.top>=b.top&&r.bottom<=b.bottom,
              stopFilled:!icon.classList.contains('broadcast-stop-icon')||getComputedStyle(icon).fill===getComputedStyle(icon).color};
          })()`);
          assert.equal(button.text,label); assert.equal(button.label,label); assert.equal(button.title,label);
          assert.equal(button.icons,1); assert.equal(button.duplicates,0);
          assert.ok(button.iconVisible&&button.stopFilled,`${width}/${mode}/${state}: ein klar erkennbares, ausgerichtetes Symbol`);
          if (state === "live" && width === 1758) {
            const rectangle=await evaluate("(()=>{const r=document.querySelector('.topbar-right').getBoundingClientRect();return {x:Math.floor(r.x),y:Math.floor(r.y),width:Math.ceil(r.width),height:Math.ceil(r.height)}})()");
            await fs.writeFile(path.join(work,`studio-header-button-${mode}.png`),(await capture(rectangle)).toPNG());
          }
        }
      }
    }
  } finally {
    win.setSize(...size); await evaluate("qa.setMode('dark');qa.setBroadcastState('offline')");
  }
  console.log("Sendebutton: vier Zustände, ein SVG ohne doppelte Textsymbole, zugängliche Namen, beide Modi und schmale Fenster geprüft.");
};
