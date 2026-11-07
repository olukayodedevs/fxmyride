import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createECDH,randomBytes} from 'node:crypto';
import {openDatabase} from '../src/db.mjs';
import {handleAdminNotificationsAPI,recordAdminNotification} from '../src/admin-notifications.mjs';

const fixture=async run=>{
 const dir=mkdtempSync(join(tmpdir(),'fx-notify-prefs-'));
 const db=openDatabase(dir);
 try{
  const create=(id,permissions,is_owner,scope='all')=>db.prepare('INSERT INTO users(id,username,name,password_hash,permissions,active,is_owner,created_at,record_scope) VALUES(?,?,?,?,?,?,?,?,?)')
   .run(id,id,id,'unused',JSON.stringify(permissions),1,Number(is_owner),Date.now(),scope);
  create('owner',[],true);
  create('dispatcher',['leads.view'],false);
  create('limited',['leads.view'],false,'assigned');
  const user=id=>db.prepare('SELECT * FROM users WHERE id=?').get(id);
  const api=(id='owner',method='GET',data={},config={production:false})=>handleAdminNotificationsAPI({
   db,user:user(id),route:'admin-notifications',method,data,config,audit:()=>{}
  });
  await run({db,user,api});
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
};

test('Notification preferences default to both categories and persist per staff member',()=>fixture(({db,api})=>{
 assert.deepEqual(api().preferences,{request:true,customer:true});
 assert.deepEqual(api('dispatcher').preferences,{request:true,customer:true});
 assert.deepEqual(api('owner','POST',{action:'set_preferences',request:true,customer:false}).preferences,{request:true,customer:false});
 assert.deepEqual(api().preferences,{request:true,customer:false});
 assert.deepEqual(api('dispatcher').preferences,{request:true,customer:true});
 assert.equal(db.prepare('SELECT customer_enabled FROM admin_notification_preferences WHERE user_id=?').get('owner').customer_enabled,0);
 assert.deepEqual(api('owner','POST',{action:'set_preferences',request:false,customer:false}).preferences,{request:false,customer:false});
 assert.throws(()=>api('owner','POST',{action:'set_preferences',request:'false',customer:true}),{status:400});
 assert.throws(()=>api('owner','POST',{action:'set_preferences',request:true}),{status:400});
 assert.throws(()=>api('limited','POST',{action:'set_preferences',request:true,customer:true}),{status:403});
}));

test('Dashboard bell and unread count respect preferences without deleting the historical events',()=>fixture(async({db,api})=>{
 await recordAdminNotification(db,{production:false},{kind:'request',id:'a-lead'});
 await recordAdminNotification(db,{production:false},{kind:'customer',id:'a-customer'});
 assert.equal(api().inbox.length,2);
 assert.equal(api().unread_count,2);
 const count=()=>db.prepare('SELECT COUNT(*) n FROM admin_notification_events').get().n;
 assert.equal(count(),2);
 api('owner','POST',{action:'set_preferences',request:true,customer:false});
 let state=api();
 assert.deepEqual(state.inbox.map(event=>event.kind),['request']);
 assert.equal(state.unread_count,1);
 assert.equal(state.records.length,2,'History is retained even when alerts are muted');
 api('owner','POST',{action:'mark_all_read'});
 assert.equal(api().unread_count,0);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM admin_notification_reads').get().n,1,'Mark all read must not silently mark muted events read');
 api('owner','POST',{action:'set_preferences',request:false,customer:true});
 state=api();
 assert.deepEqual(state.inbox.map(event=>event.kind),['customer']);
 assert.equal(state.unread_count,1);
 assert.equal(count(),2);
}));

test('Push honors each user subscription type while preserving the admin history',()=>fixture(async({db,api})=>{
 const names=['PUSH_ALERTS_ENABLED','WEB_PUSH_VAPID_PUBLIC_KEY','WEB_PUSH_VAPID_PRIVATE_KEY','WEB_PUSH_VAPID_SUBJECT'];
 const prior=Object.fromEntries(names.map(key=>[key,process.env[key]]));
 const priorFetch=globalThis.fetch;
 try{
  const key=createECDH('prime256v1');key.generateKeys();
  Object.assign(process.env,{PUSH_ALERTS_ENABLED:'true',WEB_PUSH_VAPID_PUBLIC_KEY:key.getPublicKey().toString('base64url'),
   WEB_PUSH_VAPID_PRIVATE_KEY:key.getPrivateKey().toString('base64url'),
   WEB_PUSH_VAPID_SUBJECT:'mailto:notifications@fxmyride.ca'});
  const config={production:true,url:'https://fxmyride.ca'};
  const client=createECDH('prime256v1');client.generateKeys();
  const subscription={action:'subscribe',endpoint:'https://web.push.apple.com/example-preferences-device',
   p256dh:client.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')};
  assert.equal(api('owner','POST',subscription,config).ok,true);
  api('owner','POST',{action:'set_preferences',request:true,customer:false},config);
  const requests=[];
  globalThis.fetch=async(url,options)=>{requests.push({url,options});return {ok:true,status:201};};
  await recordAdminNotification(db,config,{kind:'request',id:'new-lead',name:'Confidential Customer'});
  assert.equal(requests.length,1,'Selected lead must trigger exactly one push');
  await recordAdminNotification(db,config,{kind:'customer',id:'new-customer',name:'Confidential Customer'});
  assert.equal(requests.length,1,'Muted category must not send a push');
  const historical=db.prepare('SELECT kind,push_status FROM admin_notification_events ORDER BY created_at,id').all();
  assert.equal(historical.find(r=>r.kind==='request').push_status,'accepted');
  assert.equal(historical.find(r=>r.kind==='customer').push_status,'muted');
  api('owner','POST',{action:'set_preferences',request:false,customer:true},config);
  await recordAdminNotification(db,config,{kind:'customer',id:'another-customer'});
  assert.equal(requests.length,2,'Changing preferences takes effect without resubscribing');
  assert.equal(api('owner','GET',{},config).subscribed_devices,1,'Preferences do not unsubscribe the phone');
 }finally{
  globalThis.fetch=priorFetch;
  for(const key of names)if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];
 }
}));

test('Saved user choices appear in the correct UI, and My account no longer repeats the page heading',()=>{
 const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const client=file('public/admin-notifications.js'),styles=file('public/admin-notifications.css'),account=file('public/admin-batch3.js');
 assert.match(client,/set_preferences/);
 assert.match(client,/New leads & service requests/);
 assert.match(client,/New customer profiles/);
 assert.match(client,/fx-notify-history-card/);
 assert.match(client,/No phone connected/);
 assert.match(client,/Notification history/);
 assert.match(client,/aria-pressed/);
 assert.match(styles,/fx-notify-history-card/);
 assert.match(styles,/fx-notify-preferences/);
 // The phone viewport popover must never be offset left past the screen edge.
 assert.match(styles,/\.fx-notification-menu\{position:fixed/);
 assert.match(styles,/max-width:calc\(100vw - 24px\)/);
 assert.doesNotMatch(styles,/right:-80px/);
 assert.match(client,/const placeMenu=/);
 assert.match(client,/vpWidth-2\*gutter/);
 assert.match(client,/Math\.max\(vpLeft\+gutter,Math\.min\(/);
 assert.match(client,/menu\.style\.left=left/);
 assert.match(client,/visualViewport\?\.addEventListener\('resize'/);
 assert.doesNotMatch(account,/title\.append\(node\('h2','', 'My account'\)/);
 assert.match(account,/deduplicateSectionTitle/);
});
