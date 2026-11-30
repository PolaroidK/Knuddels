// Zustand und Profildaten einer Trefferzeile anzeigen.
import { parseEmsProfile, statusColor } from './profile.mjs';
import { reportLink } from './table.mjs';

// Veraltete oder ersetzte Zeilen nicht mehr beschreiben.
function validTarget(table, target) {
    const link = reportLink(target.row);
    return target.row.isConnected && table?.contains(target.row) && link?.id === target.id && link.href === target.href;
}

export function renderState(table, target, label, state) {
    if (!validTarget(table, target)) return;
    for (const role of ['nick', 'gender', 'minutes']) {
        target.cells[role].textContent = label;
        target.cells[role].classList.add('ems-profile-state');
        target.cells[role].dataset.state = state;
    }
}

export function renderParticipant(table, target, participant) {
    if (!validTarget(table, target)) return;
    const profile = parseEmsProfile(participant), { nick, gender, minutes } = target.cells;
    for (const cell of [nick, gender, minutes]) { cell.replaceChildren(); cell.classList.remove('ems-profile-state'); cell.dataset.state = 'ready'; }
    $('<strong>').text(profile.nick).css('color', statusColor(profile.status)).appendTo(nick);
    const status = $('<span class="ems-profile-line">').text('Status: ').appendTo(nick);
    $('<span class="ems-account-status">').text(profile.status || 'Nicht angegeben')
        .css('color', statusColor(profile.status)).appendTo(status);
    $('<span>').text(profile.gender).appendTo(gender);
    $('<span class="ems-profile-line">').text(profile.age ? profile.age + ' Jahre' : 'Alter: Nicht angegeben').appendTo(gender);
    $('<span>').text(profile.minutes ? 'Minuten: ' + profile.minutes : 'Minuten: Nicht angegeben').appendTo(minutes);
    $('<span class="ems-profile-line">').text('Registriert: ' + (profile.registration || 'Nicht angegeben')).appendTo(minutes);
}
