/* Scope: /admin. Push is independent of the session cookie. No offline caching of private pages. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{};}catch{}
 const kind=data.kind==='customer'?'customer':'service request';
 event.waitUntil(self.registration.showNotification('FxMyRide — New '+kind,{
  body:'A new '+kind+' was received. Sign in to view the details securely.',
  tag:'fx-alert-'+kind+'-'+String(data.reference||'new').replace(/[^a-zA-Z0-9-]/g,'').slice(0,90),
  icon:'/favicon.svg',badge:'/favicon.svg',data:{url:'/admin'},renotify:false
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const existing=tabs.find(c=>new URL(c.url).pathname.startsWith('/admin'));
  if(existing){await existing.focus();return;}
  await self.clients.openWindow('/admin');
 })());
});