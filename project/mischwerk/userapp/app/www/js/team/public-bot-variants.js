/* Varianten der zeitgesteuerten öffentlichen Nachrichten darstellen. */
MischWerkUI.define('publicBotVariants', function (dependencies) {
  'use strict';
  var dom=dependencies.dom;
  function values() {
    var rows=Array.from(dom.el('channel-texts-fields').querySelectorAll('.channel-texts-entry'));
    return {enabled:dom.el('channel-texts-enabled').checked, interval:Number(dom.el('channel-texts-interval').value),
      texts:rows.map(function (row) { return row.querySelector('.channel-text-main').value; }),
      textEnabled:rows.map(function (row) { return row.querySelector('.channel-text-active').checked; }),
      primaryEnabled:rows.map(function (row) { return row.querySelector('.channel-text-primary').checked; }),
      alternatives:rows.map(function (row) { return Array.from(row.querySelectorAll('.channel-text-alternative')).map(function (variant) {
        return {enabled:variant.querySelector('input').checked,text:variant.querySelector('textarea').value};
      }); }) };
  }
  function append(row,index,primary,alternatives,field,callbacks) {
    var mainLabel=dom.element('label','channel-texts-toggle'), mainEnabled=dom.element('input');
    mainEnabled.type='checkbox'; mainEnabled.className='channel-text-primary'; mainEnabled.checked=primary;
    mainEnabled.addEventListener('change',callbacks.changed);
    mainLabel.appendChild(mainEnabled); mainLabel.appendChild(document.createTextNode('Variante 1')); row.appendChild(mainLabel); row.appendChild(field);
    alternatives.forEach(function (variant, variantIndex) {
      var box=dom.element('div','channel-text-alternative'), variantLabel=dom.element('label','channel-texts-toggle'), active=dom.element('input');
      active.type='checkbox'; active.checked=variant.enabled; active.addEventListener('change',callbacks.changed);
      variantLabel.appendChild(active); variantLabel.appendChild(document.createTextNode('Variante '+(variantIndex+2))); box.appendChild(variantLabel);
      var input=dom.element('textarea'); input.rows=2; input.maxLength=300; input.value=variant.text;
      input.setAttribute('aria-label','Variante '+(variantIndex+2)); input.addEventListener('input',callbacks.changed); box.appendChild(input);
      var remove=dom.element('button','secondary-button','Variante entfernen'); remove.type='button';
      remove.addEventListener('click',function () { var current=callbacks.values(); current.alternatives[index].splice(variantIndex,1); callbacks.replace(current); });
      box.appendChild(remove); row.appendChild(box);
    });
    if (alternatives.length<2) {
      var add=dom.element('button','secondary-button','Variante hinzufügen'); add.type='button';
      add.addEventListener('click',function () { var current=callbacks.values(); current.alternatives[index].push({enabled:false,text:''}); callbacks.replace(current); }); row.appendChild(add);
    }
  }
  return {append:append, values:values};
});
