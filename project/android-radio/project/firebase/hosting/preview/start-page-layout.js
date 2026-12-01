// Die Texte bleiben in flachen Fenstern lesbar; die Bühne behält ihre natürliche Größe.
const hero = document.getElementById('start'), copy = hero.querySelector('.hero-copy');
const heading = hero.querySelector('h1'), intro = copy.querySelector('p'), main = document.querySelector('main');
let frame = 0, signature = '';
const pixels = value => Number.parseFloat(value) || 0;
function fit() {
  frame = 0;
  if (hero.hidden) {
    signature = ''; heading.style.fontSize = ''; intro.style.fontSize = '';
    hero.style.removeProperty('--stage-available-height');
    return;
  }
  const style = getComputedStyle(hero);
  const top = hero.getBoundingClientRect().top + scrollY, bottom = pixels(getComputedStyle(main).paddingBottom);
  const next = [innerWidth,innerHeight,top,style.paddingTop,style.paddingBottom,style.rowGap,bottom,copy.clientWidth,copy.clientHeight,heading.textContent,intro.textContent].join('|');
  if (next === signature) return;
  signature = next;
  heading.style.fontSize = ''; intro.style.fontSize = '';
  const available = Math.max(0, innerHeight - top - pixels(style.paddingTop) - pixels(style.paddingBottom) - bottom - 1);
  const stageSpace = innerWidth <= 1000 ? available - copy.getBoundingClientRect().height - pixels(style.rowGap) : available;
  hero.style.setProperty('--stage-available-height', `${Math.max(100, stageSpace)}px`);
  if (innerWidth <= 1000) return;
  if (copy.getBoundingClientRect().height <= available) return;
  const titleSize = pixels(getComputedStyle(heading).fontSize), introSize = pixels(getComputedStyle(intro).fontSize);
  function scale(value) {
    heading.style.fontSize = Math.max(40, titleSize * value) + 'px';
    intro.style.fontSize = Math.max(16, introSize * value) + 'px';
  }
  // Lange redaktionelle Texte dürfen weiter scrollen; die Schrift bleibt lesbar.
  let low = 0, high = 1;
  for (let step = 0; step < 10; step++) {
    const middle = (low + high) / 2; scale(middle);
    if (copy.getBoundingClientRect().height <= available) low = middle; else high = middle;
  }
  scale(low);
}
function schedule() { if (!frame) frame = requestAnimationFrame(fit); }
const observer = new ResizeObserver(schedule);
for (const element of [document.querySelector('.topbar'), document.querySelector('.player-area'), main, copy]) observer.observe(element);
new MutationObserver(schedule).observe(copy, { childList: true, subtree: true, characterData: true });
for (const event of ['resize', 'radio:pagechange', 'radio:editingchange']) window.addEventListener(event, schedule);
function fontsChanged() { signature = ''; schedule(); }
document.fonts.ready.then(fontsChanged); document.fonts.addEventListener('loadingdone', fontsChanged);
schedule();
