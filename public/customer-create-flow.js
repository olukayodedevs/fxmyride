/* Focused customer creation — one short modal, one save, a clear finish. */
(()=>{
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 let current=null;
 const api=async payload=>{
  const response=await fetch('/api/admin/crm',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||'Unable to save this customer.');
  return data;
 };
 function start(requests=[]){
  if(current){current.focus();return;}
  const source=requests.filter(r=>r&&r.id&&r.status!=='incomplete');
  if(requests.length&&!source.length){window.alert('Finish the service request before creating a customer from it.');return;}
  const fromRequest=source.length>0;
  const opener=document.activeElement;
  const dialog=document.createElement('dialog');dialog.className='fx-customer-dialog';
  dialog.setAttribute('aria-labelledby','fx-customer-title');
  let saved=false,busy=false,dirty=false;
  dialog.innerHTML='<div class="fx-customer-modal">'+
    '<header class="fx-customer-header"><div><p class="fx-customer-eyebrow">'+(fromRequest?'FROM A SERVICE REQUEST':'CUSTOMER MANAGEMENT')+'</p>'+
    '<h2 id="fx-customer-title">'+(fromRequest?'Save customer from request':'Add a customer')+'</h2>'+
    '<p id="fx-customer-intro">Just the contact details for now. Vehicles, jobs and scheduling belong on the customer profile.</p></div>'+
    '<button type="button" class="fx-customer-close" aria-label="Close customer form">×</button></header>'+
    '<div class="fx-customer-body">'+
      '<form id="fx-customer-form">'+
        (fromRequest?'<div class="fx-customer-source"><label for="fx-source-request">Service request</label><select id="fx-source-request" name="source" '+(source.length===1?'disabled':'')+'>'+
          source.map((item,i)=>'<option value="'+i+'">'+esc((item.service||'Service request')+' · '+(item.name||item.phone||'Customer')+' · '+new Date(item.created_at||Date.now()).toLocaleDateString('en-CA'))+'</option>').join('')+
        '</select><p>The original enquiry stays in Service requests. A draft job may be linked; you can schedule it later.</p></div>':'')+
        '<div class="fx-customer-fields">'+
          '<label>Full name <span aria-hidden="true">*</span><input name="name" autocomplete="name" maxlength="120" placeholder="Customer name" required></label>'+
          '<label>Phone number <span aria-hidden="true">*</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="40" placeholder="519-555-0123" required></label>'+
          '<label>Email <small>Optional</small><input name="email" type="email" autocomplete="email" maxlength="180" placeholder="customer@example.com"></label>'+
        '</div>'+
        '<details class="fx-customer-more"><summary>More details <span>Optional</span></summary>'+
          '<div class="fx-customer-fields">'+
            '<label>City or town<input name="city" autocomplete="address-level2" maxlength="100" placeholder="e.g. Kitchener"></label>'+
            '<label>Service address<input name="address" autocomplete="street-address" maxlength="250"></label>'+
            '<label>Postal code<input name="postal_code" autocomplete="postal-code" maxlength="20"></label>'+
            '<label>Private notes<textarea name="notes" maxlength="2000" rows="2"></textarea></label>'+
          '</div></details>'+
        '<p id="fx-customer-error" class="fx-customer-error" role="alert" aria-live="assertive"></p>'+
        '<footer class="fx-customer-footer"><button type="button" class="btn outline fx-customer-cancel">Cancel</button><button class="btn fx-customer-save" type="submit">Save customer</button></footer>'+
      '</form>'+
      '<section class="fx-customer-finished" hidden aria-live="polite"><div class="fx-customer-check" aria-hidden="true">✓</div>'+
        '<h3>Customer saved</h3><p id="fx-customer-finished-note">The customer profile is ready.</p>'+
        '<div class="fx-customer-finished-actions"><button type="button" class="btn outline fx-customer-done">Done</button><button type="button" class="btn fx-customer-view">Open customer profile</button></div>'+
      '</section>'+
    '</div></div>';
  document.body.append(dialog);current=dialog;
  const form=dialog.querySelector('#fx-customer-form'),status=dialog.querySelector('#fx-customer-error');
  const close=force=>{
   if(busy)return;
   if(!force&&!saved&&dirty&&!window.confirm('Discard the unsaved customer details?'))return;
   dialog.close();
  };
  dialog.querySelector('.fx-customer-close').onclick=()=>close(false);
  dialog.querySelector('.fx-customer-cancel').onclick=()=>close(false);
  dialog.addEventListener('cancel',e=>{e.preventDefault();close(false);});
  dialog.addEventListener('close',()=>{if(current===dialog)current=null;dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});},{once:true});
  const fill=index=>{
   const r=source[index];if(!r)return;
   const details=(()=>{try{return JSON.parse(r.details||'{}')||{};}catch{return {};}})();
   for(const [name,val] of Object.entries({
    name:r.name||'',phone:r.phone||'',email:r.email||'',city:r.city||'',
    address:details.address||'',postal_code:details.postal_code||'',notes:''
   })){
    if(form.elements[name])form.elements[name].value=String(val);
   }
  };
  if(fromRequest)fill(0);
  const sourceControl=dialog.querySelector('#fx-source-request');
  if(sourceControl)sourceControl.onchange=()=>{
   if(dirty&&!window.confirm('Use this request instead? Your edits in this form will be replaced.')){
    sourceControl.value=sourceControl.dataset.last||'0';return;
   }
   fill(Number(sourceControl.value));sourceControl.dataset.last=sourceControl.value;dirty=false;status.textContent='';
  };
  form.addEventListener('input',e=>{if(e.target!==sourceControl)dirty=true;});
  form.onsubmit=async event=>{
   event.preventDefault();if(busy||!form.reportValidity())return;
   const data=Object.fromEntries(new FormData(form));
   const payload=fromRequest?{action:'create_customer_from_request',lead_id:source[Number(sourceControl?.value||0)].id,...data}:{action:'customer',...data};
   delete payload.source;
   const submit=form.querySelector('.fx-customer-save');submit.disabled=true;
   status.textContent='';busy=true;
   try{
    const result=await api(payload);
    const id=String(result.customer_id||result.id||'');
    if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('Customer saved but the profile ID could not be confirmed. Open Customers to find it.');
    saved=true;dirty=false;
    form.hidden=true;dialog.querySelector('.fx-customer-finished').hidden=false;
    dialog.querySelector('#fx-customer-finished-note').textContent=result.existing?
     'An existing customer was found. The service request is linked to their profile. Review their saved contact information there.':
     fromRequest?'Their details are saved. The original request remains available, and any linked draft job can be managed later.':
     'Their contact details are saved. Add vehicles, jobs or appointments whenever needed.';
    dialog.querySelector('.fx-customer-done').onclick=()=>{close(true);const customersTab=document.querySelector('[data-tab="customers"][aria-current="true"]');if(customersTab)customersTab.click();};
    dialog.querySelector('.fx-customer-view').onclick=()=>{dialog.close();window.location.assign('/admin?customer='+encodeURIComponent(id));};
    dialog.querySelector('.fx-customer-done').focus({preventScroll:true});
   }catch(error){status.textContent=error.message||'Could not save. Please try again.';submit.disabled=false;}
   finally{busy=false;}
  };
  dialog.showModal();dialog.querySelector('[name=name]').focus({preventScroll:true});
 }
 window.FxCustomerCreate={open:()=>start(),openFromRequest:requests=>start(requests)};
})();
