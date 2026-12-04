// Darstellung der Songkarten mit Sternauswahl; Aktionen werden an onVote übergeben.
export function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function christmasRating() {
  return document.documentElement.dataset.appearance === 'christmas';
}
function ratingText(stars) {
  return stars ? `${stars} von 5 ${christmasRating() ? 'Weihnachtskugeln' : 'Sternen'}` : 'Noch nicht bewertet';
}
function ratingIcon() {
  const svg = (name, attributes) => {
    const element = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  };
  const vector = svg('svg', { viewBox: '0 0 24 24', focusable: 'false' });
  vector.append(svg('polygon', { class: 'chart-rating-star', points: '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2' }));
  return vector;
}

export function createSongListView({ list, state, onVote }) {
  const { busy, pending, notices, hovered } = state;
  function paintStars(card, stars) {
    card.querySelector('.chart-stars').dataset.preview = String(hovered.has(card.dataset.songId));
    card.querySelectorAll('.chart-star-input').forEach(input => { input.nextElementSibling.dataset.active = String(Number(input.value) <= stars); });
  }
  function setStars(card, stars) {
    card.querySelectorAll('.chart-star-input').forEach(input => {
      const value = Number(input.value), singular = value === 1;
      input.checked = value === stars;
      input.disabled = !state.available || busy.has(card.dataset.songId);
      input.setAttribute('aria-label', `${value} ${christmasRating() ? (singular ? 'Weihnachtskugel' : 'Weihnachtskugeln') : (singular ? 'Stern' : 'Sterne')}`);
    });
    paintStars(card, hovered.get(card.dataset.songId) ?? stars);
  }
  function updateCard(card, song) {
    const saving = busy.has(song.id), payload = pending.get(song.id), notice = notices.get(song.id);
    // Beim Entfernen bleiben die bestätigten Sterne bis zur Serverantwort stehen.
    setStars(card, saving && payload?.stars ? payload.stars : song.stars);
    card.setAttribute('aria-busy', String(saving));
    const message = card.querySelector('.chart-song-status');
    message.textContent = notice?.text ?? ratingText(song.stars);
    message.dataset.rated = String(song.stars > 0 && !saving && !notice?.error);
    message.title = notice?.error ? notice.text : '';
    if (notice?.error) message.tabIndex = 0; else message.removeAttribute('tabindex');
    const retry = card.querySelector('.chart-song-retry'), remove = card.querySelector('.chart-song-remove');
    retry.hidden = !notice?.error || !payload;
    retry.disabled = !state.available || saving;
    remove.hidden = !song.stars;
    remove.disabled = !state.available || saving;
    const actions = card.querySelector('.chart-song-actions');
    actions.hidden = retry.hidden && remove.hidden;
    const feedback = card.querySelector('.chart-song-feedback');
    feedback.dataset.actions = String(!actions.hidden);
    feedback.dataset.error = String(Boolean(notice?.error));
  }
  function cardFor(song) {
    const card = node('article', 'chart-song');
    card.dataset.songId = song.id;
    const meta = node('div', 'chart-song-meta'), copy = node('div', 'chart-song-copy');
    copy.append(node('h3', '', song.title), node('p', 'chart-song-artist', song.artist));
    meta.append(copy);
    const stars = node('fieldset', 'chart-stars');
    stars.append(node('legend', '', `${song.title} von ${song.artist} bewerten`));
    for (let value = 1; value <= 5; value++) {
      const option = node('label', 'chart-star-option'), input = node('input', 'chart-star-input');
      input.type = 'radio'; input.name = `chart-song-${song.id}`; input.value = value;
      const icon = node('span', 'chart-star-label'); icon.setAttribute('aria-hidden', 'true');
      icon.append(ratingIcon());
      option.append(input, icon); stars.append(option);
      option.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch' && !input.disabled) { hovered.set(song.id, value); paintStars(card, value); } });
      input.addEventListener('change', () => onVote(song.id, value));
    }
    stars.addEventListener('pointerleave', () => {
      hovered.delete(song.id);
      const confirmed = state.songs.find(value => value.id === song.id)?.stars || 0;
      paintStars(card, busy.has(song.id) && pending.get(song.id)?.stars ? pending.get(song.id).stars : confirmed);
    });
    const status = node('div', 'chart-song-feedback'), message = node('span', 'chart-song-status');
    message.setAttribute('role', 'status');
    const retry = node('button', 'chart-song-retry', 'Erneut versuchen'); retry.type = 'button'; retry.hidden = true;
    retry.addEventListener('click', () => { const value = pending.get(song.id); if (value) onVote(song.id, value.stars); });
    const remove = node('button', 'chart-song-remove', 'Bewertung entfernen'); remove.type = 'button';
    remove.addEventListener('click', () => onVote(song.id, 0));
    const actions = node('div', 'chart-song-actions'); actions.append(retry, remove);
    const rating = node('div', 'chart-song-rating');
    status.append(message, actions); rating.append(stars, status); card.append(meta, rating); updateCard(card, song);
    return card;
  }
  function render() {
    const focused = document.activeElement;
    const focusedId = focused.closest?.('.chart-song')?.dataset.songId;
    const focusedValue = focused.classList?.contains('chart-star-input') ? focused.value : null;
    const focusedRemove = focused.classList?.contains('chart-song-remove');
    const order = [...list.children].map(card => card.dataset.songId).join(',');
    const nextOrder = state.songs.map(song => song.id).join(',');
    if (order !== nextOrder || !list.children.length) {
      hovered.clear();
      list.replaceChildren(...state.songs.map(cardFor));
      if (focusedId && focusedValue) list.querySelector(`[data-song-id="${focusedId}"] input[value="${focusedValue}"]`)?.focus({ preventScroll: true });
      if (focusedId && focusedRemove) list.querySelector(`[data-song-id="${focusedId}"] .chart-song-remove:not([hidden])`)?.focus({ preventScroll: true });
    } else state.songs.forEach(song => updateCard(list.querySelector(`[data-song-id="${song.id}"]`), song));
  }
  return { render, updateCard, cardOf: songId => list.querySelector(`[data-song-id="${songId}"]`) };
}
