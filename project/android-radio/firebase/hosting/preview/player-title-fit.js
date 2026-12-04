// Nur die Darstellung anpassen: Datenabruf, Audiowiedergabe und Titeltext bleiben unabhängig.
const title = document.getElementById('track-title');
const artist = document.getElementById('track-artist');
let frame = 0, signature = '', force = false;
function fit(element, minimum) {
  element.style.fontSize = '';
  element.removeAttribute('data-fit-overflow');
  const maximum = parseFloat(getComputedStyle(element).fontSize);
  let low = Math.min(minimum, maximum), high = maximum;
  // Browser runden Zeilenbox und Glyphenüberhang unterschiedlich auf ganze Pixel.
  const fits = () => element.scrollHeight <= element.clientHeight + 1 && element.scrollWidth <= element.clientWidth + 1;
  if (!fits()) {
    for (let step = 0; step < 10; step++) {
      const size = (low + high) / 2;
      element.style.fontSize = `${size}px`;
      if (fits()) low = size; else high = size;
    }
    element.style.fontSize = `${Math.floor(low * 100) / 100}px`;
  }
  element.dataset.fitOverflow = String(!fits());
  if (!fits()) element.tabIndex = 0;
  else element.removeAttribute('tabindex');
  // Der vollständige Text bleibt im DOM für Screenreader und als native Textvorschau erhalten.
  element.title = element.textContent;
}
function update() {
  frame = 0;
  if (!title.clientWidth) return;
  const next = `${title.textContent}\0${artist.textContent}\0${title.clientWidth}\0${innerWidth}\0${innerHeight}`;
  if (!force && next === signature) return;
  force = false; signature = next;
  fit(title, 18);
  fit(artist, 15);
}
function schedule(forceFit = false) {
  force ||= forceFit;
  if (!frame) frame = requestAnimationFrame(update);
}
if (title && artist) {
  const mutation = new MutationObserver(() => schedule());
  mutation.observe(title, { childList: true, characterData: true, subtree: true });
  mutation.observe(artist, { childList: true, characterData: true, subtree: true });
  new ResizeObserver(() => schedule()).observe(title);
  window.addEventListener('resize', () => schedule());
  document.fonts.ready.then(() => schedule(true));
  document.fonts.addEventListener('loadingdone', () => schedule(true));
  schedule(true);
}
