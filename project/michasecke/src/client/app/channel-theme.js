(function(M){
  function color(value, fallback){return /^#[0-9a-f]{6}$/i.test(value||'')?value:fallback}
  function mix(first, second, amount){
    var from=parseInt(first.slice(1),16),to=parseInt(second.slice(1),16),red=Math.round((from>>16)*(1-amount)+(to>>16)*amount),green=Math.round(((from>>8)&255)*(1-amount)+((to>>8)&255)*amount),blue=Math.round((from&255)*(1-amount)+(to&255)*amount);
    return '#'+[red,green,blue].map(function(part){var hex=part.toString(16);return hex.length===1?'0'+hex:hex}).join('');
  }
  M.applyChannelTheme=function(){
    var theme=M.store.bootstrap.channelTheme||{},background=color(theme.background,'#171718'),foreground=color(theme.foreground,'#f0ece6'),root=document.documentElement.style;
    root.setProperty('--channel-background',background);root.setProperty('--channel-foreground',foreground);
    root.setProperty('--channel-surface',mix(background,foreground,.08));root.setProperty('--channel-raised',mix(background,foreground,.16));
    root.setProperty('--channel-line',mix(background,foreground,.3));root.setProperty('--channel-muted',mix(foreground,background,.3));
    root.setProperty('--channel-error',mix(foreground,'#c74c40',.5));
  };
  M.applyChannelTheme();
})(window.MichaseckeClient);
