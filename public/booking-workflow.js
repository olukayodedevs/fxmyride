/* FxMyRide unified workflow — one booking, one job workspace, one customer history.
 * Uses only same-origin authenticated endpoints; no automatic email or payments.
 */
(()=>{
 'use strict';
 const root=document.querySelector('#admin-panel');if(!root)return;
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const id=value=>encodeURIComponent(String(value||''));
 const money=cents=>new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(Number(cents||0)/100);
 const fmt=value=>value?new Date(value).toLocaleString('en-CA',{dateStyle:'medium',timeStyle:'short'}):'Not scheduled';
 const local=value=>{if(!value)return '';const d=new Date(value);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
 const openUrl=(url)=>window.open(url,'_blank','noopener');
 const escapeAttr=esc;
 const api=async(path,data)=>{
  const r=await fetch('/api/admin/'+path,{method:data?'POST':'GET',credentials:'same-origin',
   headers:{'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
  const v=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(v.error||'Unable to complete this action.');
  return v;
 };
 let dialog=null,dirty=false,busy=false,previousFocus=null;
 const note=(message,error=false)=>{
  const el=dialog?.querySelector('.fxw-message');
  if(el){el.textContent=message;el.dataset.error=String(error);el.hidden=!message;}
 };
 const template=(heading,subtitle,body)=>'<div class="fxw-shell"><header class="fxw-header"><div><p class="fxw-eyebrow">FXMYRIDE / OPERATIONS</p><h2 id="fxw-title">'+esc(heading)+'</h2><p>'+esc(subtitle)+'</p></div><button type="button" class="fxw-close" data-fxw-close aria-label="Close">×</button></header><div class="fxw-message" role="status" aria-live="polite" hidden></div><div class="fxw-body">'+body+'</div></div>';
 const show=(heading,subtitle,body)=>{
  if(dialog?.open)dialog.close();
  previousFocus=document.activeElement;dirty=false;busy=false;
  dialog=document.createElement('dialog');dialog.className='fxw-dialog';dialog.setAttribute('aria-labelledby','fxw-title');
  dialog.innerHTML=template(heading,subtitle,body);
  document.body.append(dialog);
  const target=dialog;
  target.querySelector('[data-fxw-close]').onclick=()=>close();
  target.addEventListener('cancel',event=>{event.preventDefault();close();});
  target.addEventListener('input',event=>{if(event.target.closest('form'))dirty=true;});
  target.addEventListener('close',()=>{target.remove();if(dialog===target)dialog=null;previousFocus?.focus?.({preventScroll:true});},{once:true});
  target.showModal();
  return target;
 };
 const close=()=>{
  if(busy)return;
  if(dirty&&!confirm('Discard unsaved changes?'))return;
  dirty=false;dialog?.close();
 };
 const showError=error=>note(error?.message||'Something went wrong.',true);
 const submit=async(form,callback)=>{
  if(busy)return;
  const feedback=form.querySelector('[data-fxw-feedback]');
  const update=(message,error=false)=>{
   if(feedback){feedback.hidden=!message;feedback.dataset.error=String(error);feedback.textContent=message;}
   else note(message,error);
  };
  // The old native required date fields made Safari scroll to the top with
  // no explanation. Explain the actual invalid field beside the save button.
  if(!form.checkValidity()){
   const invalid=[...form.elements].find(field=>field.willValidate&&!field.checkValidity());
   invalid?.closest('details')?.setAttribute('open','');
   const label=invalid?.labels?.[0]?.textContent?.trim()?.replace(/\s*\*$/,'')||'the highlighted field';
   update('Please check '+label+'. '+(invalid?.validity?.valueMissing?'This is required.':'Enter a valid value.'),true);
   invalid?.focus({preventScroll:true});
   invalid?.scrollIntoView({block:'center',behavior:'smooth'});
   return;
  }
  busy=true;update('Saving job…');
  const buttons=[...form.querySelectorAll('[type=submit]')];buttons.forEach(button=>button.disabled=true);
  try{await callback(new FormData(form));dirty=false;}
  catch(error){update(error?.message||'Unable to save this job. Please try again.',true);}
  finally{busy=false;buttons.forEach(button=>button.disabled=false);}
 };
 const formValue=(fd,k)=>String(fd.get(k)||'').trim();
 const formatPhone=record=>[record?.phone,record?.email].filter(Boolean).map(esc).join(' · ');
 const menu=(items)=>'<details class="fxw-menu"><summary>••• Options</summary><div class="fxw-menu-items">'+items.join('')+'</div></details>';
 const act=(title,action,extra='')=>'<button type="button" class="fxw-action" data-fxw-action="'+esc(action)+'" '+extra+'>'+esc(title)+'</button>';
 const btn=(title,action,cls='')=>'<button type="button" class="fxw-btn '+cls+'" data-fxw-action="'+esc(action)+'">'+esc(title)+'</button>';
 const badge=status=>'<span class="fxw-badge">'+esc(String(status||'draft').replaceAll('_',' '))+'</span>';
 const choices=(values,selected)=>values.map(([value,label])=>'<option value="'+esc(value)+'"'+(String(value)===String(selected||'')?' selected':'')+'>'+esc(label)+'</option>').join('');
 const text=(name,label,value='',attrs='')=>'<label class="fxw-field"><span>'+esc(label)+'</span><input name="'+esc(name)+'" value="'+escapeAttr(value)+'" '+attrs+'></label>';
 const number=(name,label,value='',attrs='')=>text(name,label,value,'type="number" '+attrs);
 const formButtons=title=>'<div class="fxw-form-feedback" data-fxw-feedback role="status" aria-live="polite" hidden></div>'+
  '<footer class="fxw-form-footer"><button type="button" class="fxw-btn secondary" data-fxw-action="back">Back</button><button type="submit" class="fxw-btn">'+esc(title)+'</button></footer>';
 // Use the same fallback values and live NHTSA-backed picker as the public
 // booking form. The standalone dialog is created after DOMContentLoaded.
 const vehicleFields=values=>{
  const catalog=window.fxVehiclePickerFallback?.()||{makes:[],modelsFor:()=>[]};
  const year=String(values.year||''),make=String(values.make||''),model=String(values.model||'');
  const makes=catalog.makes||[];
  const knownMake=makes.includes(make),makeValue=make?(knownMake?make:'Other'):'';
  const models=knownMake?catalog.modelsFor(make):[];
  const knownModel=models.includes(model),modelValue=model?(knownModel?model:'Other'):'';
  const years=Array.from({length:new Date().getFullYear()+2-1950+1},(_,i)=>String(new Date().getFullYear()+2-i));
  if(year&&!years.includes(year))years.unshift(year);
  const selectedOptions=(items,value,label)=>choices([['',label],...items.map(item=>[item,item]),['Other','Other / not listed']],value);
  const optionYear=choices([['','Choose year'],...years.map(item=>[item,item])],year);
  const makeOptions=selectedOptions(makes,makeValue,'Choose make');
  const modelOptions=selectedOptions(models,modelValue,'Choose model');
  return '<div data-vehicle-picker class="fxw-grid fxw-vehicle-picker">'+
   '<div class="fxw-field"><label for="fxw-vehicle-year">Vehicle year (optional)</label>'+
    '<select name="year" id="fxw-vehicle-year" data-vehicle-year>'+optionYear+'</select></div>'+
   '<div class="fxw-field" data-vehicle-step="make"><label for="fxw-vehicle-make">Make (optional)</label>'+
    '<select name="make" id="fxw-vehicle-make" data-vehicle-make>'+makeOptions+'</select>'+
    '<input data-vehicle-other-make aria-label="Enter another vehicle make" maxlength="100" placeholder="Enter unlisted make" value="'+esc(knownMake?'':make)+'" hidden disabled></div>'+
   '<div class="fxw-field" data-vehicle-step="model"><label for="fxw-vehicle-model">Model (optional)</label>'+
    '<select name="model" id="fxw-vehicle-model" data-vehicle-model>'+modelOptions+'</select>'+
    '<input data-vehicle-other-model aria-label="Enter another vehicle model" maxlength="100" placeholder="Enter unlisted model" value="'+esc(knownModel?'':model)+'" hidden disabled></div>'+
   text('plate','Plate number (optional)',values.plate||'','maxlength="30"')+
   '</div>';
 };
 const overviewLink=(value,label)=>'<span class="fxw-fact"><small>'+esc(label)+'</small><strong>'+esc(value||'—')+'</strong></span>';
 let state=null;
 const popularServices=['Tire change — on rims','Tire change — off rims','Tire purchase','Tire mounting',
  'Wheel balancing','Oil change','Battery assistance','Battery replacement','Brake inspection','Roadside assistance'];
 const parseQuoteAmount=value=>{
  const raw=String(value??'').trim();
  if(!raw)return null;
  if(!/^\d+(?:\.\d{1,2})?$/.test(raw))throw Error('Enter a price with at most two decimal places.');
  const cents=Math.round(Number(raw)*100);
  if(!Number.isSafeInteger(cents)||cents<0||cents>100000000)throw Error('Check the quoted service price.');
  return cents;
 };
 async function book({leadId='',customerId='',jobId=''}={}){
  try{
   const [settings,existing,known]=await Promise.all([
    api('booking-workflow?'+(leadId?'lead_id='+id(leadId):'mode=options')),
    jobId?api('booking-workflow?job_id='+id(jobId)):Promise.resolve(null),
    customerId?api('booking-workflow?customer_id='+id(customerId)):Promise.resolve(null)
   ]);
   if(!settings.can_book)throw Error('You need both customer editing and booking permissions.');
   // A lead may already have a historical draft work order. Book that exact
   // record instead of creating a duplicate customer/job.
   if(leadId&&!jobId&&settings.linked_job_id)return book({leadId,jobId:settings.linked_job_id});
   const lead=settings.lead,details=(()=>{try{return JSON.parse(lead?.details||'{}');}catch{return {};}})();
   const c=existing?.customer||known?.customer||{};
   const v=existing?.vehicle||{};
   const job=existing?.job;
   const booking=existing?.booking;
   const scheduled=!!booking;
   const related=(existing?.related_jobs||[]).filter(x=>x.id!==jobId);
   const catalogue=(settings.service_choices||[]).filter(x=>x&&x.id&&x.name);
   const catalogueById=new Map(catalogue.map(x=>[x.id,x]));
   const valueFor=(name,serviceId)=>{
    if(serviceId&&catalogueById.has(serviceId))return 'catalogue:'+serviceId;
    if(popularServices.includes(name))return 'popular:'+name;
    return name?'custom':'';
   };
   const serviceOptions=[['','Choose a service'],...catalogue.map(x=>['catalogue:'+x.id,x.name]),
    ...popularServices.filter(name=>!catalogue.some(c=>c.name.toLowerCase()===name.toLowerCase())).map(name=>['popular:'+name,name]),
    ['custom','Write a custom service']];
   const serviceRow=(name='',quote=null,primary=false)=>{
    const selected=valueFor(name,quote?.service_id),custom=selected==='custom';
    const amount=quote?.unit_cents===null||quote?.unit_cents===undefined?'':(quote.unit_cents/100).toFixed(2);
    return '<div class="fxw-service-row" data-fxw-service-row'+(primary?' id="fxw-primary-service"':'')+'>'+
     '<div class="fxw-service-inputs"><label class="fxw-field"><span>Service *</span><select data-fxw-service-choice required>'+
     choices(serviceOptions,selected)+'</select></label>'+
     number('quoted_price','Price (CAD)',amount,'data-fxw-service-price min="0" max="1000000" step="0.01" inputmode="decimal" placeholder="Add price"')+
     '</div><div data-fxw-custom-service'+(custom?'':' hidden')+'>'+
     text('custom_service','Custom service *',custom?name:'','maxlength="140"'+(custom?' required':' disabled')+' placeholder="Describe the work"')+
     '</div>'+(primary?'':'<div class="fxw-service-actions"><button type="button" class="fxw-btn secondary" data-fxw-remove-job>Remove</button></div>')+
     '</div>';
   };
   const readService=row=>{
    const selected=row.querySelector('[data-fxw-service-choice]').value;
    const id=selected.startsWith('catalogue:')?selected.slice('catalogue:'.length):'';
    const item=catalogueById.get(id);
    const service=selected==='custom'?row.querySelector('[name="custom_service"]').value.trim():
     item?.name||(selected.startsWith('popular:')?selected.slice('popular:'.length):'');
    if(!service||service.length<2)throw Error('Choose a service or enter a custom job name.');
    return {service,service_id:item?.id||'',catalogue_price_id:item?.price_id||'',
     unit_cents:parseQuoteAmount(row.querySelector('[data-fxw-service-price]').value)};
   };
   const value={name:c.name||lead?.name||'',phone:c.phone||lead?.phone||'',email:c.email||lead?.email||'',
    service:job?.title?job.title.split(' — ')[0]:details['tire-service']||lead?.service||'',
    address:c.address||details.address||'',city:c.city||lead?.city||'',postal_code:c.postal_code||details.postal_code||'',
    year:v.year||details['vehicle-year']||'',make:v.make||details['vehicle-make']||'',model:v.model||details['vehicle-model']||'',
    plate:v.plate||details.plate||'',description:job?.description||details.notes||'',
    start_at:local(booking?.start_at),end_at:local(booking?.end_at),staff_id:existing?.staff?.[0]?.user_id||''};
   state={view:'booking',jobId,customerId:customerId||job?.customer_id||'',leadId:leadId||job?.lead_id||'',
    settings,origin:jobId?'job':customerId?'customer':'new'};
   const subtitle=jobId?(scheduled?'Edit the existing job and calendar appointment.':'Update this job or add an appointment whenever the customer is ready.'):
    leadId?'Convert this enquiry into a booked job. The original lead is preserved.':
    customerId?'Book another service for this customer.':'Book a phone enquiry or walk-in in one step.';
   const member=settings.staff.map(u=>[u.id,u.name]);
   // Only name, phone and job type are required. A job can be scheduled later.
   const dateFields='<details class="fxw-optional fxw-schedule" '+(scheduled?'open':'')+'>'+
    '<summary>Appointment date & time (optional)</summary>'+
    '<p class="fxw-step-note">Choose start date and time, then the calendar switches to finish automatically.</p>'+
    '<div class="fxw-appointment-summary">'+
    '<button type="button" class="fxw-slot" data-fxw-open-slot="start"><span>Start</span><strong data-fxw-slot-label="start">Choose start</strong></button>'+
    '<span class="fxw-slot-arrow" aria-hidden="true">→</span>'+
    '<button type="button" class="fxw-slot" data-fxw-open-slot="end"><span>Finish</span><strong data-fxw-slot-label="end">Choose finish</strong></button></div>'+
    '<input type="hidden" name="start_at" value="'+escapeAttr(value.start_at)+'">'+
    '<input type="hidden" name="end_at" value="'+escapeAttr(value.end_at)+'">'+
    '<div id="fxw-appointment-picker" class="fxw-appointment-picker" hidden>'+
    '<div class="fxw-picker-heading"><strong id="fxw-picker-stage">Select start</strong>'+
    '<button type="button" class="fxw-picker-close" id="fxw-picker-close" aria-label="Close calendar">×</button></div>'+
    '<div class="fxw-picker-month"><button type="button" class="fxw-picker-nav" id="fxw-month-prev" aria-label="Previous month">‹</button>'+
    '<strong id="fxw-picker-month-label"></strong>'+
    '<button type="button" class="fxw-picker-nav" id="fxw-month-next" aria-label="Next month">›</button></div>'+
    '<div id="fxw-picker-days" class="fxw-picker-days" role="group" aria-label="Appointment dates"></div>'+
    '<label class="fxw-field"><span id="fxw-picker-time-label">Choose start time</span>'+
    '<select id="fxw-picker-time"><option value="">Select time</option></select></label>'+
    '<p class="fxw-picker-hint" id="fxw-picker-hint" role="status" aria-live="polite">Choose a day, then a time.</p>'+
    '<div class="fxw-picker-actions"><button type="button" class="fxw-btn secondary" id="fxw-pick-one-hour" hidden>Finish 1 hour later</button>'+
    '<button type="button" class="fxw-btn secondary" id="fxw-clear-appointment">Clear appointment</button></div>'+
    '</div></details>';
   const hasExtras=Boolean(value.address||value.city||value.postal_code||value.year||value.make||value.model||value.plate);
   const body='<form id="fxw-book-form" class="fxw-form" novalidate>'+
    (leadId?'<div class="fxw-info">Service request selected. Saving links it to the customer and job.</div>':'')+
    '<h3>1. Customer & contact</h3><p class="fxw-step-note">Just the essentials. Other information can be added later.</p>'+
    '<div class="fxw-grid">'+
    text('name','Full name *',value.name,'required maxlength="120" autocomplete="name"')+
    text('phone','Phone number *',value.phone,'required maxlength="40" type="tel" autocomplete="tel"')+
    '</div><h3>2. Services & prices</h3><p class="fxw-step-note">Choose from your services or write a custom one. You can adjust each price for this booking.</p>'+
    serviceRow(value.service,existing?.quote||null,true)+
    (settings.can_assign?'<details class="fxw-optional"><summary>Assign technician (optional)</summary><label class="fxw-field"><span>Technician</span><select name="staff_id">'+
     choices([['','Assign later'],...member],value.staff_id)+'</select></label></details>':'')+
    (related.length?'<div class="fxw-info"><strong>Already on this booking:</strong> '+related.map(x=>esc(x.title)+(x.unit_cents===null?' · price needed':' · '+money(x.unit_cents))).join(' · ')+'. Manage those services from their job cards.</div>':'')+
    '<div id="fxw-extra-jobs" class="fxw-extra-jobs"></div>'+
    '<button type="button" class="fxw-btn secondary" id="fxw-add-job">+ Add another service</button>'+
    '<div class="fxw-book-summary" aria-live="polite"><span>Quoted subtotal <small>Before tax</small></span><strong id="fxw-book-total">Set your prices</strong></div>'+
    dateFields+
    '<details class="fxw-optional" '+(hasExtras?'open':'')+'><summary>Vehicle & service address (optional)</summary>'+
    '<p>Choose the vehicle year, make and model from the same searchable list used on the website. Plate number can be left blank.</p>'+
    vehicleFields(value)+
    '<div class="fxw-grid fxw-address-grid">'+
    text('address','Service address',value.address,'maxlength="250" autocomplete="street-address"')+
    text('city','City / town',value.city,'maxlength="100"')+
    text('postal_code','Postal code',value.postal_code,'maxlength="20"')+
    text('email','Customer email',value.email,'type="email" maxlength="180" autocomplete="email"')+
    '</div></details>'+
    '<details class="fxw-optional"><summary>Job notes (optional)</summary>'+
    '<label class="fxw-field"><span>Additional instructions</span><textarea name="description" rows="2" maxlength="4000">'+esc(value.description)+'</textarea></label></details>'+
    '<div class="fxw-info">Saving confirms the customer and job. If you add both appointment times, the job also appears on the calendar. No emails, invoices or payments are sent automatically.</div>'+
    formButtons(jobId?'Save job changes':'Book job')+'</form>';
   const d=show(jobId?(scheduled?'Modify booking':'Update job / schedule'):'Book job',subtitle,body);
   const extraSlot=d.querySelector('#fxw-extra-jobs');
   const updateTotal=()=>{
    const rows=[...d.querySelectorAll('[data-fxw-service-row]')],prices=rows.map(row=>row.querySelector('[data-fxw-service-price]').value.trim());
    const filled=prices.filter(Boolean).length,valid=prices.filter(v=>/^\d+(?:\.\d{1,2})?$/.test(v));
    const cents=valid.reduce((sum,v)=>sum+Math.round(Number(v)*100),0);
    d.querySelector('#fxw-book-total').textContent=filled===rows.length?money(cents):
     (filled?money(cents)+' · '+(rows.length-filled)+' unpriced':'Set your prices');
   };
   const changeService=row=>{
    const selected=row.querySelector('[data-fxw-service-choice]').value;
    const custom=row.querySelector('[data-fxw-custom-service]'),input=custom.querySelector('input');
    custom.hidden=selected!=='custom';input.disabled=selected!=='custom';input.required=selected==='custom';
    if(selected!=='custom')input.value='';
    const item=selected.startsWith('catalogue:')?catalogueById.get(selected.slice(10)):null;
    row.querySelector('[data-fxw-service-price]').value=Number.isSafeInteger(item?.unit_cents)?
     (item.unit_cents/100).toFixed(2):'';
    updateTotal();
   };
   d.querySelector('#fxw-book-form').addEventListener('change',event=>{
    if(event.target.matches('[data-fxw-service-choice]'))changeService(event.target.closest('[data-fxw-service-row]'));
    dirty=true;
   });
   d.querySelector('#fxw-book-form').addEventListener('input',event=>{
    if(event.target.matches('[data-fxw-service-price]'))updateTotal();
    dirty=true;
   });
   d.querySelector('#fxw-add-job').onclick=()=>{
    if(extraSlot.children.length>=10){note('Maximum of 10 extra services.',true);return;}
    const n=extraSlot.children.length+2,row=document.createElement('div');
    row.className='fxw-extra-job';row.dataset.fxwExtraJob='';
    row.innerHTML='<div class="fxw-service-extra-heading"><strong>Service '+n+'</strong></div>'+
     serviceRow('')+'<details class="fxw-optional"><summary>Service notes (optional)</summary>'+
     '<label class="fxw-field"><span>Instructions</span><textarea name="extra_job_notes" rows="2" maxlength="4000"></textarea></label></details>';
    extraSlot.append(row);dirty=true;updateTotal();
    row.querySelector('[data-fxw-service-choice]').focus({preventScroll:true});
   };
   extraSlot.addEventListener('click',event=>{
    if(!event.target.closest('[data-fxw-remove-job]'))return;
    event.target.closest('[data-fxw-extra-job]').remove();dirty=true;updateTotal();
   });
   updateTotal();
   window.initFxVehiclePickers?.(d);
   window.initFxVehicleSearches?.(d);
   // One small date-and-time picker. Changing the start automatically opens
   // the finish step; both selections happen without reopening iOS date fields.
   const range=d.querySelector('.fxw-schedule'),picker=d.querySelector('#fxw-appointment-picker');
   const rangeFields={start:d.querySelector('[name="start_at"]'),end:d.querySelector('[name="end_at"]')};
   const rangeLabel={start:d.querySelector('[data-fxw-slot-label="start"]'),end:d.querySelector('[data-fxw-slot-label="end"]')};
   const monthTitle=d.querySelector('#fxw-picker-month-label'),grid=d.querySelector('#fxw-picker-days');
   const clock=d.querySelector('#fxw-picker-time'),hint=d.querySelector('#fxw-picker-hint');
   const stageTitle=d.querySelector('#fxw-picker-stage'),timeTitle=d.querySelector('#fxw-picker-time-label');
   let selectedStep='start',day='',month=new Date();month.setDate(1);
   const isoDay=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
   const dateOf=value=>{const [y,m,dd]=value.split('-').map(Number);return new Date(y,m-1,dd);};
   const syncSlots=()=>{
    for(const step of ['start','end']){
     const value=rangeFields[step].value,date=value?new Date(value):null;
     rangeLabel[step].textContent=date&&!Number.isNaN(date.getTime())?
      date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})+' · '+
       date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):
      'Choose '+(step==='start'?'start':'finish');
     d.querySelector('[data-fxw-open-slot="'+step+'"]').classList.toggle('is-chosen',Boolean(value));
    }
   };
   const drawCalendar=()=>{
    const year=month.getFullYear(),m=month.getMonth(),first=new Date(year,m,1).getDay(),days=new Date(year,m+1,0).getDate();
    monthTitle.textContent=month.toLocaleDateString(undefined,{month:'long',year:'numeric'});
    const selected=rangeFields[selectedStep].value.slice(0,10),startDay=rangeFields.start.value.slice(0,10);
    const startDate=startDay?dateOf(startDay):null,maxDate=startDate?new Date(startDate.getTime()+86400000):null;
    grid.innerHTML=['Su','Mo','Tu','We','Th','Fr','Sa'].map(x=>'<span class="fxw-picker-weekday">'+x+'</span>').join('')+
     Array.from({length:first},()=>'<span aria-hidden="true"></span>').join('')+
     Array.from({length:days},(_,i)=>{
      const date=new Date(year,m,i+1),key=isoDay(date);
      const invalid=selectedStep==='end'&&startDate&&(date<startDate||date>maxDate);
      return '<button type="button" class="fxw-picker-day'+(key===day||key===selected?' is-picked':'')+
       '" data-fxw-day="'+key+'"'+(invalid?' disabled':'')+
       ' aria-pressed="'+String(key===day||key===selected)+'">'+(i+1)+'</button>';
     }).join('');
   };
   const updateClock=()=>{
    const old=rangeFields[selectedStep].value,oldTime=old.startsWith(day+'T')?old.split('T')[1]:'';
    const slots=Array.from({length:96},(_,i)=>{
     const minutes=i*15,h=Math.floor(minutes/60),mm=minutes%60;
     return String(h).padStart(2,'0')+':'+String(mm).padStart(2,'0');
    });
    if(oldTime&&!slots.includes(oldTime))slots.push(oldTime);
    slots.sort();
    clock.innerHTML='<option value="">Choose '+selectedStep+' time</option>'+slots.map(time=>'<option value="'+time+'"'+(time===oldTime?' selected':'')+'>'+
     new Date('2026-01-01T'+time).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})+'</option>').join('');
    if(selectedStep==='end'&&day===rangeFields.start.value.slice(0,10)){
     const startClock=rangeFields.start.value.split('T')[1];
     [...clock.options].forEach(opt=>{if(opt.value&&opt.value<=startClock)opt.disabled=true;});
    }
   };
   const chooseStep=step=>{
    if(step==='end'&&!rangeFields.start.value)step='start';
    selectedStep=step;picker.hidden=false;range.open=true;
    const current=rangeFields[step].value||rangeFields.start.value;
    day=current?current.slice(0,10):isoDay(new Date());
    month=new Date(dateOf(day).getFullYear(),dateOf(day).getMonth(),1);
    stageTitle.textContent=step==='start'?'1 of 2 · When does it start?':'2 of 2 · When does it finish?';
    timeTitle.textContent=step==='start'?'Start time':'Finish time';
    d.querySelector('#fxw-pick-one-hour').hidden=step!=='end';
    d.querySelectorAll('[data-fxw-open-slot]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.fxwOpenSlot===step)));
    drawCalendar();updateClock();
    hint.textContent=step==='start'?'Choose the start date, then a time.':'Now choose the finish date and time.';
   };
   const commitSlot=()=>{
    if(!day||!clock.value){hint.textContent='Choose a date and time.';return;}
    const next=day+'T'+clock.value,t=new Date(next).getTime();
    if(!Number.isFinite(t)){hint.textContent='Choose a valid date and time.';return;}
    if(selectedStep==='end'){
     const delta=t-new Date(rangeFields.start.value).getTime();
     if(!(delta>0&&delta<=86400000)){hint.textContent='Finish must be after start, within 24 hours.';return;}
     rangeFields.end.value=next;syncSlots();picker.hidden=true;dirty=true;
    }else{
     rangeFields.start.value=next;rangeFields.end.value='';syncSlots();dirty=true;
     chooseStep('end');
    }
   };
   range.querySelectorAll('[data-fxw-open-slot]').forEach(button=>button.onclick=()=>chooseStep(button.dataset.fxwOpenSlot));
   d.querySelector('#fxw-month-prev').onclick=()=>{month.setMonth(month.getMonth()-1);drawCalendar();};
   d.querySelector('#fxw-month-next').onclick=()=>{month.setMonth(month.getMonth()+1);drawCalendar();};
   grid.addEventListener('click',event=>{
    const button=event.target.closest('[data-fxw-day]');if(!button||button.disabled)return;
    day=button.dataset.fxwDay;rangeFields[selectedStep].value='';
    drawCalendar();updateClock();clock.focus({preventScroll:true});
    hint.textContent='Choose a '+(selectedStep==='start'?'start':'finish')+' time below.';
   });
   clock.onchange=commitSlot;
   d.querySelector('#fxw-pick-one-hour').onclick=()=>{
    if(!rangeFields.start.value)return chooseStep('start');
    rangeFields.end.value=local(new Date(rangeFields.start.value).getTime()+3600000);
    syncSlots();picker.hidden=true;dirty=true;
   };
   d.querySelector('#fxw-clear-appointment').onclick=()=>{
    rangeFields.start.value='';rangeFields.end.value='';syncSlots();picker.hidden=true;dirty=true;
   };
   d.querySelector('#fxw-picker-close').onclick=()=>{picker.hidden=true;};
   syncSlots();
   d.querySelector('[data-fxw-action="back"]').onclick=()=>{
    if(dirty&&!confirm('Discard unsaved booking changes?'))return;
    dirty=false;
    if(jobId)void openJob(jobId);
    else if(customerId)void openCustomer(customerId);
    else close();
   };
   d.querySelector('#fxw-book-form').onsubmit=event=>{
    event.preventDefault();
    void submit(event.currentTarget,async fd=>{
     const payload={action:jobId?'modify':'book',job_id:jobId||undefined,lead_id:state.leadId||undefined,
      customer_id:jobId?undefined:customerId||undefined,
      name:formValue(fd,'name'),phone:formValue(fd,'phone'),email:formValue(fd,'email'),
      ...readService(d.querySelector('#fxw-primary-service')),description:formValue(fd,'description'),
      extra_jobs:[...d.querySelectorAll('[data-fxw-extra-job]')].map(row=>({
       ...readService(row.querySelector('[data-fxw-service-row]')),
       description:row.querySelector('[name="extra_job_notes"]')?.value.trim()||''})),
      address:formValue(fd,'address'),city:formValue(fd,'city'),postal_code:formValue(fd,'postal_code'),
      year:formValue(fd,'year'),make:formValue(fd,'make'),model:formValue(fd,'model'),plate:formValue(fd,'plate'),
      staff_id:formValue(fd,'staff_id'),
      start_at:formValue(fd,'start_at')?new Date(formValue(fd,'start_at')).getTime():null,
      end_at:formValue(fd,'end_at')?new Date(formValue(fd,'end_at')).getTime():null};
     if((payload.start_at===null)!==(payload.end_at===null))
      throw Error('Enter both appointment times, or leave both blank to schedule later.');
     const result=await api('booking-workflow',payload);
     const multiple=result.job_ids?.length>1?' '+result.job_ids.length+' jobs are linked to this booking.':'';
     await openJob(result.job_id,(jobId?'Job updated.':result.scheduled?'Job booked successfully and added to Calendar.':'Job booked successfully. You can schedule it later from Jobs.')+multiple);
    });
   };
  }catch(error){if(dialog)showError(error);else alert(error.message);}
 }
 async function openJob(jobId,success='',initialPanel='overview'){
  try{
   const [data,opts]=await Promise.all([api('booking-workflow?job_id='+id(jobId)),api('booking-workflow?mode=options')]);
   state={view:'job',jobId,data,opts};
   const j=data.job,c=data.customer||{},b=data.booking||{},staff=data.staff||[],invoices=data.invoices||[];
   const related=(data.related_jobs||[]).filter(x=>x.id!==j.id);
   const quoteRows=(data.related_jobs||[]).filter(x=>x.status!=='cancelled');
   const completePrices=quoteRows.length>0&&quoteRows.every(x=>Number.isSafeInteger(x.unit_cents));
   const quotedSubtotal=quoteRows.reduce((total,x)=>total+(x.unit_cents||0),0);
   const canFinish=Boolean(opts.can_change_status&&b.end_at&&Date.now()>=b.end_at&&
    b.status==='confirmed'&&!['completed','cancelled'].includes(j.status));
   const quoteSummary=quoteRows.length?'<section class="fxw-quote-summary"><strong>Booked services</strong>'+
    '<ul>'+quoteRows.map(x=>'<li><span>'+esc(x.title.split(' — ')[0])+'</span><strong>'+
     (x.unit_cents===null||x.unit_cents===undefined?'Price needed':money(x.unit_cents))+'</strong></li>').join('')+
    '</ul><div class="fxw-quote-total">Quoted subtotal · '+money(quotedSubtotal)+'</div>'+
    '<p class="fxw-step-note">Before tax. Booking prices are estimates, not payments.</p>'+
    (opts.can_manage_finance?(data.group_invoice_count?
      '<p class="fxw-step-note">This booking already has an invoice. Review Billing before charging again.</p>'+btn('View invoices','billing','secondary'):
      completePrices?btn('Create invoice draft','invoice-from-booking'):
      btn('Add missing prices','edit','secondary')):'')+'</section>':'';
   const billing=data.financial_access?'<div>'+invoices.length+' invoice(s) · '+
    money(invoices.filter(i=>!['draft','void'].includes(i.status)).reduce((v,i)=>v+i.balance_cents,0))+
    ' issued balance · '+invoices.filter(i=>i.status==='draft').length+' unissued draft(s)</div>':'';
   const actions=[
    ...(opts.can_book?[['Modify booking','edit'],['Edit job details','job-edit']]:[]),
    ...(opts.can_delete?[['Remove mistaken job','job-delete']]:[]),
    ...(opts.can_assign?[['Assign technician','assign']]:[]),
    ...(data.financial_access?[['View invoices and payments','billing']]:[]),
    ...(opts.can_change_status?[['Change job status','status']]:[]),
    ['Job checklist','checklist'],['Customer history','customer'],
    ...(opts.can_change_status?[['Cancel this job','cancel']]:[]),
    ['Job details','overview']
   ];
   const header='<div class="fxw-job-summary"><div class="fxw-facts">'+
    overviewLink(c.name,'Customer')+overviewLink(b.start_at?fmt(b.start_at):'Not yet scheduled','Appointment')+
    overviewLink(staff.map(s=>s.name).join(', ')||'Unassigned','Technician')+'</div>'+
    '<div class="fxw-controls">'+(canFinish?btn('Mark complete','complete'):'')+
    (opts.can_book?btn(data.booking?'Edit booking':'Schedule job','edit','secondary'):'')+
    (data.financial_access?btn('Billing','billing','secondary'):'')+'</div>'+
    menu(actions.map(([label,action])=>act(label,action)))+'</div>';
   const d=show(j.title||'Job','Manage this job from Jobs, Calendar or Customer. Everything stays connected.',
    header+'<section id="fxw-job-panel"></section>');
   const pick=async action=>{
    if(action==='edit')return book({jobId});
    if(action==='invoice-from-booking'){
     if(!opts.can_manage_finance||!completePrices||data.group_invoice_count)return note('Review booking prices and existing invoices first.',true);
     if(!confirm('Create one draft invoice using all '+quoteRows.length+' booked service prices? No payment or email will be sent.'))return;
     try{
      await api('finance',{action:'invoice_from_booking',work_order_id:j.id});
      await openJob(j.id,'Draft invoice created from the saved service prices.','billing');
     }catch(error){showError(error);}
     return;
    }
    if(action==='complete'){
     if(!canFinish)return note('Mark complete becomes available after this appointment ends.',true);
     panel('<h3>Complete this service</h3><p>Confirm the work is finished. This saves a completion time for reports, but does not record a payment.</p>'+
      '<form id="fxw-complete" class="fxw-form">'+
      '<label class="fxw-field"><span>Completion notes (if required)</span><textarea name="notes" rows="3" maxlength="5000" placeholder="Optional service notes"></textarea></label>'+
      '<p class="fxw-step-note">Required checklist items must be finished before completion.</p>'+
      '<button type="submit" class="fxw-btn">Confirm job completed</button></form>');
     d.querySelector('#fxw-complete').onsubmit=ev=>{ev.preventDefault();void submit(ev.currentTarget,async fd=>{
      await api('crm',{action:'job_progress',id:j.id,status:'completed',notes:formValue(fd,'notes')});
      await openJob(j.id,'Job completed and saved to your business history.');
      window.dispatchEvent(new Event('fxmyride:job-completed'));
     });};
     return;
    }
    if(action==='job-edit'){
     panel('<h3>Edit job details</h3><p>Change this job without creating another booking or invoice.</p>'+
      '<form id="fxw-job-edit" class="fxw-form">'+
      text('title','Job title',j.title,'required maxlength="150"')+
      '<label class="fxw-field"><span>Work notes</span><textarea name="description" rows="4" maxlength="5000">'+esc(j.description||'')+'</textarea></label>'+
      '<button type="submit" class="fxw-btn">Save job changes</button></form>');
     d.querySelector('#fxw-job-edit').onsubmit=ev=>{ev.preventDefault();void submit(ev.currentTarget,async fd=>{
      await api('booking-workflow',{action:'job_update',job_id:j.id,title:formValue(fd,'title'),description:formValue(fd,'description')});
      await openJob(j.id,'Job details updated.');
     });};
     return;
    }
    if(action==='job-delete'){
     if(!opts.can_delete)return note('Only the owner can remove jobs.',true);
     if(!confirm('Remove this mistaken job from active customer and calendar views? Any issued financial records must be kept. The removal is recorded.'))return;
     try{await api('booking-workflow',{action:'job_delete',job_id:j.id});await openCustomer(j.customer_id);note('Job removed from active records.');}
     catch(error){showError(error);}
     return;
    }
    if(action.startsWith('job:'))return openJob(action.slice(4));
    if(action==='customer')return openCustomer(j.customer_id);
    if(action==='overview'){
     panel('<div class="fxw-facts">'+overviewLink(j.status,'Status')+overviewLink(c.phone,'Phone')+
      overviewLink(c.address||'Not provided','Address')+overviewLink(data.vehicle?[data.vehicle.year,data.vehicle.make,data.vehicle.model,data.vehicle.plate].filter(Boolean).join(' '):'Not provided','Vehicle')+'</div>'+
      quoteSummary+'<h3>Service notes</h3><p class="fxw-notes">'+esc(j.description||'No service notes')+'</p>'+
      (related.length?'<h3>Other jobs in this booking</h3><div class="fxw-controls">'+related.map(x=>btn(x.title+' · '+x.status,'job:'+x.id,'secondary')).join('')+'</div>':'')+
      billing+'<div class="fxw-controls">'+btn('Change status','status','secondary')+btn('Customer profile','customer','secondary')+'</div>');
    }else if(action==='assign'){
     if(!opts.can_assign)return panel('<p>You do not have permission to assign technicians.</p>');
     const selected=staff[0]?.user_id||'';
     panel('<h3>Assign technician</h3><p>Choose one technician or leave unassigned. The system checks their schedule and travel buffer.</p>'+
      '<form id="fxw-assign" class="fxw-form"><label class="fxw-field"><span>Assigned technician</span><select name="staff_id">'+
      choices([['','Unassigned'],...opts.staff.map(x=>[x.id,x.name])],selected)+'</select></label>'+
      '<button class="fxw-btn" type="submit">Save technician</button></form>');
     d.querySelector('#fxw-assign').onsubmit=ev=>{ev.preventDefault();void submit(ev.currentTarget,async fd=>{
      await api('booking-workflow',{action:'assign',job_id:j.id,staff_id:formValue(fd,'staff_id')});await openJob(j.id,'Technician updated.');
     });};
    }else if(action==='status'){
     panel('<h3>Job progress</h3><p>Keep the status connected to the calendar. Completing or cancelling may require additional business checks.</p>'+
      '<form id="fxw-status" class="fxw-form"><label class="fxw-field"><span>Status</span><select name="status">'+
      choices(['draft','quoted','confirmed','scheduled','in_progress','completed','cancelled'].map(x=>[x,x.replaceAll('_',' ')]),j.status)+
      '</select></label><label class="fxw-field"><span>Service notes (optional)</span><textarea rows="3" name="notes" maxlength="5000"></textarea></label>'+
      '<button type="submit" class="fxw-btn">Update status</button></form>');
     d.querySelector('#fxw-status').onsubmit=ev=>{ev.preventDefault();void submit(ev.currentTarget,async fd=>{
      await api('crm',{action:'job_progress',id:j.id,status:formValue(fd,'status'),notes:formValue(fd,'notes')});
      await openJob(j.id,'Job status updated.');
     });};
    }else if(action==='checklist'){
     const result=await api('job-checklists?work_order_id='+id(j.id));
     const items=Array.isArray(result.items)?result.items:[];
     panel('<h3>Job checklist</h3><p>Complete the actual work items before closing the job.</p>'+
      (items.length?'<div class="fxw-checklist">'+items.map(item=>
       '<label class="fxw-check-item"><input type="checkbox" data-fxw-check="'+esc(item.id)+'"'+
       (item.completed?' checked':'')+(opts.can_change_status?'':' disabled')+'>'+
       '<span>'+esc(item.label)+(item.required?' (required)':'')+'</span></label>').join('')+'</div>':
       '<p class="fxw-info">No checklist items saved for this job.</p>')+
      (opts.can_change_status?'<form id="fxw-checklist-add" class="fxw-form">'+
       text('label','New checklist task','','required maxlength="250"')+
       '<label class="fxw-check-item"><input type="checkbox" name="required" checked> Required before completion</label>'+
       '<button class="fxw-btn" type="submit">Add task</button></form>':''));
     d.querySelectorAll('[data-fxw-check]').forEach(check=>check.onchange=async()=>{
      check.disabled=true;
      try{await api('job-checklists',{action:'complete',work_order_id:j.id,id:check.dataset.fxwCheck,completed:check.checked});note('Checklist updated.');}
      catch(error){check.checked=!check.checked;showError(error);}
      finally{check.disabled=!opts.can_change_status;}
     });
     if(d.querySelector('#fxw-checklist-add'))d.querySelector('#fxw-checklist-add').onsubmit=ev=>{ev.preventDefault();void submit(ev.currentTarget,async fd=>{
      await api('job-checklists',{action:'add',work_order_id:j.id,label:formValue(fd,'label'),required:fd.has('required')});
      dirty=false;
      await pick('checklist');note('Checklist task added.');
     });};
    }else if(action==='cancel'){
     if(!opts.can_change_status)return note('You cannot cancel this job.',true);
     if(!confirm('Cancel this job? Other active jobs sharing the appointment will stay on the calendar. Financial history will be preserved.'))return;
     try{await api('crm',{action:'job_progress',id:j.id,status:'cancelled',notes:'Cancelled by staff from job options.'});await openJob(j.id,'Booking cancelled.');}
     catch(error){showError(error);}
    }else if(action==='billing'){
     if(!data.financial_access)return panel('<p>Billing access is restricted for this role.</p>');
     const customerJobs=(data.customer_jobs?.length?data.customer_jobs:[j]).map(job=>[job.id,job.title]);
     const invoiceLine=(jobId,title,locked=false)=>'<div class="fxw-invoice-line" data-fxw-invoice-line><div class="fxw-grid">'+
      '<label class="fxw-field"><span>Job to invoice</span><select name="invoice_job" required'+(locked?' disabled':'')+'>'+choices(customerJobs,jobId)+'</select></label>'+
      text('invoice_description','Service or item',title.split(' — ')[0],'required maxlength="250"')+
      number('invoice_quantity','Quantity','1','required min="1" max="10000" step="1"')+
      number('invoice_price','Unit price (CAD)','','required min="0" max="1000000" step="0.01"')+
      '</div>'+(locked?'':'<button type="button" class="fxw-btn secondary" data-fxw-remove-invoice-line>Remove line</button>')+'</div>';
     const rows=invoices.map(i=>'<article class="fxw-invoice"><div><strong>Invoice #'+esc(i.id.slice(0,8).toUpperCase())+'</strong>'+
      '<p>'+badge(i.status)+' · Total '+money(i.total_cents)+' · Remaining '+money(i.balance_cents)+(i.job_count>1?' · '+i.job_count+' linked jobs':'')+'</p></div>'+
      '<div class="fxw-controls"><a class="fxw-btn secondary" target="_blank" rel="noopener" href="/api/admin/invoice-pdf?id='+id(i.id)+'&brand_copy=1">View PDF</a>'+
      '<a class="fxw-btn secondary" href="/api/admin/invoice-pdf?id='+id(i.id)+'&brand_copy=1&download=1">Download</a>'+
      btn('Prepare email','email:'+i.id,'secondary')+
      (opts.can_manage_finance&&i.status==='draft'?btn('Edit price / lines','edit-invoice:'+i.id,'secondary'):'')+
      (opts.can_delete&&opts.can_manage_finance&&i.status==='draft'?btn('Delete draft','delete:'+i.id,'secondary'):'')+
      (opts.can_manage_finance&&i.status!=='void'&&i.balance_cents>0?btn('Record payment','payment:'+i.id,'secondary')+
       '<span data-fxw-square="'+esc(i.id)+'"></span>':'')+'</div></article>').join('');
     panel('<h3>Invoices & payments</h3><p>One invoice can include several of this customer’s jobs. The owner can delete unissued drafts; issued and paid records are retained. Payment is never assumed from an email or Square return.</p>'+
      (rows||'<p class="fxw-info">No invoices yet. Create one for this job below.</p>')+
      (opts.can_manage_finance?'<details class="fxw-optional"><summary>Create an invoice</summary>'+
       '<form id="fxw-invoice-form" class="fxw-form"><p>Add a charge for every job on this invoice. All jobs must belong to this customer.</p>'+
       '<div id="fxw-invoice-lines">'+invoiceLine(j.id,j.title,true)+'</div>'+
       '<button type="button" class="fxw-btn secondary" id="fxw-add-invoice-line">+ Add another job / charge</button>'+
       '<div class="fxw-grid">'+number('invoice_tax','Tax rate (%)','13','required min="0" max="30" step="0.01"')+'</div>'+
       '<p>Review all charges and tax. Creating an invoice does not issue, email or charge it automatically.</p>'+
       '<button type="submit" class="fxw-btn">Create invoice</button></form></details>':''));
     // Square app handoff is offered only when separately configured; it NEVER
     // marks an invoice paid. Confirm receipt independently in Square.
     d.querySelectorAll('[data-fxw-square]').forEach(async slot=>{
      try{
       const result=await api('square-pos?invoice_id='+id(slot.dataset.fxwSquare));
       const platform=/iPhone|iPad|iPod/i.test(navigator.userAgent)?'ios':/Android/i.test(navigator.userAgent)?'android':null;
       if(!result.available||!platform||!slot.isConnected){slot.remove();return;}
       const url=result[platform];
       if(typeof url!=='string'||!(platform==='ios'?url.startsWith('square-commerce-v1://payment/create?data='):url.startsWith('intent:#Intent;'))){slot.remove();return;}
       const link=document.createElement('a');
       link.className='fxw-btn secondary';link.href=url;link.textContent='Collect with Square';
       link.setAttribute('aria-label','Open Square POS to collect this invoice amount. Verify the receipt before recording payment.');
       slot.append(link);
      }catch{slot.remove();}
     });
     const invoiceForm=d.querySelector('#fxw-invoice-form');
     if(invoiceForm){
      invoiceForm.querySelector('#fxw-add-invoice-line').onclick=()=>{
       const list=invoiceForm.querySelector('#fxw-invoice-lines');
       if(list.children.length>=20){note('A maximum of 20 invoice lines is supported.',true);return;}
       const chosen=new Set([...list.querySelectorAll('[name="invoice_job"]')].map(node=>node.value));
       const next=customerJobs.find(([jobId])=>!chosen.has(jobId))||customerJobs[0];
       list.insertAdjacentHTML('beforeend',invoiceLine(next[0],next[1]));dirty=true;
      };
      invoiceForm.addEventListener('click',event=>{const remove=event.target.closest('[data-fxw-remove-invoice-line]');if(remove){remove.closest('[data-fxw-invoice-line]').remove();dirty=true;}});
      invoiceForm.addEventListener('change',event=>{
       if(event.target.name!=='invoice_job')return;
       const row=event.target.closest('[data-fxw-invoice-line]');
       const selected=customerJobs.find(([jobId])=>jobId===event.target.value);
       if(selected)row.querySelector('[name="invoice_description"]').value=selected[1].split(' — ')[0];
      });
      invoiceForm.onsubmit=ev=>{ev.preventDefault();void submit(ev.currentTarget,async fd=>{
       const rows=[...invoiceForm.querySelectorAll('[data-fxw-invoice-line]')];
       const work_order_ids=[...new Set(rows.map(row=>row.querySelector('[name="invoice_job"]').value))];
       const lines=rows.map(row=>({
        description:row.querySelector('[name="invoice_description"]').value.trim(),
        quantity:Number(row.querySelector('[name="invoice_quantity"]').value),
        unit_cents:Math.round(Number(row.querySelector('[name="invoice_price"]').value)*100)}));
       const tax_rate=Number(formValue(fd,'invoice_tax'))/100;
       if(lines.some(l=>!l.description||!Number.isSafeInteger(l.quantity)||l.quantity<1||!Number.isSafeInteger(l.unit_cents)||l.unit_cents<0)||!Number.isFinite(tax_rate))
        throw Error('Check each invoice line, quantity and price.');
       if(invoices.some(inv=>inv.status==='draft')&&!confirm('This job already has a draft invoice. A new invoice is a separate charge. Edit its prices above instead unless you need another invoice. Continue?'))return;
       await api('finance',{action:'invoice_direct',work_order_id:j.id,work_order_ids,lines,tax_rate});
       await openJob(j.id,'Invoice created for '+work_order_ids.length+' linked job(s). It has not been emailed or charged.','billing');
      });};
     }
     d.querySelectorAll('[data-fxw-action^="email:"],[data-fxw-action^="payment:"],[data-fxw-action^="delete:"],[data-fxw-action^="edit-invoice:"]').forEach(button=>{
      button.onclick=async()=>{const [kind,iid]=button.dataset.fxwAction.split(':');const i=invoices.find(x=>x.id===iid);
       if(!i)return;
       if(kind==='edit-invoice'){
        if(!opts.can_manage_finance||i.status!=='draft')return;
        let documentLines,raw;try{
         raw=JSON.parse(i.lines_json||'[]');documentLines=Array.isArray(raw)?raw:raw.items||[];
        }catch{documentLines=[];raw={};}
        const editorRow=line=>'<div class="fxw-invoice-line" data-fxw-edit-line><div class="fxw-grid">'+
         text('description','Service / item',line.description||'','required maxlength="250"')+
         number('quantity','Quantity',String(line.quantity||1),'required min="1" max="10000" step="1"')+
         number('price','Unit price (CAD)',(Number(line.unit_cents||0)/100).toFixed(2),'required min="0" max="1000000" step="0.01"')+
         '</div><button type="button" class="fxw-btn secondary" data-fxw-remove-price-line>Remove line</button></div>';
        const taxRate=Number(Array.isArray(raw)?(i.subtotal_cents?i.tax_cents/i.subtotal_cents:0):raw.tax_rate??0.13)*100;
        panel('<h3>Edit draft invoice</h3><p>Saving replaces the existing invoice. It does not create another one. Issued invoices require an accounting correction.</p>'+
         '<form id="fxw-edit-invoice" class="fxw-form"><div id="fxw-price-lines">'+documentLines.map(editorRow).join('')+'</div>'+
         '<button type="button" id="fxw-add-price-line" class="fxw-btn secondary">+ Add charge</button>'+
         number('tax','Tax rate (%)',taxRate.toFixed(2),'required min="0" max="30" step="0.01"')+
         '<button type="submit" class="fxw-btn">Save invoice prices</button></form>');
        const form=d.querySelector('#fxw-edit-invoice'),lines=form.querySelector('#fxw-price-lines');
        form.querySelector('#fxw-add-price-line').onclick=()=>{
         if(lines.children.length>=40)return note('Maximum 40 invoice lines.',true);
         lines.insertAdjacentHTML('beforeend',editorRow({description:'',quantity:1,unit_cents:0}));dirty=true;
        };
        lines.addEventListener('click',ev=>{
         if(!ev.target.closest('[data-fxw-remove-price-line]'))return;
         if(lines.children.length<=1)return note('Keep at least one invoice line.',true);
         ev.target.closest('[data-fxw-edit-line]').remove();dirty=true;
        });
        form.onsubmit=ev=>{ev.preventDefault();void submit(ev.currentTarget,async fd=>{
         const changed=[...lines.querySelectorAll('[data-fxw-edit-line]')].map(row=>({
          description:row.querySelector('[name="description"]').value.trim(),
          quantity:Number(row.querySelector('[name="quantity"]').value),
          unit_cents:Math.round(Number(row.querySelector('[name="price"]').value)*100)
         }));
         if(changed.some(x=>!x.description||!Number.isSafeInteger(x.quantity)||x.quantity<1||!Number.isSafeInteger(x.unit_cents)||x.unit_cents<0))
          throw Error('Review every invoice line and price.');
         await api('finance',{action:'invoice_edit',id:i.id,lines:changed,tax_rate:Number(formValue(fd,'tax'))/100});
         await openJob(j.id,'Draft invoice updated. No additional invoice was created.','billing');
        });};
       }else if(kind==='delete'){
        if(!opts.can_delete||i.status!=='draft')return;
        if(!confirm('Delete this unissued draft invoice? It will disappear from active invoice lists, but an audit record will be kept. This cannot be undone.'))return;
        try{await api('finance',{action:'invoice_delete',id:i.id});await openJob(j.id,'Draft invoice deleted.','billing');}
        catch(error){showError(error);}
       }else if(kind==='email'){
        if(!c.email){note('Add an email address to this customer before preparing an invoice email.',true);return;}
        const sub='FxMyRide invoice FX-'+i.id.slice(0,8).toUpperCase();
        const body=['Hello '+c.name+',','','Your invoice total is '+money(i.total_cents)+'.',
         'Please find the invoice attached.','','Thank you,','FxMyRide'].join('\n');
        window.location.href='mailto:'+encodeURIComponent(c.email)+'?subject='+encodeURIComponent(sub)+'&body='+encodeURIComponent(body);
        note('Email draft opened. Download and attach the PDF manually. Nothing was sent automatically.');
       }else{
        panel('<h3>Record a payment</h3><p>Only record a payment after confirming it was received. Remaining balance: '+money(i.balance_cents)+'</p>'+
         '<form id="fxw-payment" class="fxw-form">'+number('amount','Amount received (CAD)',(i.balance_cents/100).toFixed(2),'required min="0.01" step="0.01" max="'+(i.balance_cents/100).toFixed(2)+'"')+
         '<label class="fxw-field"><span>Payment method</span><select name="provider">'+choices(['cash','etransfer','card','cheque','other'].map(x=>[x,x]))+'</select></label>'+
         text('provider_reference','Reference (optional)','','maxlength="150"')+
         '<button type="submit" class="fxw-btn">Record verified payment</button></form>');
        d.querySelector('#fxw-payment').onsubmit=ev=>{ev.preventDefault();void submit(ev.currentTarget,async fd=>{
         const amt=Math.round(Number(formValue(fd,'amount'))*100);
         if(!Number.isSafeInteger(amt)||amt<=0||amt>i.balance_cents)throw Error('Check the received amount.');
         await api('finance',{action:'payment',invoice_id:i.id,amount_cents:amt,provider:formValue(fd,'provider'),provider_reference:formValue(fd,'provider_reference')});
         await openJob(j.id,'Payment recorded.','billing');
        });};
       }
      };
     });
    }else{
     panel('<p>Choose an action to manage this job.</p>');
    }
   };
   const panel=html=>{const node=d.querySelector('#fxw-job-panel');if(node)node.innerHTML=html;};
   // Delegate actions so controls rendered later by Overview/Billing/Checklist
   // remain clickable. Payment and email buttons have their own handlers.
   d.addEventListener('click',event=>{
    const button=event.target.closest('[data-fxw-action]');
    if(!button||!d.contains(button)||/^(email|payment|delete|edit-invoice):/.test(button.dataset.fxwAction))return;
    event.preventDefault();
    if(dirty&&!confirm('Discard unsaved changes in this job section?'))return;
    dirty=false;
    void pick(button.dataset.fxwAction).catch(showError);
   });
   if(initialPanel.startsWith('invoice-edit:')){
    await pick('billing');
    const invoiceId=initialPanel.slice('invoice-edit:'.length);
    const editButton=[...d.querySelectorAll('[data-fxw-action^="edit-invoice:"]')].find(x=>x.dataset.fxwAction==='edit-invoice:'+invoiceId);
    if(editButton)editButton.click();
    else note('This invoice is no longer an editable draft.',true);
   }else await pick(initialPanel);
   if(success)note(success);
  }catch(error){if(dialog)showError(error);else alert(error.message);}
 }
 async function openCustomer(customerId){
  try{
   const [data,opts]=await Promise.all([api('booking-workflow?customer_id='+id(customerId)),api('booking-workflow?mode=options')]);
   const c=data.customer,js=data.jobs||[],invoices=[...new Map((data.invoices||[]).map(inv=>[inv.id,inv])).values()];
   state={view:'customer',customerId,opts};
   const jobs=js.map(j=>'<article class="fxw-record"><div><strong>'+esc(j.title)+'</strong><p>'+badge(j.status)+
    ' · '+esc(j.start_at?fmt(j.start_at):'Not scheduled')+'</p></div>'+btn('Manage job','job:'+j.id,'secondary')+'</article>').join('');
   const docs=data.financial_access?invoices.map(i=>'<article class="fxw-record"><div><strong>Invoice #'+esc(i.id.slice(0,8).toUpperCase())+'</strong><p>'+money(i.total_cents)+' · '+money(i.balance_cents)+' remaining</p></div>'+
    '<a class="fxw-btn secondary" target="_blank" rel="noopener" href="/api/admin/invoice-pdf?id='+id(i.id)+'&brand_copy=1">View PDF</a></article>').join(''):'';
   const body='<div class="fxw-facts">'+overviewLink(c.name,'Customer')+overviewLink(c.phone,'Phone')+overviewLink(c.email,'Email')+overviewLink(c.address,'Address')+'</div>'+
    '<div class="fxw-controls">'+(opts.can_book?btn('Book another job','book'):'')+
    btn('Open full profile','full','secondary')+menu([
     act('View booking history','history'),
     ...(data.financial_access?[act('View invoices','invoices')]:[]),
     act('Edit customer information','full'),
     ...(opts.can_book?[act('Archive customer','archive')]:[]),
     ...(opts.can_delete?[act('Move customer to Trash','trash')]:[])])+'</div>'+
    '<section id="fxw-customer-panel"><h3>Jobs & booking history</h3>'+(jobs||'<p>No jobs booked yet.</p>')+
    (data.financial_access?'<h3>Invoices</h3>'+(docs||'<p>No invoices yet.</p>'):'')+'</section>';
   const d=show(c.name||'Customer','One place for this customer’s bookings, jobs and invoices.',body);
   const panel=d.querySelector('#fxw-customer-panel');
   d.addEventListener('click',async event=>{
    const button=event.target.closest('[data-fxw-action]');
    if(!button||!d.contains(button))return;
    event.preventDefault();
    const action=button.dataset.fxwAction;
    if(action==='book')return book({customerId});
    if(action==='full'){window.location.assign('/admin?customer='+id(customerId));return;}
    if(action.startsWith('job:'))return openJob(action.slice(4));
    if(action==='history'){panel.innerHTML='<h3>Job & booking history</h3>'+(jobs||'<p>No jobs yet.</p>');return;}
    if(action==='invoices'){panel.innerHTML='<h3>Customer invoices</h3>'+(docs||'<p>No invoices available.</p>');return;}
    if(action==='archive'||action==='trash'){
     if(!opts.can_book){note('This action requires customer management permissions.',true);return;}
     if(!confirm(action==='trash'?'Move this customer to Trash? Linked invoices are protected.':'Archive this customer? You can restore the profile later.'))return;
     try{await api('crm',{action:action==='archive'?'bulk_archive_customers':'bulk_trash_customers',ids:[customerId]});
       dirty=false;d.close();document.querySelector('[data-tab="customers"]')?.click();
     }catch(err){showError(err);}
    }
   });
  }catch(error){if(dialog)showError(error);else alert(error.message);}
 }
 // The old calendar editor remains available for blocked time and legacy unlinked
 // appointments. Linked job appointments open the exact same job workspace.
 async function fromCalendar(bookingId,fallback,initialPanel='overview'){
  try{const v=await api('booking-workflow?booking_id='+id(bookingId));if(v.job)return openJob(v.job.id,'',initialPanel);fallback?.();}
  catch(e){alert(e.message);}
 }
 // Capture job row actions because legacy enhancements install their own handlers.
 root.addEventListener('click',event=>{
  const jobButton=event.target.closest('[data-job-id]');
  if(jobButton){event.preventDefault();event.stopImmediatePropagation();void openJob(jobButton.dataset.jobId);return;}
  const customerButton=event.target.closest('[data-workflow-customer]');
  if(customerButton){event.preventDefault();event.stopImmediatePropagation();void openCustomer(customerButton.dataset.workflowCustomer);return;}
  const requestButton=event.target.closest('[data-workflow-lead]');
  if(requestButton){event.preventDefault();event.stopImmediatePropagation();void book({leadId:requestButton.dataset.workflowLead});return;}
 },true);
 const addGlobalBook=async()=>{
  const topbar=document.querySelector('.admin-topbar-actions');
  if(!topbar||document.querySelector('#fxw-global-book'))return;
  try{
   const opts=await api('booking-workflow?mode=options');
   if(!opts.can_book)return;
   const b=document.createElement('button');b.id='fxw-global-book';b.type='button';b.className='fxw-global-book';
   b.textContent='+ Book job';b.onclick=()=>void book();
   topbar.insertBefore(b,topbar.querySelector('#admin-name'));
  }catch{}
 };
 window.FxBooking={open:book,openJob,openCustomer,openFromCalendar:fromCalendar};
 void addGlobalBook();
})();
