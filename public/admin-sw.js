/* FxMyRide admin Web Push worker. No customer data or private pages are cached. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{};}catch{}
 const kind=data.kind==='customer'?'customer':data.kind==='test'?'test':'service request';
 const isTest=kind==='test';
 const title=isTest?'FxMyRide — Test notification':'FxMyRide — New '+kind;
 const body=isTest?'Your iPhone is connected for FxMyRide quote alerts.':
   'A new '+kind+' was received. Sign in to view the details securely.';
 const supplied=typeof data.url==='string'?data.url:'';
 // Only allow internal admin links; never navigate to arbitrary push-provided URLs.
 const url=/^\/admin(?:\?lead=[0-9a-fA-F-]{36})?$/.test(supplied)?supplied:'/admin';
 event.waitUntil(self.registration.showNotification(title,{
  body,icon:'/favicon.svg',badge:'/favicon.svg',
  tag:'fx-alert-'+kind+'-'+String(data.reference||'new').replace(/[^a-zA-Z0-9-]/g,'').slice(0,90),
  data:{url},renotify:false
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const url=event.notification.data?.url||'/admin';
 event.waitUntil((async()=>{
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const existing=tabs.find(c=>new URL(c.url).pathname.startsWith('/admin'));
  if(existing){await existing.focus();await existing.navigate(url);return;}
  await self.clients.openWindow(url);
 })());
});
