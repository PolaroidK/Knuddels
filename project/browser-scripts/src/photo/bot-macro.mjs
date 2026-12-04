// Bot-Makro kopieren und die zugehörige Fotoauswahl erst nach Erfolg setzen.
import { abortError } from './abort.mjs';
import { photoNick } from './photo-data.mjs';

export function selectFor(image) {
    const cell = image.closest('.photo_cell_line');
    const selects = Array.from(cell?.querySelectorAll('select[name^="p"], select.select') || []).filter(select => Array.from(select.options).some(option => option.value === 'Ok' || option.value === 'FakeAttemptProfile'));
    return selects.length === 1 ? selects[0] : null;
}

// Vorhandene Schaltfläche einer Bildzelle weiterverwenden oder einmalig ergänzen.
export function ensureBotButton(cell) {
    const existing = cell.querySelector('.photo-bot');
    if (existing) return existing;
    cell.querySelectorAll('a.macro').forEach(node => node.remove());
    const bot = document.createElement('button'); bot.type = 'button'; bot.className = 'macro photo-bot'; bot.textContent = 'Bot';
    (cell.querySelector('.photo_cell_header') || cell).append(bot);
    return bot;
}

export async function copyBot(state, button, { identity, isCurrent, timers, cancels, notice }) {
    const cell = state.image.closest('.photo_cell_line'), info = cell?.querySelector('.user-info');
    const nick = info?.getAttribute('data-nick') || photoNick(info?.textContent);
    const select = selectFor(state.image), key = identity(state.image);
    const previousSelection = select?.value;
    if (!nick || !select || !Array.from(select.options).some(option => option.value === 'FakeAttemptProfile')) { notice('Nick oder Fotoauswahl ist nicht eindeutig.'); return; }
    button.disabled = true;
    let copied = false, copyTimer, cancelCopy;
    try {
        await Promise.race([navigator.clipboard.writeText('/macro bot:' + nick), new Promise((_, reject) => {
            cancelCopy = () => reject(abortError()); cancels.add(cancelCopy);
            copyTimer = setTimeout(() => reject(new Error('Zeitlimit')), 5000); timers.add(copyTimer);
        })]);
        copied = true;
    } catch { copied = false; }
    finally { clearTimeout(copyTimer); timers.delete(copyTimer); cancels.delete(cancelCopy); }
    if (!isCurrent()) return;
    button.disabled = false;
    if (!copied) { notice('Bot-Makro konnte nicht kopiert werden. Bitte den Zwischenablagezugriff prüfen.'); return; }
    const currentInfo = state.image.closest('.photo_cell_line')?.querySelector('.user-info');
    if (!state.image.isConnected || identity(state.image) !== key || selectFor(state.image) !== select
        || (currentInfo?.getAttribute('data-nick') || photoNick(currentInfo?.textContent)) !== nick) {
        notice('Bot-Makro kopiert; das Bild wurde gewechselt. Keine Fotoauswahl geändert.'); return;
    }
    if (select.value !== previousSelection) { notice('Bot-Makro kopiert; die manuell geänderte Fotoauswahl bleibt erhalten.'); return; }
    select.value = 'FakeAttemptProfile';
    notice('Bot-Makro für ' + nick + ' kopiert.');
}
