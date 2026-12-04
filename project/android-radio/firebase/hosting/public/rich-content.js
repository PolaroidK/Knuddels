import { fromPlain, richText } from './content-contract.generated.mjs';
export function renderRich(target, content) {
  const value = richText(content, 6000);
  const inline = (parent, runs) => runs.forEach(run => {
    let item = document.createTextNode(run.text);
    if (run.em) { const em = document.createElement('em'); em.append(item); item = em; }
    if (run.strong) { const strong = document.createElement('strong'); strong.append(item); item = strong; }
    parent.append(item);
  });
  target.replaceChildren();
  for (const block of value.blocks) {
    const element = document.createElement(block.type === 'paragraph' ? 'p' : block.type === 'bulletList' ? 'ul' : 'ol');
    if (block.type === 'paragraph') inline(element, block.runs);
    else block.items.forEach(item => { const li = document.createElement('li'); inline(li, item.runs); element.append(li); });
    target.append(element);
  }
}
// Unterstützte Formatierung aus dem Editor oder der Zwischenablage in das begrenzte JSON überführen.
function readRich(root, max) {
  const blocks = [];
  function runs(node, marks = {}) {
    if (node.nodeType === Node.TEXT_NODE) return [{ text: node.textContent, ...marks }];
    if (node.nodeType !== Node.ELEMENT_NODE || ['SCRIPT','STYLE','IFRAME','OBJECT','IMG','SVG'].includes(node.tagName)) return [];
    if (node.tagName === 'BR') return [{ text: '\n', ...marks }];
    const next = { ...marks, ...(['STRONG','B'].includes(node.tagName) ? {strong:true} : {}), ...(['EM','I'].includes(node.tagName) ? {em:true} : {}) };
    return [...node.childNodes].flatMap(child => runs(child,next));
  }
  function paragraph(values) {
    let line = [];
    values.forEach(run => run.text.replace(/\r\n?/g,'\n').split('\n').forEach((text,i) => {
      if (i) { blocks.push({type:'paragraph',runs:line}); line=[]; }
      if (text) line.push({...run,text});
    }));
    blocks.push({type:'paragraph',runs:line});
  }
  let loose = [];
  const flush = () => { if (loose.length) { paragraph(loose); loose=[]; } };
  for (const child of root.childNodes) {
    if (child.nodeType === Node.ELEMENT_NODE && ['UL','OL'].includes(child.tagName)) {
      flush();
      const items = [...child.children].filter(item => item.tagName === 'LI').map(item => ({runs:runs(item).map(run=>({...run,text:run.text.replace(/[\r\n]+/g,' ')}))}));
      if (items.length) blocks.push({type:child.tagName==='UL'?'bulletList':'orderedList',items});
    } else if (child.nodeType === Node.ELEMENT_NODE && ['P','DIV','H1','H2','H3','H4','BLOCKQUOTE'].includes(child.tagName)) {
      flush();
      if (child.querySelector('ul,ol,p,div')) blocks.push(...readRich(child,max).blocks);
      else paragraph(runs(child));
    } else loose.push(...runs(child));
  }
  flush();
  return richText({version:1,blocks},max);
}
export function richEditor(host, max, onChange = () => {}) {
  const toolbar = document.createElement('div'); toolbar.className = 'rich-toolbar'; toolbar.setAttribute('role','toolbar');
  toolbar.setAttribute('aria-label',host.getAttribute('aria-label')+' formatieren');
  host.before(toolbar); host.classList.add('rich-editor'); host.contentEditable='true'; host.setAttribute('role','textbox'); host.setAttribute('aria-multiline','true');
  const buttons = [];
  for (const [label,command,arg] of [['Absatz','formatBlock','p'],['Fett','bold'],['Kursiv','italic'],['Aufzählung','insertUnorderedList'],['Nummerierte Liste','insertOrderedList']]) {
    const button=document.createElement('button');button.type='button';button.textContent=label;button.className='rich-format';
    button.addEventListener('mousedown',event=>event.preventDefault());
    button.addEventListener('click',()=>{
      if(host.contentEditable!=='true')return;
      const selection=getSelection();
      if(!selection.rangeCount||!host.contains(selection.anchorNode)){host.focus();const range=document.createRange();range.selectNodeContents(host);range.collapse(false);selection.removeAllRanges();selection.addRange(range);}
      if(command==='formatBlock')for(const list of ['insertUnorderedList','insertOrderedList'])if(document.queryCommandState(list))document.execCommand(list,false);
      document.execCommand(command,false,arg);onChange();
    });
    toolbar.append(button);buttons.push(button);
  }
  host.addEventListener('input',onChange);
  host.addEventListener('paste',event=>{
    if(host.contentEditable!=='true')return;
    event.preventDefault();
    try {
      const parsed=new DOMParser().parseFromString(event.clipboardData.getData('text/html')||'', 'text/html');
      const content=event.clipboardData.getData('text/html')?readRich(parsed.body,max):richText(fromPlain(event.clipboardData.getData('text/plain')),max);
      const safe=document.createElement('div');renderRich(safe,content);
      // HTML stammt ausschließlich aus dem Renderer mit festen Elementen und Textknoten.
      document.execCommand('insertHTML',false,safe.innerHTML);onChange();
    } catch { host.dispatchEvent(new CustomEvent('rich:error',{bubbles:true,detail:`Bitte füge höchstens ${max} Zeichen mit einfacher Formatierung ein.`})); }
  });
  return { get:()=>readRich(host,max),set:value=>renderRich(host,value||fromPlain('')),
    disabled:value=>{host.contentEditable=String(!value);host.setAttribute('aria-disabled',String(value));buttons.forEach(button=>{button.disabled=value;});} };
}
