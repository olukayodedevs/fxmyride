import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createECDH,randomBytes,hkdfSync,createDecipheriv} from 'node:crypto';
import {openDatabase} from '../src/db.mjs';
import {assertScheduleAllowed,hasCoverage,handleWorkspaceOperationsAPI,staffAvailabilityTimeZone} from '../src/workspace-operations.mjs';
import {handleAdminNotificationsAPI,recordAdminNotification,encryptPush} from '../src/admin-notifications.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const time=s=>Date.parse(s);
const fixture=async fn=>{
 const dir=mkdtempSync(join(tmpdir(),'fx-final16-')),db=openDatabase(dir);
 try{
  db.prepare("INSERT INTO users(id,username,name,password_hash,permissions,active,is_owner,created_at,record_scope) VALUES('owner','owner','Owner','unused','[]',1,1,1,'all')").run();
  db.prepare("INSERT INTO users(id,username,name,password_hash,permissions,active,is_owner,created_at,record_scope) VALUES('tech','technician','Technician','unused','[\"dispatch.view\"]',1,0,1,'assigned')").run();
  const owner=db.prepare("SELECT * FROM users WHERE id='owner'").get(),tech=db.prepare("SELECT * FROM users WHERE id='tech'").get();
  const audit=()=>{};
  return await fn({db,owner,tech,audit});
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
};
test('Recurring availability repeats indefinitely and blocks appointments outside local business hours',()=>fixture(({db,owner,audit})=>{
 assert.equal(staffAvailabilityTimeZone,'America/Toronto');
 const api=data=>handleWorkspaceOperationsAPI({db,user:owner,route:'staff-availability',method:'POST',data,audit});
 assert.equal(api({action:'save_weekly',user_id:'tech',weekday:1,start_time:'09:00',end_time:'17:00',start_date:'2026-11-02'}).ok,true);
 const onMonday={staffIds:['tech'],start:time('2026-11-09T15:00:00Z'),end:time('2026-11-09T16:00:00Z')};
 assert.equal(assertScheduleAllowed(db,onMonday).buffer_minutes,15);
 assert.equal(hasCoverage(db,'tech',time('2026-12-07T15:00:00Z'),time('2026-12-07T16:00:00Z')),true);
 assert.throws(()=>assertScheduleAllowed(db,{...onMonday,start:time('2026-11-10T15:00:00Z'),end:time('2026-11-10T16:00:00Z')}),{status:409});
 assert.throws(()=>api({action:'save_weekly',user_id:'tech',weekday:1,start_time:'10:00',end_time:'12:00',start_date:'2026-11-02'}),{status:409});
 assert.equal(handleWorkspaceOperationsAPI({db,user:owner,route:'staff-availability',method:'GET',audit}).weekly.length,1);
}));
test('Unavailability overrides recurring hours, while dated extra available shifts supplement them',()=>fixture(({db,owner,audit})=>{
 const api=data=>handleWorkspaceOperationsAPI({db,user:owner,route:'staff-availability',method:'POST',data,audit});
 api({action:'save_weekly',user_id:'tech',weekday:1,start_time:'09:00',end_time:'17:00',start_date:'2026-11-02'});
 api({action:'save',user_id:'tech',kind:'unavailable',start_at:time('2026-11-09T15:15:00Z'),end_at:time('2026-11-09T15:45:00Z')});
 assert.throws(()=>assertScheduleAllowed(db,{staffIds:['tech'],start:time('2026-11-09T15:00:00Z'),end:time('2026-11-09T16:00:00Z')}),{status:409});
 api({action:'save',user_id:'tech',kind:'available',start_at:time('2026-11-10T15:00:00Z'),end_at:time('2026-11-10T16:00:00Z')});
 assert.equal(hasCoverage(db,'tech',time('2026-11-10T15:00:00Z'),time('2026-11-10T16:00:00Z')),true);
}));
test('DST fall-back repeated hour is evaluated in actual UTC minutes and end-date is effective',()=>fixture(({db,owner,audit})=>{
 const api=data=>handleWorkspaceOperationsAPI({db,user:owner,route:'staff-availability',method:'POST',data,audit});
 const result=api({action:'save_weekly',user_id:'tech',weekday:0,start_time:'01:00',end_time:'02:00',start_date:'2026-10-01'});
 assert.equal(hasCoverage(db,'tech',time('2026-11-01T05:30:00Z'),time('2026-11-01T06:45:00Z')),true);
 assert.equal(hasCoverage(db,'tech',time('2026-11-01T06:30:00Z'),time('2026-11-01T07:15:00Z')),false);
 assert.equal(api({action:'end_weekly',id:result.id,end_date:'2026-11-01'}).ok,true);
 assert.equal(hasCoverage(db,'tech',time('2026-11-08T06:30:00Z'),time('2026-11-08T06:45:00Z')),false);
 assert.throws(()=>api({action:'save_weekly',user_id:'tech',weekday:0,start_time:'25:00',end_time:'26:00',start_date:'2026-01-01'}),{status:400});
 assert.throws(()=>api({action:'save_weekly',user_id:'tech',weekday:0,start_time:'09:00',end_time:'17:00',start_date:'2026-02-30'}),{status:400});
}));
test('Notifications store only metadata and never require a live login session to remain subscribed',async()=>fixture(async({db,owner,tech,audit})=>{
 const settings=handleAdminNotificationsAPI({db,user:owner,route:'admin-notifications',method:'GET',config:{production:false},audit});
 assert.equal(settings.push_configured,false);
 assert.equal(settings.subscribed_devices,0);
 assert.match(settings.notice,/offline or signed out/);
 await recordAdminNotification(db,{production:false},{kind:'request',id:'lead-16',name:'Private example',phone:'1234567890',service:'Tire'});
 await recordAdminNotification(db,{production:false},{kind:'request',id:'lead-16',name:'Private example',phone:'1234567890',service:'Tire'});
 const rows=db.prepare('SELECT * FROM admin_notification_events').all();
 assert.equal(rows.length,1);
 assert.equal(rows[0].record_id,'lead-16');
 assert.equal(rows[0].push_status,'not_configured');
 assert.equal(JSON.stringify(rows).includes('1234567890'),false);
 assert.throws(()=>handleAdminNotificationsAPI({db,user:tech,route:'admin-notifications',method:'GET',config:{production:false}}),{status:403});
}));
test('Web Push encryption uses RFC8291 aes128gcm records and decrypts with the subscriber key',()=>{
 const client=createECDH('prime256v1');client.generateKeys();
 const auth=randomBytes(16),sub={p256dh:client.getPublicKey().toString('base64url'),auth:auth.toString('base64url')},message='{"kind":"request","url":"/admin"}';
 const record=encryptPush(sub,message),salt=record.subarray(0,16),size=record.readUInt32BE(16),len=record[20],serverPublic=record.subarray(21,21+len);
 assert.equal(size,4096);assert.equal(len,65);
 const shared=client.computeSecret(serverPublic),info=Buffer.concat([Buffer.from('WebPush: info\0'),client.getPublicKey(),serverPublic]);
 const ikm=Buffer.from(hkdfSync('sha256',shared,auth,info,32));
 const cek=Buffer.from(hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16));
 const nonce=Buffer.from(hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12));
 const payload=record.subarray(21+len),decipher=createDecipheriv('aes-128-gcm',cek,nonce);
 decipher.setAuthTag(payload.subarray(-16));
 const plain=Buffer.concat([decipher.update(payload.subarray(0,-16)),decipher.final()]);
 assert.equal(plain.at(-1),2);
 assert.equal(plain.subarray(0,-1).toString(),message);
});
test('Push subscription API validates provider endpoints, ties devices to accounts and supports unsubscribe',()=>fixture(({db,owner,audit})=>{
 const client=createECDH('prime256v1');client.generateKeys();
 const signing=createECDH('prime256v1');signing.generateKeys();
 const before=Object.fromEntries(['EXTERNAL_ACTIONS_AUTHORIZED','PUSH_ALERTS_ENABLED','WEB_PUSH_VAPID_PUBLIC_KEY','WEB_PUSH_VAPID_PRIVATE_KEY','WEB_PUSH_VAPID_SUBJECT'].map(k=>[k,process.env[k]]));
 Object.assign(process.env,{EXTERNAL_ACTIONS_AUTHORIZED:'true',PUSH_ALERTS_ENABLED:'true',WEB_PUSH_VAPID_PUBLIC_KEY:signing.getPublicKey().toString('base64url'),WEB_PUSH_VAPID_PRIVATE_KEY:signing.getPrivateKey().toString('base64url'),WEB_PUSH_VAPID_SUBJECT:'mailto:admin@fxmyride.com'});
 try{
  const base={db,user:owner,route:'admin-notifications',method:'POST',config:{production:true,url:'https://fxmyride.com'},audit};
  const values={action:'subscribe',endpoint:'https://fcm.googleapis.com/fcm/send/example',p256dh:client.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')};
  assert.throws(()=>handleAdminNotificationsAPI({...base,data:{...values,endpoint:'https://127.0.0.1/secret'}}),{status:400});
  assert.equal(handleAdminNotificationsAPI({...base,data:values}).ok,true);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM admin_push_subscriptions').get().n,1);
  assert.equal(handleAdminNotificationsAPI({...base,data:{action:'unsubscribe',endpoint:values.endpoint}}).ok,true);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM admin_push_subscriptions').get().n,0);
 }finally{for(const [k,v] of Object.entries(before))if(v===undefined)delete process.env[k];else process.env[k]=v;}
}));
test('Final completion integrates HTTPS web app, owner-controlled channels and invitation safety',()=>{
 const app=read('src/app.mjs'),pages=read('src/pages.mjs'),client=read('public/admin-notifications.js'),worker=read('public/admin-sw.js'),manager=read('public/business-manager.js'),manifest=JSON.parse(read('public/admin.webmanifest'));
 for(const file of [client,worker,manager])assert.doesNotThrow(()=>new Function(file));
 assert.match(app,/recordAdminNotification\(db,config,\{kind:'request'/);
 assert.match(app,/recordAdminNotification\(db,config,\{kind:'customer'/);
 assert.match(app,/STAFF_INVITE_EMAIL_ENABLED/);
 assert.match(app,/new URL\('\/staff-invitation\/'/);
 assert.match(pages,/\/admin.webmanifest/);
 assert.match(pages,/\/admin-notifications.js/);
 assert.match(pages,/\/admin-notifications.css/);
 assert.match(worker,/self\.addEventListener\('push'/);
 assert.match(worker,/sign in to view the details securely/i);
 assert.doesNotMatch(worker,/phone|email|notes|customer\.name/);
 assert.match(client,/Notification\.requestPermission\(\)/);
 assert.match(client,/pushManager\.subscribe/);
 assert.match(client,/offline or signed out/);
 assert.equal(manifest.start_url,'/admin');
 assert.equal(manifest.display,'standalone');
});
