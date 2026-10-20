(()=>{const $=s=>document.querySelector(s);const theme=t=>{if(!['orange','red','yellow'].includes(t))return;document.documentElement.dataset.theme=t;document.body.dataset.theme=t;document.querySelectorAll('button[data-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===t)));};try{theme(localStorage.getItem('fx-theme')||document.documentElement.dataset.theme);}catch{}document.querySelectorAll('button[data-theme]').forEach(b=>b.onclick=()=>{theme(b.dataset.theme);try{localStorage.setItem('fx-theme',b.dataset.theme);}catch{}});
const intro=$('#intro');if(intro&&!matchMedia('(prefers-reduced-motion: reduce)').matches){try{if(!sessionStorage.getItem('fx-intro-seen')){intro.classList.add('play');sessionStorage.setItem('fx-intro-seen','1');}}catch{}setTimeout(()=>intro.remove(),1100);}
document.querySelectorAll('[data-call]').forEach(a=>a.addEventListener('click',()=>{fetch('/api/event',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({event:'phone_click'}),keepalive:true}).catch(()=>{});}));
// Set up navigation before the callback-form code.
const menuButton = $('#menu-toggle');
const navigation = $('#main-navigation');

if (menuButton && navigation) {
  const header = menuButton.closest('header');
  const mobileMenu = matchMedia('(max-width: 760px)');

  const setMenu = open => {
    const expanded = mobileMenu.matches && open;
    const focusInside = navigation.contains(document.activeElement);

    menuButton.setAttribute('aria-expanded', String(expanded));
    navigation.hidden = mobileMenu.matches && !expanded;

    if (navigation.hidden && focusInside) {
      menuButton.focus();
    }
  };

  menuButton.addEventListener('click', () => {
    setMenu(menuButton.getAttribute('aria-expanded') !== 'true');
  });

  navigation.addEventListener('click', event => {
    if (event.target.closest('a')) {
      setMenu(false);
    }
  });

  header.addEventListener('focusout', event => {
    if (!header.contains(event.relatedTarget)) {
      setMenu(false);
    }
  });

  document.addEventListener('click', event => {
    if (!header.contains(event.target)) {
      setMenu(false);
    }
  });

  document.addEventListener('keydown', event => {
    if (
      event.key === 'Escape' &&
      menuButton.getAttribute('aria-expanded') === 'true'
    ) {
      event.preventDefault();
      setMenu(false);
      menuButton.focus();
    }
  });

  mobileMenu.addEventListener('change', () => setMenu(false));

  setMenu(false);
  header.classList.add('menu-ready');
  menuButton.hidden = false;
}
const f=$('#lead-form');if(!f)return;const service=$('#service'),feedback=$('#feedback');let id=crypto.randomUUID();const sync=()=>{for(const [name,show] of [['vehicle',true],['tire',service.value==='Tire'],['oil',service.value==='Oil Change'],['battery',service.value==='Battery']]){const el=$('#'+name+'-fields');el.hidden=!show;el.querySelectorAll('input,select,textarea').forEach(x=>x.disabled=!show);}};sync();service.onchange=sync;
const params=new URLSearchParams(location.search);if(params.has('package')&&[...$('#package').options].some(x=>x.value===params.get('package'))){service.value='Oil Change';$('#package').value=params.get('package');sync();}
$('#name').minLength=2;$('#name').maxLength=100;$('#phone').maxLength=30;$('#phone').pattern='[+()0-9 .-]{10,30}';
$('#continue').onclick=()=>{for(const x of $('#step-one').querySelectorAll('input,select'))if(!x.reportValidity())return;$('#step-one').hidden=true;$('#step-two').hidden=false;sync();$('#step-two').querySelector('input:not(:disabled),select:not(:disabled)').focus();};$('#back').onclick=()=>{$('#step-two').hidden=true;$('#step-one').hidden=false;service.focus();};
f.onsubmit=async e=>{e.preventDefault();const button=f.querySelector('[type=submit]');button.disabled=true;feedback.textContent='Sending your request…';try{const data=Object.fromEntries(new FormData(f));const r=await fetch('/api/leads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,id,consent:true})});const result=await r.json();if(!r.ok)throw Error(result.error);feedback.textContent='Request received. We’ll call to confirm your service and quote. Your reference: '+result.reference.slice(0,8)+'.';f.querySelector('#step-two').hidden=true;f.querySelector('#step-one').hidden=true;feedback.tabIndex=-1;feedback.focus();}catch(e){feedback.textContent=e.message||'Could not send. Please try again or email us.';button.disabled=false;}};})();
