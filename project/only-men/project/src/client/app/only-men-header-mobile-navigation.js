(function(window,document){
  function install(root){
    var toggle=root.querySelector('#mobileMenuToggle'),menu=root.querySelector('#mobileMoreMenu'),query=window.matchMedia('(max-width:600px)');
    window.setMobileMenu=function(open){
      var isOpen=open===true&&query.matches;
      root.setAttribute('data-mobile-menu-open',isOpen?'true':'false');
      toggle.setAttribute('aria-expanded',isOpen?'true':'false');
      menu.hidden=!isOpen;
    };
    toggle.onclick=function(){window.setMobileMenu(toggle.getAttribute('aria-expanded')!=='true')};
    document.addEventListener('keydown',function(event){if(event.key==='Escape'){window.setMobileMenu(false)}});
    function resetForDesktop(){if(!query.matches){window.setMobileMenu(false)}}
    if(query.addEventListener){query.addEventListener('change',resetForDesktop)}else{query.addListener(resetForDesktop)}
    window.setMobileMenu(false);
  }
  window.OnlyMenHeaderMobileNavigation={install:install};
})(window,document);
