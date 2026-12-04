// Prüfschaltfläche und Ergebnis unter dem Bild anzeigen.
const INFO = 'Je höher der Wert, desto stärker stuft der Dienst das Bild als KI-generiert ein. Prüfhinweis, kein Echtheitsnachweis.';

export function photoScorePresentation(score) {
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 1) throw new Error('Ungültiger KI-Prüfwert.');
    return { value: new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(score * 100) + ' %',
        tier: score >= 0.7 ? 'high' : score >= 0.5 ? 'medium' : 'low',
        label: score >= 0.7 ? 'Hoher Prozentwert' : score >= 0.5 ? 'Mittlerer Prozentwert' : 'Niedriger Prozentwert' };
}

export function createTools(wrapper) {
    wrapper.querySelectorAll('.ai-tools, .ai-check-button, .ai-result-container').forEach(node => node.remove());
    const tools = document.createElement('div'); tools.className = 'ai-tools';
    const button = document.createElement('button'); button.type = 'button'; button.className = 'ai-check-button';
    const result = document.createElement('div'); result.className = 'ai-result-container'; result.setAttribute('role', 'status'); result.hidden = true;
    tools.append(button, result); wrapper.append(tools);
    return { button, result };
}

export function clearResult(state) {
    state.button.disabled = false; state.button.textContent = 'KI prüfen';
    state.result.hidden = true; state.result.replaceChildren(); state.result.className = 'ai-result-container';
    state.image.classList.remove('ai-generated-image', 'ai-modified-image');
}

export function showScore(state, score) {
    const result = photoScorePresentation(score);
    const heading = document.createElement('div'); heading.className = 'ai-result-heading';
    const main = document.createElement('span'); main.className = 'ai-result-main'; main.append(document.createTextNode('KI-Prüfwert '));
    const value = document.createElement('strong'); value.textContent = result.value; main.append(value);
    const info = document.createElement('button'); info.type = 'button'; info.className = 'ai-info'; info.textContent = 'i'; info.title = INFO; info.setAttribute('aria-label', INFO);
    heading.append(main, info);
    const label = document.createElement('div'); label.className = 'ai-result-label'; label.textContent = result.label;
    state.result.className = 'ai-result-container ai-' + result.tier; state.result.replaceChildren(heading, label); state.result.hidden = false;
    if (result.tier === 'high') state.image.classList.add('ai-generated-image');
    if (result.tier === 'medium') state.image.classList.add('ai-modified-image');
}

export function showError(state, error) {
    state.result.className = 'ai-result-container ai-error'; state.result.textContent = error.message; state.result.hidden = false;
}
