(function() {
    'use strict';
    let report;
    const instanceId = new URLSearchParams(location.search).get('instance') || 'root';
    const endpoint = (path, id = instanceId) => path + '?instance=' + encodeURIComponent(id);
    const profileFlags = { muted: 'Stummgeschaltet', colorMuted: 'Farbstumm', locked: 'Gesperrt', owner: 'Channelbesitzer', eventModerator: 'Eventmoderator', coreUser: 'Stammnutzer des Channels', likingChannel: 'Channel gefällt', away: 'Abwesend', streaming: 'Video aktiv', profileVerified: 'Profilfoto verifiziert' };
    const byId = id => document.getElementById(id);
    const text = (tag, value, className) => { const element = document.createElement(tag); element.textContent = value; if (className) element.className = className; return element; };
    function questRow(key = '', goal = 1, progress = 0) {
        const row = document.createElement('div'); row.className = 'quest';
        [['text', key, 'Quest-Schlüssel'], ['number', goal, 'Ziel'], ['number', progress, 'Fortschritt']].forEach(([type, value, label]) => {
            const input = document.createElement('input'); input.type = type; input.value = value; input.setAttribute('aria-label', label);
            if (type === 'number') { input.min = label === 'Ziel' ? 1 : 0; input.step = 1; } row.appendChild(input);
        });
        const remove = text('button', '×'); remove.type = 'button'; remove.setAttribute('aria-label', 'Quest entfernen'); remove.onclick = () => row.remove(); row.appendChild(remove);
        byId('quests').appendChild(row);
    }
    function selectUser() {
        const user = report.users.find(item => item.nick === byId('user').value);
        byId('quests').replaceChildren(); byId('views').replaceChildren();
        byId('save-user').disabled = !user; byId('delete-user').disabled = !user || user.userId === 1;
        if (!user) { byId('user-info').textContent = 'Bitte zuerst im Emulator einen Channel betreten.'; return; }
        byId('balance').value = user.balance;
        byId('daily-limit').value = user.dailyLimit === null ? '' : user.dailyLimit;
        byId('daily-info').textContent = 'Heute verbraucht: ' + user.dailySpent + ' · noch an die App übertragbar: ' + user.maximumToApp;
        byId('reset-daily').checked = false;
        const profile = user.profile || {};
        byId('profile-age').value = profile.age === undefined ? (user.userId === 1 ? 0 : 25) : profile.age;
        byId('profile-status').value = profile.status; byId('profile-regdate').value = String(profile.regDate || '').slice(0, 10);
        byId('profile-ip').value = profile.ip || '127.0.0.1'; byId('profile-talk').value = profile.talkPermission || 'Default';
        byId('profile-teams').value = (profile.teams || []).join(', '); byId('profile-photo').value = profile.photo || ''; byId('profile-readme').value = profile.readme || '';
        byId('payment-result').value = user.paymentResult || 'success'; byId('loyalty-points').value = user.loyaltyPoints || 0;
        byId('profile-flags').replaceChildren(...Object.entries(profileFlags).map(([key, title]) => {
            const label = document.createElement('label'); const input = document.createElement('input'); input.type = 'checkbox'; input.value = key; input.checked = !!profile[key];
            label.append(input, document.createTextNode(title)); return label;
        }));
        byId('user-info').textContent = user.clientType + ' · ' + (user.online ? 'im Channel' : 'offline');
        Object.entries(user.quests).forEach(([key, quest]) => questRow(key, quest.goal, quest.progress));
        ['Popup', 'Overlay', 'Headerbar', 'Global'].forEach(mode => {
            const label = document.createElement('label'); const input = document.createElement('input'); input.type = 'checkbox'; input.value = mode; input.checked = user.viewModes.includes(mode);
            label.append(input, document.createTextNode(mode)); byId('views').appendChild(label);
        });
    }
    function render(data) {
        report = data;
        byId('app-name').textContent = data.appName;
        byId('platform').replaceChildren(text('p', data.ios.configured ? 'Apple-Entwickler-ID ist eingetragen. Die Gültigkeit der Lizenz ist nicht verifiziert.' : 'Apple-Entwickler-ID fehlt: App-Inhalte werden im iOS-Modus blockiert.', data.ios.configured ? '' : 'warn'),
            text('p', data.ios.note), text('p', data.directConnection.note, 'small'));
        const selected = byId('user').value;
        byId('user').replaceChildren(...data.users.map(user => { const option = text('option', user.nick); option.value = user.nick; return option; }));
        if (data.users.some(user => user.nick === selected)) byId('user').value = selected;
        selectUser();
        byId('domains').value = data.accessibleDomains.join('\n');
        byId('channel-topic').value = data.channel.topic; byId('channel-talk').value = data.channel.talkMode; byId('channel-visible').checked = data.channel.visible;
        byId('database-limit').value = data.settings.databaseFileSizeLimit / 1000000; byId('tax-rate').value = data.settings.taxRate;
        byId('shop-catalog').value = JSON.stringify(data.settings.shops, null, 2); byId('bonus-end').value = data.settings.bonusEndTimestamp || 0;
        byId('purchases').replaceChildren(...data.pendingPurchases.map(purchase => {
            const row = document.createElement('p'); row.appendChild(text('span', purchase.nick + ': ' + purchase.productId + ' '));
            const complete = text('button', 'Testkauf abschließen'); const cancel = text('button', 'Abbrechen');
            complete.onclick = () => save({ purchase: { id: purchase.id, accept: true } }); cancel.onclick = () => save({ purchase: { id: purchase.id, accept: false } });
            row.append(complete, cancel); return row;
        }));
        if (!data.pendingPurchases.length) byId('purchases').appendChild(text('p', 'Keine offenen Testkäufe.', 'small'));
        byId('instances').replaceChildren(...data.instances.map(instance => {
            const row = document.createElement('div'); row.className = 'toolbar';
            const link = text('a', instance.channel + ' · ' + instance.appName + (instance.running ? '' : ' (gestoppt)'));
            link.href = '/emulator/index.html?instance=' + encodeURIComponent(instance.id); link.target = '_blank'; link.rel = 'noopener';
            const restart = text('button', 'Neu starten'); const stop = text('button', 'Stoppen'); stop.disabled = !instance.running;
            restart.onclick = () => instanceAction('restart', {}, instance.id); stop.onclick = () => instanceAction('stop', {}, instance.id);
            row.append(link, restart, stop); return row;
        }));
        byId('messages').replaceChildren(...data.diagnostics.map(item => text('li', item.message + (item.count > 1 ? ' (' + item.count + ' Aufrufe)' : ''))));
        (data.runtimeErrors || []).forEach(item => byId('messages').appendChild(text('li', item.message, 'warn')));
        if (data.startupError) byId('messages').prepend(text('li', 'App-Start fehlgeschlagen: ' + data.startupError, 'warn'));
        if (!data.diagnostics.length) byId('messages').appendChild(text('li', 'Bisher keine Abweichung protokolliert. Das ist keine vollständige Kompatibilitätsbestätigung.'));
        byId('sources').textContent = 'Abgleich vom ' + data.checkedAt + '. ' + data.sources.precedence;
        byId('coverage').replaceChildren(...data.coverage.map(area => {
            const row = document.createElement('tr'); const description = text('td', area.detail);
            const links = document.createElement('p'); links.className = 'small';
            area.pages.forEach((page, index) => {
                if (index) links.appendChild(document.createTextNode(' · '));
                const link = text('a', page); link.href = data.sources.wiki + '/' + page; link.target = '_blank'; link.rel = 'noopener'; links.appendChild(link);
            });
            description.appendChild(links); row.append(text('th', area.name), text('td', area.status), description); return row;
        }));
    }
    async function refresh() {
        try { const response = await fetch(endpoint('/api/compatibility')); if (!response.ok) throw new Error('Bericht konnte nicht geladen werden.'); render(await response.json()); }
        catch (error) { byId('result').textContent = error.message; }
    }
    async function save(changes) {
        try {
            const response = await fetch(endpoint('/api/test-scenario'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes) });
            const data = await response.json(); if (!response.ok) throw new Error(data.error);
            render(data); byId('result').textContent = 'Testszenario übernommen.';
        } catch (error) { byId('result').textContent = error.message; }
    }
    byId('refresh').onclick = refresh;
    byId('user').onchange = selectUser;
    byId('add-quest').onclick = () => questRow();
    byId('save-user').onclick = () => save({ nick: byId('user').value, balance: Number(byId('balance').value),
        dailyLimit: byId('daily-limit').value === '' ? null : Number(byId('daily-limit').value), resetDailySpend: byId('reset-daily').checked,
        paymentResult: byId('payment-result').value, loyaltyPoints: Number(byId('loyalty-points').value),
        profile: { age: Number(byId('profile-age').value), status: byId('profile-status').value, regDate: byId('profile-regdate').value + 'T00:00:00.000Z',
            ip: byId('profile-ip').value, talkPermission: byId('profile-talk').value, readme: byId('profile-readme').value, photo: byId('profile-photo').value,
            teams: byId('profile-teams').value.split(',').map(value => value.trim()).filter(Boolean),
            ...Object.fromEntries(Array.from(byId('profile-flags').querySelectorAll('input'), input => [input.value, input.checked])) },
        viewModes: Array.from(byId('views').querySelectorAll('input:checked'), input => input.value),
        quests: Array.from(byId('quests').children, row => { const inputs = row.querySelectorAll('input'); return { key: inputs[0].value, goal: Number(inputs[1].value), progress: Number(inputs[2].value) }; }) });
    byId('save-domains').onclick = () => save({ accessibleDomains: byId('domains').value.split(/\s+/).filter(Boolean) });
    byId('save-platform').onclick = () => save({ settings: { databaseFileSizeLimit: Math.round(Number(byId('database-limit').value) * 1000000), taxRate: Number(byId('tax-rate').value) },
        channel: { topic: byId('channel-topic').value, talkMode: byId('channel-talk').value, visible: byId('channel-visible').checked } });
    byId('save-shops').onclick = () => {
        try { save({ settings: { shops: JSON.parse(byId('shop-catalog').value), bonusEndTimestamp: Number(byId('bonus-end').value) } }); }
        catch (error) { byId('result').textContent = 'Die Produktliste enthält ungültiges JSON: ' + error.message; }
    };
    async function instanceAction(action, values = {}, id = instanceId) {
        try {
            const response = await fetch(endpoint('/api/test-instance', id), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...values }) });
            const result = await response.json(); if (!response.ok) throw new Error(result.error); await refresh(); byId('result').textContent = 'Instanzaktion ausgeführt.';
        } catch (error) { byId('result').textContent = error.message; }
    }
    byId('create-copy').onclick = () => instanceAction('copy', { channelName: byId('copy-channel').value || undefined });
    byId('create-peer').onclick = () => instanceAction('peer', { alias: byId('peer-app').value });
    byId('delete-user').onclick = () => {
        if (window.confirm('Testnutzer „' + byId('user').value + '“ und dessen lokale Daten löschen? Dabei wird onUserDeleted aufgerufen.')) save({ nick: byId('user').value, deleteUser: true });
    };
    byId('download').onclick = () => {
        if (!report) return;
        const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = url; link.download = 'kompatibilitaetsbericht.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    refresh();
    fetch('/api/test-apps').then(response => response.json()).then(apps => {
        byId('peer-app').replaceChildren(...apps.map(app => { const option = text('option', app.name); option.value = app.alias; return option; }));
    }).catch(error => { byId('result').textContent = error.message; });
})();
