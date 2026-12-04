(function(M){
  M.byId=function(id){return document.getElementById(id)};
  M.clear=function(el){while(el&&el.firstChild)el.removeChild(el.firstChild)};
  M.make=function(tag,cls,text){var el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el};
  M.formatDate=function(value){if(!value)return'–';try{return new Date(value).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}catch(e){return'–'}};
  M.setStatus=function(id,text,error){var el=M.byId(id);if(!el)return;el.textContent=text||'';el.className='status'+(error?' error':'')};
  M.plainActivityText=function(value){return String(value||'').replace(/°>_h([^|°]+)\|[^°]*°/g,'$1').replace(/°/g,'')};
})(window.MichaseckeClient);
