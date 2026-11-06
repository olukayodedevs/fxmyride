/* FxMyRide Batch 1 — compact daily-work enhancements.
 * Progressive enhancement only: existing API handlers and permission checks remain authoritative.
 */
(()=>{
 'use strict';
 const root=document.querySelector('#admin-panel');
 if(!root)return;
 const $=selector=>document.querySelector(selector);
 const make=(tag,cls,text)=>{
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text!==undefined)el.textContent=String(text);
  return el;
 };
 let lastRecordButton=null;
 let leadDrawer=null;
 let updateQueued=false;
 function detailDialog(title,entries,actions=[]){
  const returnFocus=document.activeElement;
  const dialog=make('dialog','fx-batch1-dialog');
  dialog.setAttribute('aria-label',title);
  const head=make('header','fx-batch1-dialog-head');
  head.append(make('h2','',title));
  const close=make('button','btn outline','Close');
  close.type='button';close.onclick=()=>dialog.close();head.append(close);
  const details=make('dl','fx-batch1-facts');
  for(const [label,value] of entries){
   if(!value||String(value).trim()==='')continue;
   const item=make('div','fx-batch1-fact');
   item.append(make('dt','',label),make('dd','',value));details.append(item);
  }
  const footer=make('div','fx-batch1-actions');
  for(const action of actions){
   const b=make('button',action.primary?'btn':'btn outline',action.label);
   b.type='button';
   b.onclick=()=>{dialog.close();action.run();};footer.append(b);
  }
  dialog.append(head,details,footer);
  document.body.append(dialog);
  dialog.addEventListener('close',()=>{
   dialog.remove();
   if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
  },{once:true});
  dialog.showModal();
  return dialog;
 }
 function handleJobs(){
  for(const button of root.querySelectorAll('[data-job-open]')){
   if(button.dataset.fxBatch1||typeof button.onclick!=='function')continue;
   button.dataset.fxBatch1='1';
   const manage=button.onclick;
   button.onclick=()=>{
    const tr=button.closest('tr');
    if(!tr)return manage();
    const cells=[...tr.cells].map(td=>td.textContent.trim());
    detailDialog('Work order',[
     ['Job',cells[0]],['Customer',cells[1]],['Vehicle',cells[2]],
     ['Stage',cells[3]],['Technician',cells[4]],['Appointment',cells[5]],
     ['Invoiced value',cells[6]],['Created',cells[7]]
    ],[{label:'Manage job and billing',primary:true,run:()=>manage()}]);
   };
   button.textContent='View job';
  }
 }
 function handleDispatch(){
  for(const button of root.querySelectorAll('[data-ops-open]')){
   if(button.dataset.fxBatch1||typeof button.onclick!=='function')continue;
   button.dataset.fxBatch1='1';
   const manage=button.onclick;
   button.onclick=()=>{
    const row=button.closest('tr'),cells=[...row?.cells||[]].map(td=>td.textContent.trim());
    const actions=[{label:'Open full job',primary:true,run:()=>manage()}];
    const assign=$('#ops-assign');
    if(assign&&assign.elements.id){
     actions.unshift({label:'Assign or reassign',run:()=>{
      const index=Number(button.dataset.opsOpen);
      const option=assign.elements.id.options[index];
      if(option)assign.elements.id.value=option.value;
      const section=assign.closest('.ops-card');
      section?.scrollIntoView({behavior:motion(),block:'start'});
      assign.elements.user_id?.focus({preventScroll:true});
     }});
    }
    detailDialog('Dispatch job',[
     ['Job',cells[0]],['Customer',cells[1]],['Status',cells[2]],
     ['Appointment',cells[3]],['Assigned technician',cells[4]]
    ],actions);
   };
   button.textContent='View / assign';
  }
 }
 function handleInventory(){
  const table=root.querySelector('#inventory-results table');
  if(!table)return;
  for(const row of table.tBodies[0]?.rows||[]){
   if(row.dataset.fxBatch1)continue;
   row.dataset.fxBatch1='1';
   const cells=[...row.cells].map(td=>td.textContent.trim());
   const first=row.cells[0];if(!first)continue;
   const open=make('button','ops-btn secondary fx-inventory-detail','Details');
   open.type='button';
   open.onclick=()=>{
    const actions=[];
    const usage=$('#ops-stock-use');
    if(usage){
     actions.push({label:'Record parts used',primary:true,run:()=>{
      const options=[...usage.elements.item_id.options];
      const stockName=first.querySelector('.ops-title')?.textContent.trim()||'';
      const match=options.find(o=>o.textContent.startsWith(stockName+' ('));
      if(match)usage.elements.item_id.value=match.value;
      root.querySelector('[data-section="usage"]')?.click();
      usage.closest('.ops-card')?.scrollIntoView({behavior:motion(),block:'start'});
      usage.elements.quantity?.focus({preventScroll:true});
     }});
    }
    detailDialog('Inventory item',[
     ['Product / SKU',cells[0]],['Quantity on hand',cells[1]],
     ['Reorder at',cells[2]],['Unit cost',cells[3]],['Availability',cells[4]]
    ],actions);
   };
   first.append(open);
  }
 }
 function motion(){
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
 }
 function handleRequests(){
  for(const b of root.querySelectorAll('.lead-view')){
   if(b.dataset.fxBatch1)continue;
   b.dataset.fxBatch1='1';
   b.addEventListener('click',()=>{lastRecordButton=b;});
  }
  const anchor=root.querySelector('#edit.lead-detail-anchor');
  const card=anchor?.querySelector('.lead-detail-card');
  if(!anchor){
   if(leadDrawer){
    leadDrawer.siblings.forEach(([element,wasInert])=>{element.inert=wasInert;});
    leadDrawer=null;
   }
   return;
  }
  if(!card){
   if(leadDrawer){
    leadDrawer.siblings.forEach(([element,wasInert])=>{element.inert=wasInert;});
    leadDrawer=null;
    anchor.classList.remove('is-detail-drawer');
    anchor.removeAttribute('aria-label');
    if(lastRecordButton?.isConnected)lastRecordButton.focus({preventScroll:true});
   }
   return;
  }
  if(leadDrawer?.card===card)return;
  if(leadDrawer){
   leadDrawer.siblings.forEach(([element,wasInert])=>{element.inert=wasInert;});
   leadDrawer=null;
  }
  const siblings=[...anchor.parentElement.children]
   .filter(x=>x!==anchor).map(element=>[element,element.inert]);
  siblings.forEach(([element])=>{element.inert=true;});
  anchor.classList.add('is-detail-drawer');
  anchor.setAttribute('aria-label','Service request details');
  card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');
  card.setAttribute('aria-label','Service request');
  leadDrawer={card,siblings};
  const close=card.querySelector('#close-lead');
  if(close&&typeof close.onclick==='function'){
   const original=close.onclick;
   const snapshot=new URLSearchParams(new FormData(card.querySelector('form')||document.createElement('form'))).toString();
   close.onclick=e=>{
    const current=new URLSearchParams(new FormData(card.querySelector('form')||document.createElement('form'))).toString();
    if(current!==snapshot&&!window.confirm('Discard the unsaved request changes?'))return;
    original(e);
   };
  }
  close?.focus({preventScroll:true});
 }
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&leadDrawer){
   e.preventDefault();leadDrawer.card.querySelector('#close-lead')?.click();
  }
 });
 function handleCustomer(){
  const head=root.querySelector('#crm-detail .crm-profile-head');
  if(!head||head.dataset.fxBatch1)return;
  const nav=root.querySelector('#crm-detail .crm-step-nav');
  if(!nav)return;
  head.dataset.fxBatch1='1';
  const actions=make('div','fx-customer-shortcuts');
  for(const [index,label] of [[0,'Edit contact'],[1,'Add vehicle'],[2,'Manage jobs'],[3,'Billing']]){
   if(!nav.querySelector('[data-crm-step="'+index+'"]'))continue;
   const b=make('button','btn outline',label);b.type='button';
   b.onclick=()=>nav.querySelector('[data-crm-step="'+index+'"]')?.click();
   actions.append(b);
  }
  head.append(actions);
 }
 function handleComposer(){
  const form=root.querySelector('#ops-draft-form');
  if(!form||form.dataset.fxBatch1)return;
  const byName=name=>form.elements[name]?.closest('label');
  const required=['customer_id','channel','saved_template','message','invoice_id'];
  if(required.some(key=>!byName(key)))return;
  form.dataset.fxBatch1='1';
  const groups=[
   {label:'1. Customer & template',fields:['customer_id','channel','template_key','saved_template']},
   {label:'2. Write message',fields:['subject','message']},
   {label:'3. Review & save draft',fields:['invoice_id']}
  ];
  const nav=make('nav','fx-compose-steps');nav.setAttribute('aria-label','Compose draft steps');
  const steps=[];
  const allChildren=[...form.children];
  const preview=make('div','fx-compose-preview');
  preview.setAttribute('role','status');
  for(const group of groups){
   const section=make('section','fx-compose-step');
   section.append(make('h4','',group.label));
   for(const name of group.fields){const field=byName(name);if(field)section.append(field);}
   steps.push(section);
  }
  const invoicePreview=form.querySelector('#ops-invoice-preview');
  if(invoicePreview)steps[2].append(invoicePreview);
  const mergeNote=form.querySelector('#ops-merge-note');
  if(mergeNote)steps[1].append(mergeNote);
  const submit=allChildren.find(x=>[...x.querySelectorAll('button')].some(button=>button.type==='submit'));
  if(submit)steps[2].append(submit);
  steps[2].insertBefore(preview,submit||null);
  const navigation=make('div','fx-compose-navigation');
  const previous=make('button','ops-btn secondary','Back');
  const next=make('button','ops-btn','Continue');
  previous.type='button';next.type='button';
  navigation.append(previous,next);
  const selectButtons=[];
  let current=0;
  function updatePreview(){
   const customer=form.elements.customer_id.selectedOptions?.[0]?.textContent||'';
   const channel=form.elements.channel.value.toUpperCase();
   const subject=form.elements.subject.value.trim();
   const message=form.elements.message.value.trim();
   const invoice=form.elements.invoice_id.selectedOptions?.[0]?.textContent||'';
   preview.replaceChildren(make('strong','',customer+' · '+channel),
    make('p','','Subject: '+(subject||'(none)')),
    make('p','fx-compose-message',message||'No message entered'),
    make('p','',invoice&&form.elements.invoice_id.value?'Linked invoice: '+invoice:'No invoice linked'),
    make('small','','Saving creates a draft only. No email or SMS will be sent.'));
  }
  function selectStep(index,focus=false){
   current=Math.max(0,Math.min(2,index));
   steps.forEach((section,i)=>{section.hidden=i!==current;});
   selectButtons.forEach((button,i)=>{
    button.setAttribute('aria-current',i===current?'step':'false');
    button.disabled=i>current;
   });
   previous.hidden=current===0;
   next.hidden=current===2;
   if(submit)for(const button of submit.querySelectorAll('button'))if(button.type==='submit')button.disabled=current!==2;
   if(current===2)updatePreview();
   if(focus)steps[current].querySelector('select,input,textarea,button')?.focus({preventScroll:true});
  }
  groups.forEach((group,index)=>{
   const b=make('button','fx-compose-step-tab',group.label);b.type='button';
   b.onclick=()=>{if(index<current)selectStep(index,true);};
   selectButtons.push(b);nav.append(b);
  });
  previous.onclick=()=>selectStep(current-1,true);
  const messageError=make('p','fx-compose-error','');messageError.setAttribute('role','alert');
  next.onclick=()=>{
   if(current===1){
    const body=form.elements.message;
    if(!body.value.trim()){messageError.textContent='Write a message before continuing.';body.focus();return;}
    if(/\{\{\s*[a-z_]+\s*\}\}/i.test(body.value+' '+form.elements.subject.value)){
     messageError.textContent='Fill in the missing template details before saving.';body.focus();return;
    }
   }
   messageError.textContent='';selectStep(current+1,true);
  };
  form.replaceChildren(nav,...steps,messageError,navigation);
  form.addEventListener('input',()=>{if(current===2)updatePreview();});
  form.addEventListener('keydown',event=>{
   if(event.key==='Enter'&&current<2&&event.target.tagName!=='TEXTAREA'){
    event.preventDefault();next.click();
   }
  });
  selectStep(0);
 }
 function enhance(){
  if(!root.isConnected)return;
  handleRequests();
  handleJobs();
  handleCustomer();
  handleDispatch();
  handleInventory();
  handleComposer();
 }
 const observer=new MutationObserver(()=>{
  if(updateQueued)return;
  updateQueued=true;
  queueMicrotask(()=>{updateQueued=false;enhance();});
 });
 observer.observe(root,{childList:true,subtree:true});
 enhance();
})();
