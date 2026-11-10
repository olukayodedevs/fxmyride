/* Private owner/staff device alerts. No automatic permission prompt; user must tap Enable. */
(()=>{
 'use strict';
 const root=document.querySelector('#admin-panel');if(!root)return;
 const el=(tag,cls='',text='')=>{const e=document.createElement(tag);if(cls)e.className=cls;e.textContent=text;return e;};
 const secure=()=>window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
 const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const tab=()=>document.querySelector('[data-tab][aria-current=true]')?.dataset.tab;
 const base64urlToBytes=b64=>{
  const raw=atob(b64.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-b64.length%4)%4));
  return Uint8Array.from(raw,c=>c.charCodeAt(0));
 };
 async function api(data){
  const resp=await fetch('/api/admin/admin-notifications',{
   method:data?'POST':'GET',credentials:'same-origin',
   headers:{'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})
  });
  const value=await resp.json();if(!resp.ok)throw Object.assign(Error(value.error||'Notification request failed.'),{status:resp.status});
  return value;
 }
 // The in-dashboard bell works on local HTTP as well as production HTTPS.
 // Only native iPhone system push requires an installed HTTPS web app.
 function installNotificationBell(){
  const actions=document.querySelector('.admin-topbar-actions');
  if(!actions||document.querySelector('#fx-notification-bell'))return;
  const shell=el('div','fx-notification-shell');shell.id='fx-notification-bell';
  const toggle=el('button','fx-notification-toggle');toggle.type='button';
  toggle.setAttribute('aria-label','Business notifications');toggle.setAttribute('aria-expanded','false');
  toggle.setAttribute('aria-controls','fx-notification-menu');
  toggle.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>';
  const count=el('span','fx-notification-count');count.hidden=true;toggle.append(count);
  const menu=el('section','fx-notification-menu');menu.id='fx-notification-menu';menu.hidden=true;
  menu.setAttribute('aria-label','Recent business notifications');
  shell.append(toggle,menu);
  actions.insertBefore(shell,actions.firstChild);
  let busy=false,opened=false,latest=null;
  // The mobile menu uses viewport-based positioning; measure the bell so the
  // panel stays directly below the toolbar on iPhone, including after rotation.
  const positionMenu=()=>{
   if(window.matchMedia('(max-width: 520px)').matches){
    const top=Math.max(8,Math.round(toggle.getBoundingClientRect().bottom+10));
    menu.style.setProperty('--fx-notification-top',top+'px');
   }else menu.style.removeProperty('--fx-notification-top');
  };
  const close=()=>{opened=false;menu.hidden=true;toggle.setAttribute('aria-expanded','false');};
  const formatTime=value=>{try{return new Date(value).toLocaleString('en-CA',{dateStyle:'medium',timeStyle:'short'});}catch{return '';}};
  const urlFor=item=>{
   const id=String(item.record_id||'');
   if(!/^[a-f0-9-]{36}$/i.test(id))return '/admin';
   return item.kind==='request'?'/admin?lead='+encodeURIComponent(id):item.kind==='customer'?'/admin?customer='+encodeURIComponent(id):'/admin';
  };
  function paint(data){
   latest=data;
   const unread=Number(data.unread_count||0);count.hidden=unread===0;count.textContent=unread>99?'99+':String(unread);
   toggle.setAttribute('aria-label','Business notifications'+(unread?' ('+unread+' unread)':''));
   if(!opened)return;
   menu.replaceChildren();
   const head=el('div','fx-notification-head');
   head.append(el('strong','','Notifications'));
   const markAll=el('button','fx-notification-mark','Mark all read');markAll.type='button';markAll.disabled=unread===0;
   markAll.onclick=async()=>{markAll.disabled=true;try{await api({action:'mark_all_read'});await refresh();}catch(error){const p=el('p','fx-notification-error',error.message);menu.prepend(p);markAll.disabled=false;}};
   head.append(markAll);menu.append(head);
   const inbox=Array.isArray(data.inbox)?data.inbox:[];
   if(!inbox.length)menu.append(el('p','fx-notification-empty','No business notifications yet.'));
   else {
    const list=el('ul','fx-notification-list');
    for(const item of inbox){
     const li=el('li',item.read_at?'':'fx-notification-unread');
     const a=el('a','fx-notification-link');a.href=urlFor(item);
     a.append(el('span','fx-notification-title',item.kind==='customer'?'New customer profile':'New quote / service request'));
     a.append(el('time','fx-notification-date',formatTime(item.created_at)));
     a.onclick=async event=>{
      event.preventDefault();
      try{await api({action:'mark_read',id:item.id});}catch{}
      window.location.assign(a.href);
     };
     li.append(a);list.append(li);
    }
    menu.append(list);
   }
   const footer=el('a','fx-notification-footer','View service requests');footer.href='/admin?notifications=leads';menu.append(footer);
  }
  async function refresh(){
   if(busy)return;
   busy=true;
   try{paint(await api());}catch(error){
    if(opened){menu.replaceChildren(el('p','fx-notification-error',error.message||'Unable to load notifications.'));}
   }finally{busy=false;}
  }
  toggle.onclick=()=>{
   opened=!opened;toggle.setAttribute('aria-expanded',String(opened));menu.hidden=!opened;
   if(opened){positionMenu();paint(latest||{inbox:[],unread_count:0});void refresh();}
  };
  const repositionIfOpen=()=>{if(opened)positionMenu();};
  window.addEventListener('resize',repositionIfOpen);
  window.addEventListener('scroll',repositionIfOpen,{passive:true});
  window.visualViewport?.addEventListener('resize',repositionIfOpen);
  document.addEventListener('click',event=>{if(opened&&!shell.contains(event.target))close();});
  document.addEventListener('keydown',event=>{if(opened&&event.key==='Escape'){close();toggle.focus();}});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
  void refresh();const timer=setInterval(()=>{if(!document.hidden)void refresh();},45000);
  window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
 }
 installNotificationBell();
 let mounted=null,loading=false;
 async function draw(){
  if(tab()!=='account')return;
  const anchor=root.querySelector('#fx3-account');
  if(!anchor||root.querySelector('#fx-final-notifications')||loading)return;
  loading=true;
  try{
   const settings=await api();
   if(tab()!=='account'||!root.querySelector('#fx3-account'))return;
   const section=el('section','panel fx-final-notifications');section.id='fx-final-notifications';
   section.append(el('h3','','Phone, email and SMS alerts'),
    el('p','fx-notify-help','Get an iPhone alert when a customer completes a quote request. Phone push remains subscribed while the app is closed, offline or signed out; delivery requires connectivity and iOS permission. opening private details may require signing in again.'),
    el('p','fx-notify-help','On iPhone (iOS 16.4+): open your HTTPS FxMyRide admin website in Safari, tap Share → Add to Home Screen, enable Open as Web App if offered, then launch the FxMyRide icon and sign in. Push cannot be enabled in a normal browser tab.'));
   const channel=el('div','fx-notify-channels');
   channel.append(el('span','',settings.push_configured?'Phone push: configured':'Phone push: setup required'),
    el('span','',settings.email_configured?'Detailed email: configured':'Detailed email: setup required'),
    el('span','',settings.sms_configured?'SMS: configured':'SMS: setup required'));
   section.append(channel);
   const status=el('p','fx-notify-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
   const buttons=el('div','fx-notify-actions');
   const enable=el('button','btn','Enable push on this iPhone'),
         test=el('button','btn outline','Send test notification'),
         disable=el('button','btn outline','Disable this device');
   enable.type=test.type=disable.type='button';buttons.append(enable,test,disable);
   section.append(buttons,status);
   const history=el('div','fx-notify-history');
   if(Array.isArray(settings.records)&&settings.records.length){
    history.append(el('h4','','Recent notification events'));
    const list=el('ul');
    for(const r of settings.records.slice(0,8)){
     const item=el('li','',''+(r.kind==='customer'?'Customer signup':'Service request')+' · '+new Date(r.created_at).toLocaleString()+' · Email '+r.email_status+' · Push '+r.push_status+' · SMS '+r.sms_status);
     list.append(item);
    }
    history.append(list);section.append(history);
   }
   const local=!secure(),ios=/iPhone|iPad|iPod/.test(navigator.userAgent),notInstalled=ios&&!standalone();
   if(local){
    status.textContent='Phone push requires HTTPS and a supported installed web app. A local address such as 192.168.x.x:3000 cannot register push notifications on an iPhone.';
    enable.disabled=true;
   }else if(!settings.push_configured){
    const issues=Array.isArray(settings.push_setup_issues)?settings.push_setup_issues:[];
    status.textContent='Push is not enabled on this server. '+(issues.length?'Setup needed: '+issues.join('; ')+'. ':'')+'Configure private production settings, then restart the app. HTTPS alone does not enable push.';
    enable.disabled=true;
   }else if(notInstalled){
    status.textContent='On iPhone, first add the HTTPS website to the Home Screen, then open it from its Home Screen icon to enable notifications.';
   }else{
    const latest=(settings.device_delivery||[]).find(row=>row.last_error_at&&(!row.last_success_at||row.last_error_at>row.last_success_at));
    status.textContent=latest?
     'Your last push delivery failed'+(latest.last_http_status?' (Apple/provider HTTP '+latest.last_http_status+')':'')+
     (latest.last_error_code?' — '+latest.last_error_code.replaceAll('_',' '):'')+
     '. Reconnect this iPhone, then send a test.':
     'Push is configured on the server. Enable notifications on this Home Screen app, then send a test. No private customer details appear on the lock screen.';
   }
   let current;
   if(secure()){
    try{
     const registration=await navigator.serviceWorker.getRegistration('/admin');
     current=await registration?.pushManager.getSubscription();
    }catch{}
   }
   enable.disabled=!settings.push_configured||local||notInstalled;
   if(current)enable.textContent='Reconnect this iPhone';
   test.disabled=!current||!settings.push_configured||local||notInstalled;
   disable.disabled=!current;
   enable.onclick=async()=>{
    enable.disabled=true;status.textContent='Requesting device notification permission…';
    try{
     // Permission is triggered directly from the click, not during initial page rendering.
     const permission=await Notification.requestPermission();
     if(permission!=='granted')throw Error('Device notification permission was not granted.');
     const registration=await navigator.serviceWorker.register('/admin-sw.js',{scope:'/admin'});
     const key=base64urlToBytes(settings.vapid_public_key);
     let existing=await registration.pushManager.getSubscription();
     // A previous VAPID key is not reusable after key rotation. Safari can keep
     // the old subscription even after the backend keys have changed.
     const previous=existing?.options?.applicationServerKey;
     const sameKey=previous&&new Uint8Array(previous).length===key.length&&
      [...new Uint8Array(previous)].every((byte,index)=>byte===key[index]);
     if(existing&&!sameKey){
      try{await api({action:'unsubscribe',endpoint:existing.endpoint});}catch{}
      await existing.unsubscribe();existing=null;
     }
     const sub=existing||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
     const json=sub.toJSON();
     await api({action:'subscribe',endpoint:sub.endpoint,p256dh:json.keys.p256dh,auth:json.keys.auth});
     current=sub;status.textContent='Push enabled on this iPhone. Tap Send test notification to verify Apple delivery.';
     enable.textContent='Reconnect this iPhone';enable.disabled=false;disable.disabled=false;test.disabled=false;
    }catch(error){
     status.textContent=error.message||'Could not enable push on this device.';
     enable.disabled=false;
    }
   };
   test.onclick=async()=>{
    test.disabled=true;status.textContent='Sending a test to Apple Push…';
    try{
     const sub=current||await(await navigator.serviceWorker.getRegistration('/admin'))?.pushManager.getSubscription();
     if(!sub)throw Error('Enable notifications on this iPhone first.');
     const result=await api({action:'test',endpoint:sub.endpoint});
     status.textContent=result.notice||'Apple accepted the test. Check your iPhone notifications.';
    }catch(error){status.textContent=error.message||'Could not send a test notification.';}
    finally{test.disabled=false;}
   };
   disable.onclick=async()=>{
    disable.disabled=true;
    try{
     const sub=current||await(await navigator.serviceWorker.getRegistration('/admin'))?.pushManager.getSubscription();
     if(sub){await api({action:'unsubscribe',endpoint:sub.endpoint});await sub.unsubscribe();}
     current=null;status.textContent='Notifications disabled for this device.';enable.textContent='Enable push on this iPhone';enable.disabled=false;test.disabled=true;
    }catch(error){status.textContent=error.message||'Could not remove device subscription.';disable.disabled=false;}
   };
   anchor.after(section);mounted=section;
  }catch(error){
   // Staff without lead-access permissions never see this Owner/operations notification control.
   if(error.status!==403&&root.querySelector('#fx3-account')){
    const msg=el('p','fx-notify-status','Notifications: '+error.message);
    root.querySelector('#fx3-account').append(msg);
   }
  }finally{loading=false;}
 }
 let scheduled=false;
 const observer=new MutationObserver(()=>{if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;if(mounted&&!mounted.isConnected)mounted=null;void draw();});});
 observer.observe(root,{childList:true,subtree:true});void draw();
})();