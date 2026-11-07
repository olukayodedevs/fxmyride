import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openDatabase} from '../src/db.mjs';
import {createApp} from '../src/app.mjs';
import {config as defaults} from '../src/config.mjs';
import {hashPassword,describeSessionDevice} from '../src/security.mjs';
import {handleAdminNotificationsAPI} from '../src/admin-notifications.mjs';

test('device descriptions show verified device type without inventing city locations',()=>{
 const iphone=describeSessionDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1','192.168.2.24');
 assert.equal(iphone.device_kind,'phone');
 assert.match(iphone.device_name,/iPhone.*Safari/);
 assert.match(iphone.location_label,/Local network.*city unavailable/);
 const pc=describeSessionDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0','203.0.113.21');
 assert.equal(pc.device_kind,'computer');
 assert.match(pc.device_name,/Windows computer.*Chrome/);
 assert.equal(pc.location_label,'Location unavailable');
 assert.doesNotMatch(JSON.stringify(pc),/203\.0\.113\.21/);
});

test('admin login accepts a linked email, records device metadata, and preserves privacy',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'fx-feature1-login-'));
 const db=openDatabase(dir),password='A secure example account password 1234';
 const config={...defaults,dataDir:dir,port:0,passwordHash:hashPassword(password),sessionSecret:'a'.repeat(96),production:false};
 const server=createApp({db,config});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 const call=(route,body,cookie='',agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1')=>fetch(url+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',origin:url,cookie,'User-Agent':agent},...(body?{body:JSON.stringify(body)}:{})});
 try{
  const loginHtml=await (await call('/admin')).text();
  assert.match(loginHtml,/id="fx-login-identity"/);
  assert.match(loginHtml,/Username or email address/);
  assert.doesNotMatch(loginHtml,/value="owner"/);
  assert.match(loginHtml,/autocomplete="current-password"/);
  assert.match(loginHtml,/id="fx-login-remember"/);
  assert.equal((await call('/admin-login.css')).status,200);
  assert.equal((await call('/api/login',{username:'',password})).status,401);
  const first=await call('/api/login',{username:'owner',password});
  assert.equal(first.status,200);
  const cookie=first.headers.get('set-cookie').split(';')[0];
  const emailSave=await call('/api/admin/account',{action:'profile',email:'Owner@example.com',password},cookie);
  assert.equal(emailSave.status,200,await emailSave.clone().text());
  assert.equal(db.prepare("SELECT email FROM users WHERE id='owner'").get().email,'owner@example.com');
  const ownerPage=await (await call('/admin',null,cookie)).text();
  assert.match(ownerPage,/aria-label="Sign out" title="Sign out"/);
  assert.match(ownerPage,/id="logout"/);
  const second=await call('/api/login',{username:'OWNER@EXAMPLE.COM',password});
  assert.equal(second.status,200,await second.clone().text());
  const session=db.prepare("SELECT device_name,device_kind,location_label FROM sessions WHERE user_id='owner' ORDER BY created_at DESC LIMIT 1").get();
  assert.equal(session.device_kind,'phone');
  assert.match(session.device_name,/iPhone/);
  const secondCookie=second.headers.get('set-cookie').split(';')[0];
  const sessions=await call('/api/admin/sessions',null,secondCookie);
  assert.equal(sessions.status,200,await sessions.clone().text());
  const rows=await sessions.json();
  assert.ok(rows.some(row=>row.device_kind==='phone'&&row.device_name.includes('iPhone')));
  const me=await (await call('/api/admin/me',null,secondCookie)).json();
  assert.equal(me.user.email,'owner@example.com');
  const badEmail=await call('/api/admin/account',{action:'profile',email:'not-an-email',password},secondCookie);
  assert.equal(badEmail.status,400);
  assert.equal(db.prepare("SELECT email FROM users WHERE id='owner'").get().email,'owner@example.com');
 }finally{
  await new Promise(resolve=>server.close(resolve));
  rmSync(dir,{recursive:true,force:true});
 }
});

test('production push settings identify absent VAPID setup without exposing secrets',()=>{
 const dir=mkdtempSync(join(tmpdir(),'fx-feature1-push-')),db=openDatabase(dir);
 try{
  const user={id:'owner',is_owner:1,active:1,permissions:'[]',record_scope:'all'};
  db.prepare("INSERT INTO users(id,username,name,password_hash,is_owner,created_at) VALUES('owner','owner','Owner','none',1,1)").run();
  const setting=handleAdminNotificationsAPI({db,user,route:'admin-notifications',method:'GET',config:{production:false,url:'http://localhost:3000'}});
  assert.equal(setting.push_configured,false);
  assert.ok(setting.push_setup_issues.length>0);
  assert.ok(setting.push_setup_issues.some(v=>/HTTPS/.test(v)));
  assert.doesNotMatch(JSON.stringify(setting.push_setup_issues),/PRIVATE_KEY=\w+/);
  const client=readFileSync(new URL('../public/admin-notifications.js',import.meta.url),'utf8');
  assert.match(client,/push_setup_issues/);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
