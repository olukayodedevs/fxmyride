/* Mobile-first apartment request: progressive optional vehicle details + local HTTP-safe UUIDs. */
(()=>{'use strict';
 const root=document.querySelector('.event-shell'),form=document.querySelector('#apartment-request');
 if(!root||!form)return;
 const selection=form.elements.namedItem('selection');
 const size=document.querySelector('#size-wrap'),error=document.querySelector('#request-error'),button=form.querySelector('button[type="submit"]');
 const syncSize=()=>{if(size)size.hidden=selection.value!=='new-tires';};
 selection?.addEventListener('change',syncSize);syncSize();
 // Progressive vehicle fields and searchable Make/Model now come from shared vehicle-search.js.
 // crypto.randomUUID() requires HTTPS; crypto.getRandomValues works on local HTTP Wi-Fi.
 const requestId=()=>{
  const c=globalThis.crypto;if(c?.randomUUID)return c.randomUUID();
  if(!c?.getRandomValues)throw Error('This browser cannot generate a secure request ID.');
  const bytes=new Uint8Array(16);c.getRandomValues(bytes);bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const h=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
  return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
 };
 let id='',finished=false;
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(finished)return;error.textContent='';
  if(!form.reportValidity())return;
  button.disabled=true;button.textContent='SENDING REQUEST…';
  try{
   if(!id)id=requestId();
   const d=Object.fromEntries(new FormData(form));
   d.id=id;d.consent=form.elements.namedItem('consent').checked;d.slug=root.dataset.slug;
   const response=await fetch('/api/apartment-requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Unable to submit your request.');
   finished=true;form.hidden=true;
   const success=document.querySelector('#request-success');
   if(success){success.hidden=false;success.focus({preventScroll:true});success.scrollIntoView({behavior:'smooth',block:'start'});}
  }catch(err){error.textContent=err.message||'Unable to submit. Please try again.';button.disabled=false;button.textContent='REQUEST MY RESIDENT APPOINTMENT';}
 });
})();
