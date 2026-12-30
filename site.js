// Small helpers for the pages around the IDSR tool. This script sends nothing itself; the enquiry form and the two sign-up forms are ordinary HTML forms.
(function(){
  'use strict';
  var y=document.querySelectorAll('[data-year]'); for(var i=0;i<y.length;i++) y[i].textContent=String(new Date().getFullYear());

  // Briefings: copy the three questions, and print.
  var copy=document.getElementById('copyQs'), out=document.getElementById('copyStatus');
  if(copy){ copy.addEventListener('click',function(){
    var qs=[].map.call(document.querySelectorAll('ol.qs li'),function(li,n){ return (n+1)+'. '+li.textContent.trim(); });
    var title=document.querySelector('h1').textContent.trim();
    var text=title+'\n\n'+qs.join('\n')+'\n\nFrom GovernorBrief, governorbrief.co.uk';
    var done=function(ok){ out.textContent=ok?'The three questions are copied. Paste them into your notes or an email.':'Copying is not available in this browser. Select the questions and copy them by hand.'; };
    if(navigator.clipboard&&navigator.clipboard.writeText){ navigator.clipboard.writeText(text).then(function(){done(true);},function(){done(false);}); } else { done(false); }
  }); }
  var pr=document.getElementById('printBrief'); if(pr) pr.addEventListener('click',function(){ window.print(); });

  // Sections that open on a tap (terms and workshop pages). Every section opens for printing, and a link to something inside a closed section opens it.
  // The terms page also has a button that opens or closes every section.
  var acc=document.querySelectorAll('details.acc'), tools=document.getElementById('accTools'), all=document.getElementById('accAll');
  if(acc.length){
    var setAll=function(o){ for(var i=0;i<acc.length;i++) acc[i].open=o; if(all){ all.textContent=o?'Close all sections':'Open all sections'; all.setAttribute('aria-expanded',o?'true':'false'); } };
    if(tools&&all){ tools.hidden=false; all.addEventListener('click',function(){ setAll(all.getAttribute('aria-expanded')!=='true'); }); }
    window.addEventListener('beforeprint',function(){ setAll(true); });
    var openFor=function(){ if(!location.hash) return; try{ var tg=document.querySelector(location.hash), d=tg&&tg.closest('details.acc'); if(d&&!d.open){ d.open=true; tg.scrollIntoView(); } }catch(e){} };
    openFor(); window.addEventListener('hashchange',openFor);
  }

  // Forms: checks the answers in the browser, then lets the form go to the site's host (Netlify Forms).
  // Without JavaScript the forms still work; the browser's own required-field checks apply instead.
  var wire=function(f,fields,label,onSend){
    f.setAttribute('novalidate','');
    var sum=document.getElementById('errsum');
    f.addEventListener('submit',function(e){
      var bad=[];
      fields.forEach(function(d){ var el=document.getElementById('f-'+d[0]), er=document.getElementById('e-'+d[0]), v=el.type==='checkbox'?(el.checked?'yes':''):el.value.trim(), msg='';
        if(!v) msg=d[1]; else if(d[0]==='email'&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) msg='Enter an email address in the correct format, with an @ sign and a full stop';
        if(msg){ el.setAttribute('aria-invalid','true'); el.setAttribute('aria-describedby','e-'+d[0]); er.textContent='Error: '+msg; er.hidden=false; bad.push([d[0],msg]); }
        else { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); er.hidden=true; er.textContent=''; } });
      if(bad.length){ e.preventDefault(); if(document.title.indexOf('Error: ')!==0) document.title='Error: '+document.title; var ul=sum.querySelector('ul'); ul.textContent=''; bad.forEach(function(b){ var li=document.createElement('li'), a=document.createElement('a'); a.href='#f-'+b[0]; a.textContent=b[1]; li.appendChild(a); ul.appendChild(li); }); sum.hidden=false; sum.focus(); return; }
      sum.hidden=true; if(onSend) onSend(); var btn=f.querySelector('button[type="submit"]'); btn.disabled=true; btn.textContent='Sending…';
      // The form now submits normally. The "submitted" page appears only if the host accepts it.
    });
    window.addEventListener('pageshow',function(){ var btn=f.querySelector('button[type="submit"]'); btn.disabled=false; btn.textContent=label; });
  };

  // A link such as /contact?from=offer-pdf carries a short label. It is copied into a hidden field so the owner can see which pages lead to enquiries and sign-ups.
  var src=document.getElementById('f-source'), from=(/[?&]from=([a-z0-9-]{1,40})(?:&|$)/.exec(window.location.search)||[])[1];
  if(src&&from) src.value=from;

  // Workshop enquiry. A link such as /contact?type=workshop chooses the enquiry type in advance.
  var f=document.getElementById('enquiry');
  if(f){
    var want=(/[?&]type=([a-z]+)/.exec(window.location.search)||[])[1], sel=document.getElementById('f-enquiry-type');
    if(want&&sel){ for(var k=0;k<sel.options.length;k++){ if(sel.options[k].getAttribute('data-key')===want) sel.selectedIndex=k; } }
    wire(f,[['name','Enter your name'],['email','Enter your professional email address'],['organisation','Enter the name of your school or organisation'],['enquiry-type','Choose the type of enquiry']],'Send enquiry');
  }

  // Sign-up for new briefings by email.
  var sub=document.getElementById('subscribe');
  if(sub) wire(sub,[['email','Enter your email address']],'Sign up');

  // Sign-up to use the IDSR tool. The form is an ordinary HTML form. When it is sent, a note is left for the next page,
  // which then saves a marker in this browser so the tool does not ask again. The marker holds only the date and is never sent anywhere.
  var KEY='gb-idsr-signup', PENDING='gb-idsr-pending';
  var su=document.getElementById('idsr-signup');
  // The note for the next page is cleared on every page except the one it is meant for, so a form that failed to send cannot unlock the tool later.
  if(!document.getElementById('idsrDone')){ try{ sessionStorage.removeItem(PENDING); }catch(e){} }
  if(su) wire(su,[['name','Enter your name'],['email','Enter your professional email address'],['organisation','Enter the name of your school or trust'],['role','Choose your role'],['authorised','Tick the box to confirm you are authorised to handle your school\'s IDSR']],'Sign up and open the tool',function(){ try{ sessionStorage.setItem(PENDING,'1'); }catch(e){} });
  var done=document.getElementById('idsrDone');
  if(done){ var signed=false;
    try{ if(sessionStorage.getItem(PENDING)){ localStorage.setItem(KEY,new Date().toISOString().slice(0,10)); sessionStorage.removeItem(PENDING); } signed=!!localStorage.getItem(KEY); }
    catch(e){ signed=true; } // storage is blocked in this browser: the tool stays open rather than locking people out
    if(!signed){ done.hidden=true; document.getElementById('idsrNotYet').hidden=false; }
  }
})();
