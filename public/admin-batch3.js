/* FxMyRide Batch 3 — secure, focused administration workflows.
 * UI enhancements only. Server-side authorisation remains authoritative.
 */
(()=>{
 'use strict';
 const root=document.querySelector('#admin-panel');
 if(!root)return;
 const $=selector=>root.querySelector(selector);
 const node=(tag,cls='',text)=>{
  const result=document.createElement(tag);
  if(cls)result.className=cls;
  if(text!==undefined)result.textContent=String(text);
  return result;
 };
 const button=(label,run,css='btn outline')=>{
  const b=node('button',css,label);b.type='button';b.onclick=run;return b;
 };
 const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const tab=()=>document.querySelector('[data-tab][aria-current="true"]')?.dataset.tab;
 const safeFocus=el=>{try{el?.focus({preventScroll:true});}catch{el?.focus();}};
 async function api(name,data){
  const r=await fetch('/api/admin/'+name,{
   method:data?'POST':'GET',
   headers:{'Content-Type':'application/json'},
   credentials:'same-origin',
   ...(data?{body:JSON.stringify(data)}:{})
  });
  const result=await r.json();
  if(!r.ok)throw Error(result.error||'Could not complete the action.');
  return result;
 }
 function formData(form,action){
  return {action,...Object.fromEntries(new FormData(form))};
 }
 function date(time){
  return time?new Date(time).toLocaleString('en-CA',{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Not recorded';
 }
 function clean(form){
  if(!form)return;
  const names=[...form.elements].filter(el=>el.name).map(el=>el.name);
  form.reset();
  form.dataset.dirty='false';
  window.FxAdminUI?.markFieldsClean?.(form,names);
 }
 function enhanceAccount(){
  if(tab()!=='account')return;
  const old=$('#account');
  if(!old)return;
  const existing=old.textContent||'';
  const enabled=/Two-step sign-in:\s*enabled/i.test(existing);
  const identity=existing.match(/Signed in as\s*([^.\n]+)\./)?.[1]?.trim()||'';
  const shell=node('section','fx3-account');
  shell.id='fx3-account';
  // The persistent page heading above already says My account.
  // Keep only the navigation and actual settings here.
  const nav=node('nav','fx3-account-tabs');nav.setAttribute('aria-label','Account sections');
  const content=node('div','fx3-account-content');
  const notice=node('p','fx3-account-status');notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
  shell.append(nav,content,notice);
  old.replaceWith(shell);
  const choices=[['profile','Profile'],['password','Password'],['twofactor','Two-step verification'],['sessions','Sessions']];
  const tabs=[];
  let active='profile';
  const status=(message,isError=false)=>{
   notice.textContent=message;
   notice.setAttribute('role',isError?'alert':'status');
  };
  const bind=(selector,fn)=>{const form=content.querySelector(selector);if(!form)return;form.onsubmit=async event=>{
   event.preventDefault();
   if(!form.reportValidity())return;
   const submit=form.querySelector('[type=submit]');if(submit)submit.disabled=true;
   try{await fn(form);}catch(error){status(error.message||'Something went wrong.',true);}
   finally{if(submit?.isConnected)submit.disabled=false;}
  };};
  const newForm=(title,fields,caption)=>'<form class="fx3-account-form"><h3>'+title+'</h3>'+fields+'<button type="submit" class="btn">'+caption+'</button></form>';
  const field=(name,label,type='text',extra='')=>'<label>'+label+'<input type="'+type+'" name="'+name+'" '+extra+'></label>';
  const show=async(name,focus=false)=>{
   active=name;
   tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.accountTab===name)));
   notice.textContent='';
   if(name==='profile'){
    content.innerHTML='<div class="panel"><h3>Account profile</h3><p>Signed in as <strong id="fx3-account-identity"></strong>. You can use either your username or your linked email to sign in.</p><p><strong>Two-step verification:</strong> '+(enabled?'Enabled':'Not enabled')+'.</p><form class="fx3-account-email-form"><h4>Login email</h4><p class="small">Link your email address to enable email sign-in. Changing it requires your current password and authenticator if enabled.</p><label>Email address<input name="email" type="email" autocomplete="email" maxlength="254" placeholder="you@example.com"></label><label>Current password<input name="password" type="password" autocomplete="current-password" required></label><label>Authenticator or recovery code (if enabled)<input name="code" autocomplete="one-time-code"></label><button class="btn" type="submit">Save login email</button></form></div>';
    content.querySelector('#fx3-account-identity').textContent=identity||'Current account';
    try{
     const current=await api('me');
     if(active!=='profile')return;
     const input=content.querySelector('.fx3-account-email-form [name=email]');
     if(input)input.value=current.user?.email||'';
    }catch(error){status(error.message,true);}
    bind('.fx3-account-email-form',async form=>{
     const result=await api('account',formData(form,'profile'));
     form.querySelector('[name=password]').value='';
     form.querySelector('[name=code]').value='';
     status(result.email?'Login email saved. You may now sign in using your username or email.':'Email login removed. You can still sign in using your username.');
    });
   }
   if(name==='password'){
    content.innerHTML=newForm('Change password',
      field('password','Current password','password','autocomplete="current-password" required')+
      field('code','Authenticator or recovery code (if enabled)','text','autocomplete="one-time-code"')+
      field('newPassword','New password — at least 12 characters','password','autocomplete="new-password" required minlength="12"'),
      'Change password');
    bind('form',async form=>{
     if(!confirm('Change your password? All active sessions will be signed out.'))return;
     const response=await api('account',formData(form,'password'));
     clean(form);
     status('Password updated. Sign in again to continue.');
     if(response.signIn)location.assign('/admin');
    });
   }
   if(name==='twofactor'){
    content.innerHTML='<div class="panel"><h3>Two-step verification</h3><p>Status: <strong>'+(enabled?'Enabled':'Not enabled')+'</strong>. Keep recovery codes offline and never share them.</p>'+
    (enabled?
     newForm('Disable two-step verification',
      field('password','Current password','password','required autocomplete="current-password"')+
      field('code','Authenticator or recovery code','text','required autocomplete="one-time-code"'),
      'Disable two-step verification')
     :newForm('1. Prepare your authenticator',
       field('password','Current password','password','required autocomplete="current-password"'),
       'Generate authenticator secret')+
       '<section class="fx3-enroll" hidden><h4>2. Add the account to your authenticator</h4><p>Enter this setup secret in your authenticator app. It is shown only here; do not share it.</p><pre class="fx3-secret"></pre>'+
       newForm('3. Verify the authenticator',
        field('password','Current password','password','required autocomplete="current-password"')+
        field('code','Current authenticator code','text','required inputmode="numeric" autocomplete="one-time-code"'),
        'Enable two-step verification')+'</section>')+
    '<section class="fx3-codes" hidden><h4>Save these one-time recovery codes now</h4><p>They will not be displayed again. Keep them offline, then sign in again.</p><pre class="fx3-recovery-codes"></pre><button type="button" class="btn fx3-sign-in-again">Sign in again</button></section></div>';
    if(enabled){
     bind('form',async form=>{
      if(!confirm('Disable two-step verification? Active sessions and recovery codes will be revoked.'))return;
      const result=await api('account',formData(form,'disable2fa'));
      clean(form);
      if(result.signIn)location.assign('/admin');
     });
    }else{
     const startForm=content.querySelector('.panel > form');
     const finishForm=content.querySelector('.fx3-enroll form');
     startForm.onsubmit=async event=>{
      event.preventDefault();if(!startForm.reportValidity())return;
      const submit=startForm.querySelector('[type=submit]');submit.disabled=true;
      try{
       const result=await api('account',formData(startForm,'prepare2fa'));
       content.querySelector('.fx3-secret').textContent=result.secret||'';
       content.querySelector('.fx3-enroll').hidden=false;
       status('Authenticator setup prepared. Enter its current code to enable protection.');
       safeFocus(finishForm.querySelector('[name=code]'));
      }catch(e){status(e.message,true)}finally{submit.disabled=false;}
     };
     finishForm.onsubmit=async event=>{
      event.preventDefault();if(!finishForm.reportValidity())return;
      const submit=finishForm.querySelector('[type=submit]');submit.disabled=true;
      try{
       const response=await api('account',formData(finishForm,'enable2fa'));
       if(!Array.isArray(response.codes)||!response.codes.length)throw Error('Recovery codes were not returned. Ask an administrator for help.');
       clean(startForm);clean(finishForm);
       content.querySelector('.fx3-recovery-codes').textContent=response.codes.join('\n');
       content.querySelector('.fx3-codes').hidden=false;
       content.querySelector('.fx3-enroll').hidden=true;
       startForm.hidden=true;
       content.querySelector('.fx3-sign-in-again').onclick=()=>location.assign('/admin');
       status('Two-step verification enabled. Save your recovery codes before signing in again.');
      }catch(e){status(e.message,true)}finally{submit.disabled=false;}
     };
    }
   }
   if(name==='sessions'){
    content.innerHTML='<section class="panel"><h3>Active sessions</h3><p>See your signed-in phones and computers. Locations are shown only when verified; approximate city information is not available without a location provider.</p><div class="fx3-session-list" role="list"></div><button type="button" class="btn outline fx3-revoke-all">Sign out all sessions</button></section>';
    try{
     const list=await api('sessions'),holder=content.querySelector('.fx3-session-list');
     if(!Array.isArray(list)||!list.length)holder.append(node('p','', 'No active sessions found.'));
     else for(const session of list){
      const row=node('div','fx3-session-row');row.setAttribute('role','listitem');
      const info=node('div','fx-session-top'),symbol=node('span','fx-session-device-icon'),label=node('div','fx-session-label');
      const deviceIcons={
       phone:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/></svg>',
       tablet:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="2" width="18" height="20" rx="2"/><path d="M11 18h2"/></svg>',
       computer:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>'
      };
      symbol.innerHTML=deviceIcons[session.device_kind]||deviceIcons.computer;
      label.append(node('strong','fx-session-device-name',session.device_name||'Previous sign-in · Device unknown'),node('span','fx-session-location',session.location_label||'Location unavailable'));
      info.append(symbol,label);
      row.append(info,node('span','fx-session-timing','Started '+date(session.created_at)+' · Expires '+date(session.expires_at)));
      row.append(button('Revoke',async()=>{
       if(!confirm('Revoke this session?'))return;
       try{await api('sessions',{action:'revoke',id:session.id});row.remove();status('Session revoked.');}
       catch(e){status(e.message,true);}
      }));
      holder.append(row);
     }
    }catch(error){status(error.message,true);}
    content.querySelector('.fx3-revoke-all').onclick=async()=>{
     if(!confirm('Sign out every active session, including this one?'))return;
     try{const result=await api('sessions',{action:'revoke_all'});if(result.signIn)location.assign('/admin');}
     catch(e){status(e.message,true);}
    };
   }
   if(focus)safeFocus(content.querySelector('input,button,.panel'));
  };
  for(const [key,label] of choices){
   const b=button(label,()=>{void show(key,true)},'fx3-account-tab');b.dataset.accountTab=key;nav.append(b);tabs.push(b);
  }
  void show('profile');
 }
 function jumpTo(panel){
  if(!panel)return;
  const details=panel.closest('.bm-advanced-section,details');
  if(details)details.open=true;
  panel.scrollIntoView({behavior:reduced()?'auto':'smooth',block:'start'});
  safeFocus(panel.querySelector('input,select,button,summary'));
 }
 const workflows={
  documents:[
   ['Invoice documents','Invoice documents'],
   ['Download PDFs','PDF downloads'],
   ['Credit / correction','Credit note'],
   ['Legal holds','Place a legal hold'],
   ['Accounting locks','Lock an accounting month']],
  staff:[['Invitations','Invitations'],['Create invitation','Create an unsent invitation'],['Roles & permissions','Custom role editor'],['Sessions','Your sessions']],
  automations:[['Rules','Rules'],['Run history','Execution history'],['Create draft rule','Add a draft automation'],['Consent','Record consent or opt-out']],
  integrations:[['Provider setup','Your providers'],['Credentials & advanced','Advanced'],['Activity','Recent webhook activity']],
  backups:[['Create encrypted backup','Create encrypted backup'],['Backup schedule','Automatic backup schedule'],['Restore verification','Verify an isolated restore'],['Backup history','Backup history']],
  exports:[['Prepare export','Prepare a private export'],['Export history','Recent exports']],
  privacy:[['Preview impact','Preview privacy impact'],['Request','Record a reviewed privacy request'],['Apply reviewed request','Apply a pending anonymization'],['Legal holds','Place a customer legal hold']],
  'system-health':[['Current diagnostics','System health'],['Recent errors','Recent errors']]
 };
 function cardByTitle(host,title){
  return [...host.querySelectorAll('.bm-card,.bm-feature-hero')].find(card=>
   card.querySelector('h2,h3')?.textContent?.toLowerCase().includes(title.toLowerCase()));
 }
 function guideAutomation(host){
  const section=cardByTitle(host,'Add a draft automation'),form=section?.querySelector('form');
  if(!form||form.dataset.fx3Automation)return;
  form.dataset.fx3Automation='1';
  const groups=[
   ['1. Trigger & name',['name','trigger_kind']],
   ['2. Message template',['channel','template_id']],
   ['3. Draft settings',['enabled','approval_required','max_attempts']]
  ];
  const nav=node('nav','fx3-flow-steps');nav.setAttribute('aria-label','Create draft automation');
  const steps=[];
  for(const [title,names] of groups){
   const step=node('section','fx3-flow-step');step.append(node('h4','',title));
   for(const name of names){const field=form.elements[name]?.closest('label');if(field)step.append(field);}
   steps.push(step);
  }
  const buttons=[...form.querySelectorAll('.bm-actions')];
  for(const b of buttons)steps[2].append(b);
  const info=node('p','fx3-no-send','Rules generate internal message drafts only. This workflow does not send email or SMS.');
  steps[2].prepend(info);
  const actions=node('div','fx3-flow-actions');
  const back=button('Back',()=>setStep(current-1,true));
  const next=button('Continue',()=>{
   if(current===0){
    const title=form.elements.name;
    if(!title?.value.trim()){status.textContent='Enter a rule name.';safeFocus(title);return;}
   }
   status.textContent='';setStep(current+1,true);
  },'btn');
  const status=node('p','fx3-flow-error');status.setAttribute('role','alert');
  actions.append(back,next);
  let current=0;
  function setStep(index,focus=false){
   current=Math.max(0,Math.min(steps.length-1,index));
   steps.forEach((step,i)=>{step.hidden=i!==current;});
   back.hidden=current===0;next.hidden=current===steps.length-1;
   if(focus)safeFocus(steps[current].querySelector('input,select,button'));
  }
  form.prepend(nav,...steps,actions,status);
  groups.forEach(([label],i)=>{
   const item=node('span','fx3-flow-indicator',label);nav.append(item);
  });
  setStep(0);
 }
 function guidePrivacy(host){
  const apply=cardByTitle(host,'Apply a pending anonymization');
  const form=apply?.querySelector('form');
  if(form&&!form.dataset.fx3Sensitive){
   form.dataset.fx3Sensitive='1';
   const consent=node('label','fx3-sensitive-confirm');
   const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.required=true;
   checkbox.name='impact_acknowledged';consent.append(checkbox,document.createTextNode('I reviewed the request, customer impact and any active legal holds before applying anonymization.'));
   const actions=form.querySelector('.bm-actions');if(actions)actions.before(consent);else form.append(consent);
  }
  const request=cardByTitle(host,'Record a reviewed privacy request');
  if(request&&!request.dataset.fx3Privacy) {
   request.dataset.fx3Privacy='1';
   request.insertAdjacentElement('afterbegin',node('p','fx3-warning-text','First preview the affected customer. A recorded request does not anonymize anyone.'));
  }
 }
 function addWorkflowGuide(name,host){
  const header=host.querySelector(':scope > .bm-selected-heading');
  if(!header||header.dataset.fx3Guided)return;
  header.dataset.fx3Guided='1';
  const group=workflows[name];if(!group)return;
  const guide=node('nav','fx3-business-guide');guide.setAttribute('aria-label','Common tasks in this tool');
  for(const [label,title] of group){
   const card=cardByTitle(host,title);
   if(!card)continue;
   guide.append(button(label,()=>jumpTo(card),'btn outline'));
  }
  if(guide.childElementCount)header.after(guide);
  if(name==='automations')guideAutomation(host);
  if(name==='privacy')guidePrivacy(host);
  if(name==='integrations'){
   const provider=cardByTitle(host,'Your providers');
   provider?.insertAdjacentElement('afterbegin',node('p','fx3-warning-text','Credentials present does not mean a provider is connected. Only verified, separately authorized adapters may send or charge.'));
  }
  if(name==='staff'){
   const invite=cardByTitle(host,'Create an unsent invitation');
   invite?.insertAdjacentElement('afterbegin',node('p','fx3-warning-text','Creating an invitation only generates a private, expiring link. It does not send an email. Copy the link after creation.'));
  }
  if(name==='documents'){
   const correction=cardByTitle(host,'Correct an issued invoice');
   correction?.insertAdjacentElement('afterbegin',node('p','fx3-warning-text','An invoice correction creates a linked credit and replacement draft. It does not rewrite or erase the issued original.'));
  }
 }
 let pending=false;
 function deduplicateSectionTitle(){
  // Keep a single page title when the nested section repeats it.
  // Preserve descriptions and action buttons under that heading.
  const page=document.querySelector('#admin-section-title');
  const section=document.querySelector('[data-tab][aria-current="true"]')?.dataset.tab;
  if(!page||!section)return;
  const heading=root.firstElementChild?.querySelector('.fx3-main-head h2,.fx2-main-head h2,.lead-page-title h2,.ops-hero h2,.toolbar > h2');
  if(!heading)return;
  const normalize=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  if(normalize(heading.textContent)===normalize(page.textContent)||
   section==='users'&&normalize(heading.textContent)==='staffaccess')heading.remove();
 }
 function enhance(){
  if(!root.isConnected)return;
  enhanceAccount();
  deduplicateSectionTitle();
  if(tab()!=='manager')return;
  const host=$('#bm-content'),tool=document.querySelector('#bm-tool-nav [data-bm-section][aria-current="true"]')?.dataset.bmSection;
  if(host&&tool&&host.querySelector(':scope > .bm-selected-heading'))addWorkflowGuide(tool,host);
 }
 const observer=new MutationObserver(()=>{
  if(pending)return;
  pending=true;
  queueMicrotask(()=>{pending=false;enhance();});
 });
 observer.observe(root,{subtree:true,childList:true});
 enhance();
})();