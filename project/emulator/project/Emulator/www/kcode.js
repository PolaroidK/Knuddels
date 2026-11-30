(function() {
    'use strict';
    const colors = { R: '#ef4444', G: '#22c55e', B: '#3b82f6', E: '#dc2626', W: '#ffffff', K: '#000000', Y: '#eab308', C: '#06b6d4', M: '#d946ef' };
    const image = value => /^(?:(?:https?:\/\/|\/app(?:-instances)?\/)[^\s|<>]+|[a-zA-Z0-9_.-][a-zA-Z0-9_./-]*)\.(?:png|jpe?g|gif|svg|webp)(?:\?[^\s]*)?$/i.test(value);
    const action = value => /^\/(?!\/)/.test(value) || /^https?:\/\//i.test(value);
    window.renderEmulatorKCode = function(target, message, runCommand, unsupported = function() {}, clientType = 'Browser') {
        let style = {}; let container = target; let table; let row;
        const desktop = clientType === 'Applet';
        const appendText = value => { const span = document.createElement('span'); span.textContent = value; Object.assign(span.style, style); container.appendChild(span); };
        const addImage = (parent, source, hover) => {
            const img = document.createElement('img'); img.src = source; img.alt = '';
            img.style.cssText = 'vertical-align:middle;max-height:32px;margin:0 2px';
            if (hover) { img.addEventListener('mouseenter', () => { img.src = hover; }); img.addEventListener('mouseleave', () => { img.src = source; }); }
            parent.appendChild(img); return img;
        };
        const clickable = (element, command) => {
            if (command.startsWith('/')) {
                element.href = '#';
                element.addEventListener('click', event => { event.preventDefault(); runCommand(command); });
            } else { element.href = command; element.target = '_blank'; element.rel = 'noopener noreferrer'; }
        };
        const width = value => /^\d{1,4}$/.test(value) ? Math.min(1000, Number(value)) + 'px' : /^\d{1,3}%$/.test(value) ? Math.min(100, parseInt(value)) + '%' : '';
        const tokens = String(message).split(/(\\[\\°_<>]|°[^°]*°|_[^_\n]+_|\n)/g);
        tokens.forEach(token => {
            if (!token) return;
            if (/^\\[\\°_<>]$/.test(token)) { appendText(token.slice(1)); return; }
            if (token === '\n' || token === '°##°') { container.appendChild(document.createElement('br')); return; }
            if (/^_[^_]+_$/.test(token)) { const bold = document.createElement('strong'); bold.textContent = token.slice(1, -1); Object.assign(bold.style, style); container.appendChild(bold); return; }
            if (token === '°#°') { style = {}; return; }
            const indent = token.match(/^°%(\d{1,3})°$/);
            if (indent) { if (desktop) { const block = document.createElement('div'); block.style.marginLeft = Math.min(100, Number(indent[1])) + '%'; container.appendChild(block); container = block; } else unsupported('KCode-Einrückungen sind eine PC-App-Funktion.'); return; }
            if (token.startsWith('°>') && token.endsWith('<°')) {
                const value = token.slice(2, -2); const parts = value.split('|');
                if (['LEFT', 'CENTER', 'RIGHT', 'JUSTIFY'].includes(value)) {
                    if (desktop) { const block = document.createElement('div'); block.style.textAlign = value.toLowerCase(); target.appendChild(block); container = block; }
                    else unsupported('KCode-Textausrichtung ist eine PC-App-Funktion.');
                    return;
                }
                const cell = value.match(/^\{(table|tr|tc)\}(.*)$/);
                if (cell) {
                    if (cell[1] === 'table') { table = document.createElement('table'); table.style.width = width(cell[2]); table.style.borderCollapse = 'collapse'; target.appendChild(table); container = table; row = null; }
                    else if (cell[1] === 'tr' && table) { row = document.createElement('tr'); table.appendChild(row); container = row; }
                    else if (cell[1] === 'tc' && row) { const td = document.createElement('td'); td.style.width = width(cell[2]); td.style.padding = '3px 8px'; row.appendChild(td); container = td; }
                    else unsupported('KCode-Tabellenzelle ohne passende Tabelle oder Zeile.');
                    return;
                }
                if (value.startsWith('{button}')) {
                    const sections = value.slice(8).split('||'); const label = sections[0].split('|')[0];
                    const options = sections.slice(1).join('|').split('|'); const settings = {};
                    for (let index = 0; index + 1 < options.length; index += 2) settings[options[index]] = options[index + 1];
                    const command = settings.call;
                    if (!desktop) {
                        if (command && action(command) && settings.enabled !== '0') { const link = document.createElement('a'); link.textContent = label; clickable(link, command); container.appendChild(link); }
                        else appendText(label);
                        unsupported('KCode-Buttons werden außerhalb der PC-App als Text oder Link dargestellt.'); return;
                    }
                    const button = document.createElement('button'); button.type = 'button'; button.textContent = label;
                    button.style.cssText = 'border:1px solid #7f849c;border-radius:5px;padding:4px 10px;cursor:pointer';
                    button.disabled = settings.enabled === '0' || !command || !command.startsWith('/') || command.startsWith('//');
                    if (!button.disabled) clickable(button, command);
                    if (settings.width) button.style.width = width(settings.width);
                    if (settings.height) button.style.height = width(settings.height);
                    if (settings.textshadow === '1') button.style.textShadow = '1px 1px 2px #555';
                    if (settings.color) {
                        const rgb = settings.color.split('~');
                        if (rgb.length === 3 && rgb.every(color => /^\d{1,3},\d{1,3},\d{1,3}$/.test(color) && color.split(',').every(channel => Number(channel) <= 255))) button.style.background = 'linear-gradient(' + rgb.map(color => 'rgb(' + color + ')').join(',') + ')';
                        else if (/^(?:green|blue|red|yellow|gray|white|black)$/.test(settings.color)) button.style.backgroundColor = settings.color;
                    }
                    if (settings.icon && image(settings.icon)) addImage(button, settings.icon);
                    const unknown = Object.keys(settings).filter(key => !['call', 'enabled', 'width', 'height', 'textshadow', 'color', 'icon'].includes(key));
                    if (unknown.length || (!command && settings.enabled !== '0')) unsupported('KCode-Button enthält native oder nicht belegte Aktionen.');
                    container.appendChild(button); return;
                }
                const hoverClick = value.match(/^(.+)\|(.+)<>\|(.+)$/);
                if (hoverClick && image(hoverClick[1]) && image(hoverClick[2]) && action(hoverClick[3])) { const link = document.createElement('a'); clickable(link, hoverClick[3]); addImage(link, hoverClick[1], hoverClick[2]); container.appendChild(link); return; }
                if (parts.length === 1 && image(value)) { addImage(container, value); return; }
                if (parts.length === 2 && image(parts[0]) && image(parts[1])) { addImage(container, parts[0], parts[1]); return; }
                if (parts.length === 2 && action(parts[1])) { const link = document.createElement('a'); link.textContent = parts[0]; link.style.color = '#89b4fa'; clickable(link, parts[1]); container.appendChild(link); return; }
                appendText('[KCode nicht nachgebildet]'); unsupported('Erweiterter oder ungültiger KCode wird nicht als erfolgreicher Darstellungstest gewertet.'); return;
            }
            const marker = token.match(/^°(#[a-fA-F0-9]{6}|[RGBEWKYCM]|[0-9])°$/);
            if (marker) { if (marker[1][0] === '#') style.color = marker[1]; else if (colors[marker[1]]) style.color = colors[marker[1]]; else style.fontSize = (10 + Number(marker[1]) * 2) + 'px'; return; }
            if (token.startsWith('°') && token.endsWith('°')) { unsupported('Nicht nachgebildeter KCode: ' + token); appendText('[KCode nicht nachgebildet]'); return; }
            appendText(token);
        });
    };
})();
