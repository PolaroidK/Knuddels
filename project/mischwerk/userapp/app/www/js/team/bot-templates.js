/* Vorlagen für vorhandene öffentliche und private Bot-Nachrichten. */
MischWerkUI.define('botTemplates', function (dependencies) {
  'use strict';
  var dom=dependencies.dom, model=dependencies.model, bridge=dependencies.bridge, signals=dependencies.signals, commands=dependencies.commands;
  var saved=null, draft=null, revision=null, dirty=false;
  function allowed() { return !!(model.current() && model.current().user.canAdminister); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function controls() {
    ['public','private'].forEach(function (group) {
      dom.el(({public:'bot-public-templates',private:'bot-private-templates'})[group]).querySelectorAll('input,textarea,button').forEach(function (element) {
        element.disabled=!allowed() || !model.connected() || commands.pending() || !draft || (!element.classList.contains('bot-template-reload') && saved && revision!==saved.revision);
      });
      var save=document.getElementById('bot-'+group+'-template-save'); if (save) { save.disabled=save.disabled || !dirty; }
    });
  }
  function render() {
    ['public','private'].forEach(function (group) {
      var root=dom.el(({public:'bot-public-templates',private:'bot-private-templates'})[group]); root.textContent='';
      if (!draft) { return; }
      var title=dom.element('h2','','Vorhandene Nachrichten'); root.appendChild(title);
      var note=dom.element('p','form-hint','{nick} und {vorherigerNick} stehen für die jeweiligen Namen.'); root.appendChild(note);
      draft.rows.forEach(function (row,index) {
        if (row.group!==group) { return; }
        var section=dom.element('div','bot-template-entry'), label=dom.element('label','channel-texts-toggle');
        var checkbox=dom.element('input'); checkbox.type='checkbox'; checkbox.checked=row.enabled;
        checkbox.addEventListener('change',function () { draft.rows[index].enabled=checkbox.checked; dirty=true; controls(); });
        label.appendChild(checkbox); label.appendChild(document.createTextNode(row.label)); section.appendChild(label);
        row.variants.forEach(function (variant, variantIndex) {
          var variantLabel=dom.element('label','channel-texts-toggle'), variantEnabled=dom.element('input');
          variantEnabled.type='checkbox'; variantEnabled.checked=variant.enabled;
          variantEnabled.addEventListener('change',function () { variant.enabled=variantEnabled.checked; dirty=true; controls(); });
          variantLabel.appendChild(variantEnabled); variantLabel.appendChild(document.createTextNode('Variante '+(variantIndex+1))); section.appendChild(variantLabel);
          var field=dom.element('textarea'); field.rows=3; field.maxLength=500; field.value=variant.text;
          field.setAttribute('aria-label',row.label+' Variante '+(variantIndex+1));
          field.addEventListener('input',function () { variant.text=field.value; dirty=true; controls(); }); section.appendChild(field);
          if (row.variants.length>1) {
            var remove=dom.element('button','secondary-button','Variante entfernen'); remove.type='button';
            remove.addEventListener('click',function () { row.variants.splice(variantIndex,1); dirty=true; render(); }); section.appendChild(remove);
          }
        });
        if (row.variants.length<3) {
          var add=dom.element('button','secondary-button','Variante hinzufügen'); add.type='button';
          add.addEventListener('click',function () { row.variants.push({enabled:false,text:''}); dirty=true; render(); }); section.appendChild(add);
        }
        root.appendChild(section);
      });
      var button=dom.element('button','secondary-button','Nachrichtenvorlagen speichern'); button.type='button'; button.id='bot-'+group+'-template-save';
      button.addEventListener('click',function () {
        if (button.disabled) { return; }
        commands.send('mw:channelTexts.templatesSave',{expectedRevision:revision,rows:draft.rows.map(function (row) { return {id:row.id, enabled:row.enabled, variants:row.variants}; })},true);
      });
      root.appendChild(button);
      var reload=dom.element('button','secondary-button bot-template-reload','Vorlagen neu laden'); reload.type='button';
      reload.addEventListener('click',function () { if (!saved) { return; } draft=clone(saved); revision=saved.revision; dirty=false; render(); });
      root.appendChild(reload);
      var feedback=dom.element('p','form-hint'); feedback.id='bot-'+group+'-template-feedback'; feedback.setAttribute('role','status'); root.appendChild(feedback);
    }); controls();
  }
  function receive(data) {
    if (!allowed() || !data || !Array.isArray(data.rows) || !Number.isInteger(data.revision)) { return; }
    if (saved && data.revision<saved.revision) { return; }
    saved=clone(data);
    if (!dirty) { draft=clone(data); revision=data.revision; render(); }
    else if (revision!==data.revision) {
      ['public','private'].forEach(function (group) { dom.setText(({public:'bot-public-template-feedback',private:'bot-private-template-feedback'})[group],'Vorlagen wurden geändert. Dein Entwurf bleibt erhalten; bitte neu öffnen.'); });
    }
    controls();
  }
  function start() {
    if (bridge) { bridge.addEventListener('mw:channelTexts.templatesState',function (event) { receive(event.data); }); }
    signals.on('command-result',function (result) {
      if (result.action!=='mw:channelTexts.templatesSave') { return; }
      if (result.ok) { dirty=false; }
      ['public','private'].forEach(function (group) { dom.setText(({public:'bot-public-template-feedback',private:'bot-private-template-feedback'})[group],result.message || 'Speichern nicht bestätigt.'); }); controls();
    });
    signals.on('controls',controls);
    signals.on('snapshot',function () { if (!allowed()) { saved=null; draft=null; revision=null; dirty=false; render(); } controls(); });
    signals.on('overlay-capture',function (state) { if (allowed() && dirty) { state.botTemplates={draft:clone(draft),revision:revision}; } });
    signals.on('overlay-restore',function (state) { if (allowed() && state.botTemplates && state.botTemplates.draft) { draft=clone(state.botTemplates.draft); revision=state.botTemplates.revision; dirty=true; render(); } });
    render();
  }
  return {start:start};
});
