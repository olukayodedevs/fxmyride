import {randomUUID,createECDH,createPrivateKey,sign,randomBytes,hkdfSync,createCipheriv} from 'node:crypto';
import {can,requirePermission} from './permissions.mjs';
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const b64=val=>Buffer.from(val).toString('base64url');
const decode=(value,size)=>{if(typeof value!=='string'||!/^[A-Za-z0-9_-]+={0,2}$/.test(value))return null;try{const b=Buffer.from(value,'base64url');return size&&b.length!==size?null:b;}catch{return null;}};
const authorized=c=>c?.production===true&&process.env.EXTERNAL_ACTIONS_AUTHORIZED==='true';
const keys=()=>{const pub=decode(process.env.WEB_PUSH_VAPID_PUBLIC_KEY,65),priv=decode(process.env.WEB_PUSH_VAPID_PRIVATE_KEY,32);
 if(!pub||!priv||pub[0]!==4)return null;try{const e=createECDH('prime256v1');e.setPrivateKey(priv);return e.getPublicKey().equals(pub)?{pub,priv}:null;}catch{return null;}};
// Push is independently authorized. Enabling owner iPhone alerts must not enable email, SMS, payments or other integrations.
const validSubject=s=>/^(mailto:[^@\s]+@[^@\s]+|https:\/\/[^\s]+)$/.test(String(s||''));
// Report configuration gaps without exposing VAPID private keys or tokens.
const pushSetupIssues=c=>{
 const issues=[];
 if(c?.production!==true||(c?.url&&!String(c.url).startsWith('https://')))issues.push('Production HTTPS SITE_URL is required');
 if(process.env.PUSH_ALERTS_ENABLED!=='true')issues.push('PUSH_ALERTS_ENABLED=true is missing');
 if(!validSubject(process.env.WEB_PUSH_VAPID_SUBJECT))issues.push('WEB_PUSH_VAPID_SUBJECT is missing or invalid');
 if(!keys())issues.push('VAPID key pair is missing or invalid');
 return issues;
};
const pushReady=c=>pushSetupIssues(c).length===0;
const emailReady=c=>authorized(c)&&process.env.EMAIL_ALERTS_ENABLED==='true'&&!!(process.env.RESEND_API_KEY&&process.env.EMAIL_FROM&&process.env.NOTIFICATION_EMAIL);
const smsReady=c=>authorized(c)&&process.env.SMS_ALERTS_ENABLED==='true'&&!!(process.env.TWILIO_ACCOUNT_SID&&process.env.TWILIO_AUTH_TOKEN&&process.env.TWILIO_FROM&&process.env.ALERT_SMS_TO);
const validEndpoint=value=>{try{
 const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||value.length>1600)return false;
 const h=u.hostname.toLowerCase();
 return h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h.endsWith('.notify.windows.com');
 }catch{return false;}};
export function migrateAdminNotifications(db){
 db.exec("CREATE TABLE IF NOT EXISTS admin_push_subscriptions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),endpoint TEXT NOT NULL UNIQUE,p256dh TEXT NOT NULL,auth TEXT NOT NULL,created_at INTEGER NOT NULL,last_success_at INTEGER,last_error_at INTEGER);"+
 "CREATE INDEX IF NOT EXISTS idx_push_user ON admin_push_subscriptions(user_id);"+
 "CREATE TABLE IF NOT EXISTS admin_notification_events(id TEXT PRIMARY KEY,event_key TEXT NOT NULL UNIQUE,kind TEXT NOT NULL,record_id TEXT NOT NULL,created_at INTEGER NOT NULL,email_status TEXT NOT NULL DEFAULT 'not_configured',sms_status TEXT NOT NULL DEFAULT 'not_configured',push_status TEXT NOT NULL DEFAULT 'not_configured');"+
 "CREATE INDEX IF NOT EXISTS idx_notify_date ON admin_notification_events(created_at);"+
 "CREATE TABLE IF NOT EXISTS admin_notification_reads(user_id TEXT NOT NULL REFERENCES users(id),event_id TEXT NOT NULL REFERENCES admin_notification_events(id),read_at INTEGER NOT NULL,PRIMARY KEY(user_id,event_id));"+
 "CREATE INDEX IF NOT EXISTS idx_notification_reads_event ON admin_notification_reads(event_id);"+
 "CREATE TABLE IF NOT EXISTS admin_notification_preferences(user_id TEXT PRIMARY KEY REFERENCES users(id),request_enabled INTEGER NOT NULL DEFAULT 1 CHECK(request_enabled IN (0,1)),customer_enabled INTEGER NOT NULL DEFAULT 1 CHECK(customer_enabled IN (0,1)));"+
 "INSERT OR IGNORE INTO migrations(name) VALUES('admin-notifications-v1');");
 // Preserve installed subscriptions while adding safe, non-sensitive diagnostics.
 const cols=new Set(db.prepare('PRAGMA table_info(admin_push_subscriptions)').all().map(col=>col.name));
 if(!cols.has('last_http_status'))db.exec('ALTER TABLE admin_push_subscriptions ADD COLUMN last_http_status INTEGER');
 if(!cols.has('last_error_code'))db.exec("ALTER TABLE admin_push_subscriptions ADD COLUMN last_error_code TEXT NOT NULL DEFAULT ''");
}
const preferenceFor=(db,userId)=>{
 const row=db.prepare('SELECT request_enabled,customer_enabled FROM admin_notification_preferences WHERE user_id=?').get(userId);
 return {request:row?row.request_enabled===1:true,customer:row?row.customer_enabled===1:true};
};
export function handleAdminNotificationsAPI({db,user,route,method,data={},config,audit}){
 if(route!=='admin-notifications')return undefined;
 requirePermission(user,'leads.view');
 if(!user.is_owner&&user.record_scope==='assigned')fail('Device-wide customer alerts require all permitted records.',403);
 if(method==='GET'){
  // Per-user read receipts; all data is scoped by existing leads.view/all-record permissions.
  const preferences=preferenceFor(db,user.id);
  const inbox=db.prepare("SELECT e.id,e.kind,e.record_id,e.created_at,r.read_at FROM admin_notification_events e LEFT JOIN admin_notification_reads r ON r.event_id=e.id AND r.user_id=? WHERE ((e.kind='request' AND ?=1) OR (e.kind='customer' AND ?=1)) ORDER BY e.created_at DESC LIMIT 150")
   .all(user.id,Number(preferences.request),Number(preferences.customer));
  const unread_count=db.prepare("SELECT COUNT(*) AS n FROM admin_notification_events e WHERE ((e.kind='request' AND ?=1) OR (e.kind='customer' AND ?=1)) AND NOT EXISTS (SELECT 1 FROM admin_notification_reads r WHERE r.event_id=e.id AND r.user_id=?)")
   .get(Number(preferences.request),Number(preferences.customer),user.id).n;
  return {push_configured:pushReady(config),push_setup_issues:user.is_owner?pushSetupIssues(config):[],email_configured:emailReady(config),sms_configured:smsReady(config),preferences,
   vapid_public_key:pushReady(config)?process.env.WEB_PUSH_VAPID_PUBLIC_KEY:null,
   subscribed_devices:db.prepare('SELECT COUNT(*) n FROM admin_push_subscriptions WHERE user_id=?').get(user.id).n,
   device_delivery:db.prepare('SELECT created_at,last_success_at,last_error_at,last_http_status,last_error_code FROM admin_push_subscriptions WHERE user_id=? ORDER BY created_at DESC LIMIT 12').all(user.id),
   records:db.prepare('SELECT kind,record_id,created_at,email_status,sms_status,push_status FROM admin_notification_events ORDER BY created_at DESC LIMIT 30').all(),
   inbox,unread_count,
   notice:'Push delivery continues while you are offline or signed out. Tapping the notification may require a secure sign-in. Lock-screen alerts do not contain phone numbers.'};
 }
 if(method!=='POST')fail('Method not allowed.',405);
 if(data.action==='set_preferences'){
  if(typeof data.request!=='boolean'||typeof data.customer!=='boolean')
   fail('Select the notification categories you want to receive.');
  db.prepare('INSERT INTO admin_notification_preferences(user_id,request_enabled,customer_enabled) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET request_enabled=excluded.request_enabled,customer_enabled=excluded.customer_enabled')
   .run(user.id,Number(data.request),Number(data.customer));
  audit?.('notifications.preferences_updated',user.id);
  return {ok:true,preferences:preferenceFor(db,user.id)};
 }
 if(data.action==='mark_read'){
  if(typeof data.id!=='string'||data.id.length>100)fail('Choose a valid notification.');
  const event=db.prepare('SELECT id FROM admin_notification_events WHERE id=?').get(data.id);
  if(!event)fail('Notification no longer available.',404);
  db.prepare('INSERT OR IGNORE INTO admin_notification_reads(user_id,event_id,read_at) VALUES(?,?,?)').run(user.id,event.id,Date.now());
  return {ok:true};
 }
 if(data.action==='mark_all_read'){
  const prefs=preferenceFor(db,user.id);
  db.prepare("INSERT OR IGNORE INTO admin_notification_reads(user_id,event_id,read_at) SELECT ?,id,? FROM admin_notification_events WHERE ((kind='request' AND ?=1) OR (kind='customer' AND ?=1))")
   .run(user.id,Date.now(),Number(prefs.request),Number(prefs.customer));
  return {ok:true};
 }
 if(data.action==='subscribe'){
  if(!pushReady(config))fail('Push requires a verified HTTPS domain, VAPID keys and explicit owner enablement.',409);
  if(!validEndpoint(data.endpoint)||!decode(data.p256dh,65)||!decode(data.auth,16)||!data.p256dh.startsWith('B'))fail('Invalid browser push subscription.');
  db.prepare('INSERT INTO admin_push_subscriptions(id,user_id,endpoint,p256dh,auth,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,created_at=excluded.created_at')
   .run(randomUUID(),user.id,data.endpoint,data.p256dh,data.auth,Date.now());
  audit?.('notifications.device_subscribed',user.id);return {ok:true};
 }
 if(data.action==='unsubscribe'){
  if(!validEndpoint(data.endpoint))fail('Choose a valid device subscription.');
  db.prepare('DELETE FROM admin_push_subscriptions WHERE endpoint=? AND user_id=?').run(data.endpoint,user.id);
  audit?.('notifications.device_unsubscribed',user.id);return {ok:true};
 }
 if(data.action==='test'){
  if(!user.is_owner)fail('Only the owner can test push notifications.',403);
  if(!pushReady(config))fail('Configure and enable phone push on the server first.',409);
  const row=db.prepare('SELECT * FROM admin_push_subscriptions WHERE endpoint=? AND user_id=?').get(data.endpoint,user.id);
  if(!row)fail('Enable notifications on this iPhone before sending a test.',404);
  // A test push uses no customer data, creates no lead, and never sends email/SMS.
  return sendPush(db,row,{kind:'test',id:randomUUID()},keys()).then(accepted=>{
   if(!accepted){
    const detail=db.prepare('SELECT last_http_status,last_error_code FROM admin_push_subscriptions WHERE id=?').get(row.id);
    const reason=detail?.last_http_status?' HTTP '+detail.last_http_status:detail?.last_error_code?' '+detail.last_error_code:'';
    fail('Push service rejected the test.'+reason+'. Reconnect this iPhone and try again.',502);
   }
   audit?.('notifications.test_push_accepted',user.id);
   return {ok:true,accepted:true,notice:'Push service accepted the test. Check your iPhone for actual delivery.'};
  });
 }
 fail('Unknown notification action.');
}
const authorization=(endpoint,vapid)=>{
 const subject=String(process.env.WEB_PUSH_VAPID_SUBJECT||'');
 if(!/^(mailto:[^@\s]+@[^@\s]+|https:\/\/[^ ]+)$/.test(subject))throw Error('VAPID contact is not configured');
 const publicKey=vapid.pub;
 const privateKey=createPrivateKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:b64(publicKey.subarray(1,33)),y:b64(publicKey.subarray(33)),d:b64(vapid.priv)}});
 const header=b64(JSON.stringify({typ:'JWT',alg:'ES256'}));
 const payload=b64(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:subject}));
 const unsigned=header+'.'+payload;
 const signature=sign('sha256',Buffer.from(unsigned),{key:privateKey,dsaEncoding:'ieee-p1363'});
 return 'vapid t='+unsigned+'.'+b64(signature)+', k='+b64(publicKey);
};
export function encryptPush(subscription,text){
 const receiver=decode(subscription.p256dh,65),auth=decode(subscription.auth,16);
 if(!receiver||receiver[0]!==4||!auth)throw Error('Invalid key material');
 const sender=createECDH('prime256v1');sender.generateKeys();
 const publicKey=sender.getPublicKey(),secret=sender.computeSecret(receiver),salt=randomBytes(16);
 const info=Buffer.concat([Buffer.from('WebPush: info\0'),receiver,publicKey]);
 const ikm=Buffer.from(hkdfSync('sha256',secret,auth,info,32));
 const cek=Buffer.from(hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16));
 const nonce=Buffer.from(hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12));
 const clear=Buffer.concat([Buffer.from(text,'utf8'),Buffer.from([2])]);
 if(clear.length>3800)throw Error('Payload exceeds encrypted push record');
 const cipher=createCipheriv('aes-128-gcm',cek,nonce);
 const encrypted=Buffer.concat([cipher.update(clear),cipher.final(),cipher.getAuthTag()]);
 const rs=Buffer.alloc(4);rs.writeUInt32BE(4096);
 return Buffer.concat([salt,rs,Buffer.from([publicKey.length]),publicKey,encrypted]);
}
async function sendPush(db,row,event,vapid){
 let http=null,reason='network_error';
 try{
  if(!validEndpoint(row.endpoint)){reason='invalid_endpoint';throw Error(reason);}
  const destination=event.kind==='request'?'/admin?lead='+encodeURIComponent(event.id):'/admin';
  const body=encryptPush(row,JSON.stringify({kind:event.kind,reference:event.id,url:destination}));
  const result=await fetch(row.endpoint,{method:'POST',headers:{Authorization:authorization(row.endpoint,vapid),'Content-Type':'application/octet-stream','Content-Encoding':'aes128gcm',TTL:'3600'},body,signal:AbortSignal.timeout(6500)});
  http=result.status;
  if(result.ok){
   db.prepare("UPDATE admin_push_subscriptions SET last_success_at=?,last_error_at=NULL,last_http_status=?,last_error_code='' WHERE id=?").run(Date.now(),http,row.id);
   return true;
  }
  reason='provider_rejected';
  if([404,410].includes(http)){
   db.prepare('DELETE FROM admin_push_subscriptions WHERE id=?').run(row.id);
   return false;
  }
 }catch(error){
  if(error?.name==='TimeoutError'||error?.name==='AbortError')reason='timeout';
  else if(reason!=='invalid_endpoint')reason='network_or_crypto_error';
 }
 db.prepare('UPDATE admin_push_subscriptions SET last_error_at=?,last_http_status=?,last_error_code=? WHERE id=?')
  .run(Date.now(),http,reason,row.id);
 return false;
}
async function sendEmail(event,config){
 const text=['New FxMyRide '+event.kind,'Name: '+String(event.name||''),'Phone: '+String(event.phone||''),
  'Email: '+String(event.email||''),'Service: '+String(event.service||''),'City: '+String(event.city||''),
  'Details: '+String(event.details||'').slice(0,2500),'Dashboard: '+config.url+'/admin'].join('\n');
 try{const result=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'fxmyride-notify-'+event.kind+'-'+event.id},
 body:JSON.stringify({from:process.env.EMAIL_FROM,to:[process.env.NOTIFICATION_EMAIL],subject:'New FxMyRide '+event.kind,text}),signal:AbortSignal.timeout(8000)});return result.ok;}catch{return false;}
}
async function sendSms(event){
 const sid=process.env.TWILIO_ACCOUNT_SID;
 if(!/^AC[a-f0-9]{32}$/.test(sid))return false;
 const body=new URLSearchParams({From:process.env.TWILIO_FROM,To:process.env.ALERT_SMS_TO,Body:'FxMyRide: New '+event.kind+'. Sign in to see the private customer details.'});
 try{const response=await fetch('https://api.twilio.com/2010-04-01/Accounts/'+sid+'/Messages.json',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(sid+':'+process.env.TWILIO_AUTH_TOKEN).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:body.toString(),signal:AbortSignal.timeout(8000)});return response.ok;}catch{return false;}
}
export async function recordAdminNotification(db,config,event){
 if(!event?.id||!['customer','request'].includes(event.kind))return;
 const key=event.kind+':'+event.id;
 const inserted=db.prepare('INSERT OR IGNORE INTO admin_notification_events(id,event_key,kind,record_id,created_at) VALUES(?,?,?,?,?)').run(randomUUID(),key,event.kind,event.id,Date.now());
 if(!inserted.changes)return;
 const update=(column,value)=>db.prepare('UPDATE admin_notification_events SET '+column+'=? WHERE event_key=?').run(value,key);
 // Push first so slower optional email/SMS providers do not delay the iPhone alert.
 if(pushReady(config)){
  const eligible=db.prepare('SELECT s.*,u.active,u.permissions,u.is_owner,u.record_scope,p.request_enabled,p.customer_enabled FROM admin_push_subscriptions s JOIN users u ON u.id=s.user_id LEFT JOIN admin_notification_preferences p ON p.user_id=s.user_id WHERE u.active=1').all()
   .filter(u=>can(u,'leads.view')&&u.record_scope!=='assigned');
  const subs=eligible.filter(row=>event.kind==='request'?row.request_enabled!==0:row.customer_enabled!==0);
  const vapid=keys(),responses=await Promise.allSettled(subs.map(row=>sendPush(db,row,event,vapid)));
  update('push_status',eligible.length===0?'no_devices':subs.length===0?'muted':responses.some(r=>r.status==='fulfilled'&&r.value)?'accepted':'failed');
 }
 if(emailReady(config)){
  const accepted=await sendEmail(event,config);
  update('email_status',accepted?'accepted':'failed');
  if(event.kind==='request')db.prepare('UPDATE leads SET notification=? WHERE id=?').run(accepted?'sent':'failed',event.id);
 }
 if(smsReady(config))update('sms_status',(await sendSms(event))?'accepted':'failed');
 // Only delivery status and record ID are stored. No customer phone, name, or push URL in alert history.
}
