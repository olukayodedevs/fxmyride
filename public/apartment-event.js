/* Mobile-first apartment request: progressive optional vehicle details + local HTTP-safe UUIDs. */
(()=>{'use strict';
 const root=document.querySelector('.event-shell'),form=document.querySelector('#apartment-request');
 if(!root||!form)return;
 const selection=form.elements.namedItem('selection');
 const size=document.querySelector('#size-wrap'),error=document.querySelector('#request-error'),button=form.querySelector('button[type="submit"]');
 const year=form.querySelector('[data-vehicle-year]'),make=form.querySelector('[data-vehicle-make]'),model=form.querySelector('[data-vehicle-model]');
 const makeStep=form.querySelector('[data-vehicle-step="make"]'),modelStep=form.querySelector('[data-vehicle-step="model"]');
 const syncSize=()=>{if(size)size.hidden=selection.value!=='new-tires';};
 const syncVehicle=()=>{
  if(!year||!make||!model||!makeStep||!modelStep)return;
  const withYear=Boolean(year.value),withMake=withYear&&Boolean(make.value);
  makeStep.hidden=!withYear;make.disabled=!withYear;
  modelStep.hidden=!withMake;model.disabled=!withMake;
  if(!withYear){make.value='';model.value='';}
  else if(!withMake)model.value='';
 };
 selection?.addEventListener('change',syncSize);syncSize();
 year?.addEventListener('change',syncVehicle);
 make?.addEventListener('change',syncVehicle);
 syncVehicle();
 // Searchable progressive controls only for Collegeview; native selects remain the no-JS fallback.
 if(root.dataset.slug==='collegeview-commons'&&make&&model){
  const initSearch=(select,type)=>{
   const step=select.closest('[data-vehicle-step]'),label=step?.querySelector('label');
   if(!step||!label)return null;
   const field=document.createElement('div');field.className='cvc-combo';
   const input=document.createElement('input');input.type='search';input.id='cvc-'+type+'-search';
   input.placeholder=type==='make'?'Search brands, e.g. Toyota':'Search models, e.g. Corolla';
   input.autocomplete='off';input.spellcheck=false;
   input.setAttribute('role','combobox');input.setAttribute('aria-label','Search vehicle '+type);
   input.setAttribute('aria-haspopup','listbox');input.setAttribute('aria-autocomplete','list');
   input.setAttribute('aria-expanded','false');
   const list=document.createElement('div');list.className='cvc-combo-options';list.id='cvc-'+type+'-options';
   list.setAttribute('role','listbox');list.setAttribute('aria-label','Vehicle '+type+' results');
   list.hidden=true;input.setAttribute('aria-controls',list.id);
   field.append(input,list);select.before(field);
   label.htmlFor=input.id;
   let results=[],active=-1;
   const options=()=>Array.from(select.options).filter(o=>o.value&&!o.hidden&&!o.disabled).map(o=>({value:o.value,label:o.textContent.trim()}));
   const close=()=>{list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1;};
   const sync=()=>{if(document.activeElement===input&&!list.hidden)return;const chosen=select.selectedOptions[0];input.value=chosen?.value?chosen.textContent.trim():'';};
   const choose=item=>{
    if(!item)return;
    select.value=item.value;input.value=item.label;close();
    select.dispatchEvent(new Event('change',{bubbles:true}));
    const custom=step.querySelector(type==='make'?'[data-vehicle-other-make]':'[data-vehicle-other-model]');
    if(item.value==='Other'&&custom&&!custom.disabled)custom.focus();
    else if(type==='make'&&!modelStep.hidden)document.querySelector('#cvc-model-search')?.focus();
    else input.focus();
   };
   const draw=()=>{
    if(step.hidden||select.disabled){close();return;}
    const query=input.value.trim().toLocaleLowerCase();
    const values=options(),matching=values.filter(o=>o.value!=='Other'&&(!query||o.label.toLocaleLowerCase().includes(query)));
    const other=values.find(o=>o.value==='Other');
    results=matching.slice(0,18);
    if(other)results.push(other);
    list.replaceChildren();active=-1;
    if(!matching.length){const hint=document.createElement('p');hint.className='cvc-combo-hint';hint.textContent='No matching '+type+'. Select Other / not listed to type it.';list.append(hint);}
    else if(matching.length>18){const hint=document.createElement('p');hint.className='cvc-combo-hint';hint.textContent='Showing the first 18 matches. Keep typing to narrow results.';list.append(hint);}
    results.forEach((item,i)=>{
     const row=document.createElement('button');row.type='button';row.className='cvc-combo-option';
     row.id=list.id+'-'+i;row.setAttribute('role','option');row.setAttribute('aria-selected',String(select.value===item.value));
     row.textContent=item.label;row.addEventListener('mousedown',e=>e.preventDefault());
     row.addEventListener('click',()=>choose(item));list.append(row);
    });
    list.hidden=false;input.setAttribute('aria-expanded','true');
   };
   const highlight=index=>{
    const rows=list.querySelectorAll('[role=option]');if(!rows.length)return;
    active=(index+rows.length)%rows.length;
    rows.forEach((row,i)=>{row.classList.toggle('is-active',i===active);row.setAttribute('aria-selected',String(i===active));});
    input.setAttribute('aria-activedescendant',rows[active].id);
    rows[active].scrollIntoView({block:'nearest'});
   };
   input.addEventListener('focus',draw);
   input.addEventListener('click',draw);
   input.addEventListener('input',()=>{
    // Don't submit an old selected make/model when someone types a new search.
    if(select.value){select.value='';select.dispatchEvent(new Event('change',{bubbles:true}));}
    draw();
   });
   input.addEventListener('keydown',event=>{
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
     event.preventDefault();if(list.hidden)draw();highlight(active+(event.key==='ArrowDown'?1:-1));
    }else if(event.key==='Enter'&&!list.hidden&&results.length){
     event.preventDefault();choose(results[active<0?0:active]);
    }else if(event.key==='Escape'){close();}else if(event.key==='Tab'){close();}
   });
   document.addEventListener('pointerdown',event=>{if(!field.contains(event.target))close();});
   select.addEventListener('change',()=>{sync();if(!list.hidden)draw();});
   new MutationObserver(()=>{if(!list.hidden)draw();else sync();}).observe(select,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','disabled']});
   // Only conceal native controls after the searchable input is fully wired.
   step.classList.add('cvc-search-enhanced');sync();
   return {reset:()=>{close();sync();}};
  };
  const makeSearch=initSearch(make,'make'),modelSearch=initSearch(model,'model');
  year?.addEventListener('change',()=>{
   if(!year.value&&make.value){make.value='';make.dispatchEvent(new Event('change',{bubbles:true}));}
   if(model.value){model.value='';model.dispatchEvent(new Event('change',{bubbles:true}));}
   makeSearch?.reset();modelSearch?.reset();
  });
 }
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
