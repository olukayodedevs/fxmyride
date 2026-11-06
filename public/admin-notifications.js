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
   section.append(el('h3','','Phone, email and SMS alerts'),el('p','fx-notify-help','New customer and service-request alerts. Phone push subscriptions stay active while you are offline or signed out; for privacy, opening customer details may require signing in again.'));
   const channel=el('div','fx-notify-channels');
   channel.append(el('span','',settings.push_configured?'Phone push: configured':'Phone push: setup required'),
    el('span','',settings.email_configured?'Detailed email: configured':'Detailed email: setup required'),
    el('span','',settings.sms_configured?'SMS: configured':'SMS: setup required'));
   section.append(channel);
   const status=el('p','fx-notify-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
   const buttons=el('div','fx-notify-actions');
   const enable=el('button','btn','Enable push on this device'),disable=el('button','btn outline','Disable this device');
   enable.type=disable.type='button';buttons.append(enable,disable);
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
   const local=!secure();
   if(local){
    status.textContent='Phone push requires HTTPS and a supported installed web app. A local address such as 192.168.x.x:3000 cannot register push notifications on an iPhone.';
    enable.disabled=true;
   }else if(!settings.push_configured){
    status.textContent='Push is not yet enabled on this server. The Owner must configure VAPID keys and explicitly enable alerts on the HTTPS website.';
    enable.disabled=true;
   }else if(!standalone()&&/iPhone|iPad|iPod/.test(navigator.userAgent)){
    status.textContent='On iPhone, first add the HTTPS website to the Home Screen, then open it from its Home Screen icon to enable notifications.';
   }else status.textContent='Notifications must be explicitly enabled on this device. No customer personal details appear on the lock screen.';
   let current;
   if(secure()){
    try{
     const registration=await navigator.serviceWorker.getRegistration('/admin');
     current=await registration?.pushManager.getSubscription();
    }catch{}
   }
   enable.disabled=!!current||!settings.push_configured||local;
   disable.disabled=!current;
   enable.onclick=async()=>{
    enable.disabled=true;status.textContent='Requesting device notification permission…';
    try{
     // Permission is triggered directly from the click, not during initial page rendering.
     const permission=await Notification.requestPermission();
     if(permission!=='granted')throw Error('Device notification permission was not granted.');
     const registration=await navigator.serviceWorker.register('/admin-sw.js',{scope:'/admin'});
     const existing=await registration.pushManager.getSubscription();
     const sub=existing||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64urlToBytes(settings.vapid_public_key)});
     const json=sub.toJSON();
     await api({action:'subscribe',endpoint:sub.endpoint,p256dh:json.keys.p256dh,auth:json.keys.auth});
     current=sub;status.textContent='Push enabled for this device. It will work while the app is closed or you are signed out, unless you disable it or revoke notification permission.';
     disable.disabled=false;
    }catch(error){
     status.textContent=error.message||'Could not enable push on this device.';
     enable.disabled=false;
    }
   };
   disable.onclick=async()=>{
    disable.disabled=true;
    try{
     const sub=current||await(await navigator.serviceWorker.getRegistration('/admin'))?.pushManager.getSubscription();
     if(sub){await api({action:'unsubscribe',endpoint:sub.endpoint});await sub.unsubscribe();}
     current=null;status.textContent='Notifications disabled for this device.';enable.disabled=false;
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