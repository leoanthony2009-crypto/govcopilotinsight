// Phone menu. Loaded in the head so the page never jumps: it marks the page as scripted, then one Menu button opens and closes the main links.
// Without this file the links simply show in full under the logo.
(function(){
  'use strict';
  var d=document, root=d.documentElement; root.classList.add('js');
  var set=function(open){ var tb=d.querySelector('.topbar'), b=d.querySelector('.tb-menu'); if(!tb||!b) return; tb.classList.toggle('open',open); b.setAttribute('aria-expanded',open?'true':'false'); };
  d.addEventListener('click',function(e){
    var t=e.target; if(!t||!t.closest) return;
    var b=t.closest('.tb-menu'); if(b){ set(b.getAttribute('aria-expanded')!=='true'); return; }
    if(t.closest('.tb-nav a')) set(false);
  });
  d.addEventListener('keydown',function(e){ var tb=d.querySelector('.topbar'); if(e.key==='Escape'&&tb&&tb.classList.contains('open')){ set(false); d.querySelector('.tb-menu').focus(); } });
})();
