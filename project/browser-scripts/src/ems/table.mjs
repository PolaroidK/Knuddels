// Native Trefferliste in die acht festen Spalten überführen.
import { caseAnalysis } from './analysis.mjs';

const columns = [
    ['number', 'Meldenummer / Priorität'], ['type', 'Meldungstyp'], ['nick', 'Gemeldeter Nick / Accountstatus'],
    ['gender', 'Geschlecht / Alter'], ['minutes', 'Minuten / Registrierung'], ['started', 'Gestartet'],
    ['judgement', 'Bewertung / letzter Bearbeiter'], ['status', 'Meldungsstatus']
];

export function reportLink(row) {
    for (const link of row.querySelectorAll('a[href]')) {
        try {
            const url = new URL(link.getAttribute('href'), location.href);
            const id = caseAnalysis.reportId(url.searchParams.get('id'));
            if (id && url.origin === location.origin && /\/ac\/ac_(?:view|edit)case\.pl$/.test(url.pathname)) return { id, href: url.href };
        } catch { /* Ungültige fremde Links bleiben außerhalb der Auswertung. */ }
    }
    return null;
}

function headerRole(cell) {
    if (cell.dataset.emsColumn) return cell.dataset.emsColumn;
    const value = caseAnalysis.normalize(cell.textContent).replace(/\s+/g, ' ');
    if (/geschlecht|gender|age|alter/.test(value)) return 'gender';
    if (/minuten|registrierung|status\s*\/\s*reg/.test(value)) return 'minutes';
    if (/nick|accountstatus/.test(value)) return 'nick';
    if (/gestartet|start|beginn/.test(value)) return 'started';
    if (/bewert|bearbeiter|beurteilt|urteil/.test(value)) return 'judgement';
    if (/meldungsstatus|^status$|zustand/.test(value)) return 'status';
    if (/priorität|meldenummer|meldung|nummer|^id$/.test(value) && !/typ/.test(value)) return 'number';
    if (/typ|type/.test(value)) return 'type';
    return '';
}

function splitStartStatus(startCell, numberCell, statusCell) {
    const started = startCell ? $(startCell).clone() : $('<td>');
    const status = statusCell ? $(statusCell).clone() : $('<td>');
    if (!statusCell && startCell) {
        const candidates = Array.from(started[0].querySelectorAll('span, div, b')).filter(node => {
            const value = node.textContent.trim();
            return value && !/\d{1,2}\.\d{1,2}\.|\d{4}-\d{2}-\d{2}/.test(value) && !node.querySelector('span, div, b');
        });
        const last = candidates.at(-1);
        if (last) { status.append(last.cloneNode(true)); last.remove(); }
        else {
            const lines = started.html().split(/<br\s*\/?\s*>/i).map(line => $('<div>').html(line).text().trim()).filter(Boolean);
            if (lines.length > 1 && !/\d{1,2}\.\d{1,2}\.|\d{4}-\d{2}-\d{2}/.test(lines.at(-1))) {
                status.text(lines.pop()); started.text(lines.join(' '));
            }
        }
    }
    if (!status.text().trim()) {
        const code = numberCell?.querySelector('[title]')?.getAttribute('title')?.trim().toUpperCase();
        const label = { CLOSED: 'Geschlossen', OPEN: 'Offen', NEW: 'Neu', ASSIGNED: 'Zugewiesen', WAITING: 'Wartend', IN_PROGRESS: 'In Bearbeitung' }[code];
        if (label) status.text(label);
    }
    if (!started.text().trim()) started.text('Nicht angegeben');
    if (!status.text().trim()) status.text('Nicht angegeben');
    return { started: started[0], status: status[0] };
}

// Zuordenbare Zeilen je Meldung sammeln; native Zellen bleiben erhalten.
export function prepareTable(table) {
    const result = { rows: new Map(), unlinkedRows: 0 };
    table.classList.add('reportTable', 'ems-table');
    table.setAttribute('aria-label', 'Meldungen mit geprüften Profildaten');
    if (!table.parentElement.classList.contains('ems-table-scroll')) {
        const wrapper = document.createElement('div');
        wrapper.className = 'ems-table-scroll'; wrapper.tabIndex = 0;
        wrapper.setAttribute('aria-label', 'EMS-Suchergebnisse, horizontal scrollbar');
        table.before(wrapper); wrapper.append(table);
    }
    const header = Array.from(table.rows).find(row => row.querySelector('th')) || table.rows[0];
    if (!header) return result;
    const roles = Array.from(header.cells, headerRole);
    const nativeFour = roles.length >= 4 && !roles.includes('judgement') && !roles.includes('started');
    if (nativeFour) { roles[0] ||= 'number'; roles[1] ||= 'type'; roles[2] ||= 'judgement'; roles[3] ||= 'started'; }
    const originals = Array.from(table.rows).filter(row => row !== header);
    header.replaceChildren(...columns.map(([role, label]) => {
        const cell = document.createElement('th'); cell.scope = 'col'; cell.className = 'Q'; cell.dataset.emsColumn = role; cell.textContent = label; return cell;
    }));
    originals.forEach((row, index) => {
        const link = reportLink(row);
        if (!link && row.cells.length === 1) {
            row.cells[0].colSpan = 8;
            return;
        }
        const oldCells = Array.from(row.cells), old = {};
        oldCells.forEach((cell, position) => { const role = cell.dataset.emsColumn || roles[position]; if (role && !old[role]) old[role] = cell; });
        old.number ||= oldCells[0];
        const split = splitStartStatus(old.started, old.number, old.status);
        const cells = {};
        columns.forEach(([role]) => {
            const cell = role === 'started' || role === 'status' ? split[role] : old[role] || document.createElement('td');
            cell.dataset.emsColumn = role; cell.classList.add('Q'); cells[role] = cell;
        });
        cells.nick.className = 'Q ems-nick nick' + index;
        cells.gender.className = 'Q ems-gender gender' + index;
        cells.minutes.className = 'Q ems-minutes minutes' + index;
        row.replaceChildren(...columns.map(([role]) => cells[role]));
        if (!link) {
            result.unlinkedRows++;
            for (const role of ['nick', 'gender', 'minutes']) { cells[role].textContent = 'Nicht zuordenbar'; cells[role].dataset.state = 'unassigned'; }
            return;
        }
        const target = { row, cells, id: link.id, href: link.href };
        if (!result.rows.has(link.id)) result.rows.set(link.id, []);
        result.rows.get(link.id).push(target);
    });
    return result;
}
