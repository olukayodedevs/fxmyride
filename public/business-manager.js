/* Shared, dependency-free controls for the existing Business Manager shell. */
(()=>{'use strict';
 const browserUUID=()=>{const c=globalThis.crypto;if(c?.randomUUID)return c.randomUUID();if(!c?.getRandomValues)throw Error('This browser cannot create a secure request ID.');const bytes=new Uint8Array(16);c.getRandomValues(bytes);bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;const h=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');};
 const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const pretty=v=>String(v||'').replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
 const money=v=>new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(Number(v||0)/100);
 const date=v=>v?new Date(v).toLocaleString('en-CA'):'—';
 const F=(name,label,type='text',options=null,value='')=>({name,label,type,options,value});
 const options=(rows,label='name',key='id')=>rows.map(r=>[r[key],r[label]||r[key]]);
 const bool=(name,label,value=false)=>F(name,label,'boolean',[[false,'No'],[true,'Yes']],value);
 const approvals=()=>[F('approval_password','Your current password','password'),F('approval_code','Authenticator or recovery code')];
 const modules=[['governance','Settings centre','settings.edit'],['documents','Financial documents','documents.view'],['catalogue','Service catalogue','services.view'],['event-operations','Event operations','events.view'],['backups','Backups & recovery','backups.view'],['exports','Secure exports','data.export'],['privacy','Privacy requests','privacy.manage'],['staff','Staff roles & invitations','users.manage'],['blog-editorial','Editorial calendar','posts.create'],['media-management','Media library','media.upload'],['review-requests','Reviews & responses','reviews.request'],['automations','Automation centre','communications.view'],['integrations','Integration centre','integrations.view'],['analytics','Business analytics','reports.view'],['system-health','System health','system.view'],['staff-availability','Staff availability','dispatch.view'],['job-checklists','Job checklists','leads.view']];
 const toolMeta={
  'event-operations':['Appointments & Events','calendar'],
  'job-checklists':['Jobs & Checklists','clipboard'],
  'staff-availability':['Technicians & Availability','users'],
  documents:['Invoices & Documents','file'],
  catalogue:['Services & Pricing','tag'],
  'review-requests':['Reviews & Responses','star'],
  analytics:['Business Analytics','chart'],
  governance:['Settings Centre','settings'],
  staff:['Staff Roles & Invitations','users'],
  'media-management':['Media Library','image'],
  'blog-editorial':['Editorial Calendar','calendar'],
  automations:['Automation Centre','workflow'],
  integrations:['Integration Centre','plug'],
  backups:['Backups & Recovery','database'],
  exports:['Secure Exports','download'],
  privacy:['Privacy Requests','lock'],
  'system-health':['System Health','heart']
 };
 const toolOrder=['event-operations','job-checklists','staff-availability','documents','catalogue','review-requests','analytics','governance','staff','media-management','blog-editorial','automations','integrations','backups','exports','privacy','system-health'];
 const iconPaths={
  calendar:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M8 2v4M16 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01"/>',
  clipboard:'<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 4h6V2H9zM9 14l2 2 4-4"/>',
  users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3.2a4 4 0 0 1 0 7.6M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
  file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6"/>',
  tag:'<path d="M20.5 13.5 13 21 2 10V2h8l10.5 10.5a1.4 1.4 0 0 1 0 2z"/><circle cx="7" cy="7" r="1"/>',
  star:'<path d="m12 2 3.1 6.3 7 .9-5.1 5 .9 7-5.9-3.1L6.1 21l1-7-5.1-5 7-.9z"/>',
  chart:'<path d="M3 3v18h18M8 17v-5M13 17V8M18 17V5"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15 21 17l-4 4-2-1.6-2 .6-.9 2.1H9.9L9 20l-2-.6L5 21l-3-4 1.6-2-.6-2L1 12V10l2-1 .6-2L2 5l3-3 2 1.6 2-.6L10 1h4l1 2 2 .6L19 2l3 3-1.6 2 .6 2 2 1v2l-2 1z"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  workflow:'<rect x="2" y="3" width="7" height="6" rx="1"/><rect x="15" y="15" width="7" height="6" rx="1"/><path d="M9 6h5a4 4 0 0 1 4 4v5M5 9v7h10"/>',
  plug:'<path d="M12 22v-7M9 2v6M15 2v6M7 8h10v3a5 5 0 0 1-10 0z"/>',
  database:'<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>',
  download:'<path d="M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4"/>',
  lock:'<rect x="4" y="11" width="16" height="11" rx="2"/><path d="M8 11V7a4 4 0 1 1 8 0v4"/>',
  heart:'<path d="M3 12h4l3-6 4 12 3-6h4"/>',
  wrench:'<path d="M14.7 6.3a5 5 0 0 0-6.4 6.4l-5.1 5.1a2 2 0 0 0 2.8 2.8l5.1-5.1a5 5 0 0 0 6.4-6.4L14 12l-3-3z"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>'
 };
 const icon=name=>'<svg class="bm-line-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+(iconPaths[name]||iconPaths.file)+'</svg>';
 let context,active='';
 function field(f){const value=f.value??'',required=f.required?' required':'';let control;
  if(f.options)control='<select name="'+E(f.name)+'"'+required+'>'+f.options.map(o=>{const [v,l]=Array.isArray(o)?o:[o,pretty(o)];return '<option value="'+E(v)+'"'+(String(v)===String(value)?' selected':'')+'>'+E(l)+'</option>';}).join('')+'</select>';
  else if(f.type==='textarea')control='<textarea name="'+E(f.name)+'" rows="3"'+required+'>'+E(value)+'</textarea>';
  else control='<input name="'+E(f.name)+'" type="'+E(f.type==='money'?'number':f.type)+'" value="'+E(value)+'"'+(f.type==='money'?' min="0" step="0.01"':f.type==='number'?' step="1"':'')+(f.type==='password'?' autocomplete="current-password"':'')+required+'>';
  return '<label class="bm-field">'+E(f.label)+control+'</label>';
 }
 function read(form,fields){const values=Object.fromEntries(new FormData(form));for(const f of fields){const v=values[f.name];if(f.type==='boolean')values[f.name]=v==='true';else if(f.type==='number')values[f.name]=Number(v);else if(f.type==='money')values[f.name]=Math.round(Number(v)*100);else if(f.type==='datetime-local')values[f.name]=v?new Date(v).getTime():null;}return values;}
 function card(title,note=''){const el=document.createElement('section');el.className='panel bm-card';el.innerHTML='<h2>'+E(title)+'</h2>'+(note?'<p class="bm-note">'+E(note)+'</p>':'');return el;}
 function notice(message){const el=document.createElement('p');el.className='bm-notice';el.textContent=message;document.querySelector('#bm-content')?.append(el);}
 function table(title,rows,columns){const el=card(title);if(!rows.length){el.insertAdjacentHTML('beforeend','<p class="bm-empty">No records yet.</p>');return el;}
  const search=document.createElement('input');search.type='search';search.setAttribute('aria-label','Search '+title);search.placeholder='Search records';el.append(search);
  const wrap=document.createElement('div');wrap.className='table-wrap';el.append(wrap);const controls=document.createElement('div');controls.className='bm-actions';const prev=document.createElement('button'),next=document.createElement('button'),count=document.createElement('span');prev.textContent='Previous';next.textContent='Next';prev.type=next.type='button';controls.append(prev,count,next);el.append(controls);let page=0;
  const render=()=>{const q=search.value.toLowerCase(),filtered=rows.filter(r=>columns.some(([,k])=>String(typeof k==='function'?k(r):r[k]??'').toLowerCase().includes(q)));page=Math.min(page,Math.max(0,Math.ceil(filtered.length/25)-1));const part=filtered.slice(page*25,page*25+25);
   wrap.innerHTML='<table class="bm-data-table" data-explorer-ready="1"><caption class="bm-sr">'+E(title)+'</caption><thead><tr>'+columns.map(([label])=>'<th scope="col">'+E(label)+'</th>').join('')+'</tr></thead><tbody>'+part.map(r=>'<tr>'+columns.map(([label,k],index)=>{
    const raw=typeof k==='function'?k(r):r[k],value=raw===null||raw===undefined||raw===''?'—':raw;
    return '<td data-label="'+E(label)+'" data-primary="'+(index===0)+'"><span class="bm-data-label" aria-hidden="true">'+E(label)+'</span><span class="bm-data-value">'+E(value)+'</span></td>';
   }).join('')+'</tr>').join('')+'</tbody></table>';count.textContent=filtered.length+' records · Page '+(page+1);prev.disabled=page===0;next.disabled=(page+1)*25>=filtered.length;};search.oninput=()=>{page=0;render();};prev.onclick=()=>{page--;render();};next.onclick=()=>{page++;render();};render();return el;
 }
 function lineItemEditor(f){
  const source=f.elements.lines_json;if(!source)return;
  const parent=source.closest('label');if(parent)parent.hidden=true;
  const editor=document.createElement('div');editor.className='bm-line-editor';
  const heading=document.createElement('h3');heading.textContent='Replacement invoice line items';
  const explanation=document.createElement('p');explanation.textContent='Enter descriptions, quantities and CAD unit prices. The credit and replacement stay subject to approval.';
  const list=document.createElement('div');list.className='bm-invoice-lines';
  const add=document.createElement('button');add.type='button';add.className='btn outline';add.textContent='Add line item';
  const total=document.createElement('p');total.className='bm-invoice-total';total.setAttribute('role','status');
  const rows=[];
  const sync=()=>{
   const lines=rows.map(item=>({description:item.desc.value.trim(),quantity:Number(item.qty.value),unit_cents:Math.round(Number(item.price.value)*100)}));
   source.value=JSON.stringify(lines);
   const subtotal=lines.reduce((n,l)=>n+((Number.isFinite(l.quantity)&&Number.isFinite(l.unit_cents))?l.quantity*l.unit_cents:0),0);
   const rate=Number(f.elements.tax_rate?.value||0);
   const tax=Number.isFinite(rate)?Math.round(subtotal*rate):0;
   total.textContent='Preview · Subtotal '+money(subtotal)+' · Estimated tax '+money(tax)+' · Estimated total '+money(subtotal+tax)+' CAD';
   f.dispatchEvent(new Event('input',{bubbles:true}));
  };
  const addLine=(init={})=>{
   const row=document.createElement('div');row.className='bm-invoice-line';
   const desc=document.createElement('input');desc.type='text';desc.placeholder='Service or item';desc.required=true;desc.maxLength=250;desc.value=init.description||'';
   const qty=document.createElement('input');qty.type='number';qty.min='1';qty.step='1';qty.required=true;qty.value=init.quantity||1;
   const price=document.createElement('input');price.type='number';price.min='0';price.step='.01';price.required=true;price.value=(Number(init.unit_cents||0)/100).toFixed(2);
   const label=(text,control)=>{const l=document.createElement('label');l.textContent=text;l.append(control);return l;};
   const remove=document.createElement('button');remove.type='button';remove.className='btn outline';remove.textContent='Remove';
   const record={row,desc,qty,price};rows.push(record);
   remove.onclick=()=>{if(rows.length===1)return;rows.splice(rows.indexOf(record),1);row.remove();sync();};
   row.append(label('Description',desc),label('Qty',qty),label('Unit price (CAD)',price),remove);list.append(row);
   [desc,qty,price].forEach(control=>control.addEventListener('input',sync));sync();
  };
  let initial=[];try{initial=JSON.parse(source.value)||[];}catch{}
  if(!Array.isArray(initial)||!initial.length)initial=[{description:'',quantity:1,unit_cents:0}];
  editor.append(heading,explanation,list,add,total);source.closest('label')?.after(editor);
  initial.forEach(addLine);add.onclick=()=>addLine({description:'',quantity:1,unit_cents:0});
  f.elements.tax_rate?.addEventListener('input',sync);
 }
 function form(title,route,fields,build,permission,after,opts={}){
  if(permission&&!context.has(permission))return document.createElement('div');
  const el=card(title),f=document.createElement('form');
  f.className='bm-form';
  const action=opts.submitLabel||(/^(Add|Create|Save|Update|Record|Publish|Issue|Place|Lock|Unlock|Remove|Revoke|Pause|Verify|Prepare|Retry|Moderate|Calculate|Schedule|Assign|Reserve|Apply|Test|Correct|Export)/i.test(title)?title:'Save '+title);
  f.innerHTML=fields.map(field).join('')+'<div class="bm-actions"><button type="submit" class="btn">'+E(action)+'</button>'+(opts.cancel===false?'':'<button type="reset" class="btn outline">Cancel changes</button>')+'</div><p role="status" aria-live="polite" class="bm-feedback"></p>';
  el.append(f);
  if(title.startsWith('Correct an issued invoice'))lineItemEditor(f);
  f.dataset.snapshot=new URLSearchParams(new FormData(f)).toString();
  f.oninput=()=>{f.dataset.dirty=String(new URLSearchParams(new FormData(f)).toString()!==f.dataset.snapshot);};
  f.onreset=()=>{delete f.dataset.dirty;};
  const protectedAction=/^(Remove|Revoke|Apply a pending anonymization|Lock an accounting|Unlock an accounting|Correct an issued invoice|Publish a website|Archive or restore)/i.test(title);
  f.onsubmit=async ev=>{
   ev.preventDefault();
   const button=f.querySelector('[type=submit]'),feedback=f.querySelector('[role=status]');
   if(protectedAction&&!window.confirm('Confirm: '+title+'. Please review the selected records and the consequences before continuing.'))return;
   button.disabled=true;feedback.setAttribute('role','status');feedback.textContent=opts.pendingLabel||'Processing…';
   try{
    const result=await context.api('admin/'+route,build(read(f,fields)),'POST');
    delete f.dataset.dirty;f.dataset.snapshot=new URLSearchParams(new FormData(f)).toString();
    const message=opts.successLabel||title+' completed.';
    feedback.textContent=message;
    if(after)await after(result,feedback);
    else{
     const oldPosition=el.getBoundingClientRect().top,previousScroll=window.scrollY;
     await show(active,{force:true,scroll:false});
     const next=[...document.querySelectorAll('#bm-content .bm-card')].find(x=>x.querySelector('h2')?.textContent===title);
     if(next){
      const details=next.closest('details');if(details)details.open=true;
      const notice=document.createElement('p');notice.className='bm-save-confirmation';notice.setAttribute('role','status');notice.textContent=message;
      next.querySelector('h2')?.after(notice);
      window.scrollTo({top:Math.max(0,previousScroll+next.getBoundingClientRect().top-oldPosition),behavior:'auto'});
     }
    }
   }catch(error){feedback.textContent=error.message;feedback.setAttribute('role','alert');}
   finally{button.disabled=false;}
  };
  return el;
 }
 function weeklyScheduleEditor(data,weekdays){
 if(!context.has('dispatch.manage'))return document.createElement('div');
 const section=card('Set repeating weekly hours','Select multiple days and specify start/end times separately for each.');
 const f=document.createElement('form');f.className='bm-form bm-weekly-editor';
 f.innerHTML='<label class="bm-field">Technician<select name="user_id" required>'+options(data.staff).map(([id,name])=>'<option value="'+E(id)+'">'+E(name)+'</option>').join('')+'</select></label>'+
  '<fieldset class="bm-weekdays"><legend>Workdays & hours</legend>'+
  weekdays.map((day,i)=>'<div class="bm-weekday-row">'+
   '<label class="bm-day-check"><input type="checkbox" data-selected="'+i+'"><span>'+E(day)+'</span></label>'+
   '<label>Start<input type="time" data-start="'+i+'" value="09:00" disabled required></label>'+
   '<label>End<input type="time" data-end="'+i+'" value="17:00" disabled required></label></div>').join('')+
  '</fieldset><div class="bm-weekly-dates"><label class="bm-field">Effective from<input type="date" name="start_date" value="'+new Date().toISOString().slice(0,10)+'" required></label>'+
  '<label class="bm-field">End date (optional)<input type="date" name="end_date"></label></div>'+
  '<label class="bm-field">Notes<input name="notes" maxlength="500"></label>'+
  '<div class="bm-actions"><button type="submit" class="btn">Save selected days</button><button type="reset" class="btn outline">Clear selection</button></div>'+
  '<p role="status" aria-live="polite" class="bm-feedback"></p>';
 section.append(f);
 const sync=()=>{for(let i=0;i<7;i++){const enabled=f.querySelector('[data-selected="'+i+'"]').checked;f.querySelector('[data-start="'+i+'"]').disabled=!enabled;f.querySelector('[data-end="'+i+'"]').disabled=!enabled;}};
 f.querySelectorAll('[data-selected]').forEach(x=>x.addEventListener('change',sync));
 const snapshot=()=>new URLSearchParams(new FormData(f)).toString();
 f.dataset.snapshot=snapshot();const dirty=()=>{f.dataset.dirty=String(snapshot()!==f.dataset.snapshot);};
 f.addEventListener('change',dirty);f.addEventListener('input',dirty);
 f.addEventListener('reset',()=>{delete f.dataset.dirty;setTimeout(sync,0);});
 f.onsubmit=async event=>{
  event.preventDefault();
  const feedback=f.querySelector('.bm-feedback'),button=f.querySelector('[type=submit]');
  const days=weekdays.map((_,weekday)=>f.querySelector('[data-selected="'+weekday+'"]').checked?
   {weekday,start_time:f.querySelector('[data-start="'+weekday+'"]').value,end_time:f.querySelector('[data-end="'+weekday+'"]').value}:null).filter(Boolean);
  if(!days.length){feedback.setAttribute('role','alert');feedback.textContent='Select at least one day.';return;}
  if(!f.reportValidity())return;
  const values=Object.fromEntries(new FormData(f));button.disabled=true;
  feedback.setAttribute('role','status');feedback.textContent='Saving selected days…';
  try{
   const result=await context.api('admin/staff-availability',{action:'save_weekly_batch',user_id:values.user_id,days,start_date:values.start_date,end_date:values.end_date,notes:values.notes},'POST');
   delete f.dataset.dirty;await show('staff-availability',{force:true,scroll:false});
   context.msg?.('Saved '+result.count+' repeating weekday'+(result.count===1?'':'s')+'.');
  }catch(error){feedback.setAttribute('role','alert');feedback.textContent=error.message||'Could not save recurring hours.';}
  finally{button.disabled=false;}
 };
 return section;
}
 function roleEditor(roles,permissions){if(!context.has('roles.manage'))return document.createElement('div');
  const section=card('Custom role editor','Built-in roles are read-only. Permission changes to existing custom roles revoke affected staff sessions.');
  const f=document.createElement('form');f.className='bm-form';const custom=roles.filter(r=>!r.builtin);
  f.innerHTML='<label class="bm-field">Role to edit<select name="id"><option value="">Create a new role</option>'+custom.map(r=>'<option value="'+E(r.id)+'">'+E(r.name)+'</option>').join('')+'</select></label><label class="bm-field">Role name<input name="name" maxlength="100" required></label><fieldset><legend>Allowed permissions</legend>'+Object.keys(permissions).filter(p=>!['media.delete','privacy.manage','documents.hold','integrations.manage','backups.restore'].includes(p)).map(p=>'<label class="bm-check"><input type="checkbox" name="permission" value="'+E(p)+'"> '+E(pretty(p))+'</label>').join('')+'</fieldset>'+approvals().map(field).join('')+'<div class="bm-actions"><button class="btn" type="submit">Save role</button><button class="btn outline" type="reset">Cancel changes</button></div><p role="status" aria-live="polite"></p>';
  const select=f.elements.id;select.onchange=()=>{const role=custom.find(r=>r.id===select.value);f.elements.name.value=role?.name||'';f.querySelectorAll('[name=permission]').forEach(c=>c.checked=!!role?.permissions.includes(c.value));};
  f.onsubmit=async e=>{e.preventDefault();const status=f.querySelector('[role=status]'),button=f.querySelector('[type=submit]'),role=custom.find(r=>r.id===select.value);button.disabled=true;try{await context.api('admin/roles',{id:role?.id,name:f.elements.name.value,permissions:[...f.querySelectorAll('[name=permission]:checked')].map(c=>c.value),...(role?{version:role.version}:{}),approval_password:f.elements.approval_password.value,approval_code:f.elements.approval_code.value},'POST');status.textContent='Role saved. Reloading…';await show('staff',{force:true,scroll:false});}catch(error){status.textContent=error.message;status.setAttribute('role','alert');}finally{button.disabled=false;}};
  // Build permission groups without changing the authoritatively saved permission list.
  const fieldset=f.querySelector('fieldset');
  const labels=[...fieldset.querySelectorAll(':scope > label.bm-check')];
  const groups=[
   ['Customer & scheduling',['leads.','bookings.']],
   ['Jobs, finance & inventory',['dispatch.','finance.','inventory.','reports.']],
   ['Communications',['communications.']],
   ['Website & reviews',['posts.','media.','reviews.','services.','settings.']],
   ['Events & growth',['events.','growth.']],
   ['Administration & security',['users.','roles.','audit.','data.','backups.','documents.','privacy.','integrations.','system.']]
  ];
  const wrapper=document.createElement('div');wrapper.className='bm-role-groups';
  for(const [title,prefixes] of groups){
   const members=labels.filter(label=>prefixes.some(prefix=>label.querySelector('input')?.value.startsWith(prefix)));
   if(!members.length)continue;
   const details=document.createElement('details');details.className='bm-role-group';
   const summary=document.createElement('summary');summary.textContent=title;details.append(summary);
   const toolbar=document.createElement('div');toolbar.className='bm-role-select-buttons';
   const count=document.createElement('span');count.className='bm-role-selected';count.textContent='0 selected';
   toolbar.append(count);
   const updateCount=()=>{count.textContent=members.filter(label=>label.querySelector('input')?.checked).length+' of '+members.length+' selected';};
   for(const [caption,value] of [['Select all',true],['Clear all',false]]){
    const button=document.createElement('button');button.type='button';button.className='btn outline';button.textContent=caption;
    button.onclick=()=>{members.forEach(label=>{label.querySelector('input').checked=value;});f.dispatchEvent(new Event('input',{bubbles:true}));updateCount();refreshRoleSummary();};
    toolbar.append(button);
   }
   details.append(toolbar,...members);
   for(const label of members)label.querySelector('input')?.addEventListener('change',()=>{updateCount();refreshRoleSummary();});
   wrapper.append(details);updateCount();
  }
  fieldset.append(wrapper);
  const preset=document.createElement('fieldset');preset.className='bm-role-presets';
  const heading=document.createElement('legend');heading.textContent='Combine existing job role presets';
  const help=document.createElement('p');help.textContent='Select several roles to combine their permissions. The result saves as one custom role; existing built-in roles do not change.';
  preset.append(heading,help);
  const selectedRoles=roles.filter(role=>role.builtin&&role.assignable&&(context.has('media.delete')||role.id!=='administrator'));
  const checkboxes=[];
  for(const role of selectedRoles){
   const label=document.createElement('label');label.className='bm-check';
   const input=document.createElement('input');input.type='checkbox';input.dataset.rolePreset=role.id;
   label.append(input,document.createTextNode(' '+role.name));
   preset.append(label);checkboxes.push(input);
  }
  const summary=document.createElement('p');summary.className='bm-role-summary';summary.setAttribute('role','status');
  const updateGroupCounts=()=>wrapper.querySelectorAll('.bm-role-group').forEach(group=>{
   const values=[...group.querySelectorAll('input[type=checkbox]')];
   group.querySelector('.bm-role-selected').textContent=values.filter(x=>x.checked).length+' of '+values.length+' selected';
  });
  const refreshRoleSummary=()=>{
   const chosen=[...f.querySelectorAll('[name=permission]:checked')];
   summary.textContent=chosen.length+' permissions selected. Review every checked permission before saving.';
  };
  const combine=()=>{
   const selected=selectedRoles.filter(role=>checkboxes.some(box=>box.checked&&box.dataset.rolePreset===role.id));
   const merged=new Set(selected.flatMap(role=>role.permissions));
   const all=[...f.querySelectorAll('[name=permission]')];
   all.forEach(input=>{input.checked=merged.has(input.value);});
   f.dispatchEvent(new Event('input',{bubbles:true}));updateGroupCounts();refreshRoleSummary();
   help.textContent=selected.length+' role(s) combined. You can fine-tune permissions below. Nothing saves until you choose Save role.';
  };
  checkboxes.forEach(box=>box.addEventListener('change',combine));
  f.querySelectorAll('[name=permission]').forEach(input=>input.addEventListener('change',()=>{
   help.textContent='Custom changes made after combining presets. The checked permissions below will be saved.';
   updateGroupCounts();refreshRoleSummary();
  }));
  fieldset.before(preset);fieldset.after(summary);
  f.elements.id.addEventListener('change',()=>{
   checkboxes.forEach(box=>{box.checked=false;});updateGroupCounts();refreshRoleSummary();
   help.textContent='Select one or more presets to combine, or edit this role’s permissions below.';
  });
  const originalSubmit=f.onsubmit;
  f.onsubmit=e=>{
   const count=f.querySelectorAll('[name=permission]:checked').length;
   if(!window.confirm('Save this custom role with '+count+' permissions? Changes to an existing role can revoke affected staff sessions.')){e.preventDefault();return;}
   return originalSubmit(e);
  };
  refreshRoleSummary();
  section.append(f);return section;
 }
 function outputLink(result,feedback){
  const path=result.path||('/staff-invitation/'+result.token),linkUrl=new URL(path,location.origin);
  const link=document.createElement('a');link.href=path;link.textContent='Open one-time link';link.target='_blank';link.rel='noopener noreferrer';
  const copy=document.createElement('button');copy.type='button';copy.className='btn outline';copy.textContent='Copy invitation / review link';
  const notice=document.createElement('p');notice.className='bm-inline-note';notice.textContent=result.delivery==='sent'?'Invitation email accepted by the configured provider. This private link is also available to copy.':result.delivery==='failed'||result.delivery==='not_configured'?'Invitation link created, but email delivery was not confirmed. No message was sent; copy and share this private link manually.':'Link created, but no email or SMS was sent. This one-time link is private: share only with the intended recipient.';
  if(/^(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(linkUrl.hostname))
   notice.textContent+=' This link uses a local network address and will not be accessible to people outside that network.';
  copy.onclick=async()=>{
   try{
    if(!navigator.clipboard?.writeText)throw Error('Clipboard not available here.');
    await navigator.clipboard.writeText(linkUrl.href);
    notice.textContent='Secure link copied. Share only with the intended recipient. No message was sent.';
   }catch{
    const field=document.createElement('input');field.readOnly=true;field.value=linkUrl.href;field.setAttribute('aria-label','Copy one-time link manually');
    feedback.append(field);field.select();notice.textContent='Copy the selected link manually. No message was sent.';
   }
  };
  feedback.replaceChildren(notice,link,copy);
 }
 async function preferences(host,data,api,has){host.replaceChildren();const note=document.createElement('p');note.textContent=data.notice||'Each setting shows whether it changes operations or is a saved default.';host.append(note);for(const [group,values] of Object.entries(data.preferences)){const defs=data.definitions[group],section=card(pretty(group));const fields=Object.entries(values).map(([name,value])=>{const d=defs[name];return F(name,d.label+(d.enforcement==='enforced'?' · Active rule':' · Saved default'),d.type==='number'?'number':d.type==='boolean'?'boolean':d.pattern==='time'?'time':d.pattern==='email'?'email':'text',d.choices?.map(v=>[v,typeof v==='boolean'?(v?'Yes':'No'):v]),value);});if(group==='security')fields.push(...approvals());const f=document.createElement('form');f.className='bm-form';f.innerHTML=fields.map(field).join('')+(has('settings.edit')?'<div class="bm-actions"><button class="btn">Save '+E(pretty(group))+'</button><button type="reset" class="btn outline">Cancel changes</button></div>':'')+'<p role="status" class="bm-feedback"></p>';section.append(f);
   const operational=Object.entries(defs).filter(([,definition])=>definition.effect);
   if(operational.length){const help=document.createElement('div');help.className='bm-settings-explainer';for(const [key,def] of operational){const row=document.createElement('p');row.textContent=def.label+': '+def.effect;help.append(row);}section.insertBefore(help,f);}
   if(has('settings.edit')){
    const reset=document.createElement('button');reset.type='button';reset.className='btn outline';reset.textContent='Restore recommended values';
    reset.onclick=()=>{
     if(!window.confirm('Restore recommended values for '+pretty(group)+'? Review and Save before changes take effect.'))return;
     for(const [key,def] of Object.entries(defs)){const input=f.elements[key];if(input&&def.default!==undefined)input.value=String(def.default);}
     f.dispatchEvent(new Event('input',{bubbles:true}));
     f.querySelector('[role=status]').textContent='Recommended values loaded. Review and Save to apply.';
    };
    f.querySelector('.bm-actions')?.append(reset);
   }
   f.dataset.snapshot=new URLSearchParams(new FormData(f)).toString();f.oninput=()=>{f.dataset.dirty=String(new URLSearchParams(new FormData(f)).toString()!==f.dataset.snapshot);};f.onreset=()=>delete f.dataset.dirty;f.onsubmit=async e=>{e.preventDefault();const status=f.querySelector('[role=status]'),button=f.querySelector('button'),all=read(f,fields),{approval_password,approval_code,...values}=all;button.disabled=true;try{await api('admin/business-preferences',{group,values,approval_password,approval_code});delete f.dataset.dirty;f.dataset.snapshot=new URLSearchParams(new FormData(f)).toString();status.textContent='Settings saved.';}catch(error){status.textContent=error.message;}finally{button.disabled=false;}};host.append(section);}
  const groups=[...host.querySelectorAll(':scope > .bm-card')].filter(item=>item.querySelector('form.bm-form'));
  if(groups.length>1){
   const tabs=document.createElement('nav');tabs.className='bm-pref-groups';tabs.setAttribute('aria-label','Settings categories');
   const showGroup=(index,focus=false)=>{
    groups.forEach((section,i)=>{section.hidden=i!==index;});
    [...tabs.children].forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
    if(focus)groups[index]?.querySelector('input,select,button')?.focus({preventScroll:true});
   };
   groups.forEach((section,i)=>{
    const button=document.createElement('button');button.type='button';button.className='btn outline';button.textContent=section.querySelector('h2')?.textContent||'Settings '+(i+1);
    button.onclick=()=>showGroup(i,true);tabs.append(button);
   });
   host.insertBefore(tabs,groups[0]);showGroup(0);
  }
 }
 function confirmLeave(){return new Promise(resolve=>{const dialog=document.createElement('dialog');dialog.className='bm-leave-dialog';dialog.setAttribute('aria-labelledby','bm-leave-title');dialog.innerHTML='<div class="bm-leave-icon" aria-hidden="true"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 9v4m0 4h.01"/><path d="M10.3 3.9 2.2 18a2 2 0 0 0 1.7 3h16.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg></div><h2 id="bm-leave-title">Unsaved changes</h2><p>You have edits that haven’t been saved. Would you like to keep working or discard them?</p><div class="bm-leave-actions"><button type="button" data-keep>Continue editing</button><button type="button" data-leave>Discard changes</button></div>';document.body.append(dialog);let finished=false;const done=value=>{if(finished)return;finished=true;dialog.close();dialog.remove();resolve(value);};dialog.querySelector('[data-keep]').onclick=()=>done(false);dialog.querySelector('[data-leave]').onclick=()=>done(true);dialog.addEventListener('cancel',e=>{e.preventDefault();done(false);});dialog.showModal();dialog.querySelector('[data-keep]').focus();});}
 function revealBusinessContent(host){
  if(!host?.isConnected)return;
  const jump=()=>{if(!host.isConnected)return;const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;host.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start',inline:'nearest'});};
  // Wait for async tool data and browser layout before scrolling; never scroll to Loading.
  if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>requestAnimationFrame(jump));else jump();
 }
 const addSectionHeader=(host,name)=>{
  const meta=toolMeta[name];if(!meta)return;
  const heading=document.createElement('header');heading.className='bm-selected-heading';
  heading.innerHTML='<span class="bm-selected-icon">'+icon(meta[1])+'</span><span><span class="bm-selected-kicker">Business Controls</span><h2>'+E(meta[0])+'</h2></span>';
  host.prepend(heading);
 };
 let navigating=false,pendingTool=null;
 async function show(name,{force=false,scroll=true}={}){
  if(navigating){pendingTool={name,force,scroll};return;}
  const host=document.querySelector('#bm-content');
  if(active===name&&!force){if(scroll)revealBusinessContent(host);return;}
  const dirty=[...host.querySelectorAll('form[data-dirty="true"]')].some(f=>f.dataset.snapshot!==new URLSearchParams(new FormData(f)).toString());
  if(dirty&&!(await confirmLeave()))return;
  navigating=true;active=name;
  document.querySelectorAll('.bm-navigation [data-bm-section]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.bmSection===name)));
  // Keep the page from collapsing and jumping upward while the new tool loads.
  const previousHeight=Math.ceil(host.getBoundingClientRect().height);
  if(previousHeight>0)host.style.minHeight=previousHeight+'px';
  host.innerHTML='<p role="status">Loading…</p>';
  try{await render(name,host);}
  catch(error){host.innerHTML='<section class="panel"><p role="alert">'+E(error.message)+'</p><button type="button" id="bm-retry" class="btn">Try again</button></section>';host.querySelector('#bm-retry').onclick=()=>show(name,{force:true,scroll:false});}
  finally{host.style.minHeight='';addSectionHeader(host,name);window.FxBusinessExperience?.enhance?.(name,host);if(name==='event-operations')window.FxBusinessWidgets?.finishEvents?.(host);navigating=false;const pending=pendingTool;pendingTool=null;if(pending)void show(pending.name,pending);else if(scroll)revealBusinessContent(host);}
 }
 async function render(name,host){const api=(route,data)=>context.api('admin/'+route,data);host.replaceChildren();
  if(name==='governance'){const d=await api(name);await preferences(host,d,context.api,context.has);host.append(table('Configuration history',d.history,[['Section','group_name'],['Changed',r=>date(r.created_at)]]));return;}
  if(name==='job-checklists'){
   let jobs=[];try{
    const crm=await api('crm'),names=new Map((crm.customers||[]).map(c=>[c.id,c.name]));
    jobs=(crm.orders||[]).map(j=>({id:j.id,name:(j.title||'Work order')+' · '+(names.get(j.customer_id)||'Customer')+' · '+(j.status||'draft')})).slice(0,2000);
   }catch{notice('The work order list is unavailable. You can still enter a valid work order ID.');}
   const fields=[F('work_order_id',jobs.length?'Choose a work order':'Work order ID','text',jobs.length?options(jobs):undefined)];
   const openForm=form('Open a job checklist','job-checklists',fields,v=>v,null,null,{submitLabel:'Open checklist',cancel:false});
   host.append(openForm);
   const f=openForm.querySelector('form');
   f.onsubmit=async e=>{
    e.preventDefault();const id=f.elements.work_order_id.value;
    if(!id)return;
    const current=document.createElement('section');current.className='bm-checklist-active';
    const progress=document.createElement('div');progress.className='bm-checklist-progress';
    const itemsRoot=document.createElement('div');itemsRoot.className='bm-checklist-items';
    current.append(progress,itemsRoot);
    const redraw=items=>{
     const done=items.filter(t=>t.completed).length,total=items.length;
     progress.replaceChildren();
     const h=document.createElement('h3');h.textContent='Job checklist · '+done+' of '+total+' completed';progress.append(h);
     const meter=document.createElement('progress');meter.max=Math.max(1,total);meter.value=done;meter.setAttribute('aria-label','Checklist progress');progress.append(meter);
     itemsRoot.replaceChildren();
     if(!items.length){const empty=document.createElement('p');empty.textContent='No tasks yet. Add a required task below to start your checklist.';itemsRoot.append(empty);}
     for(const task of items){
      const label=document.createElement('label');label.className='bm-checklist-task';
      const check=document.createElement('input');check.type='checkbox';check.checked=!!task.completed;check.disabled=!context.has('leads.edit');check.setAttribute('aria-label','Completed: '+task.label);
      const text=document.createElement('span');text.textContent=task.label;const required=document.createElement('small');required.textContent=task.required?'Required':'Optional';
      label.append(check,text,required);itemsRoot.append(label);
      check.onchange=async()=>{check.disabled=true;try{await api('job-checklists',{action:'complete',work_order_id:id,id:task.id,completed:check.checked});const updated=await api('job-checklists?work_order_id='+encodeURIComponent(id));redraw(updated.items);}catch(err){check.checked=!!task.completed;context.msg(err.message);check.disabled=false;}};
     }
    };
    try{
     const result=await api('job-checklists?work_order_id='+encodeURIComponent(id));
     const add=form('Add checklist task','job-checklists',[F('label','Task name'),bool('required','Required before job completion',true)],v=>({action:'add',work_order_id:id,...v}),'leads.edit',async(_r,status)=>{const latest=await api('job-checklists?work_order_id='+encodeURIComponent(id));redraw(latest.items);status.textContent='Task added successfully.';},{submitLabel:'Add task',cancel:false});
     // Common service templates are optional additions to the existing, server-authoritative checklist.
     // Never overwrite current tasks or bypass required-task completion rules.
     const picker=document.createElement('section');picker.className='panel bm-card bm-checklist-templates';
     picker.innerHTML='<h2>Add standard service tasks</h2><p>Choose a checklist for this job. Existing tasks are kept; duplicates are skipped. Check each task as work is completed.</p>';
     const templates=[
      ['Oil change',['Confirm vehicle and oil specification','Inspect for leaks before service','Replace oil and filter','Verify oil level and leaks','Reset service reminder if applicable']],
      ['Tire service',['Confirm wheel/tire size and service scope','Inspect tires and wheels','Check torque specifications','Complete installation or balancing','Final tire pressure and torque check']],
      ['Battery service',['Identify vehicle and battery specification','Inspect terminals and charging system','Complete battery service','Confirm secure connections','Verify vehicle starts and charging']]
     ];
     if(context.has('leads.edit'))for(const [name,tasks] of templates){
      const button=document.createElement('button');button.type='button';button.className='btn outline';button.textContent='Add '+name+' tasks';
      button.onclick=async()=>{
       const existing=(await api('job-checklists?work_order_id='+encodeURIComponent(id))).items||[];
       const labels=new Set(existing.map(t=>String(t.label||'').trim().toLowerCase()));
       const additions=tasks.filter(label=>!labels.has(label.toLowerCase()));
       if(!additions.length){context.msg('All tasks from this template are already on the checklist.');return;}
       if(!confirm('Add '+additions.length+' '+name+' tasks to this job? This does not mark them complete.'))return;
       button.disabled=true;let completed=0,error=null;
       for(const label of additions){
        try{await api('job-checklists',{action:'add',work_order_id:id,label,required:true});completed++;}
        catch(e){error=e;break;}
       }
       try{const latest=await api('job-checklists?work_order_id='+encodeURIComponent(id));redraw(latest.items||[]);}
       catch(e){error=error||e;}
       button.disabled=false;
       context.msg(error?'Added '+completed+' task(s), but stopped: '+error.message:'Added '+completed+' required task(s). Complete them when the work is done.');
      };
      picker.append(button);
     }
     host.replaceChildren(picker,current,add);
     redraw(result.items);
     addSectionHeader(host,'job-checklists');
     window.FxBusinessExperience?.enhance?.('job-checklists',host);
     revealBusinessContent(host);
    }catch(err){context.msg(err.message);}
   };
   return;
  }
  const dataRoute=name==='staff'?'roles':name==='analytics'?'analytics'+(window.FxBusinessWidgets?.analyticsQuery.value||''):name;const d=await api(dataRoute);
  const append=(...nodes)=>host.append(...nodes);
  if(name==='documents'){
   notice(d.retention.finalized_policy);append(table('Invoice documents',d.documents,[['Invoice / customer',r=>(r.customer_name?r.customer_name+' · ':'')+(r.invoice_number||r.id.slice(0,8))],['State','status'],['Total',r=>money(r.total_cents)],['Issued',r=>date(r.issued_at)],['Legal holds','legal_holds']]));
   const docs=options(d.documents.map(r=>({...r,name:(r.customer_name?r.customer_name+' · ':'')+(r.invoice_number||r.id)})));
   append(form('Issue an invoice','finance',[F('id','Invoice','text',docs)],v=>({action:'invoice_issue',...v}),'finance.approve'),form('Credit note — record only','finance',[F('invoice_id','Invoice','text',docs),F('amount_cents','Credit amount (CAD)','money'),F('reason','Reason','textarea')],v=>({action:'credit_note',...v,idempotency_key:browserUUID()}),'finance.approve'),form('Place a legal hold','documents',[F('invoice_id','Invoice','text',docs),F('reason','Reason','textarea')],v=>({action:'legal_hold',...v}),'documents.hold'));
   const finance=context.has('finance.view')?await api('finance'):{credit_notes:[],period_locks:[]};
   if(context.has('finance.view'))append(table('Credit notes',finance.credit_notes,[['Number','number'],['Invoice','invoice_id'],['Amount',r=>money(r.total_cents)],['Created',r=>date(r.created_at)]]));
   if(context.has('finance.approve')){
    append(form('Correct an issued invoice (creates a credit and replacement draft)','finance',[F('id','Original invoice','text',docs),F('reason','Correction reason','textarea'),F('lines_json','Replacement lines as JSON','textarea',null,'[{"description":"Corrected service","quantity":1,"unit_cents":10000}]'),F('tax_rate','Tax rate (decimal)','text',null,0.13)],v=>({action:'invoice_correct',id:v.id,reason:v.reason,lines:JSON.parse(v.lines_json),tax_rate:v.tax_rate}),'finance.approve'));
    append(form('Lock an accounting month','finance',[F('period','Accounting month (YYYY-MM)'),F('reason','Reason','textarea'),...approvals()],v=>({action:'period_lock',...v}),'finance.approve'));
    append(form('Unlock an accounting month','finance',[F('period','Accounting month (YYYY-MM)','text',finance.period_locks.map(r=>[r.period,r.period])),F('reason','Reason','textarea'),...approvals()],v=>({action:'period_unlock',...v}),'finance.approve'));
   }
   append(table('Locked accounting months',finance.period_locks,[['Month','period'],['Reason','reason'],['Locked',r=>date(r.locked_at)]]));
   const links=card('PDF downloads');for(const r of d.documents){const a=document.createElement('a');a.className='btn outline';a.href='/api/admin/invoice-pdf?id='+encodeURIComponent(r.id)+'&download=1';a.textContent='PDF · '+(r.customer_name?r.customer_name+' · ':'')+(r.invoice_number||r.id.slice(0,8));a.setAttribute('download','');links.append(a);}if(context.has('finance.view'))for(const r of finance.credit_notes){const a=document.createElement('a');a.className='btn outline';a.href='/api/admin/credit-note-pdf?id='+encodeURIComponent(r.id)+'&download=1';a.textContent='Credit '+r.number;links.append(a);}if(!d.documents.length)links.append(document.createTextNode('No invoices are available for PDF download.'));append(links,table('Document activity',d.events,[['Action','action'],['Invoice','invoice_id'],['Time',r=>date(r.created_at)]]));return;
  }
  if(name==='catalogue'){
   window.FxBusinessWidgets?.catalogue?.(d,{host,has:context.has});notice(d.public_pricing_mode);if(!window.FxBusinessWidgets?.catalogue)append(table('Services',d.services,[['Name','name'],['Category','category'],['Active',r=>r.active?'Yes':'No']]));const services=options(d.services);
   append(form('Add service','catalogue',[F('name','Service name'),F('slug','Stable identifier'),F('category','Category'),F('description','Description','textarea')],v=>({action:'save_service',service:{...v,active:true}}),'services.edit'));
   if(context.has('services.edit')&&d.services.length){
    const editCard=form('Edit an existing service','catalogue',[
     F('id','Service to edit','text',services),
     F('name','Name'),F('slug','Stable service identifier'),F('category','Category'),F('description','Description','textarea'),bool('active','Active in internal catalogue',true)
    ],v=>{
     const original=d.services.find(service=>service.id===v.id);
     if(!original)throw Error('Choose a valid service.');
     return {action:'save_service',service:{...original,id:v.id,name:v.name,slug:v.slug,category:v.category,description:v.description,active:v.active,eligibility:original.eligibility||{}}};
    },'services.edit',null,{submitLabel:'Save service details'});
    const editForm=editCard.querySelector('form');
    if(editForm){
     const fill=()=>{const record=d.services.find(item=>item.id===editForm.elements.id.value);if(!record)return;
      for(const key of ['name','slug','category','description'])editForm.elements[key].value=record[key]||'';
      editForm.elements.active.value=String(Boolean(record.active));
      editForm.dataset.snapshot=new URLSearchParams(new FormData(editForm)).toString();
      editForm.dataset.dirty='false';
     };
     editForm.elements.id.addEventListener('change',event=>{
      if(editForm.dataset.dirty==='true'&&!confirm('Keep editing this service? Cancel the selection change to preserve your edits.')){event.target.value=editForm.dataset.selectedId||event.target.value;return;}
      editForm.dataset.selectedId=event.target.value;fill();
     });
     fill();editForm.dataset.selectedId=editForm.elements.id.value;
    }
    append(editCard);
   }
   append(form('New effective price','catalogue',[F('service_id','Service','text',services),F('labour_cents','Labour price (CAD)','money'),F('materials_cents','Materials price (CAD)','money'),F('labour_cost_cents','Labour cost (CAD)','money'),F('materials_cost_cents','Materials cost (CAD)','money'),F('tax_percent','Tax rate (%)','money',null,13),F('effective_from','Effective from','datetime-local')],v=>{const {tax_percent,...rest}=v;return {action:'save_price',...rest,tax_rate_bps:tax_percent,effective_from:v.effective_from||Date.now()};},'finance.manage'));
   append(form('Publish a website package price','catalogue',[F('service_id','Service','text',services),F('package_index','Website package','number',[[0,'Essential'],[1,'Complete'],[2,'Major']])],v=>({action:'publish',package_mappings:[v]}),'services.publish'));
   append(table('Price history',d.prices,[['Service',r=>d.services.find(service=>service.id===r.service_id)?.name||'Unlinked service'],['Labour',r=>money(r.labour_cents)],['Materials',r=>money(r.materials_cents)],['Effective',r=>date(r.effective_from)]]));return;
  }
  if(name==='event-operations'){
   window.FxBusinessWidgets?.events?.(d,{host,has:context.has});append(table('Service days',d.events,[['Building','name'],['Date','serviceDate'],['Requests','registered'],['Waitlisted','waitlisted'],['State','status']]),table('Resident requests',d.registrations,[['Resident','name'],['Unit','unit'],['Status','status'],['Service','selection']]));const residents=options(d.registrations.map(r=>({...r,name:(r.name||r.unit)+' · '+r.status})));
   append(form('Add a service day',name,[F('name','Building'),F('slug','Page identifier'),F('serviceDate','Service date','date'),F('deadline','Request deadline','date'),F('price','On-rim price (CAD)','money'),F('capacity','Request capacity (0 = unlimited)','number',null,0),bool('open','Accept requests'),bool('waitlist_enabled','Enable waitlist')],v=>{const {waitlist_enabled,price,...event}=v;return {action:'save_event',event:{...event,price:price/100},waitlist_enabled};},'events.manage'));
   // Batch C: expose existing event operations APIs without duplicating backend workflows.
   append(table('Event templates',d.templates,[['Template','name'],['Capacity',r=>r.config.capacity??'—'],['Resident price',r=>r.config.price??'—']]));
   append(form('Save event template',name,[F('id','Existing template (or create new)','text',[['','New template'],...options(d.templates)]),F('name','Template name'),F('capacity','Default capacity (0 = unlimited)','number',null,0),F('price','Default resident price (CAD)','money',null,39.99),F('duration_minutes','Service duration (minutes)','number',null,45),bool('waitlist_enabled','Enable waitlist')],v=>({action:'save_template',id:v.id||undefined,name:v.name,config:{capacity:v.capacity,price:v.price/100,duration_minutes:v.duration_minutes,waitlist_enabled:v.waitlist_enabled}}),'events.manage'));
   const campaigns=options(d.events.filter(e=>e.id).map(e=>({...e,name:e.name+' · '+e.serviceDate})));
   append(form('Create recurring event drafts',name,[F('campaign_id','Source service day','text',campaigns),F('frequency','Repeat','text',['weekly','monthly']),F('interval_count','Repeat every (weeks/months)','number',null,1),F('occurrences','Number of future dates (max 26)','number',null,4)],v=>({action:'recur',...v}),'events.manage'));
   append(table('Event staff assignments',d.assignments.map(a=>({...a,building:d.events.find(e=>e.id===a.campaign_id)?.name||a.campaign_id,staff_name:d.staff.find(u=>u.id===a.user_id)?.name||a.user_id})),[['Building','building'],['Staff member','staff_name']]));
   append(form('Assign staff to event',name,[F('campaign_id','Service day','text',campaigns),F('user_id','Active staff member','text',options(d.staff)),F('registration_id','Optional resident request','text',[['','Entire event'],...residents])],v=>({action:'assign',campaign_id:v.campaign_id,user_id:v.user_id,...(v.registration_id?{registration_id:v.registration_id}:{})}),'events.assign'));
   append(table('Allocated event stock',d.inventory_allocations,[['Item','name'],['SKU','sku'],['Allocated','quantity'],['Used','used_quantity']]));
   if(context.has('inventory.view')&&context.has('inventory.manage')){
    let items=[];try{const stock=await api('inventory');items=Array.isArray(stock)?stock:Array.isArray(stock.items)?stock.items:[];}catch{notice('Stock catalogue unavailable here. Existing allocations are still shown above.');}
    append(form('Reserve inventory for an event',name,[F('campaign_id','Service day','text',campaigns),F('item_id','Inventory item','text',options(items)),F('quantity','Total reserved quantity','number',null,1)],v=>({action:'allocate_inventory',...v}),'inventory.manage'));
    append(form('Record event stock used',name,[F('id','Resident job','text',residents),F('item_id','Inventory item','text',options(items)),F('quantity','Quantity used','number',null,1)],v=>({action:'consume_inventory',...v}),'inventory.manage'));
   }
   if(context.has('services.view')){
    const catalogue=await api('catalogue'),services=options(catalogue.services.filter(x=>x.active));
    append(form('Calculate event service estimate (preview only)','catalogue',[F('service_id','Service','text',services),F('quantity','Number of services','number',null,1),F('promotion_code','Promotion code (optional)')],v=>({action:'quote',...v}),'services.view',(result,status)=>{status.textContent='Estimate: '+result.description+' · Subtotal '+money(result.subtotal_cents)+' · Tax '+money(result.tax_cents)+' · Total '+money(result.total_cents)+' CAD. Preview only; nothing sent or booked.';}));
   }
   append(form('Update a resident request',name,[F('id','Resident request','text',residents),F('status','Status','text',['accepted','checked_in','completed','no_show','cancelled','waitlisted'])],v=>({action:'registration_status',...v}),'events.manage'),form('Create draft work order',name,[F('id','Resident request','text',residents)],v=>({action:'convert',...v}),'events.convert'),form('Schedule accepted resident',name,[F('id','Resident request','text',residents),F('start_at','Start','datetime-local'),F('end_at','End','datetime-local')],v=>({action:'schedule',...v}),'bookings.manage'));return;
  }
  if(name==='backups'){
   const configured=!!d.encryption?.configured,verified=(d.history||[]).filter(r=>r.status==='verified'&&!r.deleted_at),held=(d.history||[]).filter(r=>!r.deleted_at);const lastVerified=verified.slice().sort((a,b)=>b.created_at-a.created_at)[0];
   const hero=document.createElement('section');hero.className='bm-feature-hero';
   hero.innerHTML='<p class="bm-feature-eyebrow">Data protection</p><h2>Backups & recovery</h2><p>Protect business records with encrypted archives, recovery checks and retention. Backups remain on this server unless separate offsite storage is configured.</p>';append(hero);
   const stats=document.createElement('div');stats.className='bm-stat-grid';
   const items=[
    ['Last verified archive',lastVerified?date(lastVerified.verified_at||lastVerified.created_at):'None recorded',lastVerified?'Verified archive recorded in this environment. Restore verification is a separate check.':'Create and verify an encrypted backup before relying on a recovery point.',lastVerified?'good':'warn'],
    ['Encryption key',configured?'Ready':'Action required',configured?'AES-256-GCM encryption key is configured.':'Set BACKUP_ENCRYPTION_KEY on the development server first.',configured?'good':'warn'],
    ['Backup scheduler',d.scheduler?.state==='running'?'Running':d.scheduler?.state==='ready'?'Ready':d.scheduler?.state==='blocked_missing_key'?'Blocked · missing key':'Disabled',d.scheduler?.next_due_at&&configured?'Next due '+date(d.scheduler.next_due_at):'Only runs while the app is online.',d.scheduler?.state==='running'?'good':'neutral'],
    ['Offsite protection',d.offsite?.state==='configured'?'Configured':'Not configured',d.offsite?.state==='configured'?'Offsite storage is available.':'No automatic external backup storage is set up.','warn']
   ];
   for(const [label,value,detail,state] of items){const item=document.createElement('div');item.className='bm-stat';item.innerHTML='<small>'+E(label)+'</small><strong class="bm-status bm-status--'+E(state)+'">'+E(value)+'</strong><span>'+E(detail)+'</span>';stats.append(item);}append(stats);
   const actions=document.createElement('div');actions.className='bm-action-stack';
   const policy=form('Automatic backup schedule',name,[bool('enabled','Schedule encrypted backups',d.policy.enabled),F('frequency_hours','Run every','number',[[1,'Every hour'],[6,'Every 6 hours'],[12,'Every 12 hours'],[24,'Daily'],[168,'Weekly']],d.policy.frequency_hours),F('retention_count','Number of archives to keep','number',null,d.policy.retention_count)],values=>({action:'policy',values}),'backups.manage',null,{submitLabel:'Save backup policy'});
   if(context.has('backups.manage')){
    const f=policy.querySelector('form'),save=f?.querySelector('[type=submit]'),warning=document.createElement('p');warning.className='bm-inline-note';
    const update=()=>{const blocked=!configured&&f?.elements.enabled.value==='true';if(save)save.disabled=blocked;warning.textContent=blocked?'Scheduling cannot be enabled until the encryption key is configured. Choose No to save a disabled policy.':'Changes to this schedule do not create an archive immediately.';};if(f){f.append(warning);f.addEventListener('change',update);update();}
   }actions.append(policy);
   const create=form('Create encrypted backup',name,[],()=>({action:'create'}),'backups.manage',null,{submitLabel:'Create & verify backup',cancel:false,pendingLabel:'Creating and verifying…',successLabel:'Backup created and verified'});
   if(context.has('backups.manage')){
    const txt=document.createElement('p');txt.className='bm-inline-note';txt.textContent=configured?'Creates an encrypted archive and checks its integrity. It does not replace the running database.':'Requires a 64-character hexadecimal BACKUP_ENCRYPTION_KEY on this development server.';
    create.append(txt);if(!configured){create.classList.add('bm-card--disabled');const button=create.querySelector('[type=submit]');if(button)button.disabled=true;}
   }actions.append(create);append(actions);
   if(verified.length&&context.has('backups.restore')){
    const restore=form('Verify an isolated restore',name,[F('id','Choose a verified backup','text',options(verified.map(r=>({...r,name:date(r.created_at)}))))],v=>({action:'verify_restore',...v}),'backups.restore',null,{submitLabel:'Verify restore',cancel:false,pendingLabel:'Checking isolated restore…'});
    const help=document.createElement('p');help.className='bm-inline-note';help.textContent='Verifies a restored copy in isolation. The running database is not replaced.';restore.append(help);append(restore);
   }else if(context.has('backups.restore')){
    const empty=document.createElement('div');empty.className='bm-empty-state';empty.innerHTML='<div><strong>Restore verification is not ready</strong>No verified backup is available. Create an encrypted archive first.</div>';append(empty);
   }
   if(held.length&&context.has('backups.manage'))append(form('Retain a backup',name,[F('id','Choose a backup','text',options(held.map(r=>({...r,name:date(r.created_at)+' · '+r.status})))),F('reason','Reason for the retention hold','textarea')],v=>({action:'hold',id:v.id,reason:v.reason,active:true}),'backups.manage',null,{submitLabel:'Place retention hold'}));
   append(table('Backup history',d.history||[],[['Created',r=>date(r.created_at)],['Status','status'],['Trigger','trigger_kind'],['Size',r=>r.bytes?Math.round(r.bytes/1024)+' KB':'—'],['Archive verified',r=>date(r.verified_at)],['Restore checked',r=>date(r.restore_verified_at)],['Retention hold',r=>r.legal_hold?'Yes':'No']]));
   return;
  }
  if(name==='exports'){
   notice('Select the data, set an expiry, then prepare a secure download. An export is not an encrypted restore-ready backup.');
   append(form('Prepare a private export',name,[
    F('module','Records to export','text',d.modules.map(r=>[r.id,pretty(r.id)])),
    F('ttl_seconds','Download link expires after','number',[[900,'15 minutes'],[1800,'30 minutes'],[3600,'1 hour']],900)
   ],v=>({modules:[v.module],ttl_seconds:v.ttl_seconds}),'data.export',(r,status)=>{
    const url='/api/admin/exports?action=download&id='+encodeURIComponent(r.id)+'&token='+encodeURIComponent(r.token);
    const download=document.createElement('a');download.href=url;download.className='btn';download.download='fxmyride-secure-export.json';download.textContent='Download export';
    const row=document.createElement('div');row.className='bm-secure-export-ready';
    const heading=document.createElement('strong');heading.textContent='Export ready';
    const expiry=document.createElement('p');expiry.textContent='Expires '+date(r.expires_at)+'. This one-time access URL is private and is valid only while signed in with the same account.';
    const copy=document.createElement('button');copy.type='button';copy.className='btn outline';copy.textContent='Copy secure link';
    const feedback=document.createElement('p');feedback.setAttribute('role','status');
    copy.onclick=async()=>{
     const full=new URL(url,location.origin).href;
     try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');await navigator.clipboard.writeText(full);feedback.textContent='Secure link copied. Keep it private.';}
     catch{const input=document.createElement('input');input.readOnly=true;input.value=full;input.setAttribute('aria-label','Copy secure export link');row.append(input);input.select();feedback.textContent='Select and copy the link manually.';}
    };
    row.append(heading,expiry,download,copy,feedback);status.replaceChildren(row);
   }),table('Recent exports',d.history,[['Created',r=>date(r.created_at)],['Expires',r=>date(r.expires_at)],['Downloaded',r=>r.downloaded_at?date(r.downloaded_at):'Not downloaded']]));
   return;
  }
  
  if(name==='privacy'){
   notice(d.scope);let customerList=[];if(context.has('leads.view'))try{const crm=await api('crm');customerList=options((crm.customers||[]).map(c=>({...c,name:c.name+' · '+(c.email||c.phone||'Customer')})));}catch{}
   append(form('Preview privacy impact',name,[F('customer_id','Customer to review','text',customerList.length?customerList:undefined)],v=>({action:'preview',...v}),'privacy.manage',(result,status)=>{const effects=Object.entries(result.affected||{}).map(([k,v])=>pretty(k)+': '+v).join(' · ');status.textContent=(result.blocked?'Blocked by an active job or legal hold. ':'No current blocking records. ')+effects+'. Financial evidence and audit history are retained.';}));append(table('Privacy requests',d.requests,[['Customer','customer_id'],['Kind','kind'],['State','status'],['Created',r=>date(r.created_at)]]));
   append(form('Record a reviewed privacy request',name,[F('customer_id','Customer','text',customerList.length?customerList:undefined),F('reason','Reason','textarea')],v=>({action:'request',kind:'anonymize',...v}),'privacy.manage'),form('Apply a pending anonymization',name,[F('id','Request','text',options(d.requests.filter(r=>r.status==='pending').map(r=>({...r,name:r.customer_id+' · '+r.kind})))),...approvals()],v=>({action:'apply',request_id:v.id,confirm:d.requests.find(r=>r.id===v.id)?.customer_id,approval_password:v.approval_password,approval_code:v.approval_code}),'privacy.manage'),form('Place a customer legal hold',name,[F('customer_id','Customer','text',customerList.length?customerList:undefined),F('reason','Reason','textarea')],v=>({action:'hold_create',...v}),'privacy.manage'));return;
  }
  if(name==='staff'){
   const invites=await api('staff-invitations'),sessions=await api('sessions');try{const staffList=await api('users');window.FxBusinessWidgets?.staffDirectory?.(staffList,{host});}catch{notice('The staff directory could not be loaded. Roles and invitations remain available below.');}append(roleEditor(d.roles,d.permissions));append(table('Role templates',d.roles,[['Role','name'],['Permissions',r=>r.permissions.length],['Built in',r=>r.builtin?'Yes':'No']]),table('Invitations',invites,[['Name','name'],['Username','username'],['State','status'],['Expires',r=>date(r.expires_at)]]));
   append(form('Create an unsent invitation','staff-invitations',[F('name','Staff name'),F('username','Username'),F('email','Email','email'),F('delivery_mode','Delivery','text',[['manual','Create link only (no email sent)'],['email','Send email if provider is verified']]),F('role_id','Role','text',options(d.roles.filter(r=>r.assignable))),...approvals()],v=>({action:'create',...v}),'users.manage',outputLink),form('Revoke a pending invitation','staff-invitations',[F('id','Invitation','text',options(invites.filter(r=>r.status==='pending')))],v=>({action:'revoke',...v}),'users.manage'),table('Your sessions',sessions,[['Session','id'],['Created',r=>date(r.created_at)],['Expires',r=>date(r.expires_at)]]),form('Revoke one of your sessions','sessions',[F('id','Session','text',sessions.map(r=>[r.id,date(r.created_at)]))],v=>({action:'revoke',...v}),null));return;
  }
  if(name==='blog-editorial'||name==='media-management'){
   if(name==='media-management'){
    if(!context.has('media.upload')){notice('Media management requires upload permission.');return;}
    const media=d;
    if(window.FxBusinessExperience?.mediaGallery){
     window.FxBusinessExperience.mediaGallery(media,{host,api,has:context.has});
     notice('Tap a photo to preview it, change its description, copy its link, see where it is used, archive, restore or remove it if permitted. Upload photos right here or from the Blog editor.');
     return;
    }
    // Keep the existing forms as a fallback only if the visual gallery cannot load.
    append(table('Media library',media,[['Filename','filename'],['Alt text','alt'],['Archived',r=>r.archived_at?'Yes':'No'],['Deleted',r=>r.deleted_at?'Yes':'No']]));
    const available=options(media.filter(r=>!r.deleted_at),'filename');
    append(form('Edit image description','media-management',[F('id','Image','text',available),F('alt','Accessible image description','textarea')],v=>({action:'update_alt',...v}),'media.upload'));
    append(form('Archive or restore','media-management',[F('id','Image','text',available),F('action','Action','text',['archive','restore'])],v=>v,'media.upload'));
    append(form('Check references','media-management',[F('id','Image','text',available)],v=>({action:'references',...v}),'media.upload',(result,status)=>{status.textContent=result.references.length?'Used by: '+result.references.map(r=>r.kind+' '+r.id).join(', '):'No references found. Archive before removal.';}));
    if(context.has('media.delete'))append(form('Remove unused archived image','media-management',[F('id','Archived image','text',options(media.filter(r=>r.archived_at&&!r.deleted_at),'filename')),bool('confirm','Confirm protected removal')],v=>({action:'delete',...v}),'media.delete'));
    notice('Use the gallery above to upload, preview, describe or archive images. References are checked before protected removal.');return;
   }
   window.FxBusinessWidgets?.editorial?.(d,{host});append(table('Editorial calendar',d.calendar,[['Title','title'],['Workflow','workflow'],['Published',r=>r.published?'Yes':'No'],['Scheduled',r=>date(r.publish_at)],['Updated',r=>date(r.updated_at)]]));const posts=d.calendar;
   append(form('Editorial decision',name,[F('id','Article','text',options(posts,'title')),F('action','Decision','text',['approve','unpublish','submit'])],v=>({...v,version:posts.find(p=>p.id===v.id)?.version}),'posts.publish'));
   append(table('Recoverable autosaves',d.autosaves,[['Article','post_id'],['Draft key','draft_key'],['Base version','base_version'],['Saved',r=>date(r.saved_at)]]));
   const recovery=card('Recover an autosaved draft','Recovery is a preview only. Copy the content into the Blog editor; it will not overwrite the published article.');
   const choose=document.createElement('select');choose.setAttribute('aria-label','Autosaved draft');choose.innerHTML=d.autosaves.map(r=>'<option value="'+E(r.draft_key)+'">'+E(r.draft_key)+' · '+E(date(r.saved_at))+'</option>').join('');const button=document.createElement('button');button.type='button';button.className='btn';button.textContent='Preview recovery';const preview=document.createElement('textarea');preview.rows=9;preview.readOnly=true;preview.placeholder='Select a saved draft and choose Preview recovery.';preview.setAttribute('aria-label','Recovered article text');const feedback=document.createElement('p');feedback.setAttribute('role','status');const openRecovered=document.createElement('button');openRecovered.type='button';openRecovered.className='btn';openRecovered.textContent='Open as a new blog draft';openRecovered.hidden=true;
   const copyRecovered=document.createElement('button');copyRecovered.type='button';copyRecovered.className='btn outline';copyRecovered.textContent='Copy recovered text';copyRecovered.hidden=true;copyRecovered.onclick=async()=>{try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(preview.value);else{preview.select();if(!document.execCommand('copy'))throw Error('Copy manually.');}feedback.textContent='Recovered text copied. Open Blog in the main navigation and paste it into a draft.';}catch{preview.select();feedback.textContent='Select and copy the recovered text, then paste it into Blog.';}};
   button.onclick=async()=>{const selected=d.autosaves.find(r=>r.draft_key===choose.value);if(!selected)return;try{const saved=await api('blog-editorial?draft_key='+encodeURIComponent(selected.draft_key));const content=saved.content||{},plain=String(content.body||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/\s{3,}/g,'\n\n').trim();preview.value=[content.title?'Title: '+content.title:'',content.excerpt?'Summary: '+content.excerpt:'',plain].filter(Boolean).join('\n\n');copyRecovered.hidden=!preview.value;openRecovered.hidden=!preview.value;openRecovered.onclick=()=>{window.fx2RecoveredArticle={title:String(content.title||''),excerpt:String(content.excerpt||''),bodyPlain:plain,sourceDraftKey:selected.draft_key};document.querySelector('[data-tab="posts"]')?.click();};feedback.textContent=saved.base_version===saved.current_version?'Draft text ready to copy into Blog. Nothing has been overwritten.':'This article changed after the autosave. Compare carefully before pasting into a draft.';}catch(error){feedback.textContent=error.message;}};

   recovery.append(choose,button,preview,openRecovered,copyRecovered,feedback);append(recovery);
   if(context.has('media.upload')){const media=await api('media-management');append(table('Uploaded images',media,[['Filename','filename'],['Alt text','alt'],['Archived',r=>r.archived_at?'Yes':'No'],['Deleted',r=>r.deleted_at?'Yes':'No']]));
    const mediaOpts=options(media.filter(r=>!r.deleted_at),'filename');append(form('Update image alt text','media-management',[F('id','Image','text',mediaOpts),F('alt','Accessible description','textarea')],v=>({action:'update_alt',...v}),'media.upload'),form('Archive or restore an image','media-management',[F('id','Image','text',mediaOpts),F('action','Action','text',['archive','restore'])],v=>v,'media.upload'),form('Check image references before removal','media-management',[F('id','Image','text',mediaOpts)],v=>({action:'references',...v}),'media.upload',(result,status)=>{status.textContent=result.references.length?'Still referenced: '+result.references.map(r=>r.kind+' '+r.id).join(', '):'No references found. Archive before removal.';}));
    if(context.has('media.delete'))append(form('Remove archived, unreferenced image','media-management',[F('id','Archived image','text',options(media.filter(r=>r.archived_at&&!r.deleted_at),'filename')),bool('confirm','Confirm quarantine of this unused image')],v=>({action:'delete',...v}),'media.delete'));
   }
   notice('Use Blog in the main navigation to write articles and upload media.');return;
  }
  if(name==='review-requests'){
   let completedJobs=[];if(context.has('leads.view'))try{const crm=await api('crm'),names=new Map((crm.customers||[]).map(c=>[c.id,c.name]));completedJobs=options((crm.orders||[]).filter(o=>o.status==='completed').map(o=>({id:o.id,name:(o.title||'Job')+' · '+(names.get(o.customer_id)||'Customer')})));}catch{}
   notice('Review links require a completed customer job and permission. Nothing is sent automatically.');append(table('Review invitations',d.requests,[['Job','work_order_title'],['Created',r=>date(r.created_at)],['Expires',r=>date(r.expires_at)],['Submitted',r=>r.submitted_review_id?'Yes':'No']]));append(form('Create a verified review link',name,[F('work_order_id','Completed customer job','text',completedJobs.length?completedJobs:undefined),bool('consent','Permission to request feedback'),F('expires_days','Expires after days','number',null,30)],v=>({action:'create',...v}),'reviews.request',outputLink));
   if(context.has('reviews.manage')||context.has('reviews.respond')){const reviews=await api('reviews'),items=options(reviews.map(r=>({...r,name:r.name+' · '+r.rating+'/5 · '+r.moderation})));window.FxBusinessWidgets?.reviewInbox?.(reviews,{host,has:context.has});
    if(!window.FxBusinessWidgets?.reviewInbox)append(table('Review moderation queue',reviews,[['Customer','name'],['Rating','rating'],['State','moderation'],['Verified',r=>r.verified?'Yes':'No'],['Consent',r=>r.consent?'Yes':'No'],['Published',r=>r.published?'Yes':'No']]));
    append(form('Moderate a review','reviews',[F('id','Review','text',items),F('moderation','Decision','text',['approved','pending','rejected','spam']),F('note','Internal moderation note','textarea')],v=>({action:'moderate',...v}),'reviews.manage'));
    if(context.has('reviews.respond'))append(form('Business response','reviews',[F('id','Review','text',items),F('response','Public response','textarea'),bool('published','Publish response')],v=>({action:'response',...v}),'reviews.respond'));
   }return;
  }
  if(name==='automations'){
   window.FxBusinessWidgets?.automationCards?.(d,{host,has:context.has});notice('Rules create unsent drafts. Live email, SMS and payment actions remain disabled.');append(table('Rules',d.rules,[['Name','name'],['Trigger','trigger_kind'],['Enabled',r=>r.enabled?'Yes':'No'],['Mode','execution_mode']]),table('Execution history',d.runs,[['Rule','rule_id'],['State','status'],['Attempts',r=>r.attempts+' / '+(d.rules.find(rule=>rule.id===r.rule_id)?.max_attempts||'?')],['Next retry',r=>r.next_attempt_at?date(r.next_attempt_at):'—'],['Created',r=>date(r.created_at)]]));
   let customerChoices=null;
   if(context.has('leads.view'))try{
    const crm=await api('crm');
    customerChoices=options((crm.customers||[]).filter(c=>!c.trashed_at).map(c=>({...c,name:(c.name||'Customer')+' · '+(c.email||c.phone||c.id.slice(0,8))})));
   }catch{notice('Customer picker unavailable. Enter a valid customer ID to record consent.');}
   append(form('Record consent or opt-out',name,[F('customer_id',customerChoices?.length?'Choose a customer':'Customer ID','text',customerChoices?.length?customerChoices:undefined),F('channel','Channel','text',['email','sms']),F('purpose','Purpose','text',['transactional','marketing']),F('status','Consent','text',['granted','withdrawn']),F('source','Source'),F('evidence','Supporting evidence','textarea')],v=>({action:'consent',...v}),'communications.manage'));
   if(context.has('communications.automations')){append(form('Pause or resume an existing rule',name,[F('rule_id','Rule','text',options(d.rules.map(r=>({...r,name:r.name+' ('+(r.enabled?'enabled':'paused')+')'})))) ,F('enabled','Action','text',[{id:'false',name:'Pause'},{id:'true',name:'Resume'}])],v=>{const rule=d.rules.find(r=>r.id===v.rule_id);if(!rule)throw Error('Select an existing rule.');return {action:'save_rule',id:rule.id,version:rule.version,name:rule.name,trigger_kind:rule.trigger_kind,channel:rule.channel,purpose:rule.purpose,template_id:rule.template_id,enabled:v.enabled==='true',approval_required:!!rule.approval_required,max_attempts:rule.max_attempts,retry_delay_minutes:rule.retry_delay_minutes,quiet_start:rule.quiet_start,quiet_end:rule.quiet_end,timezone:rule.timezone,conditions:JSON.parse(rule.conditions_json||'{}')};},'communications.automations'),form('Retry an eligible failed draft',name,[F('run_id','Execution','text',options(d.runs.filter(r=>['failed','blocked','deferred'].includes(r.status)&&r.attempts<(d.rules.find(rule=>rule.id===r.rule_id)?.max_attempts||0)).map(r=>({id:r.id,name:r.id.slice(0,8)+' — '+r.status}))))],v=>({action:'retry_run',id:v.run_id}),'communications.automations'));const templates=await api('message-templates');append(form('Add a draft automation',name,[F('name','Rule name'),F('trigger_kind','Trigger','text',d.triggers),F('channel','Channel','text',['email','sms']),F('template_id','Template','text',options(Array.isArray(templates)?templates:templates.templates||[])),bool('enabled','Enable draft generation'),bool('approval_required','Require internal approval',true),F('max_attempts','Maximum attempts','number',null,3)],v=>({action:'save_rule',...v}),'communications.automations'),form('Test a trigger',name,[F('kind','Trigger','text',d.triggers),F('source_id','Source record ID'),bool('dry_run','Preview only',true)],v=>({action:v.dry_run?'dry_run':'trigger',kind:v.kind,source_id:v.source_id}),'communications.automations',(r,status)=>{status.textContent='Trigger evaluated. No customer message was sent.';}));}return;
  }
  if(name==='integrations'){
   const providers=[
    {id:'square',name:'Square',kind:'Tap to Pay on phones',logo:'square',site:'https://squareup.com/ca/en',square:true,help:'Launch Square Point of Sale directly from a customer invoice.'},
    {id:'resend',name:'Resend',kind:'Customer email',logo:'resend',site:'https://resend.com',help:'Email sending with a verified sending domain.'},
    {id:'twilio',name:'Twilio',kind:'SMS messaging',logo:'twilio',site:'https://www.twilio.com',help:'SMS account credentials and sending number.'},
    {id:'stripe',name:'Stripe',kind:'Online payments',logo:'stripe',site:'https://stripe.com',help:'Online payments and signed webhook events.'},
    {id:'calendar',name:'Calendar',kind:'Appointment sync',logo:'googlecalendar',site:'https://calendar.google.com',help:'Connect an appointment calendar using authorized access.'},
    {id:'accounting',name:'Accounting',kind:'Books & exports',logo:'quickbooks',site:'https://quickbooks.intuit.com',help:'Choose an accounting provider. QuickBooks is an example only; no adapter is active.'}
   ];
   const hero=document.createElement('section');hero.className='bm-feature-hero';hero.innerHTML='<p class="bm-feature-eyebrow">Connected services</p><h2>Integration centre</h2><p>Manage payments, email, messaging and operational tools in one place. Statuses reflect what is actually configured—not promises of a live connection.</p>';append(hero);
   const panel=card('Your providers','Choose a provider to see its requirements and next steps.');
   const grid=document.createElement('div');grid.className='bm-provider-grid';
   const setup=document.createElement('section');setup.className='bm-provider-setup';setup.setAttribute('aria-live','polite');setup.id='bm-provider-setup';
   const byId=new Map((d.connections||[]).map(r=>[r.provider,r]));
   const selectProvider=(id,scroll=false)=>{
    const p=providers.find(x=>x.id===id);if(!p)return;
    grid.querySelectorAll('button[data-provider]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.provider===id)));
    const r=byId.get(id),configured=!!r?.credential_configured;
    if(p.square){
     setup.innerHTML='<h3>Square · Tap to Pay</h3><p>Technicians can use <strong>Collect with Square app</strong> from customer invoices on this development branch. Square Point of Sale opens on that same supported iPhone or Android phone.</p>'+
      '<div class="bm-provider-meta"><span class="bm-pill bm-pill--warn">Setup required</span><span class="bm-pill">Payments off by default</span></div>'+
      '<ol class="bm-provider-steps"><li>Set up a Canadian Square merchant account and install Square Point of Sale on the technician phone.</li><li>Register a Square developer app and an HTTPS staging callback.</li><li>Configure the Square POS application ID and enable handoff only in staging.</li><li>Open a customer invoice on the phone to test app handoff. Verify results in Square before recording a payment.</li></ol>'+
      '<p><strong>Important:</strong> NFC takes place inside Square. Your local HTTP Wi-Fi address is not a valid registered Square HTTPS callback. Automatic transaction reconciliation is not built yet.</p>'+
      '<a class="bm-provider-link" target="_blank" rel="noopener noreferrer" href="https://developer.squareup.com/docs/pos-api/build-mobile-web">Square setup guide ↗</a>';
    }else{
     const credential=r?.required_credential_env||'Provider credential',webhook=r?.required_webhook_env||'Provider webhook secret';
     setup.innerHTML='<h3>'+E(p.name)+' setup</h3><p>'+E(p.help)+'</p>'+
      '<div class="bm-provider-meta"><span class="bm-pill bm-pill--warn">Adapter not active</span><span class="bm-pill">'+(configured?'Credential present':'Credential not configured')+'</span></div>'+
      '<ol class="bm-provider-steps"><li>Open your '+E(p.name)+' provider account.</li><li>Provision <code>'+E(credential)+'</code> in the private server environment. If using gateway webhooks, also provision <code>'+E(webhook)+'</code> securely.</li><li>Implement and verify the native provider adapter and a real connection check before enabling live delivery.</li></ol>'+
      '<p><strong>Current state:</strong> '+(configured?'A server credential is present.':'No server credential was detected.')+' '+(r?.webhook_configured?'A webhook secret is present.':'No webhook secret is configured.')+' This does not prove the provider is connected or working. The dashboard does not collect or display secrets.</p>'+
      '<a class="bm-provider-link" target="_blank" rel="noopener noreferrer" href="'+E(p.site)+'">Open '+E(p.name)+' website ↗</a>';
    }
    if(scroll)setup.scrollIntoView({block:'nearest',behavior:'smooth'});
   };
   for(const p of providers){
    const r=byId.get(p.id),configured=!!r?.credential_configured;
    const item=document.createElement('article');item.className='bm-provider-card';
    const heading=document.createElement('div');heading.className='bm-provider-heading';
    const logoBox=document.createElement('span');logoBox.className='bm-provider-logo';
    const logo=document.createElement('img');logo.src='https://cdn.simpleicons.org/'+p.logo;logo.alt='';logo.loading='lazy';logo.width=27;logo.height=27;logo.referrerPolicy='no-referrer';
    const fallback=document.createElement('span');fallback.className='bm-provider-monogram';fallback.textContent=p.name.charAt(0);logo.onerror=()=>{logo.style.display='none';fallback.style.display='block';};
    logoBox.append(logo,fallback);heading.append(logoBox);
    const title=document.createElement('strong');title.textContent=p.name;heading.append(title);item.append(heading);
    const kind=document.createElement('p');kind.textContent=p.kind;item.append(kind);
    const status=document.createElement('p');status.className='bm-provider-status';status.textContent=p.square?'App handoff · setup required':configured?'Credential configured · unverified':'Not connected';status.dataset.state=configured&&!p.square?'ready':'waiting';item.append(status);
    const button=document.createElement('button');button.type='button';button.className='btn outline';button.dataset.provider=p.id;button.setAttribute('aria-controls',setup.id);button.setAttribute('aria-pressed','false');button.textContent='View setup';button.onclick=()=>selectProvider(p.id,true);item.append(button);grid.append(item);
   }
   panel.append(grid,setup);append(panel);selectProvider('square');
   const logRows=d.logs||[];
   if(logRows.length)append(table('Recent webhook activity',logRows,[['Provider','provider'],['Action','action'],['Result','status'],['Code','code'],['When',r=>date(r.created_at)]]));
   else{const log=card('Recent webhook activity');const empty=document.createElement('div');empty.className='bm-empty-state';empty.innerHTML='<div><strong>No webhook events recorded</strong>Verified gateway events will appear here. No native provider service is active by default.</div>';log.append(empty);append(log);}
   if(context.has('integrations.manage')){
    const advanced=document.createElement('details');advanced.className='bm-card bm-card--quiet';
    advanced.innerHTML='<summary style="cursor:pointer;font-weight:750;font-size:.98rem">Advanced gateway settings</summary><p class="bm-note">These controls configure FxMyRide signed gateway intake only; they do not connect native provider APIs or process real payments. Never enter API keys into the Label field.</p>';
    advanced.append(form('Gateway configuration',name,[F('provider','Provider','text',['resend','twilio','stripe','calendar','accounting']),F('label','Internal label'),bool('enabled','Enable signed FxMyRide gateway intake'),F('environment','Environment','text',['sandbox','live'])],v=>({action:'save',...v}),'integrations.manage',null,{submitLabel:'Save gateway settings'}));append(advanced);
   }
   return;
  }
  if(name==='analytics'){
   window.FxBusinessWidgets?.analytics?.(d,{host,api,query:window.FxBusinessWidgets.analyticsQuery,refresh:()=>show('analytics',{force:true,scroll:false})});
   append(table('Job completion',d.jobs,[['Status','status'],['Jobs','count']]),table('Technician workload',d.technician_workload,[['Technician','name'],['Assigned jobs','assigned_jobs'],['Scheduled minutes','scheduled_minutes']]),table('Communications',d.communications,[['Channel','channel'],['Status','status'],['Count','count']]));if(d.finance)append(table('Finance',Object.entries(d.finance).filter(([,v])=>typeof v==='number').map(([key,value])=>({key:pretty(key),value:money(value)})),[['Measure','key'],['Amount','value']]));append(table('Lead conversion',[{requests:d.conversion?.requests||0,converted:d.conversion?.converted_requests||0,rate:((d.conversion?.rate||0)*100).toFixed(1)+'%'}],[['Requests','requests'],['Converted','converted'],['Conversion rate','rate']]),table('Automation outcomes',d.automations||[],[['Status','status'],['Runs','count']]),table('Integration outcomes',d.integrations||[],[['Provider','provider'],['Status','status'],['Count','count']]),table('Inventory snapshot',[{low:d.inventory?.low_stock||0,used:d.inventory?.usage_units||0}],[['Low-stock items','low'],['Units used','used']]));if(d.finance)notice('Financial totals are period-based accounting measures, not net profit.');notice('Reporting period: '+date(d.period.from)+' to '+date(d.period.to)+'.');
   // One report group at a time: top period/summary widgets remain visible.
   const groups=[
    ['jobs','Jobs',['Job completion','Technician workload']],
    ['customers','Customers',['Lead conversion']],
    ['finance','Finance',['Finance']],
    ['messages','Communication',['Communications','Automation outcomes','Integration outcomes']],
    ['inventory','Inventory',['Inventory snapshot']]
   ];
   const cards=[...host.querySelectorAll(':scope > .bm-card')];
   const available=groups.map(([id,label,names])=>({id,label,cards:cards.filter(card=>names.some(name=>card.querySelector('h2')?.textContent?.trim()===name))})).filter(group=>group.cards.length);
   if(available.length>1){
    const tabs=document.createElement('nav');tabs.className='bm-analytics-tabs';tabs.setAttribute('aria-label','Detailed analytics');
    const show=id=>{
     for(const group of available)for(const card of group.cards)card.hidden=group.id!==id;
     for(const button of tabs.querySelectorAll('button')){
      const selected=button.dataset.analyticsTab===id;
      button.setAttribute('aria-pressed',String(selected));button.classList.toggle('is-active',selected);
     }
    };
    for(const group of available){
     const button=document.createElement('button');button.type='button';button.className='btn outline';button.dataset.analyticsTab=group.id;button.textContent=group.label;
     button.onclick=()=>show(group.id);tabs.append(button);
    }
    cards[0]?.before(tabs);show(available[0].id);
   }
   return;
  }
  if(name==='system-health'){
   window.FxBusinessWidgets?.system?.(d,{host});
   const hero=document.createElement('section');hero.className='bm-feature-hero';hero.innerHTML='<p class="bm-feature-eyebrow">Current environment only</p><h2>System health</h2><p>These are observations from this particular server and database. A healthy development database does not prove the live website has passed production checks. A green status here does not certify overall availability.</p>';append(hero);
   const stats=document.createElement('div');stats.className='bm-stat-grid';
   const errorCount=(d.errors_last_24h||[]).reduce((n,r)=>n+Number(r.count||0),0);
   const items=[
    ['Database',d.database?.ok?'Healthy':'Needs attention',d.database?.ok?'Current environment responded successfully.':'Review server logs and database connection.',d.database?.ok?'good':'warn'],
    ['Recent errors',String(errorCount),'Recorded in the past 24 hours.',errorCount?'warn':'good'],
    ['Release verification','Not verified',d.release_status||'Production acceptance is still required.','neutral']
   ];
   for(const [label,value,detail,state] of items){const el=document.createElement('div');el.className='bm-stat';el.innerHTML='<small>'+E(label)+'</small><strong class="bm-status bm-status--'+E(state)+'">'+E(value)+'</strong><span>'+E(detail)+'</span>';stats.append(el);}append(stats);
   if((d.errors_last_24h||[]).length)append(table('Recent errors',d.errors_last_24h,[['Code','code'],['Count','count'],['Latest',r=>date(r.latest_at)]]));
   else{const panel=card('Recent errors');const empty=document.createElement('div');empty.className='bm-empty-state';empty.innerHTML='<div><strong>No recorded errors in the last 24 hours</strong>This only reflects the current diagnostic log, not a complete production audit.</div>';panel.append(empty);append(panel);}
   return;
  }
  if(name==='staff-availability'){
   window.FxBusinessWidgets?.staffWeek?.(d,{host,has:context.has});
   const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
   notice('Recurring hours use '+(d.timezone||'America/Toronto')+'. Set one or more days per technician. Leave End date blank for Until changed. Sick days and vacations override recurring hours; existing confirmed jobs are protected.');
   append(weeklyScheduleEditor(d,weekdays));
   append(table('Repeating weekly schedule',d.weekly||[],[
    ['Technician','name'],['Day',r=>weekdays[r.weekday]],
    ['Hours',r=>[r.start_minute,r.end_minute].map(n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')).join(' – ')],
    ['Starts','start_date'],['Ends',r=>r.end_date||'Until changed']
   ]));
   if((d.weekly||[]).some(row=>!row.end_date)){
    const active=(d.weekly||[]).filter(row=>!row.end_date).map(row=>[row.id,row.name+' · '+weekdays[row.weekday]+' '+String(Math.floor(row.start_minute/60)).padStart(2,'0')+':'+String(row.start_minute%60).padStart(2,'0')]);
    append(form('End repeating hours',name,[
     F('id','Weekly schedule','text',active),
     F('end_date','Last effective day','date',null,new Date().toISOString().slice(0,10))
    ],v=>({action:'end_weekly',...v}),'dispatch.manage'));
   }
   append(table('One-off hours and time off',d.availability,[['Technician','name'],['Type','kind'],['From',r=>date(r.start_at)],['To',r=>date(r.end_at)]]));
   append(form('Add a vacation, absence or one-off shift',name,[
    F('user_id','Technician','text',options(d.staff)),F('kind','Type','text',[['unavailable','Vacation / away'],['available','Extra available shift']]),
    F('start_at','From','datetime-local'),F('end_at','To','datetime-local'),F('notes','Notes')
   ],v=>({action:'save',...v}),'dispatch.manage'));
   return;
  }
 }
 async function open(ctx){if(!document.querySelector('#bm-ux-styles')){const css=document.createElement('link');css.id='bm-ux-styles';css.rel='stylesheet';css.href='/business-controls-ux.css?v=20261105';document.head.append(css);}context=ctx;const host=document.querySelector('#admin-panel');const allowed=modules.filter(([key,,p])=>ctx.has(p)||(key==='catalogue'&&ctx.has('services.edit'))||(key==='blog-editorial'&&['posts.editOwn','posts.editAll','posts.publish'].some(ctx.has))||(key==='review-requests'&&['reviews.manage','reviews.respond'].some(ctx.has)));const operationTools=new Set(['event-operations','job-checklists','staff-availability','documents','catalogue','review-requests','analytics']);const groupFor=key=>operationTools.has(key)?'operations':'management';const ordered=allowed.slice().sort((a,b)=>toolOrder.indexOf(a[0])-toolOrder.indexOf(b[0]));host.innerHTML='<div class="bm-workspace"><details class="bm-finder bm-finder-disclosure" id="bm-finder"><summary><span class="bm-finder-title">'+icon('search')+'<strong>Find a business tool</strong></span><span class="bm-finder-hint">Search tools</span></summary><div class="bm-finder-body" role="search"><label for="bm-search">Search available tools</label><input id="bm-search" type="search" autocomplete="off" placeholder="Search settings, reviews, images, invoices…" aria-controls="bm-results"><div id="bm-results" role="status" aria-live="polite"></div></div></details><div class="bm-nav-bar"><strong>Choose your workspace</strong><span>Daily work or business setup</span></div><div class="bm-category-menu"><div class="bm-category-switch" role="group" aria-label="Switch between Operations and Management"><button type="button" data-bm-category="operations" aria-controls="bm-tool-nav" aria-expanded="false" aria-pressed="false">'+icon('wrench')+'<span>Operations</span><small>Run the business</small></button><button type="button" data-bm-category="management" aria-controls="bm-tool-nav" aria-expanded="false" aria-pressed="false">'+icon('settings')+'<span>Management</span><small>Manage the business</small></button></div><nav class="bm-navigation" id="bm-tool-nav" aria-label="Tools in selected workspace" hidden>'+ordered.map(([key,label])=>'<button type="button" class="bm-tool-row" data-bm-section="'+key+'" data-bm-group="'+groupFor(key)+'"><span class="bm-tool-icon">'+icon(toolMeta[key]?.[1])+'</span><span class="bm-tool-name">'+E(toolMeta[key]?.[0]||label)+'</span><svg class="bm-tool-chevron" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></button>').join('')+'</nav></div><div id="bm-content"></div></div>';
  const finderPanel=host.querySelector('#bm-finder'),finder=host.querySelector('#bm-search'),results=host.querySelector('#bm-results');
  const categoryRegion=host.querySelector('.bm-category-menu'),categoryBar=host.querySelector('.bm-category-switch'),navigation=host.querySelector('#bm-tool-nav');
  const categoryButtons=[...categoryBar.querySelectorAll('[data-bm-category]')];
  const hoverAvailable=window.matchMedia('(hover: hover) and (pointer: fine)');
  const keywords={governance:'business settings preferences security defaults hours',documents:'invoices credits financial pdf',catalogue:'services pricing quotes', 'event-operations':'events waitlist', 'blog-editorial':'blog autosave recovery drafts articles', 'media-management':'images photos alt text description archive restore delete references upload', 'review-requests':'customer reviews moderation approve reject spam business responses reply feedback',staff:'roles permissions users',backups:'restore recovery',exports:'download data',privacy:'consent removal',automations:'messages templates',integrations:'connections',analytics:'reports', 'system-health':'status errors'};
  let expandedGroup=null;
  function setGroup(group){
   host.querySelectorAll('[data-bm-group]').forEach(b=>{b.hidden=b.dataset.bmGroup!==group;});
   categoryButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.bmCategory===group)));
  }
  function closeToolMenu(){
   expandedGroup=null;navigation.hidden=true;
   categoryButtons.forEach(b=>b.setAttribute('aria-expanded','false'));
   setGroup(activeGroup);
  }
  function openToolMenu(group){
   if(!ordered.some(item=>groupFor(item[0])===group)){closeToolMenu();return;}
   expandedGroup=group;setGroup(group);navigation.hidden=false;
   categoryButtons.forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.bmCategory===group)));
   finderPanel.open=false;
  }
  categoryButtons.forEach(button=>{
   const group=button.dataset.bmCategory;
   button.onclick=()=>{if(hoverAvailable.matches){openToolMenu(group);}else if(expandedGroup===group){closeToolMenu();}else{openToolMenu(group);}};
   button.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&hoverAvailable.matches)openToolMenu(group);});
   button.addEventListener('focus',()=>{if(hoverAvailable.matches)openToolMenu(group);});
  });
  const movingWithinMenus=next=>!!next&&categoryRegion.contains(next);
  // The switch and tool list share a hover boundary, so moving between them
  // never closes the list on desktop (including the small gap between cards).
  categoryRegion.addEventListener('pointerleave',e=>{if(hoverAvailable.matches&&!movingWithinMenus(e.relatedTarget))closeToolMenu();});
  categoryRegion.addEventListener('focusout',e=>{if(hoverAvailable.matches&&!movingWithinMenus(e.relatedTarget))closeToolMenu();});
  categoryBar.addEventListener('keydown',e=>{if(e.key==='Escape'){closeToolMenu();e.preventDefault();}});
  navigation.addEventListener('keydown',e=>{if(e.key==='Escape'){closeToolMenu();categoryButtons.find(b=>b.dataset.bmCategory===activeGroup)?.focus();e.preventDefault();}});
  let activeGroup='operations';
  function selectTool(key){
   const group=groupFor(key);activeGroup=group;setGroup(group);
   closeToolMenu();finderPanel.open=false;finder.value='';results.replaceChildren();
   void show(key,{scroll:true});
  }
  function searchTools(){
   const q=finder.value.trim().toLowerCase();
   const hits=q?allowed.filter(([key,label])=>(label+' '+(keywords[key]||'')).toLowerCase().includes(q)):[];
   results.replaceChildren();if(!q)return;
   if(!hits.length){results.textContent='No matching tools available. Try another keyword.';return;}
   const list=document.createElement('div');list.className='bm-search-results';
   for(const [key,label] of hits){
    const b=document.createElement('button');b.type='button';b.className='btn outline';b.textContent=label;
    b.onclick=()=>selectTool(key);list.append(b);
   }
   results.append(list);
  }
  finderPanel.addEventListener('toggle',()=>{
   if(finderPanel.open){closeToolMenu();finder.focus({preventScroll:true});}
   else{finder.value='';results.replaceChildren();}
  });
  finder.addEventListener('input',searchTools);
  finder.addEventListener('keydown',e=>{
   if(e.key==='Escape'){finderPanel.open=false;finder.value='';results.replaceChildren();finderPanel.querySelector('summary')?.focus();e.preventDefault();}
   if(e.key==='Enter'){const first=results.querySelector('button');if(first){e.preventDefault();first.click();}}
  });
  host.querySelectorAll('[data-bm-section]').forEach(b=>b.onclick=()=>selectTool(b.dataset.bmSection));
  const requested=window.fxRequestedBusinessTool;window.fxRequestedBusinessTool=null;
  const first=ordered.find(x=>x[0]===requested)||ordered.find(x=>x[0]===active)||ordered.find(x=>groupFor(x[0])==='operations')||ordered[0];
  if(first){activeGroup=groupFor(first[0]);setGroup(activeGroup);}
  closeToolMenu();
  if(first&&first[0]!=='job-checklists')await show(first[0],{force:true,scroll:false});
  else document.querySelector('#bm-content').textContent='Choose Operations or Management to open a tool.';
 }
 window.addEventListener('beforeunload',e=>{if(document.querySelector('form[data-dirty="true"]')){e.preventDefault();e.returnValue='';}});
 window.FxManager={open,preferences};
})();
