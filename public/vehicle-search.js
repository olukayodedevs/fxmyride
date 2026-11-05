/* Shared, dependency-free vehicle search for public booking and resident-event forms.
   Enhances existing select fields; native dropdowns remain if JS is unavailable. */
(()=>{'use strict';
 const instances=[];
 let nextId=0;
 const visibleOptions=select=>Array.from(select.options).filter(o=>o.value&&!o.disabled&&!o.hidden).map(o=>({value:o.value,label:o.textContent.trim()}));
 function addSearch(select,kind){
  const id='fx-vehicle-'+kind+'-'+(++nextId),step=select.closest('[data-vehicle-step]');
  if(!select||select.dataset.searchReady)return null;
  const wrapper=document.createElement('div');wrapper.className='fx-vehicle-combo';
  select.before(wrapper);wrapper.append(select);
  const input=document.createElement('input');input.type='search';input.id=id;input.autocomplete='off';
  input.spellcheck=false;input.placeholder=kind==='make'?'Search make, e.g. Toyota':'Search model, e.g. Corolla';
  input.setAttribute('role','combobox');input.setAttribute('aria-label',kind==='make'?'Search vehicle make':'Search vehicle model');
  input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-haspopup','listbox');
  input.setAttribute('aria-expanded','false');
  const list=document.createElement('div');list.className='fx-vehicle-results';list.id=id+'-results';list.hidden=true;
  list.setAttribute('role','listbox');list.setAttribute('aria-label',(kind==='make'?'Make':'Model')+' suggestions');
  input.setAttribute('aria-controls',list.id);
  wrapper.prepend(input);wrapper.append(list);
  if(select.id){
   const label=Array.from(document.querySelectorAll('label[for]')).find(el=>el.htmlFor===select.id);
   if(label)label.htmlFor=id;
  }
  let options=[],index=-1;
  const close=()=>{list.hidden=true;index=-1;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');};
  const labelFor=value=>visibleOptions(select).find(o=>o.value===value)?.label||value;
  const sync=()=>{
   input.disabled=select.disabled||!!step?.hidden;
   if(input.disabled)close();
   if(document.activeElement!==input||list.hidden)input.value=select.value?labelFor(select.value):'';
  };
  const pick=item=>{
   if(!item)return;
   select.value=item.value;
   input.value=item.label;
   close();
   select.dispatchEvent(new Event('change',{bubbles:true}));
   input.value=item.label;
   const manual=select.parentElement?.parentElement?.querySelector(kind==='make'?'[data-vehicle-other-make]':'[data-vehicle-other-model]');
   if(item.value==='Other'&&manual&&!manual.disabled)manual.focus();
   else input.focus();
  };
  const draw=()=>{
   if(input.disabled){close();return;}
   const query=input.value.trim().toLocaleLowerCase();
   const all=visibleOptions(select);
   const found=all.filter(o=>o.value!=='Other'&&(!query||o.label.toLocaleLowerCase().includes(query)));
   const other=all.find(o=>o.value==='Other');
   options=found.slice(0,18);if(other)options.push(other);
   index=-1;list.replaceChildren();
   if(!found.length){
    const empty=document.createElement('p');empty.className='fx-vehicle-hint';empty.textContent='No matching '+kind+'. Choose Other / not listed to enter it.';list.append(empty);
   }else if(found.length>18){
    const hint=document.createElement('p');hint.className='fx-vehicle-hint';hint.textContent='Keep typing to narrow the results.';list.append(hint);
   }
   options.forEach((o,i)=>{
    const button=document.createElement('button');button.type='button';button.id=list.id+'-'+i;
    button.className='fx-vehicle-option';button.tabIndex=-1;button.setAttribute('role','option');
    button.setAttribute('aria-selected',String(select.value===o.value));button.textContent=o.label;
    button.addEventListener('pointerdown',e=>e.preventDefault());
    button.addEventListener('click',()=>pick(o));list.append(button);
   });
   list.hidden=false;input.setAttribute('aria-expanded','true');
  };
  const move=direction=>{
   const buttons=list.querySelectorAll('[role=option]');
   if(!buttons.length)return;
   index=(index+direction+buttons.length)%buttons.length;
   buttons.forEach((button,i)=>{button.classList.toggle('is-active',i===index);button.setAttribute('aria-selected',String(i===index));});
   input.setAttribute('aria-activedescendant',buttons[index].id);
   buttons[index].scrollIntoView({block:'nearest'});
  };
  input.addEventListener('focus',draw);
  input.addEventListener('input',()=>{
   if(select.value){
    const typed=input.value;select.value='';
    select.dispatchEvent(new Event('change',{bubbles:true}));
    input.value=typed;
   }
   draw();
  });
  input.addEventListener('keydown',e=>{
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(list.hidden)draw();move(e.key==='ArrowDown'?1:-1);}
   else if(e.key==='Enter'){e.preventDefault();if(!list.hidden&&options.length)pick(options[index<0?0:index]);}
   else if(e.key==='Escape'||e.key==='Tab')close();
  });
  input.addEventListener('blur',()=>{close();input.value=select.value?labelFor(select.value):'';});
  document.addEventListener('pointerdown',e=>{if(!wrapper.contains(e.target))close();});
  select.addEventListener('change',()=>{sync();});
  new MutationObserver(()=>{if(!list.hidden)draw();else sync();}).observe(select,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','disabled']});
  wrapper.classList.add('is-enhanced');
  select.dataset.searchReady='1';
  sync();
  return {input,sync,close};
 }
 function init(root=document){
  root.querySelectorAll('[data-vehicle-picker]').forEach(group=>{
   if(group.dataset.searchInitialized)return;
   const year=group.querySelector('[data-vehicle-year]'),make=group.querySelector('[data-vehicle-make]'),model=group.querySelector('[data-vehicle-model]');
   if(!year||!make||!model)return;
   group.dataset.searchInitialized='1';
   const makeStep=make.closest('[data-vehicle-step="make"]'),modelStep=model.closest('[data-vehicle-step="model"]');
   const makeSearch=addSearch(make,'make'),modelSearch=addSearch(model,'model');
   const refresh=()=>{
    const available=!group.closest('#vehicle-fields')?.hidden;
    const hasYear=Boolean(year.value);
    const hasMake=hasYear&&Boolean(make.value);
    if(makeStep)makeStep.hidden=!hasYear;
    if(modelStep)modelStep.hidden=!hasMake;
    make.disabled=!available||!hasYear;
    model.disabled=!available||!hasMake;
    const otherMake=group.querySelector('[data-vehicle-other-make]'),otherModel=group.querySelector('[data-vehicle-other-model]');
    if(otherMake)otherMake.disabled=!available||!hasYear||make.value!=='Other';
    if(otherModel)otherModel.disabled=!available||!hasMake||model.value!=='Other';
    makeSearch?.sync();modelSearch?.sync();
   };
   year.addEventListener('change',()=>{
    if(!year.value&&make.value){make.value='';make.dispatchEvent(new Event('change',{bubbles:true}));}
    if(model.value){model.value='';model.dispatchEvent(new Event('change',{bubbles:true}));}
    refresh();
   });
   make.addEventListener('change',refresh);
   model.addEventListener('change',refresh);
   group.addEventListener('reset',()=>queueMicrotask(refresh));
   instances.push(refresh);
   refresh();
  });
 }
 window.initFxVehicleSearches=init;
 window.refreshFxVehicleSearches=()=>instances.forEach(fn=>fn());
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>init());else init();
})();
