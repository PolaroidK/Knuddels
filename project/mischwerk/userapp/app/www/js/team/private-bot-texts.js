/* Private Texte. */
MischWerkUI.define('privateBotTexts', function (dependencies) {
  'use strict';
  var dom=dependencies.dom, model=dependencies.model, bridge=dependencies.bridge, signals=dependencies.signals, commands=dependencies.commands;
  var saved=null, draft=null, revision=null, dirty=false, selected=0, tab='public';
  function allowed() { return !!(model.current() && model.current().user.canAdminister); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function switchTab(name, focus) {
    tab=name==='private'?'private':'public';
    ['public','private'].forEach(function (item) {
      var button=dom.el(({public:'bot-public-tab',private:'bot-private-tab'})[item]), active=tab===item;
      button.setAttribute('aria-selected',String(active)); button.tabIndex=active?0:-1;
      dom.el(item==='public'?'channel-texts-form':'private-bot-form').hidden=!active;
    });
    signals.emit('channel-texts-panel',tab==='public');
    if (focus) { dom.el(({public:'bot-public-tab',private:'bot-private-tab'})[tab]).focus(); }
  }
  function controls() {
    var blocked=!allowed() || !model.connected() || commands.pending() || !draft || (saved && saved.revision!==revision);
    dom.el('private-bot-form').querySelectorAll('input,select,textarea,button').forEach(function (item) { if (!item.closest('#bot-private-templates')) { item.disabled=blocked; } });
    dom.el('private-bot-add').disabled=blocked || (draft && draft.texts.length>=6);
    dom.el('private-bot-save').disabled=blocked || !dirty;
    var send=document.getElementById('private-bot-send'); if (send) { send.disabled=blocked || dirty; }
    dom.el('private-bot-reload').hidden=!saved || saved.revision===revision;
    dom.el('private-bot-reload').disabled=!allowed() || !model.connected() || commands.pending() || !saved;
  }
  function changed() { dirty=true; controls(); }
  function render() {
    var root=dom.el('private-bot-fields'), picker=dom.el('private-bot-current'); root.textContent=''; picker.textContent='';
    if (!draft) { controls(); return; }
    selected=Math.max(0,Math.min(selected,draft.texts.length-1));
    draft.texts.forEach(function (row,index) {
      var option=dom.element('option','',row.id || 'Neue Nachricht'); option.value=String(index); picker.appendChild(option);
    });
    if (!draft.texts.length) { root.appendChild(dom.element('p','form-hint','Keine privaten Nachrichten.')); controls(); return; }
    picker.value=String(selected); var row=draft.texts[selected];
    function labelled(caption, field) { var label=dom.element('label','',caption); label.appendChild(field); root.appendChild(label); }
    var id=dom.element('input'); id.value=row.id; id.maxLength=32; id.pattern='[a-z0-9_-]{1,32}'; id.required=true;
    id.addEventListener('input',function () { row.id=id.value; picker.options[selected].textContent=id.value || 'Neue Nachricht'; changed(); }); labelled('Nachrichtenname',id);
    var enabled=dom.element('input'); enabled.type='checkbox'; enabled.checked=row.enabled;
    enabled.addEventListener('change',function () { row.enabled=enabled.checked; changed(); });
    var toggle=dom.element('label','channel-texts-toggle'); toggle.appendChild(enabled); toggle.appendChild(document.createTextNode('Nachricht aktiv')); root.appendChild(toggle);
    var trigger=dom.element('select'); [['join','Beim Channelbeitritt'],['command','Auf Befehl'],['manual','Manuell versenden']].forEach(function (entry) {
      var option=dom.element('option','',entry[1]); option.value=entry[0]; trigger.appendChild(option);
    }); trigger.value=row.trigger;
    trigger.addEventListener('change',function () { row.trigger=trigger.value; changed(); render(); }); labelled('Auslöser',trigger);
    row.variants.forEach(function (variant,index) {
      var active=dom.element('input'); active.type='checkbox'; active.checked=variant.enabled;
      active.addEventListener('change',function () { variant.enabled=active.checked; changed(); });
      var variantLabel=dom.element('label','channel-texts-toggle'); variantLabel.appendChild(active); variantLabel.appendChild(document.createTextNode('Variante '+(index+1))); root.appendChild(variantLabel);
      var text=dom.element('textarea'); text.rows=3; text.maxLength=300; text.value=variant.text;
      text.addEventListener('input',function () { variant.text=text.value; changed(); }); labelled('Nachrichtentext '+(index+1),text);
      if (row.variants.length>1) {
        var removeVariant=dom.element('button','secondary-button','Variante entfernen'); removeVariant.type='button';
        removeVariant.addEventListener('click',function () { row.variants.splice(index,1); changed(); render(); }); root.appendChild(removeVariant);
      }
    });
    if (row.variants.length<3) {
      var addVariant=dom.element('button','secondary-button','Variante hinzufügen'); addVariant.type='button';
      addVariant.addEventListener('click',function () { row.variants.push({enabled:false,text:''}); changed(); render(); }); root.appendChild(addVariant);
    }
    if (row.trigger==='command') { root.appendChild(dom.element('p','form-hint','Aufruf: /mw bot '+(row.id || 'name'))); }
    if (row.trigger==='manual') {
      var recipient=dom.element('input'); recipient.maxLength=50; recipient.autocomplete='off'; labelled('Empfänger-Nick',recipient);
      var send=dom.element('button','secondary-button','Nachricht senden'); send.type='button'; send.id='private-bot-send';
      send.addEventListener('click',function () { if (!send.disabled && recipient.value.trim()) { commands.send('mw:channelTexts.privateSend',{id:row.id,nick:recipient.value,expectedRevision:revision},true); } }); root.appendChild(send);
      root.appendChild(dom.element('p','form-hint','Empfänger muss online sein.'));
    }
    var remove=dom.element('button','secondary-button','Nachricht entfernen'); remove.type='button';
    remove.addEventListener('click',function () { draft.texts.splice(selected,1); selected=Math.max(0,selected-1); changed(); render(); }); root.appendChild(remove);
    controls();
  }
  function receive(data) {
    if (!allowed() || !data || !Array.isArray(data.texts) || !Number.isInteger(data.revision)) { return; }
    if (saved && data.revision<saved.revision) { return; }
    saved=clone(data); dom.setText('private-bot-status', data.texts.length ? data.texts.length + ' private Nachrichten gespeichert.' : 'Keine privaten Nachrichten gespeichert.');
    if (!dirty) { draft=clone(data); revision=data.revision; render(); }
    else if (revision!==data.revision) { dom.setText('private-bot-feedback','Texte geändert. Dein Entwurf bleibt erhalten.'); }
    controls();
  }
  function start() {
    ['public','private'].forEach(function (name) {
      var button=dom.el(({public:'bot-public-tab',private:'bot-private-tab'})[name]);
      button.addEventListener('click',function () { switchTab(name,false); });
      button.addEventListener('keydown',function (event) {
        if (['ArrowLeft','ArrowRight','Home','End'].indexOf(event.key)===-1) { return; }
        event.preventDefault(); switchTab(event.key==='Home'?'public':event.key==='End'?'private':name==='public'?'private':'public',true);
      });
    });
    if (bridge) { bridge.addEventListener('mw:channelTexts.privateState',function (event) { receive(event.data); }); }
    dom.el('private-bot-current').addEventListener('change',function () { selected=Number(this.value); render(); });
    dom.el('private-bot-add').addEventListener('click',function () {
      if (!draft || draft.texts.length>=6) { return; }
      var index=1; while (draft.texts.some(function (row) { return row.id==='text'+index; })) { index++; }
      draft.texts.push({id:'text'+index,enabled:false,trigger:'join',variants:[{enabled:false,text:''}]}); selected=draft.texts.length-1; changed(); render();
    });
    dom.el('private-bot-form').addEventListener('submit',function (event) {
      event.preventDefault(); if (dom.el('private-bot-save').disabled || !this.reportValidity()) { return; }
      commands.send('mw:channelTexts.privateSave',{expectedRevision:revision,texts:draft.texts},true);
    });
    dom.el('private-bot-reload').addEventListener('click',function () { if (saved) { draft=clone(saved); revision=saved.revision; dirty=false; render(); } });
    signals.on('command-result',function (result) {
      if (result.action==='mw:channelTexts.privateSave' && result.ok) { dirty=false; }
      if (result.action==='mw:channelTexts.privateSave' || result.action==='mw:channelTexts.privateSend') { dom.setText('private-bot-feedback',result.message || 'Nicht bestätigt.'); controls(); }
    });
    signals.on('controls',controls);
    signals.on('team-panel',function (name) { if (name==='texts') { switchTab(tab,false); } });
    signals.on('snapshot',function () { if (!allowed()) { saved=null; draft=null; revision=null; dirty=false; render(); } controls(); });
    signals.on('overlay-capture',function (state) { if (allowed()) { state.privateBot={tab:tab,selected:selected,dirty:dirty,revision:revision,draft:dirty?clone(draft):null}; } });
    signals.on('overlay-restore',function (state) { if (!allowed() || !state.privateBot) { return; } var previous=state.privateBot; selected=previous.selected || 0; if (previous.dirty && previous.draft) { draft=clone(previous.draft); revision=previous.revision; dirty=true; render(); } switchTab(previous.tab,false); });
    switchTab('public',false); render();
  }
  return {start:start};
});
