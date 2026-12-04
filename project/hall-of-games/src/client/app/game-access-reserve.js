// Rendert die ausschließlich für Polaroid sichtbare interne Reservebuchhaltung.
window.HogAccessReserve = {
  render: function (root, state, tools) {
    var node = tools.node, button = tools.button, send = tools.send, reserve = state.reserve, form, ledger;
    function amount(cents) { return (Number(cents || 0) / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function date(value) { return value ? new Date(value).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : '–'; }
    function move(action) { var cents = Math.round(Number(form.elements.amount.value) * 100); tools.confirm('Reserven umbuchen?', (cents / 100).toLocaleString('de-DE') + ' Knuddel werden intern ' + (action === 'deposit' ? 'der Funktionsreserve zugeordnet.' : 'für die nächste Saison freigegeben.'), 'Umbuchung bestätigen', function () { send(action === 'deposit' ? 'hog:access:reserve-deposit' : 'hog:access:reserve-restore', { cents: cents, note: form.elements.note.value }); }); }
    if (!state.reserveManager || !reserve) { root.appendChild(node('p', 'Dieser Bereich ist ausschließlich für Polaroid freigegeben.')); return; }
    root.appendChild(node('h2', 'HOG-Reserven'));
    root.appendChild(node('p', 'Interne Zuordnung auf dem App-Guthaben. Es werden hier keine Knuddel an ein anderes Konto überwiesen und nichts wird öffentlich im Channel angezeigt.', 'hint'));
    { var summary = node('section', undefined, 'card'); summary.appendChild(node('h3', 'Verfügbarer Saisonübertrag')); summary.appendChild(node('strong', amount(reserve.seasonCarryCents) + ' Knuddel')); summary.appendChild(node('p', 'Dieser Anteil startet sonst direkt in die nächste Saison.')); root.appendChild(summary); }
    { var functionFund = node('section', undefined, 'card'); functionFund.appendChild(node('h3', 'Funktionsreserve')); functionFund.appendChild(node('strong', amount(reserve.functionCents) + ' Knuddel')); functionFund.appendChild(node('p', 'Für spätere HOG-Funktionen vorgemerkt; nur Polaroid kann die Zuordnung wieder freigeben.')); root.appendChild(functionFund); }
    form = node('form', undefined, 'editor'); form.dataset.draft = 'reserve'; form.appendChild(node('h3', 'Mittel zuordnen oder freigeben'));
    { var amountLabel = node('label', 'Knuddelbetrag'), input = document.createElement('input'); input.name = 'amount'; input.type = 'number'; input.min = '1'; input.step = '0.01'; input.value = '1'; amountLabel.appendChild(input); form.appendChild(amountLabel); }
    { var noteLabel = node('label', 'Interne Notiz'), note = document.createElement('input'); note.name = 'note'; note.type = 'text'; note.maxLength = 120; note.placeholder = 'z. B. Event- oder Featurebudget'; noteLabel.appendChild(note); form.appendChild(noteLabel); }
    form.appendChild(button('In Funktionsreserve einlagern', function () { move('deposit'); }, 'lock'));
    form.appendChild(button('Für nächste Saison freigeben', function () { move('restore'); }, 'free'));
    root.appendChild(form);
    ledger = node('section', undefined, 'reports'); ledger.appendChild(node('h3', 'Interne Buchungen')); if (!(reserve.ledger || []).length) { ledger.appendChild(node('p', 'Noch keine Buchung vorhanden.')); } (reserve.ledger || []).forEach(function (entry) { var row = node('article'); row.appendChild(node('strong', (entry.action === 'eingelagert' ? 'Eingelagert' : 'Freigegeben') + ' · ' + amount(entry.cents) + ' Knuddel')); row.appendChild(node('p', date(entry.at) + (entry.note ? ' · ' + entry.note : ''))); ledger.appendChild(row); }); root.appendChild(ledger);
  }
};
