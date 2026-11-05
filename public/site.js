(()=>{const $=s=>document.querySelector(s);document.documentElement.dataset.theme='red';document.body.dataset.theme='red';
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
const oilButtons=[...document.querySelectorAll('[data-oil-pick]')];
if(oilButtons.length){
  const descriptions={
    'Essential Oil Change':'Full synthetic engine oil, oil filter replacement, fluid-level inspection and a basic visual inspection. Tire-pressure checks are included only with Major Maintenance.',
    'Complete Maintenance':'Everything in Essential, plus engine air filter and cabin air filter replacement when appropriate for your vehicle.',
    'Major Maintenance Service':'Everything in Complete, plus spark plug replacement when due for your engine and maintenance schedule.'
  };
  oilButtons.forEach(button=>button.addEventListener('click',()=>{
    const selected=button.dataset.oilPick;
    if(!Object.hasOwn(descriptions,selected))return;
    oilButtons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    $('#oil-package-name').textContent=selected;
    $('#oil-package-summary').textContent=descriptions[selected];
    $('#oil-package-link').href='/booknow/oil-change?package='+encodeURIComponent(selected);
  }));
}
const guide=$('#service-guide-issue');
if(guide){
  const routes={
    oil:['/booknow/oil-change','Oil change enquiry — tell us your vehicle and maintenance history.'],
    tires:['/booknow/tires','Tire service enquiry — tell us whether your tires are already on rims.'],
    battery:['/booknow/battery','Battery assistance enquiry — tell us the symptoms and your location.'],
    unsure:['/booknow','General enquiry — choose a service or ask us to help during the callback.']
  };
  guide.addEventListener('change',()=>{
    const choice=routes[guide.value]||['/booknow','Choose an option to see where to start. This guide does not diagnose vehicle problems.'];
    $('#service-guide-link').href=choice[0];
    $('#service-guide-result').textContent=choice[1];
  });
}
const f=$('#lead-form');if(!f)return;
const service=$('#service'),feedback=$('#feedback'),stepOne=$('#step-one'),stepTwo=$('#step-two');
// Safari on local HTTP lacks crypto.randomUUID; getRandomValues is also supported there.
const requestId=()=>{const c=globalThis.crypto;if(c?.randomUUID)return c.randomUUID();if(!c?.getRandomValues)throw Error('This browser cannot generate a secure request ID.');const bytes=new Uint8Array(16);c.getRandomValues(bytes);bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;const h=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');};
const next=$('#continue'),submit=f.querySelector('[type=submit]');let id=requestId(),done=false;
const tireRequest=$('#tire-service'),tireOption=$('#rims'),tireOptionWrap=$('#tire-option-wrap');
const syncTireOption=()=>{
 if(!tireRequest||!tireOption||!tireOptionWrap)return;
 const active=service.value==='Tire'&&tireRequest.value==='Seasonal tire change';
 tireOptionWrap.hidden=!active;
 tireOption.disabled=!active;
 tireOption.required=active;
 // Do not submit an old on/off-rim choice when a different service is selected.
 if(!active)tireOption.value='';
};
const sync=()=>{for(const [name,show] of [['vehicle',true],['tire',service.value==='Tire'],['oil',service.value==='Oil Change'],['battery',service.value==='Battery']]){const el=$('#'+name+'-fields');if(!el)continue;el.hidden=!show;el.querySelectorAll('input,select,textarea').forEach(x=>x.disabled=!show);}syncTireOption();window.refreshFxVehicleSearches?.();};
const updateBookingCta=()=>{const label=service.value==='Tire'?'Book My Tire Service':service.value==='Oil Change'?'Book My Oil Change':service.value==='Battery'?'Get Battery Help':'Request My Service';if(submit)submit.textContent=label;};
tireRequest?.addEventListener('change',syncTireOption);
service.onchange=()=>{sync();updateBookingCta();};
const params=new URLSearchParams(location.search),pkg=$('#package');if(pkg&&params.has('package')&&[...pkg.options].some(x=>x.value===params.get('package'))){service.value='Oil Change';pkg.value=params.get('package');}
if(tireRequest&&params.has('request')){
 const requests={'Seasonal on-rim swap':'Seasonal tire change','Seasonal off-rim swap':'Seasonal tire change','New winter tires + installation':'Seasonal tire change','Not sure — please contact me':'Seasonal tire change','Tire mounting and balancing':'Mounting and balancing','Wheel balancing':'Wheel balancing'};
 const request=params.get('request'),requested=requests[request];
 if(requested&&[...tireRequest.options].some(x=>x.value===requested)){tireRequest.value=requested;service.value='Tire';}
 if(tireOption&&['Seasonal on-rim swap','Seasonal off-rim swap','New winter tires + installation','Not sure — please contact me'].includes(request))tireOption.value=request;
}
sync();updateBookingCta();
$('#name').maxLength=100;$('#phone').maxLength=30;$('#phone').pattern='[+()0-9 .-]{10,30}';
const choice=$('#appointment-choice'),appointment=$('#appointment-fields'),date=$('#preferred-date');
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const syncAppointment=()=>{if(!choice||!appointment)return;const show=choice.value==='yes';appointment.hidden=!show;appointment.querySelectorAll('input,select,textarea').forEach(x=>x.disabled=!show);if(date){date.min=today();if(!show)date.value='';}};
if(choice)choice.onchange=syncAppointment;syncAppointment();
const contact=()=>({id,name:$('#name').value.trim(),phone:$('#phone').value.trim(),email:$('#email').value.trim(),city:$('#city').value.trim(),service:service.value,consent:$('#contact-consent').checked,website:f.elements.website?.value||''});
const check=()=>{for(const x of stepOne.querySelectorAll('input,select'))if(!x.reportValidity())return false;const digits=$('#phone').value.replace(/\D/g,'');if(!(digits.length===10||(digits.length===11&&digits.startsWith('1')))){feedback.textContent='Please enter a valid 10-digit phone number.';$('#phone').focus();return false;}return true;};
const request=async(url,data)=>{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});let result;try{result=await r.json();}catch{throw Error('Server did not respond correctly. Please try again.');}if(!r.ok)throw Error(result.error||'Could not save your enquiry.');return result;};
next.onclick=async()=>{if(done||!check())return;next.disabled=true;feedback.textContent='Saving your enquiry…';try{await request('/api/leads/partial',contact());feedback.textContent='';stepOne.hidden=true;stepTwo.hidden=false;sync();syncAppointment();const first=stepTwo.querySelector('input:not(:disabled),select:not(:disabled)');if(first)first.focus();}catch(e){feedback.textContent=e.message||'Please try again.';}finally{next.disabled=false;}};
$('#back').onclick=()=>{stepTwo.hidden=true;stepOne.hidden=false;feedback.textContent='';service.focus();};
f.onsubmit=async e=>{e.preventDefault();if(done||!check())return;submit.disabled=true;feedback.textContent='Sending your request…';try{await request('/api/leads/partial',contact());const data=Object.fromEntries(new FormData(f));const result=await request('/api/leads',{...data,...contact()});done=true;stepOne.hidden=true;stepTwo.hidden=true;feedback.textContent='Request received. We’ll call to confirm your service and quote. Your reference: '+result.reference.slice(0,8)+'.';feedback.tabIndex=-1;feedback.focus();}catch(e){feedback.textContent=e.message||'Could not send. Please try again.';submit.disabled=false;}};
})();