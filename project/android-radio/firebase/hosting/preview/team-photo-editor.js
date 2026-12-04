// Die Ausrichtung wird in das Bild übernommen; alle Clients behalten denselben Fotovertrag.
export function photoEditor({ root, enabled, apply }) {
  const byId = id => root.querySelector('#' + id);
  const canvas = byId('team-photo-canvas'), context = canvas.getContext('2d');
  const zoom = byId('team-photo-zoom'), x = byId('team-photo-x'), y = byId('team-photo-y');
  const feedback = byId('team-photo-feedback'), controls = [...root.querySelectorAll('input,button')];
  let source = '', image = null, generation = 0;
  function reset() { zoom.value = '100'; x.value = y.value = '0'; }
  function draw() {
    context.fillStyle = getComputedStyle(canvas).backgroundColor; context.fillRect(0, 0, canvas.width, canvas.height);
    byId('team-photo-zoom-value').value = zoom.value + ' %';
    if (!image) return;
    const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight) * Number(zoom.value) / 100;
    const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
    const left = (canvas.width - width) / 2 + Number(x.value) / 100 * Math.abs(canvas.width - width) / 2;
    const top = (canvas.height - height) / 2 + Number(y.value) / 100 * Math.abs(canvas.height - height) / 2;
    context.drawImage(image, left, top, width, height);
  }
  async function load() {
    if (!source || !enabled()) { root.open = false; return; }
    if (image) return;
    const current = ++generation, candidate = new Image();
    controls.forEach(control => { control.disabled = true; });
    feedback.textContent = 'Bild wird geladen …';
    let objectURL;
    try {
      const response = await fetch(source, { mode: 'cors', credentials: 'omit', cache: 'reload', signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error('image_load');
      if (current !== generation || !enabled()) return;
      objectURL = URL.createObjectURL(await response.blob()); candidate.src = objectURL;
      await candidate.decode();
      if (current !== generation || !enabled()) return;
      if (candidate.naturalWidth * candidate.naturalHeight > 16_000_000) throw new Error('image_size');
      image = candidate; reset(); draw();
      controls.forEach(control => { control.disabled = false; }); feedback.textContent = '';
    } catch {
      if (current === generation) feedback.textContent = 'Die Bildausrichtung konnte nicht geöffnet werden. Bitte wähle die Bilddatei erneut aus. Dein Foto bleibt erhalten.';
    } finally {
      if (objectURL) URL.revokeObjectURL(objectURL);
    }
  }
  root.addEventListener('toggle', () => { if (root.open) load(); });
  for (const control of [zoom, x, y]) control.addEventListener('input', draw);
  byId('team-photo-fit').addEventListener('click', () => { reset(); draw(); });
  byId('team-photo-apply').addEventListener('click', () => {
    if (!image || !enabled()) return;
    try { const data = canvas.toDataURL('image/webp', .92); apply(data); }
    catch { feedback.textContent = 'Die Ausrichtung konnte nicht übernommen werden. Dein Foto bleibt erhalten.'; }
  });
  return { setPhoto(value) {
    if (source === value) return;
    source = value; image = null; generation++; root.open = false; root.hidden = !source;
    controls.forEach(control => { control.disabled = true; }); feedback.textContent = ''; reset(); draw();
  } };
}
