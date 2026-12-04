import { workshopLines } from './workshop-geometry.js';

// Nur Materialgeometrie: keine Datenabrufe, keine Audioinstanz, kein Animations-Timer.
const panel = document.querySelector('.radio-deck');
const ns = 'http://www.w3.org/2000/svg';
const lighting = document.createElementNS(ns, 'svg');
lighting.classList.add('workshop-lighting');
lighting.setAttribute('aria-hidden', 'true');
lighting.setAttribute('focusable', 'false');
panel.append(lighting);
let signature = '', frame = 0;

function fit() {
  const box = panel.getBoundingClientRect(), rectangles = [];
  function reserve(r) {
    if (r.width && r.height) rectangles.push({ left:r.left-box.left, right:r.right-box.left, top:r.top-box.top, bottom:r.bottom-box.top });
  }
  panel.querySelectorAll('button,input,output,img,svg,.volume-control,.disc-zone,.own-wish').forEach(node => {
    if (!node.closest('[hidden],.workshop-lighting')) reserve(node.getBoundingClientRect());
  });
  const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (!node.textContent.trim() || node.parentElement.closest('[hidden],.sr-only,button,output,.workshop-lighting')) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) reserve(r);
    range.detach();
  }
  const lines = workshopLines(box.width, box.height, rectangles, { radius:parseFloat(getComputedStyle(panel).borderTopLeftRadius) });
  const next = JSON.stringify([box.width,box.height,lines]);
  if (next === signature) return;
  signature = next;
  lighting.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
  lighting.innerHTML = lines.map((line,index) => {
    const {x,y,span} = line, light = Math.min(68, span * .72), travel = span - light;
    return `<g class="workshop-seam" transform="translate(${x} ${y})" data-x="${x}" data-y="${y}" data-span="${span}" style="--workshop-travel:${travel}px;--workshop-delay:${index * -9}s">
      <defs><linearGradient id="workshop-gold-${index}" gradientUnits="userSpaceOnUse" x1="0" y1="${span}" x2="${light}" y2="${span-light}">
        <stop stop-color="#d5a952" stop-opacity="0"/><stop offset=".42" stop-color="#e6bf70" stop-opacity=".12"/>
        <stop offset=".72" stop-color="#f5d795" stop-opacity=".6"/><stop offset=".82" stop-color="#fff4d7"/>
        <stop offset="1" stop-color="#e6bf70" stop-opacity="0"/></linearGradient></defs>
      <path class="workshop-edge" d="M0 ${span} L${span} 0"/>
      <g class="workshop-glint"><path class="workshop-soft" d="M0 ${span} L${light} ${span-light}" stroke="url(#workshop-gold-${index})"/>
        <path class="workshop-core" d="M0 ${span} L${light} ${span-light}" stroke="url(#workshop-gold-${index})"/></g>
    </g>`;
  }).join('');
  panel.dataset.workshopCount = String(lines.length);
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; fit(); });
}
// Vor dem Zeichnen neu messen; nachträgliche Schriftanpassungen dürfen keine alte Linie über Text lassen.
new ResizeObserver(fit).observe(panel);
new MutationObserver(records => {
  if (records.some(record => !record.target.closest?.('.workshop-lighting'))) fit();
}).observe(panel, { childList:true, characterData:true, subtree:true, attributes:true, attributeFilter:['hidden','class','style'] });
window.addEventListener('resize', schedule);
document.fonts.ready.then(schedule);
document.fonts.addEventListener('loadingdone', schedule);
schedule();
