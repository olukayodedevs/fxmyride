(()=>{'use strict';const browserUUID=()=>{const c=globalThis.crypto;if(c?.randomUUID)return c.randomUUID();if(!c?.getRandomValues)throw Error('This browser cannot create a secure request ID.');const bytes=new Uint8Array(16);c.getRandomValues(bytes);bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;const h=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');};const $=s=>document.querySelector(s),E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));let me,permissions,tab='leads',crmReturnCustomerId=null,crmReturnJobId=null,crmNextStep=null,crmOpenInvoiceId=null,crmActiveStep='customer',crmCreateModal=false,leadView='active',crmView='active';const msg=t=>{const x=$('#admin-message')||$('#login-message');if(x)x.textContent=t;};
const setAdminMenu=open=>{const sidebar=$('#admin-sidebar'),backdrop=$('#admin-menu-backdrop'),toggle=$('#admin-menu-toggle');if(!sidebar||!backdrop)return;sidebar.classList.toggle('is-open',open);backdrop.hidden=!open;toggle?.setAttribute('aria-expanded',String(open));};const closeAdminMenu=()=>setAdminMenu(false);
async function api(route,data,method){const r=await fetch('/api/'+route,{method:method||(data?'POST':'GET'),headers:{'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});const value=await r.json();if(!r.ok)throw Error(value.error||'Request failed');return value;}
const has=p=>me?.is_owner||me?.permissions.includes(p);const run=fn=>async e=>{e?.preventDefault();try{await fn(e);}catch(e){msg(e.message);}};
if($('#login-form')){
 const form=$('#login-form'),password=$('#fx-login-password'),toggle=$('#fx-login-show-password');
 if(toggle&&password)toggle.onclick=()=>{
  const visible=password.type==='password';password.type=visible?'text':'password';
  toggle.textContent=visible?'Hide':'Show';toggle.setAttribute('aria-label',visible?'Hide password':'Show password');
  toggle.setAttribute('aria-pressed',String(visible));
 };
 form.onsubmit=run(async e=>{
  const data=Object.fromEntries(new FormData(e.target)),remember=!!form.querySelector('#fx-login-remember')?.checked;
  const submit=form.querySelector('[type=submit]');if(submit)submit.disabled=true;
  try{
   await api('login',{username:data.username,password:data.password,code:data.code});
   if(remember&&typeof window.PasswordCredential==='function'&&navigator.credentials?.store){
    try{await navigator.credentials.store(new PasswordCredential({id:data.username,password:data.password,name:data.username}));}catch{}
   }
   location.assign('/admin');
  }finally{if(submit)submit.disabled=false;}
 });
 return;
}if(!$('#admin-panel'))return;

/* Admin-wide edit protection: track ordinary forms, article editing and non-form event settings. */
const adminFormSnapshots=new WeakMap(),adminEditorSnapshots=new WeakMap();
let adminCustomDirty=()=>false,adminSkipUnloadWarning=false;
const adminFormState=form=>{const params=new URLSearchParams(new FormData(form));params.sort();return params.toString();};
document.addEventListener('focusin',event=>{
 const form=event.target.closest?.('#admin-panel form');
 if(form&&!adminFormSnapshots.has(form))adminFormSnapshots.set(form,adminFormState(form));
 const editor=event.target.closest?.('#admin-panel [contenteditable="true"]');
 if(editor&&!adminEditorSnapshots.has(editor))adminEditorSnapshots.set(editor,editor.innerHTML);
},true);
const adminHasUnsavedChanges=()=>{
 const root=$('#admin-panel');if(!root)return false;
 return Boolean(adminCustomDirty())||
  [...root.querySelectorAll('form')].some(f=>f.dataset.dirty==='true'||(adminFormSnapshots.has(f)&&adminFormState(f)!==adminFormSnapshots.get(f)))||
  [...root.querySelectorAll('[contenteditable="true"]')].some(e=>adminEditorSnapshots.has(e)&&e.innerHTML!==adminEditorSnapshots.get(e));
};
const adminMarkFormClean=form=>{if(!form)return;adminFormSnapshots.set(form,adminFormState(form));form.dataset.dirty='false';};
window.FxAdminUI={
 markFieldsClean(form,names){
  if(!form||!Array.isArray(names))return;
  const saved=new URLSearchParams(adminFormSnapshots.get(form)||adminFormState(form));
  const current=new URLSearchParams(adminFormState(form));
  for(const name of names){
   saved.delete(name);
   for(const value of current.getAll(name))saved.append(name,value);
  }
  saved.sort();adminFormSnapshots.set(form,saved.toString());
  if(!names.includes('body'))form.dataset.dirty='false';
 }
};
function confirmAdminLeave(){
 if(!adminHasUnsavedChanges())return Promise.resolve(true);
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.className='admin-unsaved-dialog';
  dialog.setAttribute('aria-labelledby','admin-unsaved-title');
  dialog.innerHTML='<h2 id="admin-unsaved-title">Unsaved changes</h2><p>Leaving this section will discard changes you have not saved. What would you like to do?</p><div class="admin-unsaved-actions"><button type="button" class="btn outline" data-stay>Keep editing</button><button type="button" class="btn" data-discard>Discard and leave</button></div>';
  document.body.append(dialog);
  let finished=false;
  const done=leave=>{if(finished)return;finished=true;dialog.close();dialog.remove();resolve(leave);};
  dialog.querySelector('[data-stay]').onclick=()=>done(false);
  dialog.querySelector('[data-discard]').onclick=()=>done(true);
  dialog.addEventListener('cancel',e=>{e.preventDefault();done(false);});
  dialog.showModal();dialog.querySelector('[data-stay]').focus();
 });
}
window.addEventListener('beforeunload',e=>{if(!adminSkipUnloadWarning&&adminHasUnsavedChanges()){e.preventDefault();e.returnValue='';}});
function installGlobalSearch(tabs){
 if(document.querySelector('#fx-global-search'))return;
 const css=document.createElement('link');css.rel='stylesheet';css.href='/fx-global-search.css?v=20261031-7';document.head.append(css);
 const trigger=document.createElement('button');trigger.id='fx-global-search';trigger.type='button';trigger.className='fx-search-trigger';trigger.title='Search FxMyRide (Ctrl + K)';trigger.setAttribute('aria-label','Search FxMyRide');trigger.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="7"/><path d="m16 16 5 5"/></svg>';const actions=document.querySelector('.admin-topbar-actions'); if(actions)actions.prepend(trigger);else document.querySelector('.admin-topbar')?.append(trigger);
 const dialog=document.createElement('dialog');dialog.className='fx-search-dialog';dialog.setAttribute('aria-label','Search FxMyRide');
 dialog.innerHTML='<div class="fx-search-head"><span>Search FxMyRide</span><button type="button" class="fx-search-close" aria-label="Close search">✕</button></div><div class="fx-search-field"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></svg><input type="search" aria-label="Search admin tools" placeholder="Search pages, settings, reviews, images…" autocomplete="off"></div><div class="fx-search-results" role="listbox" aria-label="Matching pages"></div><div class="fx-search-foot">↑ ↓ Navigate <span>Enter Open</span> <span>Esc Close</span></div>';
 document.body.append(dialog);
 const input=dialog.querySelector('input'),results=dialog.querySelector('.fx-search-results');
 const keywords={manager:'business controls management settings',overview:'dashboard summary',leads:'requests enquiries',jobs:'work orders',bookings:'calendar scheduling',customers:'vehicles clients',posts:'blog articles',reviews:'feedback',settings:'preferences',users:'staff permissions roles'};
 const tools=[['governance','Settings centre','business settings preferences'],['documents','Financial documents','invoice credit'],['catalogue','Service catalogue','prices'],['event-operations','Event operations','residents'],['backups','Backups & recovery','restore'],['exports','Secure exports','download'],['privacy','Privacy requests','consent'],['staff','Staff roles & invitations','users access'],['blog-editorial','Editorial calendar','autosave recovery'],['media-management','Media library','images photos archive alt text'],['review-requests','Reviews & responses','moderation reply spam'],['automations','Automation centre','triggers'],['integrations','Integration centre','providers'],['analytics','Business analytics','metrics'],['system-health','System health','errors'],['staff-availability','Staff availability','technicians'],['job-checklists','Job checklists','tasks']];
 const entries=[...tabs.map(([id,label])=>({id,label,kind:'page',terms:(label+' '+(keywords[id]||'')).toLowerCase()})),...tools.filter(([id])=>{const nav=document.querySelector('[data-bm-section="'+id+'"]');return me?.is_owner||nav||id==='media-management'&&has('media.upload')||id==='review-requests'&&(has('reviews.manage')||has('reviews.respond'))||id==='staff'&&has('users.manage')||id==='governance'&&has('settings.edit');}).map(([id,label,terms])=>({id,label,kind:'tool',terms:(label+' '+terms).toLowerCase()}))];let found=[],selected=0;
 const close=()=>{if(dialog.open)dialog.close();trigger.focus();};
 const open=()=>{dialog.showModal();input.value='';selected=0;render();input.focus();};
 function render(){const q=input.value.trim().toLowerCase(),tokens=q.split(/\s+/).filter(Boolean);found=entries.filter(x=>tokens.every(t=>x.terms.includes(t))).slice(0,14);selected=Math.min(selected,Math.max(0,found.length-1));results.replaceChildren();if(!found.length){const p=document.createElement('p');p.className='fx-search-empty';p.textContent='No matching tools. Try another keyword.';results.append(p);return;}found.forEach((item,i)=>{const b=document.createElement('button');b.type='button';b.className='fx-search-result';b.setAttribute('role','option');b.setAttribute('aria-selected',String(i===selected));const title=document.createElement('strong');title.textContent=item.label;const kind=document.createElement('small');kind.textContent=item.kind==='tool'?'Business controls':'Admin page';b.append(title,kind);b.onclick=()=>activate(item);results.append(b);});}
 function select(){results.querySelectorAll('[role=option]').forEach((b,i)=>b.setAttribute('aria-selected',String(i===selected)));results.querySelectorAll('[role=option]')[selected]?.scrollIntoView({block:'nearest'});}
 async function activate(item){if(!(await confirmAdminLeave()))return;dialog.close();if(item.kind==='page'){await load(item.id);return;}await load('manager');const button=document.querySelector('[data-bm-section="'+item.id+'"]');if(button)button.click();else msg('This tool is unavailable for your current account.');}
 trigger.onclick=open;dialog.querySelector('.fx-search-close').onclick=close;dialog.addEventListener('click',e=>{if(e.target===dialog)close();});input.oninput=()=>{selected=0;render();};dialog.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();selected=Math.min(found.length-1,selected+1);select();}else if(e.key==='ArrowUp'){e.preventDefault();selected=Math.max(0,selected-1);select();}else if(e.key==='Enter'){e.preventDefault();if(found[selected])activate(found[selected]);}};
 document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();dialog.open?close():open();}});
}
const label=(title,name,value='',type='text',extra='')=>`<label>${E(title)}<input name="${name}" type="${type}" value="${E(value)}" ${extra}></label>`;
const area=(title,name,value='',extra='')=>`<label>${E(title)}<textarea name="${name}" ${extra}>${E(value)}</textarea></label>`;
const select=(title,name,values,value='')=>`<label>${E(title)}<select name="${name}">${values.map(x=>`<option ${x===value?'selected':''}>${E(x)}</option>`).join('')}</select></label>`;
const checkbox=(title,name,checked=false)=>`<label class="check"><input type="checkbox" name="${name}" ${checked?'checked':''}>${E(title)}</label>`;
const save='<button class="btn">Save changes</button>';const form=(id,body)=>`<form id="${id}" class="panel editor">${body}</form>`;
const fields=f=>Object.fromEntries(new FormData(f));const date=n=>n?new Date(n).toLocaleString():'';const local=n=>{if(!n)return '';const d=new Date(n);return new Date(n-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
const panel=html=>{$('#admin-panel').innerHTML=html;};
/* Universal business table explorer: per-column sorting, filtering, date ranges and result counts. */
const exploreTables=()=>{
 const root=$('#admin-panel');if(!root)return;
 root.querySelectorAll('table').forEach((table)=>{
  if(table.dataset.explorerReady||!table.tHead||!table.tBodies.length)return;
  // Dedicated screens already provide filters; avoid stacking a second complex filter bar.
  if(['overview','reports','leads','jobs','bookings','customers','dispatch','inventory','communications','audit'].includes(tab)||table.tBodies[0].rows.length<12)return;
  const heads=[...table.tHead.querySelectorAll('tr:first-child th')];
  if(heads.length<2)return;
  table.dataset.explorerReady='1';
  const tbody=table.tBodies[0],original=[...tbody.rows];
  const labels=heads.map(h=>h.textContent.trim());
  const dateColumns=labels.map((h,i)=>/date|created|updated|appointment|scheduled|start|time|follow.up|due/i.test(h)?i:-1).filter(i=>i>=0);
  const dateCol=dateColumns[0]??-1;
  const container=table.closest('.ops-table-wrap,.table-wrap')||table.parentElement;
  const shell=document.createElement('div');shell.className='explorer-shell';
  shell.innerHTML='<div class="explorer-controls"><label class="explorer-field">Search all columns<input type="search" data-explorer-search placeholder="Search records…"></label><label class="explorer-field">Filter column<select data-explorer-column><option value="-1">All columns</option>'+labels.map((h,i)=>'<option value="'+i+'">'+E(h)+'</option>').join('')+'</select></label><label class="explorer-field">Sort by<select data-explorer-sort>'+labels.map((h,i)=>'<option value="'+i+'">'+E(h)+'</option>').join('')+'</select></label><label class="explorer-field">Order<select data-explorer-order><option value="desc">Newest / High to low</option><option value="asc">Oldest / Low to high</option></select></label>'+(dateCol>=0?'<label class="explorer-field">Date field<select data-explorer-date-column>'+dateColumns.map(i=>'<option value="'+i+'">'+E(labels[i])+'</option>').join('')+'</select></label><label class="explorer-field">From<input type="date" data-explorer-from></label><label class="explorer-field">To<input type="date" data-explorer-to></label>':'')+'<button type="button" class="explorer-reset" data-explorer-reset>Clear filters</button></div><div class="explorer-meta"><span data-explorer-count></span><span>Click a column heading to sort</span></div>';
  container.parentElement.insertBefore(shell,container);
  shell.append(container);
  const dateField=shell.querySelector('[data-explorer-date-column]'),search=shell.querySelector('[data-explorer-search]'),column=shell.querySelector('[data-explorer-column]'),sort=shell.querySelector('[data-explorer-sort]'),order=shell.querySelector('[data-explorer-order]'),from=shell.querySelector('[data-explorer-from]'),to=shell.querySelector('[data-explorer-to]');
  const val=(tr,i)=>tr.cells[i]?.textContent.trim()||'';
  const numeric=s=>{const x=s.replace(/[,\s$£€%]/g,'');return /^-?\d+(\.\d+)?$/.test(x)?Number(x):null;};
  const timestamp=s=>{const d=Date.parse(s);return Number.isFinite(d)?d:null;};
  const compare=(a,b,i)=>{const av=val(a,i),bv=val(b,i),an=numeric(av),bn=numeric(bv);if(an!==null&&bn!==null)return an-bn;const ad=timestamp(av),bd=timestamp(bv);if((dateColumns.includes(i)||/\d{4}[-/]\d{1,2}/.test(av))&&ad!==null&&bd!==null)return ad-bd;return av.localeCompare(bv,undefined,{numeric:true,sensitivity:'base'});};
  const apply=()=>{
   const q=search.value.trim().toLowerCase(),idx=Number(column.value),si=Number(sort.value),dir=order.value==='asc'?1:-1;
   const begin=from?.value?new Date(from.value+'T00:00:00').getTime():null,finish=to?.value?new Date(to.value+'T23:59:59.999').getTime():null;
   const matches=original.filter(tr=>{
    if(q&&!(idx<0?[...tr.cells].map(c=>c.textContent).join(' '):val(tr,idx)).toLowerCase().includes(q))return false;
    if(dateCol>=0&&(begin!==null||finish!==null)){const time=timestamp(val(tr,Number(dateField?.value??dateCol)));if(time===null||(begin!==null&&time<begin)||(finish!==null&&time>finish))return false;}
    return true;
   });
   matches.sort((a,b)=>dir*compare(a,b,si)||original.indexOf(a)-original.indexOf(b));
   tbody.replaceChildren(...matches);
   shell.querySelector('[data-explorer-count]').textContent=matches.length+' of '+original.length+' records';
   heads.forEach((h,i)=>{h.setAttribute('aria-sort',i===si?(dir===1?'ascending':'descending'):'none');});
  };
  const initial=dateCol>=0?dateCol:0;sort.value=String(initial);order.value='desc';
  for(const el of [search,column,sort,order,dateField,from,to])if(el){el.addEventListener('input',apply);el.addEventListener('change',apply);}
  heads.forEach((h,i)=>{h.tabIndex=0;h.setAttribute('role','button');h.title='Sort by '+labels[i];const activate=()=>{if(sort.value===String(i))order.value=order.value==='asc'?'desc':'asc';else{sort.value=String(i);order.value='asc';}apply();};h.addEventListener('click',activate);h.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate();}});});
  shell.querySelector('[data-explorer-reset]').onclick=()=>{search.value='';column.value='-1';if(from)from.value='';if(to)to.value='';sort.value=String(initial);order.value='desc';apply();};
  apply();
 });
};
const enhanceWorkspaceNavigation=()=>{
 const root=$('#admin-panel'),page=root?.querySelector('.ops');if(!page)return;
 const sectionSets={
  communications:[['compose','Compose message','Compose a customer message'],['templates','Message templates','Reusable message templates'],['invoices','Recent invoices','Recent invoices'],['history','Message history','Message history'],['settings','Settings','Communication settings']],
  inventory:[['stock','Stock catalogue','Stock catalogue'],['add','Add stock','Add stock item'],['usage','Record parts used','Record parts used']]
 };
 const heading=page.querySelector('.ops-hero h2')?.textContent||'';
 const type=heading.includes('Communications')?'communications':heading.includes('Inventory')?'inventory':null;
 if(!type)return;
 const sections=sectionSets[type];
 const cards=[...page.querySelectorAll('.ops-card')];
 const available=sections.map(([id,label,title])=>({id,label,card:cards.find(x=>x.querySelector('.ops-section-head h3')?.textContent.trim()===title)})).filter(x=>x.card);
 if(!available.length)return;
 let nav=page.querySelector('.ops-section-nav');
 if(!nav){
  nav=document.createElement('nav');nav.className='ops-section-nav';nav.setAttribute('aria-label',type==='communications'?'Communications sections':'Inventory sections');
  const hero=page.querySelector('.ops-hero'),summary=page.querySelector('.ops-grid');(summary||hero||page.firstElementChild)?.insertAdjacentElement('afterend',nav);
 }
 const signature=available.map(x=>x.id).join('|');
 if(nav.dataset.signature===signature)return;
 nav.dataset.signature=signature;
 const selected=nav.dataset.userSelected?nav.dataset.active:(available.find(x=>x.id==='compose')||available.find(x=>x.id==='stock')||available[0]).id;
 nav.innerHTML=available.map(x=>'<button type="button" class="ops-section-tab" data-section="'+x.id+'" aria-pressed="'+(selected===x.id)+'">'+x.label+'</button>').join('');
 const show=id=>{
  nav.dataset.active=id;
  for(const x of available)x.card.hidden=x.id!==id;
  nav.querySelectorAll('[data-section]').forEach(b=>{const active=b.dataset.section===id;b.setAttribute('aria-pressed',String(active));b.classList.toggle('is-active',active);});
 };
 nav.querySelectorAll('[data-section]').forEach(b=>b.onclick=()=>{nav.dataset.userSelected='1';show(b.dataset.section);});
 show(available.some(x=>x.id===selected)?selected:available[0].id);
};
const observeBusinessTables=()=>{const root=$('#admin-panel');if(!root)return;const observer=new MutationObserver(()=>{exploreTables();enhanceWorkspaceNavigation();});observer.observe(root,{childList:true,subtree:true});exploreTables();enhanceWorkspaceNavigation();};
const list=(rows,cols)=>`<div class="table-wrap"><table><thead><tr>${cols.map(c=>`<th>${E(c[0])}</th>`).join('')}<th>Action</th></tr></thead><tbody>${rows.map((r,i)=>`<tr>${cols.map(c=>`<td>${E(typeof c[1]==='function'?c[1](r):r[c[1]])}</td>`).join('')}<td><button class="btn outline" data-edit="${i}">Open</button></td></tr>`).join('')}</tbody></table></div>`;
const edits=(rows,fn)=>document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>fn(rows[+b.dataset.edit]));
const sectionInfo={manager:['Business controls','Settings, documents, events and operations in one place.'],overview:['Business overview','Operations summary'],dispatch:['Dispatch','Technician work'],inventory:['Inventory','Stock and supplies'],communications:['Communications','Saved drafts'],reports:['Reports','Business metrics'],leads:['Service requests','Review enquiries, resident requests and follow-ups.'],jobs:['All jobs','Track every work order and its schedule.'],bookings:['Job calendar','Plan confirmed jobs and blocked service time.'],customers:['Customers & vehicles','Review customers, vehicles and service enquiry history.'],posts:['Content & blog','Write, publish and manage your car-care articles.'],reviews:['Customer reviews','Manage verified feedback and publication.'],services:['Services & pricing','Update your offerings and starting prices.'],settings:['Business settings','Manage public contact details and website content.'],'apartment-events':['Apartment events','Create resident-only service days and manage booking windows.'],users:['Team & permissions','Control staff access and security.'],audit:['Activity log','Review important management actions.'],tools:['Exports & backups','Download business records and manage backups.'],account:['My account','Update your sign-in credentials and two-step security.']};
window.addEventListener('fxmyride:job-completed',()=>{if(['bookings','overview','reports'].includes(tab))void load(tab);});
async function load(name){adminCustomDirty=()=>false;tab=name;msg('');const info=sectionInfo[name]||['Dashboard',''];const heading=$('#admin-section-title'),description=$('#admin-section-description');if(heading)heading.textContent=info[0];if(description)description.textContent=info[1];closeAdminMenu();document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.tab===name)));panel('<p>Loading…</p>');
if(name==='manager'){await window.FxManager.open({api,has,msg});return;}
if(['overview','reports','dispatch','inventory','communications'].includes(name)){
 if(!document.querySelector('#ops-styles')){const l=document.createElement('link');l.id='ops-styles';l.rel='stylesheet';l.href='/operations.css?v=saas-20261030';document.head.append(l);}
 const data=await api('admin/operations?view='+name);
 const cash=n=>n===null?'Restricted':new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(Number(n||0)/100);
 const pretty=s=>String(s||'').replaceAll('_',' ').replace(/\b\w/g,x=>x.toUpperCase());
 const pill=(s,kind='neutral')=>'<span class="ops-pill '+kind+'"><span class="ops-dot"></span>'+E(pretty(s))+'</span>';
 const state=s=>({draft:['Draft','neutral'],quoted:['Quoted','info'],confirmed:['Confirmed','info'],scheduled:['Scheduled','info'],in_progress:['In Progress','warn'],completed:['Completed','good'],cancelled:['Cancelled','danger'],paid:['Paid','good'],sent:['Sent','info'],received:['Received','good'],failed:['Failed','danger']}[s]||[pretty(s),'neutral']);
 const status=s=>{const x=state(s);return pill(x[0],x[1]);};
 const card=(title,body,desc='')=>'<section class="ops-card"><div class="ops-section-head"><div><h3>'+E(title)+'</h3>'+(desc?'<p>'+E(desc)+'</p>':'')+'</div></div>'+body+'</section>';
 const empty=(title,desc)=>'<div class="ops-empty"><strong>'+E(title)+'</strong>'+E(desc)+'</div>';
 const row=cells=>'<tr>'+cells.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
 const table=(heads,rows)=>rows.length?'<div class="ops-table-wrap"><table><thead><tr>'+heads.map(x=>'<th>'+E(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>':empty('No records yet','Your records will appear here as your team adds them.');
 const hero=(eyebrow,title,desc,tag)=>'<header class="ops-hero"><div><div class="ops-eyebrow">'+E(eyebrow)+'</div><h2>'+E(title)+'</h2><p>'+E(desc)+'</p></div>'+pill(tag,'info')+'</header>';
 const kpi=(label,value,note)=>'<article class="ops-card ops-stat"><div class="ops-kpi-accent"></div><div class="ops-kpi-label">'+E(label)+'</div><div class="ops-kpi-value">'+E(value)+'</div><div class="ops-kpi-foot">'+E(note)+'</div></article>';
 const wrap=html=>panel('<div class="ops">'+html+'</div>');
 const field=(title,key,type='text',value='',extra='')=>'<label class="ops-field">'+E(title)+'<input name="'+key+'" type="'+type+'" value="'+E(value)+'" '+extra+'></label>';
 const choice=(title,key,options)=>'<label class="ops-field">'+E(title)+'<select name="'+key+'">'+options.map(o=>'<option value="'+E(o[0])+'">'+E(o[1])+'</option>').join('')+'</select></label>';
 const actions=html=>'<div class="ops-wide ops-row-actions">'+html+'</div>';
 if(name==='overview'||name==='reports'){
  const counts={new:0,scheduled:0,progress:0,done:0};
  for(const j of data.jobs){if(['draft','quoted'].includes(j.status))counts.new+=j.n;else if(['confirmed','scheduled'].includes(j.status))counts.scheduled+=j.n;else if(j.status==='in_progress')counts.progress+=j.n;else if(j.status==='completed')counts.done+=j.n;}
  const pipeline='<div class="ops-pipeline">'+[['new','New & Quoted',counts.new],['scheduled','Confirmed & Scheduled',counts.scheduled],['progress','In Progress',counts.progress],['done','Completed',counts.done]].map(([k,t,n])=>'<div class="ops-stage '+k+'"><strong>'+E(n)+'</strong><span>'+E(t)+'</span></div>').join('')+'</div>';
  const upcoming=table(['Appointment','Customer / job'],data.upcoming.map(b=>row(['<div class="ops-title">'+E(date(b.start_at))+'</div>',E(b.customer_name||b.title)])));
  const services=table(['Service','Jobs'],data.byService.map(x=>row(['<span class="ops-title">'+E(x.title)+'</span>','<strong>'+E(x.jobs)+'</strong>'])));
  const priorityMetrics=[
   kpi('New requests',data.requests_new,'Waiting for a response'),
   kpi('Unassigned jobs',data.unassigned,'Needs a technician'),
   kpi('Low-stock items',data.low_stock,'At reorder threshold'),
   kpi('Outstanding invoices',cash(data.outstanding_cents),'Unpaid invoice balances')
  ];
  const additionalMetrics=[
   kpi('Customers',data.customers,'Customer records'),
   kpi('Payments received',cash(data.payments_cents),'Recorded receipts'),
   kpi('Total invoiced',cash(data.total_invoiced_cents),'Excluding void invoices'),
   kpi('Request conversion',data.requests_total?Math.round(100*data.converted_requests/data.requests_total)+'%':'—','Requests linked to work orders')
  ];
  const metricGrid=items=>'<div class="ops-grid">'+items.join('')+'</div>';
  let setupEarnings=()=>{};
  const earnings=data.earnings?(()=>{
   const e=data.earnings,months=e.months||[],pending=e.pending||{};
   const num=v=>Number(v||0);
   const fmtMonth=v=>new Date(v+'-01T12:00:00Z').toLocaleDateString('en-CA',{month:'short',timeZone:'UTC'});
   const palette=['#b72532','#e8aa39','#4c729b','#419479','#8970ad','#7f919f','#cf8167','#53667b'];
   const choices=(items,selected)=>items.map(([value,label])=>'<option value="'+E(value)+'"'+(selected===value?' selected':'')+'>'+E(label)+'</option>').join('');
   const average=x=>x.priced_jobs?cash(Math.round(x.quoted_work_cents/x.priced_jobs)):'—';
   const moneyValue=(title,val,note,id)=>'<div class="ops-money-stat"><small>'+E(title)+'</small>'+
    '<strong'+(id?' id="'+id+'"':'')+'>'+cash(val)+'</strong><span>'+E(note)+'</span></div>';
   setupEarnings=()=>{
    const root=document.querySelector('#ops-analytics');
    if(!root)return;
    const period=root.querySelector('#ops-period'),view=root.querySelector('#ops-chart-view'),
     style=root.querySelector('#ops-chart-style'),scope=root.querySelector('#ops-services-scope'),
     output=root.querySelector('#ops-chart-area');
    const activeMonths=()=>months.slice(-Math.min(months.length,Number(period.value)||1));
    const sum=key=>activeMonths().reduce((n,row)=>n+num(row[key]),0);
    const draw=()=>{
     const list=activeMonths(),monthsSet=new Set(list.map(x=>x.month));
     root.querySelector('#ops-quoted-done').textContent=cash(sum('quoted_work_cents'));
     root.querySelector('#ops-issued-sales').textContent=cash(sum('issued_sales_cents'));
     root.querySelector('#ops-cash-collected').textContent=cash(sum('received_cents'));
     root.querySelector('#ops-done-count').textContent=sum('completed_jobs')+' jobs completed';
     root.querySelector('#ops-period-caption').textContent=period.options[period.selectedIndex].text;
     style.closest('label').hidden=view.value!=='trend';scope.closest('label').hidden=view.value!=='services';
     if(view.value==='trend'){
      const keys=[['received_cents','Payments received'],['issued_sales_cents','Issued sales'],['quoted_work_cents','Completed work (quoted)']];
      const max=Math.max(1,...list.flatMap(x=>keys.map(([key])=>num(x[key]))));
      if(style.value==='line'){
       const lines=keys.map(([key,label],idx)=>{
        const coordinates=list.map((row,i)=>((42+(list.length===1?.5:i/(list.length-1))*510).toFixed(1))+','+
         (175-num(row[key])/max*148).toFixed(1)).join(' ');
        return '<polyline points="'+coordinates+'" fill="none" stroke="'+palette[idx]+'" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
       }).join('');
       output.innerHTML='<div class="ops-analytics-scroll"><svg viewBox="0 0 595 220" role="img" aria-label="Monthly trend for payments, issued sales and completed quoted work" class="ops-analytics-line">'+
        '<line x1="42" y1="175" x2="552" y2="175" stroke="#cdd6df"/>'+lines+
        list.map((row,i)=>'<text x="'+(42+(list.length===1?.5:i/(list.length-1))*510)+'" y="199" font-size="11" text-anchor="middle" fill="currentColor">'+E(fmtMonth(row.month))+'</text>').join('')+'</svg></div>'+
        '<div class="ops-analytics-legend">'+keys.map(([key,label],i)=>'<span><i style="background:'+palette[i]+'"></i>'+E(label)+'</span>').join('')+'</div>';
      }else{
       output.innerHTML='<div class="ops-trend-chart">'+list.map(row=>'<div class="ops-trend-group"><div class="ops-trend-bars">'+
        keys.map(([key,label],i)=>'<div class="ops-trend-bar" style="height:'+Math.max(2,Math.round(num(row[key])/max*170))+'px;background:'+palette[i]+'" title="'+E(label+': '+cash(row[key]))+'"></div>').join('')+
        '</div><span>'+E(fmtMonth(row.month))+'</span></div>').join('')+'</div>'+
        '<div class="ops-analytics-legend">'+keys.map(([key,label],i)=>'<span><i style="background:'+palette[i]+'"></i>'+E(label)+'</span>').join('')+'</div>';
      }
      output.insertAdjacentHTML('beforeend','<div class="ops-analytics-table">'+table(['Period','Completed value','Issued sales','Payments'],
       list.map(row=>'<tr><td>'+E(row.month)+'</td><td>'+cash(row.quoted_work_cents)+'</td><td>'+
        cash(row.issued_sales_cents)+'</td><td>'+cash(row.received_cents)+'</td></tr>'))+'</div>');
     }else if(view.value==='services'){
      const raw=scope.value==='pending'?pending.service_mix||[]:
       (e.service_months||[]).filter(item=>monthsSet.has(item.month));
      const grouped=new Map();
      for(const item of raw){
       const value=grouped.get(item.service)||{service:item.service,jobs:0,priced_jobs:0,quoted_work_cents:0};
       value.jobs+=item.jobs;value.priced_jobs+=item.priced_jobs||0;value.quoted_work_cents+=item.quoted_work_cents;
       grouped.set(item.service,value);
      }
      const arranged=[...grouped.values()].sort((x,y)=>y.quoted_work_cents-x.quoted_work_cents).slice(0,8);
      const total=arranged.reduce((n,row)=>n+num(row.quoted_work_cents),0);
      let position=0;
      const sections=arranged.filter(x=>x.quoted_work_cents>0).map((item,i)=>{
       const begin=position;position+=item.quoted_work_cents/Math.max(1,total)*100;
       return palette[i%palette.length]+' '+begin.toFixed(2)+'% '+position.toFixed(2)+'%';
      });
      output.innerHTML=arranged.length?
       '<div class="ops-service-analysis"><div class="ops-service-donut" role="img" aria-label="Proportion of total quoted value by service" style="background:conic-gradient('+
       (sections.length?sections.join(','):'#e1e6ec 0% 100%')+')"><span>'+cash(total)+'<small>Quoted total</small></span></div>'+
       '<div class="ops-service-values">'+arranged.map((item,i)=>'<div class="ops-service-value"><i style="background:'+palette[i%palette.length]+'"></i>'+
        '<span>'+E(item.service)+'<small>'+item.jobs+' jobs · Avg. '+average(item)+'</small></span><strong>'+cash(item.quoted_work_cents)+'</strong></div>').join('')+
       '</div></div>':'<p class="ops-muted">No priced services for this selection yet.</p>';
      output.insertAdjacentHTML('beforeend','<p class="ops-note">Quoted amounts exclude tax and are not necessarily collected payments.</p>');
     }else{
      const statusRows=pending.statuses||[],max=Math.max(1,...statusRows.map(x=>x.jobs));
      output.innerHTML='<h4>Open jobs by stage</h4><div class="ops-status-chart">'+statusRows.map((x,i)=>
       '<div class="ops-status-row"><span>'+E(x.status.replaceAll('_',' '))+'</span><div class="ops-status-track"><i style="width:'+
       (x.jobs/max*100).toFixed(2)+'%;background:'+palette[i%palette.length]+'"></i></div><strong>'+x.jobs+'</strong></div>').join('')+
       '</div><p class="ops-note">These are all open jobs, not limited to the selected earnings period. Cancelled and completed jobs are excluded.</p>';
     }
    };
    for(const ctrl of [period,view,style,scope])ctrl.addEventListener('change',draw);
    draw();
   };
   const recent=(e.recent_jobs||[]).slice(0,12);
   return '<section class="ops-card ops-earnings" id="ops-analytics"><div class="ops-section-head"><div><h3>Business performance</h3>'+
    '<p>Job values, invoices and payments — without mixing them together.</p></div></div>'+
    '<div class="ops-pending-head"><div><small>Open jobs · estimated value</small><strong>'+cash(pending.quoted_cents)+'</strong>'+
    '<span>'+num(pending.jobs)+' pending jobs · '+num(pending.priced_jobs)+' priced</span></div>'+
    '<p>All unfinished jobs, excluding cancelled work. Before tax. '+
    (pending.unpriced_jobs?num(pending.unpriced_jobs)+' jobs need pricing.':'All open jobs have a saved price.')+'</p></div>'+
    '<div class="ops-earnings-filters"><label>Period<select id="ops-period">'+choices([['1','This month'],['3','Last 3 months'],['12','Last 12 months']],'1')+'</select></label>'+
    '<span class="ops-earnings-period" id="ops-period-caption">This month</span></div>'+
    '<div class="ops-earnings-grid ops-earnings-summary">'+
    '<div><small>Completed work · quoted</small><strong id="ops-quoted-done">—</strong><span id="ops-done-count"></span></div>'+
    '<div><small>Issued sales · net credits</small><strong id="ops-issued-sales">—</strong><span>Invoices issued</span></div>'+
    '<div><small>Payments received</small><strong id="ops-cash-collected">—</strong><span>Money recorded</span></div></div>'+
    '<details class="ops-earnings-details"'+(name==='reports'?' open':'')+'><summary>Explore charts & job performance</summary>'+
    '<div class="ops-analytics-controls"><label>Show<select id="ops-chart-view">'+choices([['trend','Money over time'],['services','Services & average prices'],['pipeline','Pending job stages']],'trend')+'</select></label>'+
    '<label id="ops-chart-style-wrap">Chart<select id="ops-chart-style">'+choices([['bar','Bars'],['line','Line']],'bar')+'</select></label>'+
    '<label id="ops-chart-scope-wrap" hidden>Services<select id="ops-services-scope">'+choices([['completed','Completed'],['pending','Pending jobs']],'completed')+'</select></label></div>'+
    '<div id="ops-chart-area" class="ops-chart-area" role="region" aria-label="Business analysis charts"></div>'+
    '<details class="ops-record-history"><summary>Completed-job history</summary>'+
    (recent.length?table(['Completed','Service','Quoted price'],recent.map(x=>row([E(date(x.completed_at)),E(x.title.split(' — ')[0]),
      x.unit_cents===null?'Not priced':cash(x.unit_cents)]))):
     '<p class="ops-muted">Completed jobs will appear here as work is finished.</p>')+'</details>'+
    '</details></section>';
  })():'';

  const stats=name==='overview'
   ?metricGrid(priorityMetrics)+'<details class="ops-metrics-more"><summary>More business metrics</summary>'+metricGrid(additionalMetrics)+'</details>'
   :metricGrid([additionalMetrics[1],priorityMetrics[3],additionalMetrics[3],priorityMetrics[2]]);
  wrap(hero('Business intelligence',name==='overview'?'Command center':'Business performance',name==='overview'?'Your operations, priorities and cash flow in one place.':'Understand job progress, demand and business performance.','Live data')+stats+earnings+card('Job pipeline',pipeline,'Four clear stages. Draft and quoted jobs are combined; confirmed and scheduled jobs are combined.')+(name==='overview'?'<div class="ops-columns">'+card('Upcoming appointments',upcoming,'Your next confirmed bookings')+card('Most common services',services,'Based on work order titles')+'</div>':'')+(name==='reports'?card('Explore report details','<div class="phase2-filters"><label>Service search<input type="search" id="report-service-search" placeholder="Service name"></label><label>Minimum jobs<input type="number" min="0" step="1" id="report-min-jobs" placeholder="Any"></label><label>Appointments from<input type="date" id="report-from"></label><label>Appointments to<input type="date" id="report-to"></label><button type="button" id="report-clear" class="ops-btn secondary">Clear filters</button></div><p class="phase2-count" id="report-count" role="status"></p><div id="report-service-results"></div><h4>Upcoming appointments in date range</h4><div id="report-appointments"></div>','Filters apply to the detailed tables below, not to the summary KPI totals.'):''));setupEarnings();if(name==='overview'){
    const shortcuts=[['leads','Review requests','leads.view'],['jobs','Open jobs','leads.view'],['bookings','Open calendar','bookings.manage'],['dispatch','Assign a technician','dispatch.view']].filter(([id,title,permission])=>!permission||has(permission));
    if(shortcuts.length){
     const nav=document.createElement('nav');nav.className='ops-quick-links';nav.setAttribute('aria-label','Daily shortcuts');
     for(const [id,title] of shortcuts){const button=document.createElement('button');button.type='button';button.className='ops-btn secondary';button.textContent=title;button.onclick=()=>load(id);nav.append(button);}
     $('.ops .ops-grid')?.before(nav);
    }
   }
   if(name==='reports'){const drawReport=()=>{const q=$('#report-service-search').value.toLowerCase(),min=$('#report-min-jobs').value,from=$('#report-from').value,to=$('#report-to').value;const matching=data.byService.filter(s=>String(s.title).toLowerCase().includes(q)&&(!min||Number(s.jobs)>=Number(min))).sort((a,b)=>b.jobs-a.jobs);const appointments=data.upcoming.filter(b=>{const day=b.start_at?new Date(b.start_at).toISOString().slice(0,10):'';return (!from||(day&&day>=from))&&(!to||(day&&day<=to));});$('#report-count').textContent=matching.length+' service categories · '+appointments.length+' upcoming appointments';$('#report-service-results').innerHTML=table(['Service','Jobs'],matching.map(s=>row([E(s.title),E(s.jobs)])));$('#report-appointments').innerHTML=table(['Appointment','Customer / job'],appointments.map(b=>row([E(date(b.start_at)),E(b.customer_name||b.title)])));};for(const id of ['report-service-search','report-min-jobs','report-from','report-to']){$('#'+id).addEventListener('input',drawReport);$('#'+id).addEventListener('change',drawReport);}$('#report-clear').onclick=()=>{for(const id of ['report-service-search','report-min-jobs','report-from','report-to'])$('#'+id).value='';drawReport();};drawReport();}
 }
 if(name==='dispatch'){
  const assigned=data.orders.filter(o=>data.assignments.some(a=>a.work_order_id===o.id)).length;
  const rows=data.orders.map((o,i)=>{const names=data.assignments.filter(a=>a.work_order_id===o.id).map(a=>a.name).join(', ');return row(['<div class="ops-title">'+E(o.title)+'</div><div class="ops-muted">'+E([o.year,o.make,o.model].filter(Boolean).join(' '))+'</div>',E(o.customer_name||'Not linked'),status(o.status),E(date(o.start_at)||'Not scheduled'),names?pill(names,'good'):pill('Unassigned','warn'),'<button class="ops-btn secondary" data-ops-open="'+i+'" '+(!o.customer_id?'disabled':'')+'>Manage job</button>']);});
  wrap(hero('Field operations','Dispatch board','Keep jobs moving and make technician coverage visible.','Work queue')+'<div class="ops-grid ops-three">'+kpi('Open jobs',data.orders.length,'Not completed or cancelled')+kpi('Assigned',assigned,'Jobs with a technician')+kpi('Needs assignment',data.orders.length-assigned,'Jobs without a technician')+'</div>'+card('Active work orders','<div class="ops-toolbar"><p class="ops-note">Open a job to manage its schedule and technician assignment.</p><input class="ops-search" id="ops-dispatch-search" placeholder="Search jobs or customers" aria-label="Search dispatch jobs"></div><div class="phase2-filters"><label>Assignment<select id="dispatch-assignment"><option value="all">All jobs</option><option value="assigned">Assigned</option><option value="unassigned">Unassigned</option></select></label><label>Status<select id="dispatch-status"><option value="all">All statuses</option><option value="draft">Draft</option><option value="quoted">Quoted</option><option value="confirmed">Confirmed</option><option value="scheduled">Scheduled</option><option value="in_progress">In progress</option></select></label><label>Appointment from<input type="date" id="dispatch-from"></label><label>Appointment to<input type="date" id="dispatch-to"></label><button type="button" class="ops-btn secondary" id="dispatch-clear">Clear filters</button></div><p class="phase2-count" id="dispatch-count" role="status"></p><div id="ops-dispatch-table">'+table(['Job','Customer','Status','Appointment','Technician','Action'],rows)+'</div>','Jobs currently in your workflow'));
  const draw=()=>{const q=$('#ops-dispatch-search').value.toLowerCase();const assignment=$('#dispatch-assignment').value,st=$('#dispatch-status').value,from=$('#dispatch-from').value,to=$('#dispatch-to').value;const selected=data.orders.map((o,i)=>({o,i})).filter(({o})=>{const assigned=data.assignments.some(a=>a.work_order_id===o.id),day=o.start_at?new Date(o.start_at).toLocaleDateString('en-CA',{year:'numeric',month:'2-digit',day:'2-digit'}):'';return (assignment==='all'||(assignment==='assigned'&&assigned)||(assignment==='unassigned'&&!assigned))&&(st==='all'||o.status===st)&&(!from||(day&&day>=from))&&(!to||(day&&day<=to))&&[o.title,o.customer_name,o.status,o.make,o.model].join(' ').toLowerCase().includes(q);});$('#dispatch-count').textContent=selected.length+' of '+data.orders.length+' jobs';$('#ops-dispatch-table').innerHTML=table(['Job','Customer','Status','Appointment','Technician','Action'],selected.map(({o,i})=>{const names=data.assignments.filter(a=>a.work_order_id===o.id).map(a=>a.name).join(', ');return row(['<div class="ops-title">'+E(o.title)+'</div>',E(o.customer_name||'Not linked'),status(o.status),E(date(o.start_at)||'Not scheduled'),names?pill(names,'good'):pill('Unassigned','warn'),'<button class="ops-btn secondary" data-ops-open="'+i+'" '+(!o.customer_id?'disabled':'')+'>Manage job</button>']);}));document.querySelectorAll('[data-ops-open]').forEach(b=>b.onclick=run(async()=>{const target=data.orders[Number(b.dataset.opsOpen)];crmReturnCustomerId=target.customer_id;crmReturnJobId=target.id;crmActiveStep='job';await load('customers');}));};$('#ops-dispatch-search').oninput=draw;for(const id of ['dispatch-assignment','dispatch-status','dispatch-from','dispatch-to'])$('#'+id).onchange=draw;$('#dispatch-clear').onclick=()=>{$('#ops-dispatch-search').value='';for(const id of ['dispatch-from','dispatch-to'])$('#'+id).value='';for(const id of ['dispatch-assignment','dispatch-status'])$('#'+id).value='all';draw();};draw();
  if(has('leads.edit')&&data.staff.length){
   const selectStaff='<label class="ops-field">Technician<select name="user_id">'+data.staff.map(s=>'<option value="'+E(s.id)+'">'+E(s.name)+'</option>').join('')+'</select></label>';
   const selectJob='<label class="ops-field">Work order<select name="id">'+data.orders.map(o=>'<option value="'+E(o.id)+'">'+E(o.title)+' — '+E(o.customer_name||'Customer')+'</option>').join('')+'</select></label>';
   $('.ops').insertAdjacentHTML('beforeend',card('Assign a technician','<form id="ops-assign" class="ops-form">'+selectJob+selectStaff+actions('<button class="ops-btn">Assign technician</button>')+'</form>','Assign an active team member to a work order.'));
   $('#ops-assign').onsubmit=run(async e=>{await api('admin/crm',{action:'assign',...fields(e.target)},'POST');await load('dispatch');});
  }
 }
 if(name==='inventory'){
  const low=data.items.filter(i=>i.quantity<=i.reorder_level).length;
  const entries=data.items.map(i=>row(['<div class="ops-title">'+E(i.name)+'</div><div class="ops-muted">'+E(i.sku)+'</div>','<strong>'+E(i.quantity)+'</strong>',E(i.reorder_level),cash(i.unit_cost_cents),pill(i.quantity<=i.reorder_level?'Reorder':'In stock',i.quantity<=i.reorder_level?'warn':'good')]));
  const add=has('leads.edit')?card('Add stock item','<form id="ops-inventory-add" class="ops-form">'+field('SKU','sku','text','','required maxlength="80"')+field('Item name','name','text','','required maxlength="150"')+field('Starting quantity','quantity','number','0','required min="0" step="1"')+field('Reorder level','reorder_level','number','3','required min="0" step="1"')+field('Unit cost (CAD)','cost','number','0','required min="0" step="0.01"')+actions('<button class="ops-btn">Add item</button>')+'</form>','Track new parts and consumables'):'';
  wrap(hero('Stock management','Inventory & supplies','Track stock levels, costs and reorder alerts without spreadsheets.','Stock control')+'<div class="ops-grid ops-three">'+kpi('Tracked items',data.items.length,'Products in catalogue')+kpi('Low-stock items',low,'Needs replenishment')+kpi('Usage records',data.usage.length,'Recent material allocations')+'</div>'+card('Stock catalogue','<div class="phase2-filters"><label>Search stock<input type="search" id="inventory-search" placeholder="Product or SKU"></label><label>Stock level<select id="inventory-level"><option value="all">All stock</option><option value="low">Low stock</option><option value="out">Out of stock</option><option value="available">In stock</option></select></label><label>Sort by<select id="inventory-sort"><option value="name">Name A–Z</option><option value="quantity">Lowest quantity</option><option value="cost">Highest unit cost</option></select></label><button type="button" class="ops-btn secondary" id="inventory-clear">Clear filters</button></div><p class="phase2-count" id="inventory-count" role="status"></p><div id="inventory-results"></div>','Live inventory balances')+add);
  const drawInventory=()=>{const q=$('#inventory-search').value.toLowerCase(),level=$('#inventory-level').value,sort=$('#inventory-sort').value;const filtered=data.items.filter(i=>[i.name,i.sku].join(' ').toLowerCase().includes(q)&&(level==='all'||(level==='low'&&i.quantity<=i.reorder_level)||(level==='out'&&i.quantity===0)||(level==='available'&&i.quantity>i.reorder_level))).sort((a,b)=>sort==='quantity'?a.quantity-b.quantity:sort==='cost'?b.unit_cost_cents-a.unit_cost_cents:String(a.name).localeCompare(String(b.name)));$('#inventory-count').textContent=filtered.length+' of '+data.items.length+' items';$('#inventory-results').innerHTML=table(['Product / SKU','On hand','Reorder at','Unit cost','Availability'],filtered.map(i=>row(['<div class="ops-title">'+E(i.name)+'</div><div class="ops-muted">'+E(i.sku)+'</div>','<strong>'+E(i.quantity)+'</strong>',E(i.reorder_level),cash(i.unit_cost_cents),pill(i.quantity<=i.reorder_level?'Reorder':'In stock',i.quantity<=i.reorder_level?'warn':'good')])));};for(const id of ['inventory-search','inventory-level','inventory-sort']){$('#'+id).addEventListener('input',drawInventory);$('#'+id).addEventListener('change',drawInventory);}$('#inventory-clear').onclick=()=>{$('#inventory-search').value='';$('#inventory-level').value='all';$('#inventory-sort').value='name';drawInventory();};drawInventory();
  if($('#ops-inventory-add'))$('#ops-inventory-add').onsubmit=run(async e=>{const d=fields(e.target);await api('admin/operations',{action:'inventory_item',sku:d.sku,name:d.name,quantity:Number(d.quantity),reorder_level:Number(d.reorder_level),unit_cost_cents:Math.round(Number(d.cost)*100)},'POST');await load('inventory');});
  if(has('leads.edit')&&data.items.length){
   const crm=await api('admin/crm?view=active');
   const jobs=crm.orders.filter(o=>!['completed','cancelled'].includes(o.status));
   const itemOptions=data.items.filter(i=>i.quantity>0).map(i=>[i.id,i.name+' ('+i.quantity+' available)']);
   if(jobs.length&&itemOptions.length){
    $('.ops').insertAdjacentHTML('beforeend',card('Record parts used','<form id="ops-stock-use" class="ops-form">'+choice('Inventory item','item_id',itemOptions)+choice('Work order','work_order_id',jobs.map(o=>[o.id,o.title]))+field('Quantity used','quantity','number','1','required min="1" step="1"')+actions('<button class="ops-btn">Record usage</button>')+'</form>','Stock is deducted when you record usage against a work order.'));
    $('#ops-stock-use').onsubmit=run(async e=>{const d=fields(e.target);await api('admin/operations',{action:'inventory_use',...d,quantity:Number(d.quantity)},'POST');await load('inventory');});
   }
  }
 }
 if(name==='communications'){
  const rows=data.map(d=>row(['<div class="ops-title">'+E(d.customer_name||'Customer')+'</div>',pill(d.channel,'info'),E(pretty(d.template_key)),status(d.status),E(date(d.created_at))]));
  wrap(hero('Customer experience','Communications center','Create and organize customer messages before sending.','Draft only')+'<div class="ops-grid ops-three">'+kpi('Saved messages',data.length,'All saved message records')+kpi('Drafts',data.filter(d=>d.status==='draft').length,'Not sent')+kpi('Channels',2,'Email and SMS templates')+'</div>'+'<div class="ops-highlight">Messages are saved as drafts only. No email or SMS is sent from this page.</div>'+card('Message history','<div class="phase2-filters"><label>Search messages<input type="search" id="messages-search" placeholder="Customer or template"></label><label>Channel<select id="messages-channel"><option value="all">All channels</option><option value="email">Email</option><option value="sms">SMS</option></select></label><label>Status<select id="messages-status"><option value="all">All statuses</option><option value="draft">Draft</option><option value="sent">Sent</option><option value="failed">Failed</option></select></label><label>From<input type="date" id="messages-from"></label><label>To<input type="date" id="messages-to"></label><button type="button" id="messages-clear" class="ops-btn secondary">Clear filters</button></div><p class="phase2-count" id="messages-count" role="status"></p><div id="messages-results"></div>','Saved customer communications; no messages are sent by filtering'));
  const drawMessages=()=>{const q=$('#messages-search').value.toLowerCase(),channel=$('#messages-channel').value,statusFilter=$('#messages-status').value,from=$('#messages-from').value,to=$('#messages-to').value;const filtered=data.filter(d=>{const day=d.created_at?new Date(d.created_at).toISOString().slice(0,10):'';return [d.customer_name,d.template_key,d.channel].join(' ').toLowerCase().includes(q)&&(channel==='all'||d.channel===channel)&&(statusFilter==='all'||d.status===statusFilter)&&(!from||(day&&day>=from))&&(!to||(day&&day<=to));});$('#messages-count').textContent=filtered.length+' of '+data.length+' messages';$('#messages-results').innerHTML=table(['Customer','Channel','Template','Status','Created'],filtered.map(d=>row(['<div class="ops-title">'+E(d.customer_name||'Customer')+'</div>',pill(d.channel,'info'),E(pretty(d.template_key)),status(d.status),E(date(d.created_at))])));};for(const id of ['messages-search','messages-channel','messages-status','messages-from','messages-to']){$('#'+id).addEventListener('input',drawMessages);$('#'+id).addEventListener('change',drawMessages);}$('#messages-clear').onclick=()=>{$('#messages-search').value='';for(const id of ['messages-from','messages-to'])$('#'+id).value='';for(const id of ['messages-channel','messages-status'])$('#'+id).value='all';drawMessages();};drawMessages();
  const automation=await api('admin/operations?view=automation');
  const automationPanel=document.createElement('section');automationPanel.className='ops-card';
  automationPanel.innerHTML='<h3>Automation controls</h3><p class="ops-note">All rules start disabled. Run manually to create drafts for review. No automatic sending or scheduling is active.</p>'+automation.rules.map(rule=>'<form class="ops-form" data-automation-kind="'+E(rule.kind)+'"><h4 class="ops-wide">'+E(pretty(rule.kind))+'</h4><label>Enabled<select name="enabled"><option value="0"'+(!rule.enabled?' selected':'')+'>Off</option><option value="1"'+(rule.enabled?' selected':'')+'>On (drafts only)</option></select></label><label>Channel<select name="channel"><option value="email"'+(rule.channel==='email'?' selected':'')+'>Email</option><option value="sms"'+(rule.channel==='sms'?' selected':'')+'>SMS</option></select></label><label>Hours '+(rule.kind==='appointment_reminder'?'before appointment':'after record creation')+'<input name="lead_hours" type="number" min="1" max="720" required value="'+E(rule.lead_hours)+'"></label><div class="ops-wide ops-row-actions"><button class="ops-btn" type="submit">Save rule</button><button class="ops-btn secondary" type="button" data-automation-generate="'+E(rule.kind)+'">Generate drafts</button></div></form>').join('')+'<p class="ops-note">Generated draft history: '+automation.runs.length+' recent records. Repeat runs skip already-generated source records.</p>';
  automationPanel.dataset.communicationSettings='true';
  automationPanel.innerHTML='<h3>Communication settings</h3><p class="ops-note">These are saved preferences, not a one-time setup. Return here whenever you need to change them. Saving a setting does not send a message.</p><div class="ops-highlight"><strong>Delivery status:</strong> Customer email and SMS sending is disabled. No background automation runs. Rules below only generate drafts when you click Generate drafts.</div><h4>Reminder and follow-up rules</h4><p class="ops-note">Choose the channel and timing for each rule. Turning a rule on permits manual draft generation; it does not schedule or send messages.</p>'+automation.rules.map(rule=>'<form class="ops-form" data-automation-kind="'+E(rule.kind)+'"><h4 class="ops-wide">'+E(pretty(rule.kind))+'</h4><label>Draft generation<select name="enabled"><option value="0"'+(!rule.enabled?' selected':'')+'>Disabled</option><option value="1"'+(rule.enabled?' selected':'')+'>Enabled — manual drafts only</option></select></label><label>Preferred channel<select name="channel"><option value="email"'+(rule.channel==='email'?' selected':'')+'>Email</option><option value="sms"'+(rule.channel==='sms'?' selected':'')+'>SMS</option></select></label><label>Hours '+(rule.kind==='appointment_reminder'?'before appointment':'after record creation')+'<input name="lead_hours" type="number" min="1" max="720" required value="'+E(rule.lead_hours)+'"></label><div class="ops-wide ops-row-actions"><button class="ops-btn" type="submit">Save settings</button><button class="ops-btn secondary" type="button" data-automation-generate="'+E(rule.kind)+'">Generate drafts now</button></div></form>').join('')+'<h4>Delivery and safety</h4><p class="ops-note">Sending: disabled. Consent: must be confirmed before a draft is marked ready. Duplicate draft prevention: active for each automation rule and source record.</p><h4>Activity</h4><p class="ops-note">'+automation.runs.length+' recent generated draft records. Review drafts under Message history.</p><h4>Future communication settings</h4><p class="ops-note">Sender identity and reply-to address, SMS sender number, business hours and quiet hours, timezone, unsubscribe management, delivery retries, provider credentials, invoice attachment defaults and notification preferences will require additional backend implementation before they can be configured here.</p>';
  const settingsHost=document.createElement('section');
  settingsHost.className='ops-card';settingsHost.dataset.communicationSettingsHost='true';
  settingsHost.innerHTML='<div class="ops-section-head"><h3>Communication settings</h3></div>';
  settingsHost.append(automationPanel);
  $('.ops').append(settingsHost);
  automationPanel.querySelectorAll('[data-automation-kind]').forEach(form=>{form.onsubmit=run(async e=>{const f=e.currentTarget;await api('admin/operations',{action:'automation_rule',kind:f.dataset.automationKind,enabled:f.elements.enabled.value==='1',channel:f.elements.channel.value,lead_hours:Number(f.elements.lead_hours.value)},'POST');msg('Automation settings saved. No messages sent.');});});
  automationPanel.querySelectorAll('[data-automation-generate]').forEach(button=>{button.onclick=run(async()=>{if(!confirm('Generate unsent drafts for eligible customers?'))return;const result=await api('admin/operations',{action:'automation_generate_drafts',kind:button.dataset.automationGenerate},'POST');await load('communications');msg(result.created+' drafts generated; '+result.skipped+' skipped. No messages sent.');});});
  const history=$('#messages-results');
  if(history){
   const editor=document.createElement('div');editor.className='ops-card';editor.innerHTML='<h3>Review saved messages</h3><p class="ops-note">Saving or marking ready does not send anything.</p><label>Choose draft<select id="message-edit-id"><option value="">Select message</option>'+data.filter(d=>['draft','ready'].includes(d.status)).map(d=>'<option value="'+E(d.id)+'">'+E((d.customer_name||'Customer')+' · '+d.channel)+'</option>').join('')+'</select></label><form id="message-edit-form" class="ops-form" hidden><label class="ops-field">Channel<select name="channel"><option value="email">Email</option><option value="sms">SMS</option></select></label><label class="ops-field ops-wide">Subject<input name="subject" maxlength="180"></label><label class="ops-field ops-wide">Message<textarea name="message" required maxlength="3000" rows="7"></textarea></label><label class="ops-field ops-wide">Linked invoice ID<input name="invoice_id" readonly></label><label class="ops-field ops-wide"><input type="checkbox" name="consent"> Customer consent verified</label><div class="ops-wide ops-row-actions"><button class="ops-btn" type="submit" name="next_status" value="draft">Save draft</button><button class="ops-btn secondary" type="submit" name="next_status" value="ready">Mark ready (no sending)</button></div></form>';
   history.after(editor);const select=$('#message-edit-id'),f=$('#message-edit-form');
   select.onchange=()=>{const record=data.find(d=>d.id===select.value);f.hidden=!record;if(!record)return;let payload={};try{payload=JSON.parse(record.payload_json||'{}');}catch{}f.elements.channel.value=record.channel;f.elements.subject.value=payload.subject||'';f.elements.message.value=payload.message||'';f.elements.invoice_id.value=payload.invoice_id||'';f.elements.consent.checked=record.consent_recorded===1;};
   f.onsubmit=run(async e=>{const status=e.submitter?.value==='ready'?'ready':'draft';if(status==='ready'&&!f.elements.consent.checked)throw Error('Verify customer consent first.');await api('admin/operations',{action:'communication_update',id:select.value,channel:f.elements.channel.value,subject:f.elements.subject.value,message:f.elements.message.value,invoice_id:f.elements.invoice_id.value,status,consent_recorded:f.elements.consent.checked},'POST');await load('communications');msg('Message saved. No email or SMS sent.');});
  }
  const deliveryPreview=document.createElement('section');
  deliveryPreview.className='ops-card';
  deliveryPreview.innerHTML='<h3>Delivery preview</h3><p class="ops-note">Review customer details and message readiness. Sending is disabled.</p><label>Saved message<select id="delivery-preview-select"><option value="">Choose a message</option>'+data.map(d=>'<option value="'+E(d.id)+'">'+E((d.customer_name||'Customer')+' · '+d.channel+' · '+d.status)+'</option>').join('')+'</select></label><div id="delivery-preview-output" role="status"></div>';
  document.querySelector('#messages-results')?.after(deliveryPreview);
  $('#delivery-preview-select').onchange=run(async()=>{
   const id=$('#delivery-preview-select').value,out=$('#delivery-preview-output');
   if(!id){out.innerHTML='';return;}
   const p=await api('admin/operations',{action:'communication_delivery_preview',id},'POST');
   const checks=Object.entries(p.checks).map(([name,pass])=>'<li>'+E(name)+': '+(pass?'Pass':'Needs attention')+'</li>').join('');
   out.innerHTML='<p><strong>Customer:</strong> '+E(p.customer_name)+'</p><p><strong>Channel:</strong> '+E(p.channel)+'</p><p><strong>Recipient:</strong> '+E(p.destination||'Missing')+'</p><p><strong>Subject:</strong> '+E(p.subject)+'</p><pre class="ops-message-preview">'+E(p.message)+'</pre><p><strong>Attempts:</strong> '+E(p.attempts)+'</p><ul>'+checks+'</ul>'+(p.invoice_id?'<a class="ops-btn secondary" href="/api/admin/invoice-pdf?id='+encodeURIComponent(p.invoice_id)+'" target="_blank" rel="noopener">Preview linked invoice PDF</a>':'')+'<p class="ops-note">No email or SMS will be sent.</p>';
  });
  const library=await api('admin/message-templates');
  const vars=library.parameters;
  const messageCategories=[["all","All messages"],["new_customer","New customers"],["estimates","Estimates"],["booking","Bookings"],["service_updates","Service updates"],["invoices","Invoices"],["payments","Payments"],["issues","Issues & delays"],["follow_ups","Follow-ups & reviews"],["marketing","Marketing"],["other","Other"]];
  const categoryLabel=id=>messageCategories.find(x=>x[0]===id)?.[1]||'Other';
  const tplOptions=library.templates.map(t=>[t.id,categoryLabel(t.category)+' · '+t.name+' · '+t.channel.toUpperCase()]);
  const parameterGroups=[
   {title:'Customer details',icon:'👤',items:[['customer_name','Customer Name'],['customer_email','Customer Email'],['customer_phone','Customer Phone']]},
   {title:'Job & appointment',icon:'🗓',items:[['job_title','Job Title'],['job_price','Job Price'],['service_location','Service Location'],['appointment_date','Appointment Date'],['appointment_time','Appointment Time'],['vehicle','Vehicle']]},
   {title:'Invoices & payments',icon:'🧾',items:[['invoice_number','Invoice Number'],['invoice_total','Invoice Total'],['invoice_balance','Outstanding Balance']]},
   {title:'Business',icon:'🏢',items:[['company_name','Company Name']]}
  ];
  const variableHelp='<div class="ops-parameter-picker"><div class="ops-parameter-header"><div><strong>Insert customer or job details</strong><p>Click a field below. We’ll add it to your message and fill in the real details when you choose a customer.</p></div><span class="ops-parameter-hint">Click to insert</span></div><div class="ops-parameter-groups">'+parameterGroups.map(g=>'<section class="ops-parameter-group"><h4><span aria-hidden="true">'+g.icon+'</span> '+E(g.title)+'</h4><div class="ops-token-grid">'+g.items.filter(item=>vars.includes(item[0])).map(item=>'<button type="button" class="ops-token" data-ops-token="'+E(item[0])+'" aria-label="Insert '+E(item[1])+'"><span>'+E(item[1])+'</span><span class="ops-token-add" aria-hidden="true">+</span></button>').join('')+'</div></section>').join('')+'</div><p class="ops-parameter-tip">Tip: Click inside your message where you want the detail to appear, then choose a field above.</p></div>';
  $('.ops').insertAdjacentHTML('beforeend',card('Reusable message templates','<div class="ops-category-bar">'+messageCategories.map(([id,label])=>'<button type="button" class="ops-category-chip" data-template-category="'+id+'">'+E(label)+'</button>').join('')+'</div><div class="ops-toolbar"><p class="ops-note">Create a template once. Merge fields personalize it for every customer.</p><span class="ops-pill info">'+library.templates.length+' templates</span></div>'+table(['Template','Category','Channel','Subject','Action'],library.templates.map((t,i)=>row(['<strong>'+E(t.name)+'</strong>',E(categoryLabel(t.category)),pill(t.channel,'info'),E(t.subject||'—'),'<button type="button" class="ops-btn secondary" data-ops-edit-tpl="'+i+'">Edit</button>'])))+(has('leads.edit')?'<form id="ops-template-form" class="ops-form">'+field('Template name','name','text','','required maxlength="100"')+choice('Channel','channel',[['email','Email'],['sms','SMS']])+choice('Category','category',messageCategories.filter(x=>x[0]!=='all'))+field('Email subject','subject')+'<label class="ops-field ops-wide">Message body<textarea name="body" required maxlength="5000" rows="6" placeholder="Hi {{customer_name}}, your {{job_title}} is confirmed…"></textarea></label><input type="hidden" name="id" value=""><div class="ops-wide"><p class="ops-note">Choose the information you want to add. No codes to memorize.</p>'+variableHelp+'</div>'+actions('<button class="ops-btn">Save template</button><button type="button" class="ops-btn secondary" id="ops-template-clear">New template</button><button type="button" class="ops-btn secondary" id="ops-template-delete" hidden>Delete template</button>')+'</form>':'') ,'Personalize messages without rewriting them every time.'));
  document.querySelectorAll('[data-template-category]').forEach(chip=>chip.onclick=()=>{
   const selected=chip.dataset.templateCategory;
   document.querySelectorAll('[data-template-category]').forEach(x=>x.classList.toggle('is-active',x===chip));
   const grid=chip.closest('.ops-category-bar').parentElement.querySelector('table');
   if(grid)for(const tr of grid.tBodies[0].rows)tr.hidden=selected!=='all'&&tr.cells[1]?.textContent.trim()!==categoryLabel(selected);
  });
  if($('#ops-template-form')){
   const form=$('#ops-template-form'),clear=()=>{form.reset();form.elements.id.value='';$('#ops-template-delete').hidden=true;};
   document.querySelectorAll('[data-ops-edit-tpl]').forEach(b=>b.onclick=()=>{const t=library.templates[Number(b.dataset.opsEditTpl)];for(const key of ['id','name','channel','subject','body','category'])form.elements[key].value=t[key]||'';$('#ops-template-delete').hidden=false;form.scrollIntoView({behavior:'smooth',block:'center'});});
   document.querySelectorAll('[data-ops-token]').forEach(b=>b.onclick=()=>{const ta=form.elements.body,token='{{'+b.dataset.opsToken+'}}',p=ta.selectionStart??ta.value.length;ta.value=ta.value.slice(0,p)+token+ta.value.slice(ta.selectionEnd??p);ta.focus();ta.setSelectionRange(p+token.length,p+token.length);});
   $('#ops-template-clear').onclick=clear;
   $('#ops-template-delete').onclick=run(async()=>{if(!form.elements.id.value||!confirm('Delete this template?'))return;await api('admin/message-templates',{action:'delete',id:form.elements.id.value},'POST');await load('communications');});
   form.onsubmit=run(async e=>{await api('admin/message-templates',{action:'save',...fields(e.target)},'POST');await load('communications');});
  }
  if(has('leads.edit')){
   const crm=await api('admin/crm?view=active');
   if(crm.customers.length){
    const finance=await api('admin/finance');
    const recent=finance.invoices.slice().sort((a,b)=>b.created_at-a.created_at).slice(0,100);
    const renderInvoices=q=>{const filtered=recent.filter(i=>{const customer=crm.customers.find(x=>x.id===i.customer_id);return [customer?.name,'FX-'+i.id.slice(0,8),i.id].join(' ').toLowerCase().includes(q.toLowerCase());});$('#ops-recent-invoices').innerHTML=table(['Customer','Invoice','Amount','Created','Preview'],filtered.map(i=>row([E(crm.customers.find(x=>x.id===i.customer_id)?.name||'Customer'),'<strong>FX-'+E(i.id.slice(0,8).toUpperCase())+'</strong>',cash(i.total_cents),E(date(i.created_at)),'<a class="ops-btn secondary" href="/api/admin/invoice-pdf?id='+encodeURIComponent(i.id)+'" target="_blank" rel="noopener">View PDF</a>'])));};
    $('.ops').insertAdjacentHTML('beforeend',card('Recent invoices','<div class="ops-toolbar"><input class="ops-search" id="ops-invoice-search" type="search" placeholder="Search customer or invoice number" aria-label="Search recent invoices"><span class="ops-pill neutral">Recent 100</span></div><div id="ops-recent-invoices"></div>','Preview invoices without downloading. Select an invoice in the composer to link it to a draft.'));
    $('#ops-invoice-search').oninput=e=>renderInvoices(e.target.value);renderInvoices('');
    const templates=[['appointment_confirmation','Appointment Confirmation'],['appointment_reminder','Appointment Reminder'],['estimate_followup','Estimate Follow-up'],['service_completed','Service Completed'],['custom','Custom Message']];
    const customerOptions=crm.customers.map(x=>[x.id,x.name]);
    const formBody='<form id="ops-draft-form" class="ops-form">'+choice('Customer','customer_id',customerOptions)+choice('Channel','channel',[['email','Email'],['sms','SMS']])+choice('Message type','template_key',templates)+choice('Saved template','saved_template',[['','Write a custom message'],...tplOptions])+'<label class="ops-field ops-wide">Email subject<input name="subject" maxlength="180" placeholder="Subject for email messages"></label><label class="ops-field ops-wide">Personalized message<textarea name="message" required maxlength="3000" rows="6" placeholder="Select a template or write your own message…"></textarea></label><label class="ops-field ops-wide">Attach existing invoice (optional)<select name="invoice_id" id="ops-invoice-select"><option value="">No invoice</option></select></label><div class="ops-wide" id="ops-invoice-preview"></div>'+actions('<button class="ops-btn">Save personalized draft</button>')+'</form>';
    $('.ops').insertAdjacentHTML('beforeend',card('Compose a customer message',formBody,'Choose a customer, apply a template and select their invoice if needed.'));
    const f=$('#ops-draft-form'),lookup=(key)=>crm.customers.find(x=>x.id===f.elements.customer_id.value)?.[key]||'';
    const invoiceChoices=()=>{const matches=finance.invoices.filter(x=>x.customer_id===f.elements.customer_id.value);$('#ops-invoice-select').innerHTML='<option value="">No invoice</option>'+matches.map(x=>'<option value="'+E(x.id)+'">FX-'+E(x.id.slice(0,8).toUpperCase())+' · '+cash(x.total_cents)+'</option>').join('');$('#ops-invoice-preview').innerHTML='';};
    const invoicePreview=()=>{const id=f.elements.invoice_id.value;$('#ops-invoice-preview').innerHTML=id?'<a class="ops-btn secondary" href="/api/admin/invoice-pdf?id='+encodeURIComponent(id)+'" target="_blank" rel="noopener">Preview invoice PDF</a>':'';};
    const merge=(body)=>{const customer=crm.customers.find(x=>x.id===f.elements.customer_id.value)||{},invoice=finance.invoices.find(x=>x.id===f.elements.invoice_id.value),job=crm.orders.find(x=>x.id===invoice?.work_order_id)||crm.orders.find(x=>x.customer_id===customer.id),booking=crm.bookings.find(x=>x.id===job?.booking_id),vehicle=crm.vehicles.find(x=>x.id===job?.vehicle_id);
     const fieldsMap={customer_name:customer.name,customer_email:customer.email,customer_phone:customer.phone,service_location:[customer.address,customer.city,customer.postal_code].filter(Boolean).join(', '),job_title:job?.title,job_price:invoice?cash(invoice.total_cents):'',invoice_number:invoice?'FX-'+invoice.id.slice(0,8).toUpperCase():'',invoice_total:invoice?cash(invoice.total_cents):'',invoice_balance:invoice?cash(Math.max(0,invoice.total_cents-finance.payments.filter(p=>p.invoice_id===invoice.id&&p.status==='received').reduce((s,p)=>s+p.amount_cents,0))):'',appointment_date:booking?new Date(booking.start_at).toLocaleDateString('en-CA'):'',appointment_time:booking?new Date(booking.start_at).toLocaleTimeString('en-CA',{hour:'numeric',minute:'2-digit'}):'',vehicle:vehicle?[vehicle.year,vehicle.make,vehicle.model].filter(Boolean).join(' '):'',company_name:'FxMyRide'};
     const missing=[];const text=body.replace(/{{\s*([a-z_]+)\s*}}/g,(all,key)=>{const v=fieldsMap[key];if(v===undefined||v===null||v===''){missing.push(key);return all;}return String(v);});return {text,missing};};
    const apply=()=>{const t=library.templates.find(x=>x.id===f.elements.saved_template.value);if(!t)return;f.elements.channel.value=t.channel;const rendered=merge(t.body);f.elements.message.value=rendered.text;const subj=merge(t.subject||'');f.elements.subject.value=subj.text;const missing=[...new Set([...rendered.missing,...subj.missing])];$('#ops-merge-note').textContent=missing.length?'Missing values: '+missing.join(', '):'Template personalized successfully.';};
    f.insertAdjacentHTML('beforeend','<p class="ops-note ops-wide" id="ops-merge-note" role="status"></p>');
    f.elements.customer_id.onchange=()=>{invoiceChoices();apply();};
    f.elements.invoice_id.onchange=()=>{invoicePreview();apply();};
    f.elements.saved_template.onchange=apply;
    invoiceChoices();
    f.onsubmit=run(async e=>{const d=fields(e.target);if(/{{\s*[a-z_]+\s*}}/.test(d.message+' '+d.subject))throw Error('Fill in missing template parameters before saving.');await api('admin/operations',{action:'communication_draft',customer_id:d.customer_id,channel:d.channel,template_key:d.template_key,message:d.message,subject:d.subject,invoice_id:d.invoice_id},'POST');await load('communications');});
   }
  }
 }
 return;
}
if(name==='jobs'){
 if(!document.querySelector('#ops-styles')){const l=document.createElement('link');l.id='ops-styles';l.rel='stylesheet';l.href='/operations.css?v=saas-20261030';document.head.append(l);}
 const [crm,finance]=await Promise.all([api('admin/crm?view=active'),api('admin/finance')]),orders=crm.orders||[],customers=crm.customers||[],vehicles=crm.vehicles||[],assignments=crm.assignments||[],bookings=crm.bookings||[];
 const stages={planning:['draft','quoted'],scheduled:['confirmed','scheduled'],progress:['in_progress'],completed:['completed']};
 const stage=o=>Object.entries(stages).find(([,states])=>states.includes(o.status))?.[0]||'other';
 const label={planning:'New & Quoted',scheduled:'Confirmed & Scheduled',progress:'In Progress',completed:'Completed',other:'Cancelled / Other'};
 const kind={planning:'neutral',scheduled:'info',progress:'warn',completed:'good',other:'danger'};
 const badge=o=>'<span class="ops-pill '+kind[stage(o)]+'"><span class="ops-dot"></span>'+label[stage(o)]+'</span>';
 const counts=Object.fromEntries(Object.keys(stages).map(s=>[s,orders.filter(o=>stage(o)===s).length]));
 panel('<div class="ops">'+
 '<header class="ops-hero"><div><div class="ops-eyebrow">Service operations</div><h2>Jobs & work orders</h2><p>Everything from initial quote to completed service, organized in one clear workspace.</p></div><span class="ops-pill info">Work management</span></header>'+
 '<div class="ops-pipeline">'+Object.entries(counts).map(([s,n])=>'<div class="ops-stage '+(s==='planning'?'new':s==='completed'?'done':s)+'"><strong>'+n+'</strong><span>'+label[s]+'</span></div>').join('')+'</div>'+
 '<section class="ops-card"><div class="ops-section-head"><div><h3>All work orders</h3><p>Find jobs, view assignments and open the customer workspace.</p></div><span class="ops-pill neutral" id="jobs-count"></span></div>'+
 '<div class="ops-toolbar"><input class="ops-search" id="jobs-search" aria-label="Search jobs" placeholder="Search job, customer or vehicle"><label class="ops-field">Stage<select id="jobs-status"><option value="">All stages</option>'+Object.entries(label).map(([s,t])=>'<option value="'+s+'">'+t+'</option>').join('')+'</select></label></div><div class="phase2-filters"><label>From<input type="date" id="jobs-from"></label><label>To<input type="date" id="jobs-to"></label><label>Date field<select id="jobs-date-field"><option value="created">Created</option><option value="appointment">Appointment</option></select></label><label>Minimum value ($)<input type="number" min="0" id="jobs-min"></label><label>Maximum value ($)<input type="number" min="0" id="jobs-max"></label><button class="ops-btn secondary" id="jobs-reset" type="button">Clear filters</button></div><div id="jobs-list"></div></section></div>');
 const draw=()=>{const q=$('#jobs-search').value.toLowerCase(),s=$('#jobs-status').value,rows=orders.filter(o=>{const customer=customers.find(c=>c.id===o.customer_id),v=vehicles.find(v=>v.id===o.vehicle_id);const b=bookings.find(b=>b.id===o.booking_id),when=$('#jobs-date-field').value==='appointment'?b?.start_at:o.created_at,day=when?new Date(when).toISOString().slice(0,10):'',from=$('#jobs-from').value,to=$('#jobs-to').value,min=$('#jobs-min').value,max=$('#jobs-max').value,value=finance.invoices.filter(i=>i.work_order_id===o.id&&['sent','paid','issued'].includes(i.status)).reduce((n,i)=>n+Math.max(0,i.total_cents-(i.credited_cents||0)),0)/100;return (!s||stage(o)===s)&&(!from||(day&&day>=from))&&(!to||(day&&day<=to))&&(!min||value>=Number(min))&&(!max||value<=Number(max))&&[o.title,o.description,customer?.name,customer?.phone,v?.make,v?.model].join(' ').toLowerCase().includes(q);});
 $('#jobs-count').textContent=rows.length+' / '+orders.length+' jobs';
 $('#jobs-list').innerHTML=rows.length?'<div class="ops-table-wrap"><table><thead><tr><th>Work order</th><th>Customer</th><th>Vehicle</th><th>Stage</th><th>Technician</th><th>Appointment</th><th>Issued invoices</th><th>Created</th><th>Action</th></tr></thead><tbody>'+rows.map((o,i)=>{const customer=customers.find(c=>c.id===o.customer_id),v=vehicles.find(v=>v.id===o.vehicle_id),b=bookings.find(b=>b.id===o.booking_id);return '<tr><td><div class="ops-title">'+E(o.title)+'</div><div class="ops-muted">'+E(o.status.replaceAll('_',' ').replace(/\b\w/g,x=>x.toUpperCase()))+'</div></td><td>'+E(customer?.name||'Unlinked')+'</td><td>'+E(v?[v.year,v.make,v.model].filter(Boolean).join(' '):'—')+'</td><td>'+badge(o)+'</td><td>'+E(assignments.filter(a=>a.work_order_id===o.id).map(a=>a.name).join(', ')||'Unassigned')+'</td><td>'+E(b?date(b.start_at):'Not scheduled')+'</td><td>'+E((()=>{const invoices=finance.invoices.filter(i=>i.work_order_id===o.id&&['sent','paid','issued'].includes(i.status));return invoices.length?new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(invoices.reduce((s,i)=>s+Math.max(0,i.total_cents-(i.credited_cents||0)),0)/100):'—';})())+'</td><td>'+E(date(o.created_at))+'</td><td><button type="button" class="ops-btn secondary" data-job-open="'+i+'" data-job-id="'+E(o.id)+'" '+(!customer?'disabled':'')+'>Manage</button></td></tr>';}).join('')+'</tbody></table></div>':'<div class="ops-empty"><strong>No matching jobs</strong>Try another search or stage filter.</div>';
 document.querySelectorAll('[data-job-open]').forEach(b=>b.onclick=run(async()=>{crmReturnCustomerId=rows[Number(b.dataset.jobOpen)].customer_id;crmActiveStep='job';await load('customers');}));};
 $('#jobs-search').oninput=draw;$('#jobs-status').onchange=draw;for(const id of ['jobs-from','jobs-to','jobs-date-field','jobs-min','jobs-max'])$('#'+id).addEventListener('change',draw);$('#jobs-reset').onclick=()=>{for(const id of ['jobs-from','jobs-to','jobs-min','jobs-max'])$('#'+id).value='';$('#jobs-date-field').value='created';$('#jobs-status').value='';$('#jobs-search').value='';draw();};draw();return;
}
if(name==='leads'){
 if(new URLSearchParams(location.search).has('lead'))leadView='active';
 const rows=await api('admin/leads?view='+leadView),metrics=await api('admin/metrics');
 const due=rows.filter(r=>r.follow_up_at&&r.follow_up_at<=Date.now()&&!['completed','closed'].includes(r.status));
 const details=r=>{try{const d=JSON.parse(r.details||'{}');return d&&typeof d==='object'&&!Array.isArray(d)?d:{};}catch{return {};}};
 const apartment=r=>{const d=details(r);return d.apartment||((r.city||'').toLowerCase().includes('commons')?r.city:'');};
 const service=r=>details(r)['tire-service']||r.service||'—';
 const pill=(value,kind='status')=>`<span class="lead-pill lead-pill--${E(kind)} lead-pill--${E(String(value||'').toLowerCase().replace(/[^a-z0-9-]/g,'-'))}">${E(value||'—')}</span>`;
 const detailRows=(d,keys)=>keys.filter(([key])=>d[key]!==undefined&&d[key]!==null&&String(d[key]).trim()!=='').map(([key,title])=>`<div class="lead-fact"><dt>${E(title)}</dt><dd>${E(d[key])}</dd></div>`).join('');
 const fmtPrice=n=>Number.isFinite(Number(n))?'$'+Number(n).toFixed(2)+' CAD':'—';
 panel(`<div class="lead-dashboard"><div class="lead-page-title"><div><p class="lead-kicker">CUSTOMER MANAGEMENT</p><h2>Service requests</h2><p>Review resident event requests and regular enquiries in one place.</p></div><span class="lead-count">${rows.length} total requests</span></div><div class="stats lead-stats"><div class="panel"><span>New requests</span><strong>${rows.filter(x=>x.status==='new').length}</strong></div><div class="panel"><span>Incomplete enquiries</span><strong>${rows.filter(x=>x.status==='incomplete').length}</strong></div><div class="panel"><span>Follow-ups due</span><strong>${due.length}</strong></div><div class="panel"><span>Recorded phone clicks</span><strong>${metrics.filter(x=>x.event==='phone_click').reduce((a,x)=>a+x.count,0)}</strong></div></div><p class="lead-footnote">Phone clicks are approximate activity counts, not confirmed calls. No visitor tracking cookies.</p><div class="record-view-tabs" id="lead-record-views" aria-label="Service request folders"><button type="button" data-record-view="active">Active</button><button type="button" data-record-view="archived">Archived</button><button type="button" data-record-view="trash">Trash</button></div><div class="lead-toolbar"><label>Search requests<input id="search" placeholder="Name, phone, building, unit, service…" aria-label="Search requests"></label><label>Request type<select id="type-filter"><option value="all">All requests</option><option value="apartment">Apartment events</option><option value="general">General enquiries</option></select></label><label>Status<select id="status-filter"><option value="open" selected>Unbooked leads</option><option>all</option>${['incomplete','new','contacted','booked','completed','closed','follow-ups due'].map(x=>`<option>${x}</option>`).join('')}</select></label></div><div class="phase2-filters"><label>Received from<input type="date" id="leads-from"></label><label>Received to<input type="date" id="leads-to"></label><button type="button" id="leads-reset" class="btn outline">Clear dates</button></div><div id="lead-table"></div><div id="edit" class="lead-detail-anchor"></div></div>`);
 const leadRowActions=r=>!has('leads.edit')?'':leadView==='active'?'<button type="button" class="btn outline record-row-action" data-request-action="archive" data-request-id="'+E(r.id)+'">Archive</button> <button type="button" class="btn outline record-row-action record-danger" data-request-action="trash" data-request-id="'+E(r.id)+'">Delete</button>':leadView==='archived'?'<button type="button" class="btn outline record-row-action" data-request-action="restore" data-request-id="'+E(r.id)+'">Restore</button> <button type="button" class="btn outline record-row-action record-danger" data-request-action="trash" data-request-id="'+E(r.id)+'">Delete</button>':'<button type="button" class="btn outline record-row-action" data-request-action="restore" data-request-id="'+E(r.id)+'">Restore</button> <button type="button" class="btn outline record-row-action record-danger" data-request-action="purge" data-request-id="'+E(r.id)+'">Delete forever</button>';
 const leadBatch={close:'bulk_close',archive:'bulk_archive',trash:'bulk_trash',restore:'bulk_restore',purge:'bulk_purge'};
 const leadAct=async(action,ids)=>{
  if(!ids.length||!has('leads.edit'))return;
  const feedback=document.querySelector('#lead-bulk-feedback');
  if(['trash','purge'].includes(action)&&!me?.is_owner){if(feedback)feedback.textContent='Only the owner can delete service requests.';return;}
  if(action==='purge'&&!confirm('Permanently erase '+ids.length+' request(s)? Requests linked to bookings cannot be purged.'))return;
  if(action==='trash'&&!confirm('Move '+ids.length+' selected request(s) to Trash? They can be restored.'))return;
  try{
   if(feedback)feedback.textContent='Updating '+ids.length+' request(s)…';
   const result=await api('admin/leads',{action:leadBatch[action],ids},'POST');
   if(result.count===0){if(feedback)feedback.textContent='No requests changed. Check whether they have already been moved.';return;}
   await load('leads');msg(result.count+' request(s) '+(action==='trash'?'moved to Trash.':'updated.'));
  }catch(error){
   if(feedback){feedback.textContent=error.message||'Unable to update selected requests.';feedback.scrollIntoView({block:'nearest'});}
   else msg(error.message);
  }
 };
 const draw=()=>{
 const q=$('#search').value.toLowerCase(),st=$('#status-filter').value,type=$('#type-filter').value;
 const from=$('#leads-from').value,to=$('#leads-to').value;const filtered=rows.filter(r=>(!from||(r.created_at&&new Date(r.created_at).toISOString().slice(0,10)>=from))&&(!to||(r.created_at&&new Date(r.created_at).toISOString().slice(0,10)<=to))&&[r.name,r.phone,r.email,r.service,r.city,JSON.stringify(details(r))].join(' ').toLowerCase().includes(q)&&(st==='all'||st==='open'&&['incomplete','new','contacted'].includes(r.status)||st===r.status||(st==='follow-ups due'&&due.includes(r)))&&(type==='all'||(type==='apartment'&&!!apartment(r))||(type==='general'&&!apartment(r))));
 $('#lead-table').innerHTML=`<div class="lead-results-heading"><strong>${filtered.length} matching requests</strong><span>Select View details to review and update a request</span></div><div class="crm-bulk-toolbar"><label><input type="checkbox" id="lead-select-all"> Select visible</label><span id="lead-selected-count">0 selected</span><p class="lead-bulk-feedback" id="lead-bulk-feedback" role="status" aria-live="polite"></p>${leadView==='active'?'<button type="button" class="btn outline" data-request-bulk="close" disabled>Close selected</button><button type="button" class="btn outline" data-request-bulk="archive" disabled>Archive selected</button><button type="button" class="btn outline record-danger" data-request-bulk="trash" disabled>Delete selected</button>':leadView==='archived'?'<button type="button" class="btn outline" data-request-bulk="restore" disabled>Restore selected</button><button type="button" class="btn outline record-danger" data-request-bulk="trash" disabled>Delete selected</button>':'<button type="button" class="btn outline" data-request-bulk="restore" disabled>Restore selected</button><button type="button" class="btn outline record-danger" data-request-bulk="purge" disabled>Delete forever</button>'}</div><div class="table-wrap lead-table-wrap"><table class="lead-table"><thead><tr><th>Select</th><th>Customer</th><th>Request source</th><th>Service</th><th>Contact</th><th>Status</th><th>Received</th><th>Action</th></tr></thead><tbody>${filtered.map((r,i)=>`<tr><td><input type="checkbox" class="lead-row-select" value="${E(r.id)}" aria-label="Select request"></td><td><strong>${E(r.name||'(not provided)')}</strong>${apartment(r)?`<small>Unit ${E(details(r).unit||'—')}</small>`:''}</td><td>${apartment(r)?pill('Resident event','event'):'<span class="lead-muted">General enquiry</span>'}${apartment(r)?`<small>${E(apartment(r))}</small>`:''}</td><td><strong>${E(r.service||'—')}</strong><small>${E(service(r)!==r.service?service(r):'')}</small></td><td>${r.phone?`<a href="tel:${E(String(r.phone).replace(/[^+\\d]/g,''))}">${E(r.phone)}</a>`:'—'}<small>${E(r.email||'')}</small></td><td>${pill(r.status)}</td><td class="lead-muted">${E(date(r.created_at))}</td><td><button class="btn outline lead-view" data-edit="${i}">View details</button> ${leadRowActions(r)}</td></tr>`).join('')||'<tr><td colspan="8" class="lead-empty">No requests match these filters.</td></tr>'}</tbody></table></div>`;
 const selected=()=>[...document.querySelectorAll('.lead-row-select:checked')].map(x=>x.value);
 const updateSelection=()=>{const ids=selected();$('#lead-selected-count').textContent=ids.length+' selected';document.querySelectorAll('[data-request-bulk]').forEach(b=>b.disabled=!ids.length||!has('leads.edit')||(['trash','purge'].includes(b.dataset.requestBulk)&&!me?.is_owner));};
 document.querySelectorAll('.lead-row-select').forEach(x=>x.onchange=updateSelection);
 $('#lead-select-all').onchange=e=>{document.querySelectorAll('.lead-row-select').forEach(x=>x.checked=e.target.checked);updateSelection();};
 document.querySelectorAll('[data-request-bulk]').forEach(b=>b.onclick=run(()=>leadAct(b.dataset.requestBulk,selected())));
 document.querySelectorAll('[data-request-action]').forEach(b=>{if(['trash','purge'].includes(b.dataset.requestAction)&&!me?.is_owner)b.disabled=true;else b.onclick=run(()=>leadAct(b.dataset.requestAction,[b.dataset.requestId]));});
 edits(filtered,edit);
 };
 const edit=r=>{
 const d=details(r),apt=apartment(r),isEvent=!!apt;
 const heading=(title,icon,body)=>body?`<section class="lead-detail-section"><h3>${icon} ${E(title)}</h3><dl class="lead-facts">${body}</dl></section>`:'';
 const person=detailRows({name:r.name,phone:r.phone,email:r.email},[['name','Full name'],['phone','Phone number'],['email','Email address']]);
 const building=isEvent?detailRows({...d,apartment:apt},[['apartment','Apartment building'],['unit','Unit number'],['event-date','Service date'],['preferred-time','Preferred time']]):detailRows({city:r.city},[['city','City / area']]);
 const vehicle=detailRows(d,[['vehicle-year','Year'],['vehicle-make','Make'],['vehicle-model','Model'],['tire-size','Tire size']]);
 const work=detailRows({...d,'resident-price':d['tire-service']?.startsWith('On-rim')?fmtPrice(d['resident-price']):undefined},[['tire-service','Requested service'],['resident-price','On-rim resident price'],['notes','Customer notes']]);
 const extra=Object.entries(d).filter(([k])=>!['apartment','apartment-slug','event-date','resident-price','unit','vehicle-year','vehicle-make','vehicle-model','tire-service','tire-size','preferred-time','notes'].includes(k)).map(([k,v])=>`<div class="lead-fact"><dt>${E(k.replaceAll('-',' '))}</dt><dd>${E(typeof v==='object'?JSON.stringify(v):v)}</dd></div>`).join('');
 $('#edit').innerHTML=`<div class="lead-detail-card"><div class="lead-detail-header"><div><p class="lead-kicker">${isEvent?'APARTMENT SERVICE REQUEST':'CUSTOMER ENQUIRY'}</p><h2>${E(r.name||'(not provided)')}</h2><div class="lead-detail-meta">${pill(r.status)}<span>${E(r.service||'Service')}</span>${apt?`<span>${E(apt)}</span>`:''}</div></div>${has('leads.edit')&&leadView==='active'?'<button type="button" class="btn" data-workflow-lead="'+E(r.id)+'">Book job</button>':''}<button type="button" class="btn outline lead-close" id="close-lead">Close details</button></div><div class="lead-detail-grid">${heading('Resident / customer','',person)}${heading(isEvent?'Event & location':'Location','',building)}${heading('Vehicle information','',vehicle)}${heading('Service request','',work)}${heading('Additional information','',extra)}</div><form id="lead-edit" class="lead-followup"><h3>Manage follow-up</h3><p class="lead-muted">Request received ${E(date(r.created_at))} · Email notification: ${E(r.notification||'unknown')}</p><div class="lead-followup-fields">${select('Status','status',r.status==='booked'?['incomplete','new','contacted','booked','completed','closed']:['incomplete','new','contacted','completed','closed'],r.status)}${label('Callback reminder (local time)','follow_up_at',local(r.follow_up_at),'datetime-local')}</div>${area('Private team notes','notes',r.notes)}${has('leads.edit')?'<button class="btn">Save changes</button>':'<p>You have read-only access.</p>'}</form></div>`;
 
 $('#close-lead').onclick=()=>{$('#edit').innerHTML='';};
 if(leadView!=='active'){document.querySelectorAll('#lead-edit input,#lead-edit textarea,#lead-edit select,#lead-edit button').forEach(el=>el.disabled=true);$('#lead-edit')?.insertAdjacentHTML('beforeend','<p>Restore this request before editing it.</p>');}
 $('#lead-edit').onsubmit=run(async e=>{e.preventDefault();if(!has('leads.edit'))return;const data=fields(e.target);await api('admin/leads',{...data,id:r.id,follow_up_at:data.follow_up_at?new Date(data.follow_up_at).getTime():null},'PATCH');await load(tab);msg('Lead updated.');});
 $('#edit').scrollIntoView({behavior:'smooth',block:'start'});
 };
 document.querySelectorAll('#lead-record-views [data-record-view]').forEach(b=>{b.classList.toggle('is-active',b.dataset.recordView===leadView);b.setAttribute('aria-pressed',String(b.dataset.recordView===leadView));b.onclick=run(async()=>{leadView=b.dataset.recordView;await load('leads');});});
 $('#search').oninput=draw;$('#status-filter').onchange=draw;$('#type-filter').onchange=draw;$('#leads-from').onchange=draw;$('#leads-to').onchange=draw;$('#leads-reset').onclick=()=>{$('#leads-from').value='';$('#leads-to').value='';draw();};draw();
 const notificationLead=new URLSearchParams(location.search).get('lead');
 if(notificationLead&&/^[a-f0-9-]{36}$/i.test(notificationLead)){
  const record=rows.find(r=>r.id===notificationLead);
  if(record)edit(record);
  history.replaceState(null,'','/admin');
 }
}
else if(name==='customers'){
 const [leads,crm,finance,serviceSettings]=await Promise.all([api('admin/leads'),api('admin/crm?view='+crmView),api('admin/finance'),api('admin/settings')]);
 const normalized=p=>String(p||'').replace(/\D/g,'').slice(-10);
 const byPhone=new Map();for(const l of leads){const k=normalized(l.phone);if(k){if(!byPhone.has(k))byPhone.set(k,[]);byPhone.get(k).push(l);}}
 const customers=crm.customers,vehicles=crm.vehicles,orders=crm.orders,staff=crm.staff||[],assignments=crm.assignments||[],bookings=crm.bookings||[];
 const savedPhones=new Set(customers.map(c=>normalized(c.phone)).filter(Boolean));
 const incoming=new Map();
 for(const l of leads){const phone=normalized(l.phone),key=phone||String(l.email||l.id).trim().toLowerCase();if(!key||savedPhones.has(phone)&&phone)continue;if(!incoming.has(key))incoming.set(key,{name:l.name||'Unknown customer',phone:l.phone||'',email:l.email||'',requests:[],latest:0});const c=incoming.get(key);c.requests.push(l);if((l.created_at||0)>=c.latest){c.latest=l.created_at||0;c.name=l.name||c.name;c.email=l.email||c.email;}}
 const pending=[...incoming.values()].sort((a,b)=>b.latest-a.latest);
 const customerLeads=c=>byPhone.get(normalized(c.phone))||[];
 const detail=d=>{try{return JSON.parse(d.details||'{}')}catch{return {}}};
 const button=(title,action)=>'<button type="button" class="btn outline" data-action="'+action+'">'+E(title)+'</button>';
 panel('<div class="crm-summary"><div class="panel"><span>Saved customers</span><strong>'+customers.length+'</strong></div><div class="panel"><span>Saved vehicles</span><strong>'+vehicles.length+'</strong></div><div class="panel"><span>Work orders</span><strong>'+orders.length+'</strong></div></div><p>Only booked jobs create customer records. Unbooked enquiries stay in Service requests; use Book job to convert one.</p><div class="crm-tools"><input id="crm-search" type="search" placeholder="Search customers…" aria-label="Search customers">'+'</div><div class="phase2-filters"><label>Registered from<input type="date" id="customers-from"></label><label>Registered to<input type="date" id="customers-to"></label><label>Minimum jobs<input type="number" min="0" step="1" id="customers-jobs" placeholder="Any"></label><label>Sort customers<select id="customers-sort"><option value="name">Name A–Z</option><option value="recent">Newest first</option><option value="jobs">Most jobs</option></select></label><button type="button" class="btn outline" id="customers-clear">Clear filters</button></div><p class="phase2-count" id="customers-count" role="status"></p><div id="crm-list"></div><div id="crm-detail"></div>');
 const customerBatch={archive:'bulk_archive_customers',trash:'bulk_trash_customers',restore:'bulk_restore_customers',purge:'bulk_purge_customers'};
 const customerAct=async(action,ids)=>{if(!ids.length||!has('leads.edit'))return;if(action==='trash'&&!confirm('Move '+ids.length+' customer(s) to Trash? You can restore them later.'))return;if(action==='purge'&&!confirm('Permanently delete '+ids.length+' customer(s) and their non-billing records? This cannot be undone. Customers with billing history cannot be erased.'))return;const result=await api('admin/crm',{action:customerBatch[action],ids},'POST');await load('customers');msg(result.count+' customer(s) updated.');};
 const draw=()=>{const q=$('#crm-search').value.toLowerCase(),from=$('#customers-from').value,to=$('#customers-to').value,minJobs=$('#customers-jobs').value,sort=$('#customers-sort').value;const count=c=>orders.filter(o=>o.customer_id===c.id).length;const filtered=customers.filter(c=>{const day=c.created_at?new Date(c.created_at).toISOString().slice(0,10):'';return [c.name,c.phone,c.email].join(' ').toLowerCase().includes(q)&&(!from||(day&&day>=from))&&(!to||(day&&day<=to))&&(!minJobs||count(c)>=Number(minJobs));}).sort((a,b)=>sort==='jobs'?count(b)-count(a):sort==='recent'?Number(b.created_at||0)-Number(a.created_at||0):String(a.name).localeCompare(String(b.name)));$('#customers-count').textContent=filtered.length+' of '+customers.length+' saved customers';
 const actions=crmView==='active'?['archive','trash']:crmView==='archived'?['restore','trash']:['restore','purge'];
 const actionLabel={archive:'Archive',trash:'Delete',restore:'Restore',purge:'Delete forever'};
 const actionButtons=c=>has('leads.edit')&&crmView!=='active'?actions.map(action=>'<button type="button" class="btn outline record-row-action'+(action==='trash'||action==='purge'?' record-danger':'')+'" data-customer-action="'+action+'" data-customer-id="'+E(c.id)+'">'+actionLabel[action]+'</button>').join(' '):'';
 $('#crm-list').innerHTML='<h3>'+({active:'Saved customer profiles',archived:'Archived customers',trash:'Customer trash'}[crmView])+'</h3><div class="crm-record-views" role="group" aria-label="Customer record view">'+['active','archived','trash'].map(view=>'<button type="button" class="btn outline'+(crmView===view?' is-active':'')+'" data-customer-view="'+view+'">'+({active:'Active',archived:'Archived',trash:'Trash'}[view])+'</button>').join(' ')+'</div>'+(has('leads.edit')?'<div class="crm-bulk-toolbar"><label><input type="checkbox" id="crm-select-all"> Select visible</label><span id="crm-selected-count">0 selected</span>'+actions.map(action=>'<button type="button" class="btn outline'+(action==='trash'||action==='purge'?' record-danger':'')+'" data-customer-bulk="'+action+'" disabled>'+actionLabel[action]+' selected</button>').join('')+'</div>':'')+'<div class="table-wrap"><table><thead><tr><th>Customer</th><th>Phone</th><th>Vehicles</th><th>Jobs</th><th>Actions</th></tr></thead><tbody>'+filtered.map((c,i)=>'<tr><td>'+(has('leads.edit')?'<input type="checkbox" class="crm-row-select" value="'+E(c.id)+'" aria-label="Select customer"> ':'')+E(c.name)+'</td><td>'+E(c.phone)+'</td><td>'+vehicles.filter(v=>v.customer_id===c.id).length+'</td><td>'+orders.filter(o=>o.customer_id===c.id).length+'</td><td>'+(crmView==='active'?'<button type="button" class="btn outline" data-workflow-customer="'+E(c.id)+'" aria-label="Manage '+E(c.name)+'">Manage / •••</button> ':'')+actionButtons(c)+'</td></tr>').join('')+'</tbody></table></div>';
 document.querySelectorAll('[data-customer-view]').forEach(btn=>btn.onclick=run(async()=>{crmView=btn.dataset.customerView;crmCreateModal=false;document.body.classList.remove('crm-modal-body');await load('customers');}));
 if(has('leads.edit')){const selected=()=>[...document.querySelectorAll('.crm-row-select:checked')].map(x=>x.value);const sync=()=>{const ids=selected();$('#crm-selected-count').textContent=ids.length+' selected';document.querySelectorAll('[data-customer-bulk]').forEach(b=>b.disabled=!ids.length);};document.querySelectorAll('.crm-row-select').forEach(x=>x.onchange=sync);$('#crm-select-all').onchange=e=>{document.querySelectorAll('.crm-row-select').forEach(x=>x.checked=e.target.checked);sync();};document.querySelectorAll('[data-customer-bulk]').forEach(btn=>btn.onclick=run(()=>customerAct(btn.dataset.customerBulk,selected())));document.querySelectorAll('[data-customer-action]').forEach(btn=>btn.onclick=run(()=>customerAct(btn.dataset.customerAction,[btn.dataset.customerId])));}
 document.querySelectorAll('[data-import]').forEach(b=>b.onclick=()=>{const c=pending.filter(c=>[c.name,c.phone,c.email].join(' ').toLowerCase().includes(q))[+b.dataset.import];if(c&&window.FxCustomerCreate)window.FxCustomerCreate.openFromRequest(c.requests);else msg('Customer setup is unavailable. Refresh and try again.');});document.querySelectorAll('[data-customer]').forEach(b=>b.onclick=()=>open(filtered[+b.dataset.customer]));};
 const saveAction=async data=>{const result=await api('admin/crm',data,'POST');crmReturnCustomerId=data.customer_id||data.id||result.id;crmNextStep=null; // Editing a profile never forces another stage.
  if(data.action==='customer')crmActiveStep='customer';await load('customers');msg(data.action==='customer'&&!data.id?'Customer saved. The profile is ready.':'Saved successfully.');};
 const showCrmModal=()=>{const root=$('#crm-detail');if(!root)return;root.classList.add('crm-modal-open');root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Customer setup');document.body.classList.add('crm-modal-body');const content=root.firstElementChild;if(content&&!root.querySelector('.crm-modal-close')){const close=document.createElement('button');close.type='button';close.className='crm-modal-close';close.setAttribute('aria-label','Close customer setup');close.textContent='✕ Close';close.onclick=()=>{crmCreateModal=false;root.classList.remove('crm-modal-open');root.removeAttribute('role');root.removeAttribute('aria-modal');document.body.classList.remove('crm-modal-body');root.innerHTML='';};content.prepend(close);}root.querySelector('.crm-modal-close')?.focus({preventScroll:true});};
 const open=c=>{
  const cv=vehicles.filter(v=>v.customer_id===c.id),co=orders.filter(o=>o.customer_id===c.id),cl=customerLeads(c);
  const vehicleOptions='<option value="">No vehicle selected</option>'+cv.map(v=>'<option value="'+E(v.id)+'">'+E([v.year,v.make,v.model].join(' '))+'</option>').join('');
  const leadOptions='<option value="">No request linked</option>'+cl.map(l=>'<option value="'+E(l.id)+'">'+E(l.service+' — '+date(l.created_at))+'</option>').join('');
  $('#crm-detail').innerHTML='<div class="panel crm-detail"><div class="crm-profile-head"><div class="crm-avatar">'+E(c.name.trim().slice(0,1).toUpperCase())+'</div><div><span class="crm-eyebrow">CUSTOMER PROFILE</span><h2>'+E(c.name)+'</h2><p>'+E([c.phone,c.email].filter(Boolean).join(' · '))+'</p></div></div><h3>Customer profile</h3>'+form('crm-customer',label('Name','name',c.name,'text','required')+label('Phone','phone',c.phone)+label('Email (optional)','email',c.email,'email')+label('Service address','address',c.address||'')+label('City','city',c.city||'')+label('Postal code','postal_code',c.postal_code||'')+area('Private notes','notes',c.notes)+(has('leads.edit')?save:''))+'<h3>Vehicles</h3><p>'+E(cv.map(v=>[v.year,v.make,v.model,v.plate].filter(Boolean).join(' ')).join(' · ')||'No saved vehicles yet')+'</p>'+(has('leads.edit')?form('crm-vehicle','<div data-vehicle-picker><label>Year<select name="year" data-vehicle-year required><option value="">Choose year</option>'+Array.from({length:new Date().getFullYear()-1979+2},(_,i)=>new Date().getFullYear()+1-i).map(y=>'<option value="'+y+'">'+y+'</option>').join('')+'</select></label><label>Make<select name="make" data-vehicle-make required><option value="">Choose make</option><option value="Other">Other / not listed</option></select></label>'+label('Make not listed','make','','text','data-vehicle-other-make hidden disabled')+'<label>Model<select name="model" data-vehicle-model required><option value="">Choose model</option><option value="Other">Other / not listed</option></select></label>'+label('Model not listed','model','','text','data-vehicle-other-model hidden disabled')+'</div>'+label('Plate (optional)','plate')+area('Notes','notes')+'<button class="btn">Add vehicle</button>'):'')+'<h3>Work orders</h3><div class="table-wrap"><table><thead><tr><th>Job</th><th>Status</th><th>Action</th></tr></thead><tbody>'+co.map((o,i)=>'<tr><td>'+E(o.title)+'</td><td>'+E(o.status)+'</td><td>'+button('Edit','order-'+i)+'</td></tr>').join('')+'</tbody></table></div>'+(has('leads.edit')?form('crm-order','<label>Choose service<select id="crm-service-choice"><option value="">Choose a service…</option>'+[...(serviceSettings.packages||[]).map(x=>x.name),...(serviceSettings.services||[]).map(x=>x.name==='Tire'?'Tire Change':x.name), 'Custom service'].filter((x,i,a)=>a.indexOf(x)===i).map(x=>'<option value="'+E(x)+'">'+E(x)+'</option>').join('')+'</select></label>'+label('Job title','title','','text','required')+select('Status','status',['draft','quoted','confirmed','scheduled','in_progress','completed','cancelled'])+'<label>Vehicle<select name="vehicle_id">'+vehicleOptions+'</select></label><label>Original request<select name="lead_id">'+leadOptions+'</select></label>'+area('Job description','description')+'<button class="btn">Create work order</button>'):'')+'<h3>Estimates, invoices and payments</h3><div id="crm-finance"></div><h3>Job scheduling and assignments</h3><div id="crm-job-actions"></div><h3>Incoming request history</h3><div class="table-wrap"><table><thead><tr><th>Received</th><th>Service</th><th>Status</th></tr></thead><tbody>'+cl.map((l,i)=>'<tr><td>'+E(date(l.created_at))+'</td><td>'+E(l.service)+'</td><td>'+E(l.status)+'</td></tr>').join('')+'</tbody></table></div></div>';
  window.initFxVehiclePickers?.($('#crm-detail'));
  const fmt=n=>'$'+(Number(n||0)/100).toFixed(2)+' CAD';
  const es=finance.estimates.filter(e=>co.some(o=>o.id===e.work_order_id)),ins=finance.invoices.filter(i=>i.customer_id===c.id);
  const paid=i=>finance.payments.filter(p=>p.invoice_id===i.id&&p.status==='received').reduce((a,p)=>a+p.amount_cents,0);
  const fin=$('#crm-finance');
  fin.innerHTML='<div class="crm-finance-intro"><div><span class="crm-eyebrow">BILLING WORKSPACE</span><p>Manage quotes, invoices and payments in one place.</p></div><span class="crm-quiet-note">Nothing is emailed or charged automatically</span></div><div class="crm-finance-heading"><h4>Estimates</h4><span>'+es.length+' total</span></div><div class="crm-records">'+(es.length?es.map(e=>'<div class="crm-record"><div class="crm-record-icon">E</div><div class="crm-record-main"><strong>'+E(co.find(o=>o.id===e.work_order_id)?.title||'Service estimate')+'</strong><div class="crm-record-meta"><span class="crm-status crm-status-'+E(e.status)+'">'+E(e.status)+'</span><span>Estimate · '+E(e.id.slice(0,8).toUpperCase())+'</span></div></div><div class="crm-record-amount">'+fmt(e.total_cents)+'</div><button type="button" class="btn outline" data-estimate="'+E(e.id)+'">View estimate</button></div>').join(''):'<div class="crm-empty">No estimates yet. Create one below when you need a quote.</div>')+'</div><div class="crm-finance-heading"><h4>Invoices</h4><span>'+ins.length+' total</span></div><div class="crm-records">'+(ins.length?ins.map(i=>'<div class="crm-record"><div class="crm-record-icon invoice">I</div><div class="crm-record-main"><strong>Invoice #'+E(i.id.slice(0,8).toUpperCase())+'</strong><div class="crm-record-meta"><span class="crm-status crm-status-'+E(i.status)+'">'+E(i.status)+'</span><span>Balance '+fmt(i.total_cents-paid(i))+'</span></div></div><div class="crm-record-amount">'+fmt(i.total_cents)+'</div><button type="button" class="btn outline" data-invoice="'+E(i.id)+'">View invoice</button></div>').join(''):'<div class="crm-empty">No invoices yet. Generate one from the form below.</div>')+'</div>'+(has('leads.edit')&&co.length?form('crm-estimate','<div class="crm-form-intro"><span class="crm-eyebrow">NEW BILLING DOCUMENT</span><h4>Create estimate or invoice</h4><p>If a draft already exists, edit its prices above. A new invoice is a separate charge.</p></div><label>Work order<select name="work_order_id">'+co.map(o=>'<option value="'+E(o.id)+'">'+E(o.title)+'</option>').join('')+'</select></label><div id="crm-est-lines"></div><button type="button" class="btn outline" id="crm-add-line">+ Add another service / item</button>'+label('HST / tax rate (%)','tax_rate','13','number','min="0" max="30" step="0.01" required')+'<p id="crm-est-total" aria-live="polite"></p><button class="btn">Create estimate</button><button class="btn outline" type="submit" name="invoice_direct" value="1">Generate invoice now (no approval)</button>'):'<p>Create a work order first to make an estimate.</p>');
  if($('#crm-estimate')){
   const templates=[...(serviceSettings.packages||[]).map(p=>({name:p.name,description:(p.items||[]).join('; '),price:p.price})),{name:'Tire Change',description:'Seasonal tire change / wheel swap — confirm whether tires are mounted on rims and verify scope before quoting.',price:''},{name:'Battery Assistance',description:'Battery assessment and roadside assistance — confirm service scope and parts separately.',price:''},{name:'Custom labour',description:'Labour — describe work performed.',price:''},{name:'Parts / materials',description:'Parts or materials — specify item.',price:''}];
   const options='<option value="">Select a service / item</option>'+templates.map((t,i)=>'<option value="'+i+'">'+E(t.name)+'</option>').join('');
   const lines=$('#crm-est-lines'),total=$('#crm-est-total');
   const updateTotal=()=>{let subtotal=0;for(const row of lines.querySelectorAll('[data-est-row]')){const q=Number(row.querySelector('[data-qty]').value),p=Number(row.querySelector('[data-price]').value);if(Number.isFinite(q)&&Number.isFinite(p))subtotal+=q*p;}const tax=Number($('#crm-estimate').elements.tax_rate.value)||0;total.textContent='Estimated subtotal: $'+subtotal.toFixed(2)+' | Tax: $'+(subtotal*tax/100).toFixed(2)+' | Total: $'+(subtotal*(1+tax/100)).toFixed(2)+' CAD';};
   const addLine=(templateIndex='')=>{
    const row=document.createElement('div');row.className='panel';row.dataset.estRow='1';
    row.innerHTML='<label>Service / item<select data-template>'+options+'</select></label><label>Line description<textarea data-desc rows="3" required placeholder="Describe the service or parts"></textarea></label><label>Quantity<input data-qty type="number" min="1" step="1" value="1" required></label><label>Unit price (CAD)<input data-price type="number" min="0" step="0.01" placeholder="Enter price" required></label><button type="button" class="btn outline" data-remove>Remove item</button>';
    lines.append(row);
    const sel=row.querySelector('[data-template]');sel.value=String(templateIndex);
    sel.onchange=()=>{const t=templates[Number(sel.value)];if(sel.value!==''&&t){row.querySelector('[data-desc]').value=t.name+' — '+t.description;row.querySelector('[data-price]').value=t.price===''?'':Number(t.price).toFixed(2);}updateTotal();};
    row.querySelector('[data-remove]').onclick=()=>{if(lines.children.length===1){msg('Keep at least one line item.');return;}row.remove();updateTotal();};
    row.querySelectorAll('input,textarea').forEach(el=>el.addEventListener('input',updateTotal));
    if(templateIndex!=='')sel.onchange();updateTotal();
   };
   $('#crm-add-line').onclick=()=>addLine();
   $('#crm-estimate').elements.tax_rate.addEventListener('input',updateTotal);
   const first=templates.findIndex(t=>t.name===co[0]?.title);
   addLine(first>=0?first:'');
   $('#crm-estimate').onsubmit=run(async e=>{
    const d=fields(e.target);
    const items=[...lines.querySelectorAll('[data-est-row]')].map(row=>({description:row.querySelector('[data-desc]').value.trim(),quantity:Number(row.querySelector('[data-qty]').value),unit_cents:Math.round(Number(row.querySelector('[data-price]').value)*100)}));
    if(items.some(x=>!x.description||!Number.isInteger(x.quantity)||x.quantity<1||!Number.isSafeInteger(x.unit_cents)||x.unit_cents<0))throw Error('Check all line descriptions, quantities and prices.');
    const direct=e.submitter?.name==='invoice_direct';
    if(direct&&ins.some(i=>i.work_order_id===d.work_order_id&&i.status==='draft')&&!confirm('There is already an unissued draft for this job. Creating another invoice adds a separate charge. Continue?'))return;
     const saved=await api('admin/finance',{action:direct?'invoice_direct':'estimate',work_order_id:d.work_order_id,lines:items,tax_rate:Number(d.tax_rate)/100},'POST');
    crmReturnCustomerId=c.id;crmOpenInvoiceId=direct?saved.id:null;
    await load('customers');msg(direct?'Invoice created. Use Download PDF below. No email was sent.':'Estimate saved to this customer. No email was sent.');
   });
  }
  fin.querySelectorAll('[data-estimate]').forEach(b=>b.onclick=()=>{const e=es.find(x=>x.id===b.dataset.estimate);fin.innerHTML='<h3>Estimate '+E(e.id.slice(0,8))+'</h3><p>'+fmt(e.total_cents)+' · '+E(e.status)+'</p>'+form('crm-est-status',select('Status','status',['draft','sent','accepted','declined'],e.status)+'<button class="btn">Update estimate status</button>')+'<button type="button" class="btn" id="crm-create-invoice">Create invoice (no approval needed)</button>';$('#crm-est-status').onsubmit=run(async ev=>{await api('admin/finance',{action:'estimate_status',id:e.id,...fields(ev.target)},'POST');await load('customers');msg('Estimate updated.');});if($('#crm-create-invoice'))$('#crm-create-invoice').onclick=run(async()=>{const saved=await api('admin/finance',{action:'invoice',estimate_id:e.id},'POST');crmReturnCustomerId=c.id;crmOpenInvoiceId=saved.id;await load('customers');msg('Invoice created. Use Print / Save PDF below. No email was sent.');});});
  fin.querySelectorAll('[data-invoice]').forEach(b=>b.onclick=()=>{const i=ins.find(x=>x.id===b.dataset.invoice);fin.innerHTML='<h3>Invoice '+E(i.id.slice(0,8))+'</h3><p>Total '+fmt(i.total_cents)+' · '+(i.status==='draft'?'Unissued draft (not due)':'Remaining '+fmt(Math.max(0,i.balance_cents??i.total_cents-paid(i))))+'</p>'+form('crm-inv-status',select('Status','status',['draft','sent','void'],i.status)+'<button class="btn">Update invoice status</button>')+(i.status!=='void'&&i.total_cents>paid(i)?form('crm-payment',label('Payment amount (CAD)','amount','','number','min="0.01" step="0.01" required')+select('Payment method','provider',['cash','etransfer','card','cheque','other'])+label('Reference','provider_reference')+'<button class="btn">Record payment</button>'):'');const invoiceItems=(()=>{try{const raw=JSON.parse(i.lines_json||'[]');return Array.isArray(raw)?raw:raw.items||[];}catch{return [];}})();
    fin.insertAdjacentHTML('beforeend','<p><button type="button" class="btn" id="crm-print-invoice">View invoice</button> <button type="button" class="btn outline" id="crm-download-invoice">Download PDF</button> <button type="button" class="btn outline" id="crm-email-invoice">Prepare email</button>'+(i.status==='draft'&&has('finance.manage')?' <button type="button" class="btn outline" id="crm-edit-invoice">Edit draft prices</button>':'')+(i.status==='draft'&&me?.is_owner?' <button type="button" class="btn outline record-danger" id="crm-delete-invoice">Delete draft</button>':'')+'</p>');
    const brandedUrl='/api/admin/invoice-pdf?id='+encodeURIComponent(i.id)+'&brand_copy=1';
    $('#crm-print-invoice').onclick=()=>{window.open(brandedUrl,'_blank','noopener');};
    $('#crm-download-invoice').onclick=()=>{window.location.href=brandedUrl+'&download=1';};
     if($('#crm-edit-invoice'))$('#crm-edit-invoice').onclick=()=>{
      if(window.FxBooking)void window.FxBooking.openJob(i.work_order_id,'','invoice-edit:'+i.id);
      else msg('Job invoice editor is unavailable. Refresh the page.');
     };
     if($('#crm-delete-invoice'))$('#crm-delete-invoice').onclick=run(async()=>{
      if(!confirm('Delete this unissued draft invoice? An audit record will be kept.'))return;
      await api('admin/finance',{action:'invoice_delete',id:i.id},'POST');
      crmReturnCustomerId=c.id;await load('customers');msg('Draft invoice deleted.');
     });
    const original=document.createElement('details');original.className='crm-invoice-original';
    original.innerHTML='<summary>Original issued PDF (if this invoice is older)</summary><p>Older issued invoices are preserved as originally recorded. The regular View and Download buttons use the current FxMyRide logo in a clearly labelled copy when needed.</p><a class="btn outline" target="_blank" rel="noopener" href="/api/admin/invoice-pdf?id='+encodeURIComponent(i.id)+'">View original issued document</a>';
    $('#crm-download-invoice').closest('p')?.after(original);
    $('#crm-email-invoice').onclick=()=>{if(!c.email){msg('Add a customer email address first.');return;}const subject='FxMyRide invoice FX-'+i.id.slice(0,8).toUpperCase(),body=['Hello '+c.name+',','','Please find your FxMyRide invoice for '+fmt(i.total_cents)+'.','You can pay by cash, e-transfer or another agreed method. Online payment is optional.','','Thank you,','FxMyRide'].join('\\n');location.href='mailto:'+encodeURIComponent(c.email)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);msg('Email draft opened. Save the invoice as PDF and attach it before sending.');};
    const sq=document.createElement('div');sq.className='panel';sq.style.marginTop='1rem';sq.innerHTML='<h3>Square Tap to Pay</h3><p id="crm-square-note">Checking Square setup…</p><a class="btn" id="crm-square-link" style="display:none">Collect with Square app</a>';fin.append(sq);
    const sqLink=sq.querySelector('#crm-square-link'),sqNote=sq.querySelector('#crm-square-note');
    api('admin/square-pos?invoice_id='+encodeURIComponent(i.id)).then(result=>{
     if(!result.available){sqNote.textContent=result.reason||'Square POS is not configured.';return;}
     const os=/iPhone|iPad|iPod/i.test(navigator.userAgent)?'ios':/Android/i.test(navigator.userAgent)?'android':null;
     if(!os){sqNote.textContent='Open this invoice on an iPhone or Android phone with the Square Point of Sale app installed.';return;}
     sqLink.href=result[os];sqLink.style.display='inline-flex';
     sqNote.textContent='Collect '+fmt(result.amount_cents)+' in Square POS. Confirm the result in Square before recording payment here. Square returning to FxMyRide is not proof of payment.';
    }).catch(error=>{sqNote.textContent='Square setup unavailable: '+error.message;});
    $('#crm-inv-status').onsubmit=run(async ev=>{await api('admin/finance',{action:'invoice_status',id:i.id,...fields(ev.target)},'POST');await load('customers');});if($('#crm-payment'))$('#crm-payment').onsubmit=run(async ev=>{const d=fields(ev.target);await api('admin/finance',{action:'payment',invoice_id:i.id,amount_cents:Math.round(Number(d.amount)*100),provider:d.provider,provider_reference:d.provider_reference},'POST');await load('customers');msg('Payment recorded manually.');});});
  if(has('leads.edit')){
   document.querySelectorAll('[data-convert]').forEach(b=>b.onclick=run(async()=>saveAction({action:'convert',lead_id:cl[+b.dataset.convert].id})));
   const actions=$('#crm-job-actions');
   actions.innerHTML=co.map((o,i)=>'<div class="panel"><strong>'+E(o.title)+'</strong> · '+E(o.status)+'<p>Technician: '+E(assignments.filter(a=>a.work_order_id===o.id).map(a=>a.name).join(', ')||'Unassigned')+'</p><button type="button" class="btn outline" data-job="'+i+'" data-job-id="'+E(o.id)+'">Manage job</button>'+(o.booking_id?'<p>Calendar: '+E(date(bookings.find(b=>b.id===o.booking_id)?.start_at))+'</p>':'')+'</div>').join('');
   actions.querySelectorAll('[data-job]').forEach(b=>b.onclick=()=>{
    const o=co[+b.dataset.job],assigned=assignments.filter(a=>a.work_order_id===o.id);
    actions.innerHTML='<h3>'+E(o.title)+'</h3><form id="crm-assign" class="panel editor"><label>Assign technician<select name="user_id">'+staff.map(u=>'<option value="'+E(u.id)+'">'+E(u.name)+'</option>').join('')+'</select></label><button class="btn">Assign technician</button></form>'+assigned.map(a=>'<p>'+E(a.name)+' <button type="button" class="btn outline" data-unassign="'+E(a.user_id)+'">Remove</button></p>').join('')+(has('bookings.manage')?form('crm-schedule',label('Start','start','','datetime-local','required')+label('End','end','','datetime-local','required')+'<button class="btn">Schedule on Job calendar</button>'):'<p>Calendar permission required.</p>');
    const booking=bookings.find(b=>b.id===o.booking_id);
    actions.insertAdjacentHTML('beforeend',form('crm-progress',select('Job status','status',['draft','quoted','confirmed','scheduled','in_progress','completed','cancelled'],o.status)+area('Work performed / completion notes','notes')+'<button class="btn">Save job progress</button>'));
    $('#crm-progress').onsubmit=run(async e=>{const d=fields(e.target);crmReturnCustomerId=c.id;await api('admin/crm',{action:'job_progress',id:o.id,status:d.status,notes:d.notes},'POST');await load('customers');msg('Job status and service history updated.');});
    if(booking&&has('bookings.manage')&&!['completed','cancelled'].includes(o.status)){
     actions.insertAdjacentHTML('beforeend',form('crm-reschedule',label('New start','start',local(booking.start_at),'datetime-local','required')+label('New end','end',local(booking.end_at),'datetime-local','required')+'<button class="btn outline">Reschedule appointment</button>'));
     $('#crm-reschedule').onsubmit=run(async e=>{const d=fields(e.target);crmReturnCustomerId=c.id;await api('admin/crm',{action:'reschedule',id:o.id,start_at:new Date(d.start).getTime(),end_at:new Date(d.end).getTime()},'POST');await load('customers');msg('Appointment rescheduled.');});
    }
    $('#crm-assign').onsubmit=run(async e=>saveAction({action:'assign',id:o.id,...fields(e.target)}));
    actions.querySelectorAll('[data-unassign]').forEach(btn=>btn.onclick=run(async()=>saveAction({action:'unassign',id:o.id,user_id:btn.dataset.unassign})));
    if($('#crm-schedule'))$('#crm-schedule').onsubmit=run(async e=>{const d=fields(e.target);await saveAction({action:'schedule',id:o.id,start_at:new Date(d.start).getTime(),end_at:new Date(d.end).getTime()});});
   });
   $('#crm-customer').onsubmit=run(async e=>saveAction({action:'customer',id:c.id,...fields(e.target)}));
   $('#crm-vehicle').onsubmit=run(async e=>saveAction({action:'vehicle',customer_id:c.id,...fields(e.target)}));
   $('#crm-service-choice').onchange=e=>{if(e.target.value&&e.target.value!=='Custom service')$('#crm-order').elements.title.value=e.target.value;else $('#crm-order').elements.title.value='';};
   $('#crm-order').onsubmit=run(async e=>saveAction({action:'order',customer_id:c.id,...fields(e.target)}));
   co.forEach((o,i)=>{const b=$('[data-action="order-'+i+'"]');if(b)b.onclick=()=>{const f=$('#crm-order');f.elements.title.value=o.title;f.elements.status.value=o.status;f.elements.vehicle_id.value=o.vehicle_id||'';f.elements.lead_id.value=o.lead_id||'';f.elements.description.value=o.description;f.querySelector('button').textContent='Update work order';f.onsubmit=run(async e=>saveAction({action:'order',id:o.id,customer_id:c.id,...fields(e.target)}));f.scrollIntoView({behavior:'smooth'});};});
  }
  // Profile sections are independent destinations, NOT steps in customer creation.
  const detailRoot=$('#crm-detail .crm-detail');
  const stepNames=['Customer','Vehicle','Job','Billing','Schedule','History'];
  const tabNames=['Profile','Vehicles','Jobs','Billing','Schedule','History'];
  const children=[...detailRoot.children],headings=children.filter(el=>el.tagName==='H3');
  const panels=[];
  headings.forEach((heading,k)=>{
   const first=children.indexOf(heading),last=k+1<headings.length?children.indexOf(headings[k+1]):children.length;
   const section=document.createElement('section');section.className='crm-step-panel crm-profile-panel';section.dataset.step=String(k);
   children.slice(first,last).forEach(el=>section.append(el));
   detailRoot.append(section);panels.push(section);
  });
  const editor=(selector,title,sectionIndex)=>{
   const formEl=detailRoot.querySelector(selector),section=panels[sectionIndex];
   if(!formEl||!section)return;
   const detailsEl=document.createElement('details');detailsEl.className='crm-profile-edit';
   const summary=document.createElement('summary');summary.textContent=title;
   formEl.before(detailsEl);detailsEl.append(summary,formEl);
  };
  if(panels[0]){
   const glance=document.createElement('p');glance.className='crm-profile-glance';
   glance.textContent=[c.phone,c.email,[c.address,c.city,c.postal_code].filter(Boolean).join(', ')].filter(Boolean).join(' · ')||'No extra contact details yet.';
   panels[0].querySelector('h3')?.after(glance);
  }
  editor('#crm-customer','Edit customer contact',0);
  editor('#crm-vehicle','Add a vehicle',1);
  editor('#crm-order','Create a work order',2);
  editor('#crm-estimate','Create estimate or invoice',3);
  const nav=document.createElement('nav');nav.className='crm-profile-tabs';nav.setAttribute('aria-label','Customer profile sections');
  nav.innerHTML=tabNames.map((name,index)=>'<button type="button" class="crm-profile-tab" data-crm-step="'+index+'">'+name+'</button>').join('');
  detailRoot.querySelector('.crm-profile-head')?.after(nav);
  const showStep=(step,scroll=false)=>{
   const index=Math.max(0,Math.min(panels.length-1,Number(step)||0));
   crmActiveStep=stepNames[index].toLowerCase();
   panels.forEach((panel,i)=>{panel.hidden=i!==index;});
   nav.querySelectorAll('[data-crm-step]').forEach((button,i)=>button.setAttribute('aria-current',i===index?'page':'false'));
   if(scroll)detailRoot.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  };
  nav.querySelectorAll('[data-crm-step]').forEach(button=>button.onclick=()=>showStep(Number(button.dataset.crmStep),true));
  showStep(Math.max(0,stepNames.findIndex(name=>name.toLowerCase()===crmActiveStep)));
  $('#crm-detail').scrollIntoView({behavior:'smooth',block:'start'});
 };
 const add=$('[data-action="new"]');if(add)add.onclick=()=>{if(window.FxCustomerCreate)window.FxCustomerCreate.open();else msg('Customer setup is unavailable. Refresh and try again.');};
 $('#crm-search').oninput=draw;for(const id of ['customers-from','customers-to','customers-jobs','customers-sort'])$('#'+id).onchange=draw;$('#customers-clear').onclick=()=>{$('#crm-search').value='';for(const id of ['customers-from','customers-to','customers-jobs'])$('#'+id).value='';$('#customers-sort').value='name';draw();};draw();
 if(crmReturnCustomerId){
  const selected=customers.find(c=>c.id===crmReturnCustomerId),next=crmNextStep;
  crmReturnCustomerId=null;crmNextStep=null;
  if(selected){open(selected);if(crmReturnJobId){const jobId=crmReturnJobId;crmReturnJobId=null;const jobIndex=orders.filter(o=>o.customer_id===selected.id).findIndex(o=>o.id===jobId);const jobButton=[...document.querySelectorAll('#crm-job-actions [data-job]')].find(b=>Number(b.dataset.job)===jobIndex);if(jobButton){jobButton.click();$('#crm-job-actions')?.scrollIntoView({behavior:'smooth',block:'start'});}else msg('Customer opened, but the selected job could not be found.');}if(crmCreateModal)showCrmModal();const invoiceId=crmOpenInvoiceId;crmOpenInvoiceId=null;if(invoiceId){const button=[...document.querySelectorAll('[data-invoice]')].find(b=>b.dataset.invoice===invoiceId);if(button){button.click();$('#crm-finance')?.scrollIntoView({behavior:'smooth',block:'start'});}else msg('Invoice saved, but could not open it. Reopen the customer to find it under Invoices.');}const step=next==='vehicle'?'#crm-vehicle':next==='order'?'#crm-order':null;
   if(step){const formEl=$(step);formEl?.scrollIntoView({behavior:'smooth',block:'start'});formEl?.querySelector('select,input,textarea')?.focus({preventScroll:true});}
  }
 }
}
else if(name==='bookings'){
 const rows=await api('admin/bookings');
 const now=Date.now();
 const localDay=value=>{const d=new Date(value);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
 const displayTime=value=>new Date(value).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
 const month=new Date();month.setDate(1);
 const initialDay=localDay(now);
 let selectedDay=initialDay;
 panel('<h2>Calendar & appointments</h2><p>Upcoming bookings in chronological order. Cancelled and past bookings are hidden by default, but can be reviewed in history.</p>'+
  '<div class="phase2-filters"><label>Search<input type="search" id="calendar-search" placeholder="Job or customer…"></label>'+
  '<label>Type<select id="calendar-kind"><option value="all">All types</option><option value="job">Jobs</option><option value="block">Blocked time</option></select></label>'+
  '<label>Status<select id="calendar-status"><option value="all">Active bookings</option><option value="confirmed">Confirmed</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></label>'+
  '<label class="calendar-history-toggle"><input type="checkbox" id="calendar-history"> Include past and cancelled</label>'+
  '<button type="button" id="calendar-clear" class="btn outline">Reset filters</button></div>'+
  '<h3>Appointment list</h3><p class="phase2-count" id="calendar-count" role="status"></p>'+
  '<div id="calendar-agenda" class="calendar-agenda"></div>'+
  '<details id="calendar-month-details" class="calendar-month-details"><summary>Open monthly calendar — tap a date to see its jobs</summary>'+
  '<div class="calendar-toolbar"><button class="btn outline" type="button" id="calendar-prev">← Previous</button><strong id="calendar-label"></strong><button class="btn outline" type="button" id="calendar-next">Next →</button><button class="btn outline" type="button" id="calendar-today">Today</button></div>'+
  '<div id="calendar-grid" class="calendar-grid" aria-label="Monthly appointments"></div>'+
  '<h3 id="calendar-day-heading"></h3><div id="calendar-day-list" class="calendar-agenda"></div></details>'+
  '<button id="new" class="btn">Block service time</button><details class="calendar-record-history"><summary>All booking records and history</summary>'+
  list(rows,[['Title','title'],['Start',r=>date(r.start_at)],['End',r=>date(r.end_at)],['Type','kind'],['Status','status']])+
  '</details><div id="edit"></div>');
 const edit=(r={})=>{
  $('#edit').innerHTML=form('booking','<h3>'+(r.kind==='job'?'Edit legacy booking':r.id?'Edit blocked time':'Block service time')+'</h3>'+
   label('Title','title',r.title,'text','required maxlength="150"')+
   label('Start','start',local(r.start_at),'datetime-local','required')+
   label('End','end',local(r.end_at),'datetime-local','required')+
   select('Type','kind',r.id?['job','block']:['block'],r.kind||'block')+
   select('Status','status',['confirmed','completed','cancelled'],r.status)+
   area('Private notes','notes',r.notes)+save);
  $('#booking').onsubmit=run(async e=>{const d=fields(e.target);await api('admin/bookings',{...d,id:r.id,start_at:new Date(d.start).getTime(),end_at:new Date(d.end).getTime()});await load('bookings');msg('Schedule updated.');});
 };
 const openRecord=id=>{
  const record=rows.find(r=>String(r.id)===String(id));if(!record)return;
  if(record.kind==='job'&&window.FxBooking){void window.FxBooking.openFromCalendar(id,()=>edit(record));return;}
  edit(record);$('#edit')?.scrollIntoView({block:'start',behavior:'smooth'});
 };
 const isVisible=r=>{
  const search=$('#calendar-search').value.trim().toLowerCase(),kind=$('#calendar-kind').value,
   status=$('#calendar-status').value,history=$('#calendar-history').checked;
  if(!history&&(r.status==='cancelled'||(r.end_at<now&&!(r.kind==='job'&&r.status==='confirmed'))))return false;
  return (!search||String(r.title).toLowerCase().includes(search))&&(kind==='all'||r.kind===kind)&&
   (status==='all'||r.status===status);
 };
 const card=r=>{
  const dt=new Date(r.start_at);
  const finish=r.kind==='job'&&r.status==='confirmed'&&r.end_at<=Date.now()&&has('leads.edit');
  return '<div class="calendar-agenda-row"><button type="button" class="calendar-agenda-item" data-calendar-edit="'+E(r.id)+'">'+
   '<span class="calendar-agenda-date"><strong>'+E(dt.toLocaleDateString(undefined,{day:'2-digit'}))+'</strong>'+
   '<small>'+E(dt.toLocaleDateString(undefined,{weekday:'short'}))+'</small></span>'+
   '<span class="calendar-agenda-info"><strong>'+E(r.title)+'</strong><span>'+
   E(dt.toLocaleDateString(undefined,{month:'short',year:'numeric'}))+' · '+E(displayTime(r.start_at))+
   ' · '+E(r.kind==='block'?'Blocked time':'Job')+' · '+E(r.end_at<Date.now()&&r.status==='confirmed'?'Ready to finish':r.status)+'</span></span></button>'+
   (finish?'<button type="button" class="btn calendar-complete" data-calendar-complete="'+E(r.id)+'">Mark complete</button>':'')+'</div>';
 };
 const bind=parent=>{
  parent.querySelectorAll('[data-calendar-edit]').forEach(button=>button.onclick=()=>openRecord(button.dataset.calendarEdit));
  parent.querySelectorAll('[data-calendar-complete]').forEach(button=>button.onclick=()=>{
   if(window.FxBooking)void window.FxBooking.openFromCalendar(button.dataset.calendarComplete,null,'complete');
   else msg('Job workspace is unavailable. Refresh and reopen the calendar.');
  });
 };
 const render=()=>{
  const visible=rows.filter(isVisible).sort((a,b)=>a.start_at-b.start_at);
  $('#calendar-count').textContent=visible.length+' appointment(s)'+($('#calendar-history').checked?' including history':' active / upcoming');
  const overdue=visible.filter(r=>r.end_at<now&&r.status==='confirmed'&&r.kind==='job');
  const next=visible.filter(r=>!overdue.includes(r));
  $('#calendar-agenda').innerHTML=visible.length?
   (overdue.length?'<h4 class="calendar-section-title">Needs completion ('+overdue.length+')</h4>'+overdue.slice(-12).reverse().map(card).join(''):'')+
   (next.length?'<h4 class="calendar-section-title">Upcoming & other appointments</h4>'+next.slice(0,150).map(card).join(''):''):
   '<p class="calendar-agenda-empty">No appointments match. Use history to review past or cancelled bookings.</p>';
  bind($('#calendar-agenda'));
  const year=month.getFullYear(),m=month.getMonth(),first=new Date(year,m,1).getDay(),days=new Date(year,m+1,0).getDate();
  $('#calendar-label').textContent=month.toLocaleDateString(undefined,{month:'long',year:'numeric'});
  const dayRecords=dateKey=>visible.filter(r=>localDay(r.start_at)===dateKey);
  $('#calendar-grid').innerHTML=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=>'<div class="calendar-weekday">'+day+'</div>').join('')+
   Array.from({length:first},()=>'<div class="calendar-cell calendar-empty"></div>').join('')+
   Array.from({length:days},(_,i)=>{
    const day=i+1,key=year+'-'+String(m+1).padStart(2,'0')+'-'+String(day).padStart(2,'0'),count=dayRecords(key).length;
    return '<div class="calendar-cell"><button type="button" class="calendar-day-button'+(key===selectedDay?' is-selected':'')+
     '" data-calendar-day="'+key+'" aria-pressed="'+String(key===selectedDay)+'" aria-label="'+E(key)+', '+count+' appointments">'+
     day+(count?'<small>'+count+' job'+(count===1?'':'s')+'</small>':'')+'</button></div>';
   }).join('');
  $('#calendar-grid').querySelectorAll('[data-calendar-day]').forEach(button=>button.onclick=()=>{
   selectedDay=button.dataset.calendarDay;render();
  });
  const chosen=new Date(selectedDay+'T12:00:00');
  $('#calendar-day-heading').textContent='Jobs for '+chosen.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
  const selected=dayRecords(selectedDay);
  $('#calendar-day-list').innerHTML=selected.length?selected.map(card).join(''):'<p class="calendar-agenda-empty">No active bookings on this date.</p>';
  bind($('#calendar-day-list'));
 };
 for(const key of ['calendar-search','calendar-kind','calendar-status','calendar-history']){
  $('#'+key).addEventListener('input',render);$('#'+key).addEventListener('change',render);
 }
 $('#calendar-clear').onclick=()=>{$('#calendar-search').value='';$('#calendar-kind').value='all';$('#calendar-status').value='all';$('#calendar-history').checked=false;render();};
 const shift=delta=>{month.setDate(1);month.setMonth(month.getMonth()+delta);selectedDay=localDay(new Date(month.getFullYear(),month.getMonth(),1));render();};
 $('#calendar-prev').onclick=()=>shift(-1);$('#calendar-next').onclick=()=>shift(1);
 $('#calendar-today').onclick=()=>{month.setTime(now);month.setDate(1);selectedDay=initialDay;render();};
 $('#new').onclick=()=>edit();render();edits(rows,r=>openRecord(r.id));
}
else if(name==='posts'){const rows=await api('admin/posts');panel(`<div class="toolbar"><h2>Car care journal</h2>${has('posts.create')?'<button id="new" class="btn">Write an article</button>':''}</div>${list(rows,[['Title','title'],['Author','author_name'],['Category','category'],['Status',r=>r.published?(r.publish_at>Date.now()?'Scheduled':'Published'):r.workflow],['Updated',r=>date(r.updated_at)]])}<div id="edit"></div>`);edits(rows,editPost);
 const requestedPost=window.fx2EditBlogId;window.fx2EditBlogId=null;
 if(requestedPost){const selectedPost=rows.find(post=>post.id===requestedPost);if(selectedPost)editPost(selectedPost);else msg('The selected article is not available in your Blog workspace.');}
 if($('#new'))$('#new').onclick=()=>editPost();}
else if(name==='reviews'){const rows=await api('admin/reviews');panel(`<h2>Customer reviews</h2><p>Publish only genuine feedback with permission. Demo reviews are always hidden in production.</p><button id="new" class="btn">Add genuine review</button>${list(rows,[['Name','name'],['Rating','rating'],['Source','source'],['Sample',r=>r.is_demo?'Yes':'No'],['Published',r=>r.published?'Yes':'No']])}<div id="edit"></div>`);const edit=(r={})=>{if(r.is_demo){msg('Samples cannot be converted into genuine reviews. Add a new customer review.');return;}$('#edit').innerHTML=form('review',`${label('Display name','name',r.name,'text','required')}${area('Review','quote',r.quote,'required minlength="10"')}${select('Rating','rating',['5','4','3','2','1'],String(r.rating||5))}${label('Source','source',r.source)}${checkbox('This is genuine feedback and I have permission to publish it.','permission')}${checkbox('Publish on the website','published',r.published)}${save}`);$('#review').onsubmit=run(async e=>{const d=fields(e.target);await api('admin/reviews',{...d,id:r.id,rating:+d.rating,permission:!!d.permission,published:!!d.published});await load(tab);msg('Review saved.');});};edits(rows,edit);$('#new').onclick=()=>edit();}
else if(name==='settings'){const s=await api('admin/settings');panel('<div class="panel"><h2>Settings centre</h2><p>Manage your public website separately from internal Business Manager defaults. Choose a section below. Changes remain saved until you update them.</p><nav class="ops-section-nav" aria-label="Settings sections"><button type="button" class="ops-section-tab is-active" data-settings-view="website" aria-pressed="true">Website & branding</button><button type="button" class="ops-section-tab" data-settings-view="business" aria-pressed="false">Business operations</button></nav></div><div id="website-settings-panel"></div><div id="business-settings-panel" hidden></div>');const websitePanel=document.createElement('div');websitePanel.innerHTML=form('settings',`<h2>Business settings</h2>${label('Contact email','email',s.email,'email','required')}${label('Phone number','phone',s.phone,'tel','required')}${checkbox('This is our real business phone number. Enable click-to-call.','phoneLive',s.phoneLive)}${label('Hours / availability message','hours',s.hours)}
<label>
  Default colour palette
  <select name="theme">
    ${[
      ['orange', 'Black + Yellow'],
      ['red', 'Black + Red'],
      ['yellow', 'Red + Yellow']
    ].map(([value, title]) =>
      '<option value="' + value + '"' +
      (s.theme === value ? ' selected' : '') +
      '>' + title + '</option>'
    ).join('')}
  </select>
</label>
${label('Google review page (HTTPS URL, optional)','googleReviews',s.googleReviews,'url')}
${label('Service areas', 'areas', s.areas || 'Kitchener, Waterloo, Cambridge')}

${label('Homepage headline', 'homeHeadline', s.homeHeadline)}
${area('Homepage description', 'homeDescription', s.homeDescription)}

${label('General quote button', 'primaryCta', s.primaryCta)}
${label('Call button', 'phoneCta', s.phoneCta)}
${label('Oil change button', 'oilCta', s.oilCta)}
${label('Tire service button', 'tireCta', s.tireCta)}
${label('Battery service button', 'batteryCta', s.batteryCta)}

${label('Mobile call button', 'mobileCallLabel', s.mobileCallLabel)}
${label('Mobile quote button', 'mobileQuoteLabel', s.mobileQuoteLabel)}
${save}<p>Domain, email API keys and hosting settings stay in the private .env file. See README.</p>`);$('#website-settings-panel').append(websitePanel);$('#settings').onsubmit=run(async e=>{const d=fields(e.target);await api('admin/settings',{...d,phoneLive:!!d.phoneLive},'PATCH');adminMarkFormClean(e.target);msg('Settings saved. Refresh the public website to see them.');});
 const prefs=await api('admin/business-preferences');
 await window.FxManager.preferences($('#business-settings-panel'),prefs,api,has);
 document.querySelectorAll('[data-settings-view]').forEach(button=>{button.onclick=()=>{const business=button.dataset.settingsView==='business';$('#business-settings-panel').hidden=!business;$('#website-settings-panel').hidden=business;document.querySelectorAll('[data-settings-view]').forEach(b=>{b.setAttribute('aria-pressed',String(b===button));b.classList.toggle('is-active',b===button);});};});
}
else if(name==='apartment-events'){
 const response=await api('admin/apartment-events'),events=response.events;
 let eventEditsPending=false;adminCustomDirty=()=>eventEditsPending;
 const capture=()=>{
  for(let i=0;i<events.length;i++){
   const get=key=>document.querySelector('[name="'+key+i+'"]');
   if(!get('name'))continue;
   events[i]={...events[i],name:get('name').value,slug:get('slug').value,serviceDate:get('serviceDate').value,deadline:get('deadline').value,price:get('price').value,capacity:get('capacity').value,open:get('open').checked};
  }
 };
 const render=()=>{
  panel(`<div class="toolbar"><h2>Apartment service days</h2><button type="button" class="btn" id="add-event">Add service day</button></div><p>Each building has its own QR link and resident request form. Ontario dates apply. Requests are not confirmed appointments.</p>${events.map((ev,i)=>`<fieldset class="panel editor" data-apartment-edit data-event-index="${i}"><legend>${E(ev.name||'New service day')}</legend><p>${ev.slug?'<a href="/'+E(ev.slug)+'" target="_blank" rel="noopener">View resident page</a>':'Set the page identifier before sharing the resident link.'}</p>${label('Apartment name','name'+i,ev.name,'text','required maxlength="100"')}${label('URL identifier','slug'+i,ev.slug,'text','required pattern="[a-z0-9]+(-[a-z0-9]+)*"')}${label('Service date','serviceDate'+i,ev.serviceDate,'date','required')}${label('Booking deadline','deadline'+i,ev.deadline,'date','required')}${label('Resident on-rim price (CAD)','price'+i,ev.price,'number','required min="0" max="10000" step="0.01"')}${label('Maximum requests (0 = unlimited)','capacity'+i,ev.capacity,'number','required min="0" step="1"')}${checkbox('Accepting requests','open'+i,ev.open)}<button type="button" data-remove-event="${i}" class="btn outline">Remove service day</button></fieldset>`).join('')}<div class="admin-event-save"><button type="button" class="btn" id="save-events">Save service days</button><span id="events-note" role="status"></span></div>`);
  document.querySelectorAll('[data-apartment-edit] input,[data-apartment-edit] select,[data-apartment-edit] textarea').forEach(field=>{
   field.addEventListener('input',()=>{eventEditsPending=true;});
   field.addEventListener('change',()=>{eventEditsPending=true;});
  });
  $('#add-event').onclick=()=>{capture();events.push({name:'',slug:'',serviceDate:'',deadline:'',price:'',capacity:0,open:false});eventEditsPending=true;render();document.querySelector('[name="name'+(events.length-1)+'"]')?.focus();};
  document.querySelectorAll('[data-remove-event]').forEach(button=>button.onclick=()=>{
   capture();const i=Number(button.dataset.removeEvent);
   if(!confirm('Remove this service day from the draft? Saving will change configured events. Check existing resident requests and public links before proceeding.'))return;
   events.splice(i,1);eventEditsPending=true;render();
  });
  $('#save-events').onclick=run(async()=>{
   capture();
   for(let i=0;i<events.length;i++){
    const event=events[i],missing=!event.name.trim()||!event.slug.trim()||!event.serviceDate||!event.deadline||String(event.price).trim()==='';
    const invalid=!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(event.slug)||!Number.isFinite(Number(event.price))||Number(event.price)<0||Number(event.price)>10000||!Number.isInteger(Number(event.capacity))||Number(event.capacity)<0;
    if(missing||invalid){msg('Complete valid service day details before saving.');document.querySelector('[name="name'+i+'"]')?.closest('fieldset')?.scrollIntoView({block:'start'});return;}
   }
   const next=events.map(ev=>({...ev,price:Number(ev.price),capacity:Number(ev.capacity)}));
   await api('admin/apartment-events',{events:next},'PATCH');
   eventEditsPending=false;await load('apartment-events');msg('Service days saved.');
  });
 };
 render();
}
else if(name==='services'){
 const saved=await api('admin/services');
 const catalogue=saved;
 let kind='packages',selected=-1;
 panel('<div class="fx2-main-head"><div><h2>Services & website prices</h2><p>Edit one offering at a time. Website package prices change only when you explicitly save them. Internal effective-dated pricing is managed separately in Business Controls.</p></div><button type="button" class="btn outline" id="fx2-open-catalogue">Advanced service catalogue</button></div><nav class="fx2-kind-switch" aria-label="Service editing mode"><button type="button" class="btn outline" data-service-kind="packages" aria-pressed="true">Website packages</button><button type="button" class="btn outline" data-service-kind="services" aria-pressed="false">Service pages & SEO</button></nav><label class="fx2-search">Find an offering<input id="fx2-service-search" type="search" placeholder="Search names"></label><div id="fx2-service-list" class="fx2-card-grid"></div><div id="fx2-service-detail"></div>');
 $('#fx2-open-catalogue').onclick=()=>{window.fxRequestedBusinessTool='catalogue';document.querySelector('[data-tab="manager"]')?.click();};
 const nav=document.querySelectorAll('[data-service-kind]');
 const records=()=>kind==='packages'?catalogue.packages:catalogue.services;
 const clearEditor=()=>{$('#fx2-service-detail').replaceChildren();selected=-1;};
 const edit=async(index)=>{
  if(selected===index)return;
  if(selected!==-1&&!(await confirmAdminLeave()))return;
  const record=records()[index];if(!record)return;
  selected=index;
  const packageMode=kind==='packages';
  const intro=packageMode?'Website package':'Service information';
  $('#fx2-service-detail').innerHTML=form('services','<div class="fx2-editor-header"><h3>Edit '+E(record.name)+'</h3><p>'+E(intro)+' · Changes are not public until saved.</p></div>'+
   (packageMode
     ?label('Starting price (CAD)','price',record.price,'number','required min="0" max="10000" step="0.01"')+label('Short description','intro',record.intro,'text','required')+area('Included items (one per line)','items',(record.items||[]).join('\n'))
     :label('Search title','title',record.title)+area('Search description','description',record.description)+label('Small heading','tag',record.tag)+area('Service introduction','intro',record.intro))+
   '<p class="fx2-edit-note">Preview shows the last saved website version, not unsaved edits.</p>'+save+' <a class="btn outline" target="_blank" rel="noopener" href="'+(packageMode?'/services':'/services/'+E(record.slug||''))+'">Preview saved page</a>');
  $('#services').onsubmit=run(async e=>{
   const d=fields(e.target),updated={...record};
   if(packageMode){
    const proposed=Number(d.price);
    if(!Number.isFinite(proposed)||proposed<0||proposed>10000)throw Error('Enter a valid starting price.');
    updated.price=proposed;updated.intro=d.intro;updated.items=d.items.split('\n').map(x=>x.trim()).filter(Boolean);
    if(updated.price!==Number(record.price)&&!confirm('Change the public starting price of '+record.name+' to $'+proposed.toFixed(2)+' CAD? This updates the website immediately when saved.'))return;
   }else for(const k of ['title','description','tag','intro'])updated[k]=d[k];
   const next={...catalogue,packages:catalogue.packages.map((p,i)=>kind==='packages'&&i===index?updated:p),services:catalogue.services.map((p,i)=>kind==='services'&&i===index?updated:p)};
   await api('admin/services',next,'PATCH');
   adminMarkFormClean(e.target);await load('services');msg('Saved '+record.name+'. Website changes are now saved for this environment.');
  });
  document.querySelectorAll('[data-service-index]').forEach(b=>b.setAttribute('aria-current',String(Number(b.dataset.serviceIndex)===index)));
  $('#fx2-service-detail').scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  $('#services').querySelector('input,textarea')?.focus({preventScroll:true});
 };
 const draw=()=>{
  const q=$('#fx2-service-search').value.trim().toLowerCase(),list=records(),matches=list.map((item,index)=>({...item,index})).filter(item=>(item.name+' '+(item.intro||'')+' '+(item.title||'')).toLowerCase().includes(q));
  $('#fx2-service-list').innerHTML=matches.length?matches.map(item=>'<button type="button" class="fx2-service-card" data-service-index="'+item.index+'" aria-current="'+(item.index===selected)+'"><strong>'+E(item.name)+'</strong><small>'+(kind==='packages'?'From $'+E(Number(item.price||0).toFixed(2))+' CAD · Public starting price':E(item.title||'Website service page'))+'</small><span>Edit details</span></button>').join(''):'<p class="fx2-empty">No offerings match this search.</p>';
  document.querySelectorAll('[data-service-index]').forEach(button=>button.onclick=()=>edit(Number(button.dataset.serviceIndex)));
 };
 nav.forEach(button=>button.onclick=async()=>{
  if(button.dataset.serviceKind===kind)return;
  if(selected!==-1&&!(await confirmAdminLeave()))return;
  kind=button.dataset.serviceKind;clearEditor();
  nav.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  draw();
 });
 $('#fx2-service-search').oninput=draw;draw();
}
else if(name==='users'){
 const rows=await api('admin/users');
 const presets=[
 ['custom','Custom selection',[],null],
 ['blogger','Blogger — write own drafts',['posts.create','posts.editOwn','media.upload'],'all'],
 ['publisher','Blog publisher',['posts.create','posts.editOwn','posts.editAll','posts.publish','media.upload'],'all'],
 ['review-moderator','Review moderator',['reviews.manage','reviews.respond','reviews.request'],'all'],
 ['customer-support','Customer support',['leads.view','leads.edit','communications.view','communications.manage'],'all'],
 ['dispatcher','Dispatcher',['leads.view','leads.edit','bookings.manage','dispatch.view','dispatch.manage','events.view','events.assign'],'all'],
 ['technician','Technician — assigned jobs',['leads.view','dispatch.view','inventory.view','events.view','events.checkin'],'assigned'],
 ['scheduler','Scheduling coordinator',['leads.view','bookings.manage','dispatch.view','dispatch.manage'],'all'],
 ['inventory','Inventory clerk',['inventory.view','inventory.manage'],'all'],
 ['events','Event coordinator',['events.view','events.manage','events.checkin','events.convert','events.assign'],'all'],
 ['content','Marketing & content',['posts.create','posts.editOwn','posts.editAll','media.upload','growth.view','reviews.request'],'all'],
 ['finance-view','Finance viewer',['finance.view','reports.view','documents.view'],'all'],
 ['finance','Finance manager',['finance.view','finance.manage','finance.approve','documents.view','documents.manage','reports.view'],'all'],
 ['reports','Reports viewer',['reports.view'],'all'],
 ['operations','Operations manager',['leads.view','leads.edit','bookings.manage','dispatch.view','dispatch.manage','inventory.view','inventory.manage','reports.view','events.view','events.manage'],'all'],
 ['admin','Administrator — all everyday duties',Object.keys(permissions).filter(p=>!['media.delete','privacy.manage','documents.hold','integrations.manage','backups.restore'].includes(p)),'all']
 ];
 const groups={
  'Customer requests':['leads.','bookings.'],
  'Jobs & operations':['dispatch.','inventory.','finance.','reports.'],
  'Communications':['communications.'],
  'Website & reviews':['posts.','media.','reviews.','services.','settings.'],
  'Administration & security':['users.','roles.','audit.','data.','documents.','backups.','privacy.','integrations.','system.'],
  'Apartment events':['events.'],
  'Growth':['growth.']
 };
 panel('<div class="fx3-main-head"><div><h2>Staff access</h2><p>Give each staff member only the access they need. Changes revoke their active sessions. The owner account is protected.</p></div><button id="new" class="btn">Add staff member</button></div>'+list(rows,[['Username','username'],['Name','name'],['Active',r=>r.active?'Yes':'No'],['Two-step sign-in',r=>r.two_factor?'Enabled':'Not enabled']])+'<div id="edit"></div>');
 // Ownership changes are separately accepted by the appointed Administrator.
 // They never take effect merely by selecting a role preset.
 const ownershipContainer=document.createElement('section');
 ownershipContainer.id='fx3-ownership-transfer';ownershipContainer.className='panel fx3-ownership-transfer';
 const pending=await api('admin/ownership-transfer').catch(()=>null);
 if(me.is_owner){
  const administrators=rows.filter(row=>row.active&&row.role_id==='administrator'&&!row.is_owner&&row.record_scope==='all');
  ownershipContainer.innerHTML='<h3>Ownership transfer (Owner only)</h3><p>Transfer ownership only to an active Administrator. This is a separate, two-person process: you approve it, then that Administrator signs in and accepts. Both accounts will be signed out. Your account becomes an Administrator afterwards.</p>'+
   (pending?.pending?.from_user_id===me.id?'<p role="status">Waiting for '+E(pending.pending.to_username)+' to accept before '+E(new Date(pending.pending.expires_at).toLocaleString())+'.</p>':'')+
   (administrators.length?'<form id="fx3-transfer-prepare"><label>Administrator recipient<select name="target_id" required>'+administrators.map(row=>'<option value="'+E(row.id)+'">'+E(row.name)+' ('+E(row.username)+')</option>').join('')+'</select></label><label>Type TRANSFER TO followed by the exact username<input name="confirmation" autocomplete="off" required></label><label>Your current password<input type="password" name="approval_password" autocomplete="current-password" required></label><label>Current authenticator or recovery code (if enabled)<input name="approval_code" autocomplete="one-time-code"></label><button class="btn" type="submit">Request ownership transfer</button></form>':'<p>No eligible Administrator yet. Appoint a trusted Administrator first.</p>')+
   (pending?.pending?.from_user_id===me.id?'<form id="fx3-transfer-cancel"><label>Your current password<input type="password" name="approval_password" required></label><label>Authenticator or recovery code<input name="approval_code"></label><button type="submit" class="btn outline">Cancel pending transfer</button></form>':'')+
   '<p id="fx3-transfer-status" role="status"></p>';
  const prepare=ownershipContainer.querySelector('#fx3-transfer-prepare');
  if(prepare)prepare.onsubmit=run(async event=>{
   const d=fields(event.target),selected=administrators.find(row=>row.id===d.target_id);
   if(!selected)return;
   if(d.confirmation!=='TRANSFER TO '+selected.username)throw Error('Type TRANSFER TO '+selected.username+' exactly.');
   if(!confirm('Request transfer to '+selected.username+'? They must separately accept. Your account will become Administrator when accepted.'))return;
   const result=await api('admin/ownership-transfer',{...d,action:'prepare'});
   event.target.reset();
   ownershipContainer.querySelector('#fx3-transfer-status').textContent=result.notice||'Transfer request prepared.';
   await load('users');
  });
  const cancel=ownershipContainer.querySelector('#fx3-transfer-cancel');
  if(cancel)cancel.onsubmit=run(async event=>{
   if(!confirm('Cancel the pending ownership transfer?'))return;
   await api('admin/ownership-transfer',{...fields(event.target),action:'cancel'});
   event.target.reset();await load('users');
   msg('Ownership transfer cancelled.');
  });
 }else if(pending?.pending?.to_user_id===me.id){
  ownershipContainer.innerHTML='<h3>Ownership transfer awaiting your approval</h3><p>The current Owner has nominated you. Accepting will make you the Owner and their account an Administrator. Both accounts will be signed out. Confirm carefully.</p>'+
   '<form id="fx3-transfer-accept"><label>Type ACCEPT OWNERSHIP<input name="confirmation" autocomplete="off" required></label><label>Your account password<input type="password" name="approval_password" required autocomplete="current-password"></label><label>Current authenticator or recovery code (if enabled)<input name="approval_code" autocomplete="one-time-code"></label><button type="submit" class="btn">Accept ownership</button></form><p role="status">This request expires '+E(new Date(pending.pending.expires_at).toLocaleString())+'.</p>';
  const accept=ownershipContainer.querySelector('form');
  accept.onsubmit=run(async event=>{
   const d=fields(event.target);
   if(d.confirmation!=='ACCEPT OWNERSHIP')throw Error('Type ACCEPT OWNERSHIP exactly.');
   if(!confirm('Accept ownership of FxMyRide? Both accounts will be signed out immediately.'))return;
   const result=await api('admin/ownership-transfer',{...d,action:'accept'});
   event.target.reset();
   if(result.signIn){adminSkipUnloadWarning=true;location.href='/admin';}
  });
 }else ownershipContainer.innerHTML='<h3>Owner-only controls</h3><p>Only the Owner can appoint an Administrator, remove protected records or initiate a transfer of ownership.</p>';
 const securityDisclosure=document.createElement('details');
 securityDisclosure.className='fx3-security-disclosure';
 const securityToggle=document.createElement('summary');
 securityToggle.textContent='Advanced security · Ownership transfer'+(pending?.pending?' (pending)':'');
 securityDisclosure.append(securityToggle,ownershipContainer);
 $('#edit').after(securityDisclosure);
 const edit=(r={permissions:[],active:true,record_scope:'all'})=>{
  if(r.is_owner){msg('Owner access is protected. Use My account for owner security changes.');return;}
  if(!me.is_owner&&(r.role_id==='administrator'||r.permissions.some(p=>['users.manage','roles.manage'].includes(p)))){
   msg('Only the owner may change an administrator account.');return;
  }
  if(r.id&&r.permissions.some(p=>!has(p))){msg('This staff member has permissions you cannot delegate. Ask the owner to edit this account so no existing permissions are silently lost.');return;}
  const available=Object.entries(permissions).filter(([key])=>has(key)&&!['media.delete','privacy.manage','documents.hold','integrations.manage','backups.restore'].includes(key)&&(me.is_owner||!['users.manage','roles.manage'].includes(key)));
  const groupHtml=Object.entries(groups).map(([title,prefixes])=>{
   const filtered=available.filter(([key])=>prefixes.some(prefix=>key.startsWith(prefix)));
   if(!filtered.length)return '';
   return '<fieldset class="fx3-permission-group"><legend>'+E(title)+'</legend><div class="fx3-permission-controls"><span data-permission-count>0 selected</span><button type="button" class="btn outline" data-permission-all>Select all</button><button type="button" class="btn outline" data-permission-none>Clear all</button></div><div class="fx3-permission-items">'+filtered.map(([key,description])=>checkbox(description,key,r.permissions.includes(key))).join('')+'</div></fieldset>';
  }).join('');
  $('#edit').innerHTML=form('staff',
   '<div class="fx3-main-head"><h3>'+(r.id?'Edit staff access':'New staff member')+'</h3><button type="button" class="btn outline" id="fx3-staff-cancel">Close editor</button></div>'+
   label('Username','username',r.username,'text','required minlength="3" maxlength="50" autocomplete="off" aria-describedby="fx3-username-help"')+
   '<p id="fx3-username-help" class="fx3-field-help">Use 3–50 lowercase letters, numbers, dots, underscores or hyphens. Example: blog.editor</p>'+
   label('Display name','name',r.name,'text','required minlength="2" maxlength="100"')+
   label(r.id?'New password (leave blank to keep)':'Initial password','password','','password',r.id?'minlength="12" autocomplete="new-password"':'required minlength="12" autocomplete="new-password"')+
   checkbox('Account active','active',r.active)+
   '<p class="fx3-picker-intro">Choose role presets <strong>or</strong> set permissions manually. Open either section whenever you need it.</p>'+
   '<details class="fx3-role-presets fx3-access-disclosure" id="fx3-role-presets"><summary><span>Combine role presets</span><span class="fx3-disclosure-count" id="fx3-preset-compact">Choose roles</span></summary><div class="fx3-access-disclosure-body"><p class="fx3-field-help">Select one or several job roles. Their permissions combine automatically; you can customize them below. Nothing saves until you press Save staff access.</p><div class="fx3-presets-list">'+presets.filter(p=>p[0]!=='custom').map(p=>'<label><input type="checkbox" data-staff-preset value="'+E(p[0])+'"'+(r.role_id==='administrator'&&p[0]==='admin'?' checked':'')+(p[0]==='admin'&&!me.is_owner?' disabled':'')+'> '+E(p[1])+(p[0]==='admin'?' · Owner appointment only':'')+'</label>').join('')+'</div><p id="fx3-preset-help" role="status" class="fx3-field-help">Only the owner can appoint another Administrator. Existing permissions stay unchanged unless you choose a preset or edit a checkbox.</p><button type="button" class="btn outline fx3-switch-editor" id="fx3-go-manual">Customize individual permissions</button></div></details>'+
   '<label>Which records can this person access?<select name="record_scope"><option value="all"'+((r.record_scope||'all')==='all'?' selected':'')+'>All records allowed by their permissions</option><option value="assigned"'+(r.record_scope==='assigned'?' selected':'')+'>Only jobs assigned to them</option></select></label><p class="fx3-field-help">All records: they can work with any customers or jobs their permissions allow. Assigned only: they can work only on jobs assigned to them; some broad customer, finance and export tools are unavailable. Usually select All for Administrators, Finance and Dispatchers, and Assigned only for Technicians.</p>'+
   '<details class="fx3-permissions fx3-access-disclosure" id="fx3-permissions"><summary><span>Allowed permissions</span><span class="fx3-disclosure-count" id="fx3-staff-count">0 selected</span></summary><div class="fx3-access-disclosure-body"><p class="fx3-field-help">Optional: fine-tune individual permissions. You can save the selected presets without opening this section.</p>'+groupHtml+'<button type="button" class="btn outline fx3-switch-editor" id="fx3-go-presets">Choose role presets instead</button></div></details>'+
   '<details class="fx3-sensitive"><summary>Confirm privileged changes</summary><p>Use your current password and authenticator code when required. These are never included in the review summary.</p>'+
   label('Your current password','approval_password','','password','autocomplete="current-password"')+
   label('Authenticator or recovery code','approval_code')+'</details>'+
   '<div class="fx3-permission-review"><h4>Review before saving</h4><p id="fx3-staff-review"></p></div><p id="fx3-staff-error" role="alert" class="fx3-error"></p><button type="submit" class="btn">Save staff access</button>'
  );
  const formEl=$('#staff');formEl.noValidate=true;
  const presetPanel=formEl.querySelector('#fx3-role-presets'),permissionPanel=formEl.querySelector('#fx3-permissions');
  const openAccessPanel=(panel)=>{
   const other=panel===presetPanel?permissionPanel:presetPanel;
   other.open=false;panel.open=true;
   panel.scrollIntoView({block:'nearest',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
   panel.querySelector('summary')?.focus({preventScroll:true});
  };
  [presetPanel,permissionPanel].forEach(panel=>panel.addEventListener('toggle',()=>{
   if(panel.open)(panel===presetPanel?permissionPanel:presetPanel).open=false;
  }));
  formEl.querySelector('#fx3-go-manual').onclick=()=>openAccessPanel(permissionPanel);
  formEl.querySelector('#fx3-go-presets').onclick=()=>openAccessPanel(presetPanel);
  $('#fx3-staff-cancel').onclick=async()=>{if(await confirmAdminLeave())$('#edit').replaceChildren();};
  const checks=[...formEl.querySelectorAll('.fx3-permission-items input[type=checkbox]')];
  const activeChecks=()=>checks.filter(c=>c.checked);
  const refresh=()=>{
   formEl.querySelectorAll('.fx3-permission-group').forEach(group=>{
    const groupChecks=[...group.querySelectorAll('input[type=checkbox]')];
    group.querySelector('[data-permission-count]').textContent=groupChecks.filter(c=>c.checked).length+' of '+groupChecks.length+' selected';
   });
   $('#fx3-staff-count').textContent=activeChecks().length+' of '+checks.length+' selected';
   const checkedPresets=[...formEl.querySelectorAll('[data-staff-preset]:checked')];
   $('#fx3-preset-compact').textContent=checkedPresets.length?checkedPresets.length+' preset'+(checkedPresets.length===1?'':'s')+' selected':'Choose roles';
   const chosen=activeChecks().map(c=>permissions[c.name]||c.name);
   $('#fx3-staff-review').textContent=(chosen.length?chosen.join(' · '):'No permissions selected.')+' · Records: '+(formEl.elements.record_scope.value==='assigned'?'assigned only':'all permitted records')+'.';
  };
  formEl.querySelectorAll('.fx3-permission-group').forEach(group=>{
   const groupChecks=[...group.querySelectorAll('input[type=checkbox]')];
   for(const [selector,state] of [['[data-permission-all]',true],['[data-permission-none]',false]]){
    group.querySelector(selector).onclick=()=>{groupChecks.forEach(c=>{c.checked=state;});formEl.dataset.dirty='true';refresh();};
   }
  });
  const presetBoxes=[...formEl.querySelectorAll('[data-staff-preset]')];
  const selectedPresets=()=>presets.filter(item=>presetBoxes.some(box=>box.checked&&box.value===item[0]));
  const applyPresets=()=>{
   const selected=selectedPresets(),combined=new Set(selected.flatMap(item=>item[2]));
   checks.forEach(c=>{c.checked=combined.has(c.name);});
   if(selected.some(item=>item[3]==='all'))formEl.elements.record_scope.value='all';
   else if(selected.some(item=>item[3]==='assigned'))formEl.elements.record_scope.value='assigned';
   formEl.dataset.dirty='true';refresh();
   const unavailable=[...combined].filter(p=>!available.some(([key])=>key===p));
   $('#fx3-preset-help').textContent=selected.length
    ?selected.length+' preset(s) combined. '+activeChecks().length+' available permission(s) selected.'+(unavailable.length?' Restricted permissions were left unchecked. Ask the owner if needed.':'')+' You can still customize the checkboxes below.'
    :'No preset selected. Choose any combination or select permissions manually.';
  };
  presetBoxes.forEach(box=>box.addEventListener('change',applyPresets));
  checks.forEach(c=>c.addEventListener('change',()=>{$('#fx3-preset-help').textContent='Custom permissions adjusted. Your selected presets were a starting point; the checked permissions below are what will be saved.';refresh();}));
  formEl.elements.record_scope.addEventListener('change',refresh);
  refresh();
  formEl.onsubmit=run(async e=>{
   const d=fields(e.target),username=String(d.username||'').trim(),name=String(d.name||'').trim(),error=$('#fx3-staff-error');
   error.textContent='';
   if(!/^[a-z0-9._-]{3,50}$/.test(username)){error.textContent='Username must be 3–50 lowercase letters, numbers, dots, underscores or hyphens. Capital letters are not accepted.';e.target.elements.username.focus();return;}
   if(name.length<2||name.length>100){error.textContent='Display name must be 2–100 characters.';e.target.elements.name.focus();return;}
   if((!r.id||d.password)&&String(d.password||'').length<12){error.textContent='Use a password of at least 12 characters.';e.target.elements.password.focus();return;}
   const granted=activeChecks().map(c=>c.name);
   const adminSet=new Set(presets.find(p=>p[0]==='admin')[2]);
   const isFullAdmin=me.is_owner&&granted.length===adminSet.size&&granted.every(p=>adminSet.has(p));
   const assignedRole=isFullAdmin?'administrator':'custom';
   if(!['all','assigned'].includes(d.record_scope)){error.textContent='Choose a valid record scope.';return;}
   if(!confirm('Save staff access for '+username+'? '+granted.length+' permission(s), '+d.record_scope+' records. Any active sessions will be signed out.'))return;
   await api('admin/users',{id:r.id,username,name,password:d.password,active:!!d.active,approval_password:d.approval_password,approval_code:d.approval_code,record_scope:d.record_scope,role_id:assignedRole,permissions:granted});
   formEl.dataset.dirty='false';await load('users');msg('Staff account saved and existing sessions revoked.');
  });
  if(r.id&&!r.is_owner&&me.is_owner&&r.active){
   const remove=document.createElement('form');remove.id='fx3-remove-staff';remove.className='panel fx3-remove-staff';
   remove.innerHTML='<h3>Remove staff access (Owner only)</h3><p>This disables the account, revokes every session, and removes permissions. Job history and audit records are retained. This is not permanent erasure.</p>'+
     '<label>Type REMOVE '+E(r.username)+'<input name="confirmation" required autocomplete="off"></label>'+
     '<label>Your current password<input name="approval_password" type="password" required autocomplete="current-password"></label>'+
     '<label>Authenticator or recovery code (if enabled)<input name="approval_code" autocomplete="one-time-code"></label>'+
     '<button type="submit" class="btn outline">Remove this staff member’s access</button>';
   $('#edit').append(remove);
   remove.onsubmit=run(async event=>{
    const payload=fields(event.target);
    if(payload.confirmation!=='REMOVE '+r.username)throw Error('Type REMOVE '+r.username+' exactly.');
    if(!confirm('Remove access for '+r.username+'? Sessions and permissions will be revoked. This will be recorded in the audit history.'))return;
    const result=await api('admin/users',{action:'remove',id:r.id,...payload});
    event.target.reset();await load('users');msg(result.notice||'Staff access removed.');
   });
  }
  $('#edit').scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 };
 edits(rows,edit);$('#new').onclick=()=>edit();
}
else if(name==='audit'){
 const rows=await api('admin/audit');
 const typeOf=action=>{const a=String(action||'').toLowerCase();if(a.includes('login')||a.includes('password')||a.includes('2fa')||a.includes('account')||a.includes('session'))return 'Security & access';if(a.includes('booking')||a.includes('schedule'))return 'Scheduling';if(a.includes('lead')||a.includes('callback'))return 'Customer requests';if(a.includes('post')||a.includes('blog')||a.includes('media'))return 'Content & media';if(a.includes('apartment')||a.includes('event'))return 'Apartment events';if(a.includes('review'))return 'Reviews';if(a.includes('service')||a.includes('package')||a.includes('price'))return 'Services & pricing';if(a.includes('setting'))return 'Website settings';if(a.includes('user')||a.includes('staff'))return 'Staff management';if(a.includes('export')||a.includes('backup'))return 'Exports & data';return 'Other activity';};
 const titleOf=a=>String(a||'Unknown action').replace(/[._-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
 const types=[...new Set(rows.map(r=>typeOf(r.action)))].sort(),staff=[...new Set(rows.map(r=>r.username||r.user_id||'Unknown'))].sort();
 panel(`<div class="audit-overview"><div class="panel"><span>Recorded activities</span><strong>${rows.length}</strong></div><div class="panel"><span>Activity types</span><strong>${types.length}</strong></div><div class="panel"><span>Staff members</span><strong>${staff.length}</strong></div></div><details class="audit-filter-details panel"><summary>Search and filter activities</summary><div class="audit-filters"><label>Search activity<input id="audit-search" type="search" placeholder="Search actions or references"></label><label>Activity type<select id="audit-type"><option value="">All activity types</option>${types.map(x=>`<option value="${E(x)}">${E(x)}</option>`).join('')}</select></label><label>Performed by<select id="audit-staff"><option value="">All staff</option>${staff.map(x=>`<option value="${E(x)}">${E(x)}</option>`).join('')}</select></label><label>Time period<select id="audit-period"><option value="all">All available</option><option value="today">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label><label>Group results by<select id="audit-group"><option value="none">Timeline (newest first)</option><option value="date">Date</option><option value="type">Activity type</option><option value="staff">Staff member</option></select></label><button class="btn outline" type="button" id="audit-clear">Clear filters</button></div></details><div class="audit-results-bar"><strong id="audit-count"></strong><span>Latest 500 recorded events · newest first</span></div><div id="audit-results"></div>`);
 const controls=['audit-search','audit-type','audit-staff','audit-period','audit-group'];
 const render=()=>{
  const q=$('#audit-search').value.trim().toLowerCase(),type=$('#audit-type').value,person=$('#audit-staff').value,period=$('#audit-period').value,group=$('#audit-group').value,now=Date.now();
  const today=new Date();today.setHours(0,0,0,0);
  const filtered=rows.filter(r=>{const t=Number(r.created_at)||0;return (!q||[r.action,r.target,r.username,r.user_id].join(' ').toLowerCase().includes(q))&&(!type||typeOf(r.action)===type)&&(!person||(r.username||r.user_id||'Unknown')===person)&&(period==='all'||t>=(period==='today'?today.getTime():now-Number(period)*86400000));});
  $('#audit-count').textContent=`${filtered.length} of ${rows.length} activities`;
  const row=r=>`<tr><td><span class="audit-date">${E(date(r.created_at))}</span></td><td><span class="audit-actor">${E(r.username||r.user_id||'Unknown')}</span></td><td><span class="audit-type-pill">${E(typeOf(r.action))}</span></td><td><strong>${E(titleOf(r.action))}</strong><small>${E(r.action)}</small></td><td>${E(r.target||'—')}</td></tr>`;
  const table=items=>`<div class="table-wrap audit-table-wrap"><table><thead><tr><th>Performed at</th><th>Performed by</th><th>Type</th><th>Action</th><th>Reference</th></tr></thead><tbody>${items.map(row).join('')}</tbody></table></div>`;
  if(!filtered.length){$('#audit-results').innerHTML='<div class="panel audit-empty">No activity matches your filters.</div>';return;}
  if(group==='none'){
   $('#audit-results').innerHTML='<ol class="fx3-audit-timeline">'+filtered.map(r=>
    '<li><div class="fx3-audit-event"><strong>'+E(titleOf(r.action))+'</strong><span>'+E(date(r.created_at))+'</span></div><p>By '+E(r.username||r.user_id||'Unknown')+' · '+E(typeOf(r.action))+'</p><details><summary>Technical details</summary><dl><dt>Action</dt><dd>'+E(r.action)+'</dd><dt>Record</dt><dd>'+E(r.target||'Not recorded')+'</dd></dl></details></li>'
   ).join('')+'</ol>';return;
  }
  const key=r=>group==='type'?typeOf(r.action):group==='staff'?(r.username||r.user_id||'Unknown'):new Date(r.created_at).toLocaleDateString(undefined,{weekday:'short',year:'numeric',month:'long',day:'numeric'});
  const grouped=new Map();for(const r of filtered){const k=key(r);if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(r);}
  $('#audit-results').innerHTML=[...grouped].map(([name,items])=>`<section class="audit-group"><div class="audit-group-title"><h3>${E(name)}</h3><span>${items.length} ${items.length===1?'activity':'activities'}</span></div>${table(items)}</section>`).join('');
 };
 controls.forEach(id=>$('#'+id).addEventListener(id==='audit-search'?'input':'change',render));
 $('#audit-clear').onclick=()=>{for(const id of controls){const el=$('#'+id);el.value=id==='audit-period'?'all':id==='audit-group'?'none':'';}render();};
 render();
}
else if(name==='tools'){
 panel('<div class="fx3-main-head"><div><h2>Exports & backups</h2><p>Choose between portable data exports and verified encrypted recovery archives. They are not interchangeable.</p></div></div><div class="fx3-action-cards">'+
 (has('data.export')?'<section class="panel"><h3>Download business records</h3><p>JSON and leads CSV are portable exports, not complete restore-ready backups.</p><a class="btn outline" href="/api/admin/export" download="fxmyride-export.json">JSON export</a> <a class="btn outline" href="/api/admin/export?type=csv" download="fxmyride-leads.csv">Leads CSV</a><button type="button" class="btn" data-open-bm="exports">Secure time-limited exports</button></section>':'')+
 (has('backups.view')?'<section class="panel"><h3>Encrypted backups & recovery</h3><p>Requires a private encryption key. Isolated restore checks never overwrite the live database.</p><button type="button" class="btn" data-open-bm="backups">Open backups & recovery</button><p class="small">Manual server backup instructions are in the project README. Offsite storage is not guaranteed.</p></section>':'')+
 (has('system.view')?'<section class="panel"><h3>System health</h3><p>See diagnostics for your current environment. Production verification is separate.</p><button type="button" class="btn outline" data-open-bm="system-health">View system health</button></section>':'')+'</div>');
 document.querySelectorAll('[data-open-bm]').forEach(button=>button.onclick=()=>{window.fxRequestedBusinessTool=button.dataset.openBm;document.querySelector('[data-tab="manager"]')?.click();});
}
else if(name==='account'){panel(form('account',`<h2>My account</h2><p>Signed in as ${E(me.username)}. Two-step sign-in: ${me.two_factor?'enabled':'not enabled'}.</p>${label('Current password','password','','password','required')}${label('Authenticator / recovery code','code')}${label('New password (for password change only)','newPassword','','password','minlength="12"')}${select('Action','action',['password','prepare2fa','enable2fa','disable2fa'])}<p>To enable two-step sign-in, choose prepare2fa, enter the secret in your authenticator, then choose enable2fa and enter its current code. Save the recovery codes offline.</p>${save}<pre id="account-result"></pre>`));$('#account').onsubmit=run(async e=>{const result=await api('admin/account',fields(e.target));$('#account-result').textContent=result.codes?'Save these one-use recovery codes now:\n'+result.codes.join('\n')+'\nSign in again to continue.':result.secret?'Authenticator setup secret:\n'+result.secret+'\nChoose enable2fa and enter the current code.':'Saved. Please sign in again.';if(result.signIn)location.href='/admin';});}}
async function editPost(p={category:'Car Care',workflow:'draft',format:'html'}){const editable=!p.published||has('posts.publish');$('#edit').innerHTML=form('post',`<h2>${p.id?'Edit article':'New article'}</h2>${!editable?'<p class="notice">A publisher must edit or unpublish a live article.</p>':''}${label('Title','title',p.title,'text','required minlength="3" maxlength="150"')}${label('URL slug — keep stable after publication','slug',p.slug,'text','required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxlength="100"')}${label('Category','category',p.category)}${label('SEO title (optional)','seo_title',p.seo_title,'text','maxlength="150"')}${label('SEO description (optional)','seo_description',p.seo_description,'text','maxlength="300"')}${label('Canonical URL (optional)','canonical_url',p.canonical_url,'url')}${area('Summary / search description','excerpt',p.excerpt,'required minlength="10" maxlength="300"')}<div class="toolbar editor-toolbar" aria-label="Text formatting">${[['bold','Bold'],['italic','Italic'],['h2','Heading 2'],['h3','Heading 3'],['p','Paragraph'],['insertUnorderedList','List'],['insertOrderedList','Numbered list'],['blockquote','Quote'],['link','Link'],['table','Table']].map(([c,t])=>`<button type="button" data-command="${c}">${t}</button>`).join('')}</div><div id="body-editor" contenteditable="true" role="textbox" aria-label="Article body" aria-multiline="true"></div><p class="small">Select text before formatting. Paste plain text. Images can be inserted below; select a table cell to edit it.</p>${(has('media.upload')||has('posts.create')||has('posts.editOwn')||has('posts.editAll')||has('posts.publish'))?`<section class="blog-photo-panel"><div class="blog-photo-heading"><h3>Article photos</h3><p>Choose an existing image visually, or upload a new one. Use any image as the cover or insert it in the article.</p></div><button type="button" id="browse-blog-photos" class="btn blog-browse-photos">Browse Media Library</button><details class="blog-quick-upload" ${has('media.upload')?'':'hidden'}><summary>Quick upload from your device</summary><div class="blog-quick-upload-body"><label>JPEG, PNG or WebP<input type="file" id="image-file" accept="image/jpeg,image/png,image/webp"></label>${label('Describe the image (alt text)','image_alt')}${label('Caption (optional)','caption')}<button type="button" id="upload-inline" class="btn outline">Upload into article</button> <button type="button" id="upload-cover" class="btn outline">Upload as cover</button></div></details></section>`:''}<section class="blog-cover-card" aria-label="Article cover image"><h3>Article cover image</h3><div class="blog-cover-visual"><img id="blog-cover-photo" alt="" hidden><span id="blog-cover-state">No cover image selected</span></div><p>Choose “Use as cover image” from the photo gallery to update this picture.</p></section><details class="blog-media-advanced"><summary>Advanced cover path and description</summary>${label('Cover image path (uploaded image)','cover',p.cover)}${label('Cover alternative text','cover_alt',p.cover_alt)}</details>${select('Editorial status','workflow',['draft','review','published'],p.workflow)}${has('posts.publish')?checkbox('Publish (or schedule for the date below)','published',p.published):'<p>A publisher will review your draft before it goes live.</p>'}${has('posts.publish')?label('Publish at (blank = now; device timezone)','publish_at',local(p.publish_at),'datetime-local'):''}${editable?save:''}${p.id?` <a target="_blank" rel="noopener" class="btn outline" href="/admin/preview/${E(p.id)}">Preview saved article</a><button type="button" id="history" class="btn outline">Revision history</button>`:''}<div id="revisions"></div>`);
const editor=$('#body-editor');editor.innerHTML=p.format==='html'?(p.body||''):String(p.body||'').split(/\n\n+/).map(t=>t.startsWith('## ')?'<h2>'+E(t.slice(3))+'</h2>':'<p>'+E(t).replaceAll('\n','<br>')+'</p>').join('');editor.addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));});editor.addEventListener('drop',e=>e.preventDefault());document.querySelectorAll('[data-command]').forEach(b=>{b.onmousedown=e=>e.preventDefault();b.onclick=()=>{const c=b.dataset.command;editor.focus();if(['h2','h3','p','blockquote'].includes(c))document.execCommand('formatBlock',false,c);else if(c==='link'){const u=prompt('Link URL (https:// or /services/...)');if(u&&/^(https?:\/\/|\/[^/])/.test(u))document.execCommand('createLink',false,u);}else if(c==='table')document.execCommand('insertHTML',false,'<table><tbody><tr><th>Heading</th><th>Heading</th></tr><tr><td>Detail</td><td>Detail</td></tr></tbody></table><p><br></p>');else document.execCommand(c);};});
const coverInput=$('#post')?.elements.cover,coverAlt=$('#post')?.elements.cover_alt;
const coverPhoto=$('#blog-cover-photo'),coverState=$('#blog-cover-state');
const paintCover=()=>{
 if(!coverPhoto||!coverState)return;
 const path=String(coverInput?.value||'');
 if(new RegExp('^/uploads/[a-f0-9-]{36}[.](png|jpg|webp)$','i').test(path)){
  coverPhoto.src=path;coverPhoto.alt=coverAlt?.value||'Article cover';coverPhoto.hidden=false;coverState.hidden=true;
 }else{coverPhoto.hidden=true;coverPhoto.removeAttribute('src');coverState.hidden=false;coverState.textContent=path?'Cover path has no gallery preview':'No cover image selected';}
};
coverInput?.addEventListener('input',paintCover);coverAlt?.addEventListener('input',paintCover);paintCover();
const browse=$('#browse-blog-photos');
if(browse){
 browse.onclick=run(async()=>{
  const selection=window.getSelection();
  const savedRange=selection?.rangeCount&&editor.contains(selection.anchorNode)?selection.getRangeAt(0).cloneRange():null;
  const addToArticle=image=>{
   if(!/^\/uploads\/[a-f0-9-]{36}\.(png|jpg|webp)$/i.test(image.path)||image.archived_at||image.deleted_at)throw Error('Choose an active uploaded image.');
   const figure=document.createElement('figure'),img=document.createElement('img'),caption=document.createElement('figcaption'),after=document.createElement('p');
   img.src=image.path;img.alt=image.alt||image.filename||'Article image';
   caption.textContent='';figure.append(img,caption);
   if(savedRange&&editor.contains(savedRange.commonAncestorContainer)){
    const range=savedRange.cloneRange();range.collapse(false);range.insertNode(figure);figure.after(after);
   }else editor.append(figure,after);
   editor.dispatchEvent(new Event('input',{bubbles:true}));
   msg('Image inserted into your article. Save the article to publish the change.');
  };
  const useCover=image=>{
   if(!/^\/uploads\/[a-f0-9-]{36}\.(png|jpg|webp)$/i.test(image.path)||image.archived_at||image.deleted_at)throw Error('Choose an active uploaded image.');
   const form=$('#post');form.elements.cover.value=image.path;form.elements.cover_alt.value=image.alt||image.filename||'Cover image';
   form.elements.cover.dispatchEvent(new Event('input',{bubbles:true}));
   msg('Cover photo selected. Save your article to keep it.');
  };
  await window.FxBusinessExperience.openMediaLibrary({
   api:(route,data)=>api('admin/'+route,data),
   has,
   onInsert:addToArticle,
   onCover:useCover
  });
 });
}
const autosaveStatus=document.createElement('p');autosaveStatus.setAttribute('role','status');editor.after(autosaveStatus);let autosaveTimer;const draftKey=p.id||browserUUID();const postForm=$('#post');postForm.addEventListener('input',()=>{postForm.dataset.dirty='true';clearTimeout(autosaveTimer);autosaveTimer=setTimeout(async()=>{if(!postForm.isConnected)return;try{const content={...fields(postForm),body:editor.innerHTML};await api('admin/blog-editorial',{action:'autosave',id:p.id,version:p.version,draft_key:draftKey,content});autosaveStatus.textContent='Draft autosaved. Save the article to apply these changes.';}catch(error){autosaveStatus.textContent='Autosave: '+error.message;}},1500);});
const upload=async cover=>{const file=$('#image-file').files[0];if(!file)throw Error('Choose an image first.');if(file.size>15*1024*1024)throw Error('Choose an image under 15 MB.');const f=$('#post'),alt=f.elements.image_alt.value;if(!alt.trim())throw Error('Describe the image first.');const bitmap=await createImageBitmap(file),scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();const data=canvas.toDataURL('image/webp',.85).split(',')[1];const r=await api('admin/media',{data,alt,filename:file.name});if(cover){f.elements.cover.value=r.path;f.elements.cover_alt.value=alt;f.elements.cover.dispatchEvent(new Event('input',{bubbles:true}));}else{const figure=document.createElement('figure'),img=document.createElement('img'),caption=document.createElement('figcaption');img.src=r.path;img.alt=alt;caption.textContent=f.elements.caption.value;figure.append(img,caption);editor.append(figure,document.createElement('p'));editor.dispatchEvent(new Event('input',{bubbles:true}));}msg('Image uploaded. Save the article to keep the change.');};if($('#upload-inline')){$('#upload-inline').onclick=run(()=>upload(false));$('#upload-cover').onclick=run(()=>upload(true));}
$('#post').onsubmit=run(async e=>{const d=fields(e.target);if(d.published&&(!p.published||(d.publish_at||'')!==(local(p.publish_at)||''))&&!confirm('Publish or schedule this article on the public website? Check its text, cover, links and date first.'))return;await api('admin/posts',{...d,id:p.id,version:p.version,body:editor.innerHTML,published:!!d.published,publish_at:d.publish_at?new Date(d.publish_at).getTime():null},p.id?'PATCH':'POST');clearTimeout(autosaveTimer);delete postForm.dataset.dirty;await load('posts');msg('Article saved.');});if($('#history'))$('#history').onclick=run(async()=>{const rs=await api('admin/revisions?id='+encodeURIComponent(p.id));$('#revisions').innerHTML='<h3>Saved revisions</h3><p>Restore loads the older text into this editor. Check it and save to confirm the restore.</p>'+rs.map((r,i)=>`<button class="btn outline" type="button" data-restore="${i}">${E(date(r.created_at))}</button>`).join('');document.querySelectorAll('[data-restore]').forEach(b=>b.onclick=()=>{const old=JSON.parse(rs[+b.dataset.restore].snapshot);editPost({...old,version:p.version,published:p.published,publish_at:p.publish_at});msg('Older content loaded. Save to commit this restore.');});});$('#edit').scrollIntoView({block:'start'});}
(async()=>{try{const result=await api('admin/me');me={...result.user,emailConfigured:result.emailConfigured};permissions=result.permissions;$('#admin-name').textContent='Welcome, '+me.name;const tabs=[['overview','Overview','reports.view'],['leads','Service requests','leads.view'],['jobs','Jobs','leads.view'],['bookings','Job calendar','bookings.manage'],['customers','Customers','leads.view'],['dispatch','Dispatch','dispatch.view'],['inventory','Inventory','inventory.view'],['communications','Communications','communications.view'],['reports','Reports','reports.view'],['posts','Blog','posts.create'],['reviews','Reviews','reviews.manage'],['services','Services & prices','services.edit'],['settings','Settings','settings.edit'],['apartment-events','Apartment events','settings.edit'],['users','Staff access','users.manage'],['audit','Activity','audit.view'],['tools','Exports & backups','data.export'],['manager','Business controls',null],['account','My account',null]].filter(([n,t,p])=>!p||has(p)||(n==='posts'&&['posts.editOwn','posts.editAll','posts.publish'].some(has))||(n==='tools'&&['backups.view','backups.manage','system.view'].some(has)));const navIcons={overview:'▣',dispatch:'⇄',inventory:'▥',communications:'✉',reports:'▤',jobs:'⚒',leads:'▤',bookings:'▦',customers:'♧',posts:'▧',reviews:'☆',services:'◈',settings:'⚙','apartment-events':'⌂',users:'♙',audit:'◷',tools:'⇩',account:'◉'};const businessTabs=new Set(['overview','leads','jobs','bookings','customers','dispatch','inventory','communications','reports']);const navButton=([n,t])=>`<button data-tab="${n}"><span class="admin-tab-icon" aria-hidden="true">${navIcons[n]||'•'}</span><span>${t}</span></button>`;$('#admin-tabs').innerHTML='<div class="admin-nav-group-title">Business</div>'+tabs.filter(t=>businessTabs.has(t[0])).map(navButton).join('')+'<div class="admin-nav-group-title">Website & administration</div>'+tabs.filter(t=>!businessTabs.has(t[0])).map(navButton).join('');document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=run(async()=>{if(await confirmAdminLeave())await load(b.dataset.tab);}));installGlobalSearch(tabs);$('#admin-menu-toggle').onclick=()=>setAdminMenu(!$('#admin-sidebar').classList.contains('is-open'));$('#admin-menu-backdrop').onclick=closeAdminMenu;document.addEventListener('keydown',e=>{if(e.key==='Escape')closeAdminMenu();});$('#logout').onclick=run(async()=>{if(!window.confirm('Are you sure you want to sign out of FxMyRide?'))return;if(!(await confirmAdminLeave()))return;await api('logout',{});adminSkipUnloadWarning=true;location.reload();});observeBusinessTables();const params=new URLSearchParams(location.search),linkedLead=params.get('lead'),linkedCustomer=params.get('customer');
 if((linkedLead||params.get('notifications')==='leads')&&tabs.some(t=>t[0]==='leads'))await load('leads');
 else if(linkedCustomer&&/^[a-f0-9-]{36}$/i.test(linkedCustomer)&&tabs.some(t=>t[0]==='customers')){
  crmReturnCustomerId=linkedCustomer;crmActiveStep='customer';await load('customers');
  history.replaceState(null,'','/admin');
 }else await load(tabs[0][0]);}catch(e){msg(e.message);}})();})();
