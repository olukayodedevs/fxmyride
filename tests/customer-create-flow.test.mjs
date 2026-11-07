import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {openDatabase} from '../src/db.mjs';
import {createApp} from '../src/app.mjs';
import {config as defaults} from '../src/config.mjs';
import {hashPassword} from '../src/security.mjs';
import {adminPage} from '../src/pages.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('customer creation uses a short dialog; profile navigation is not an onboarding wizard',()=>{
 const code=read('public/customer-create-flow.js');
 const admin=read('public/admin.js');
 const page=read('src/pages.mjs');
 assert.match(code,/document\.createElement\('dialog'\)/);
 assert.match(code,/\.showModal\(\)/);
 assert.match(code,/Save customer/);
 assert.match(code,/Customer saved/);
 assert.match(code,/Open customer profile/);
 assert.match(code,/Discard the unsaved customer details/);
 assert.match(code,/More details/);
 assert.match(code,/openFromRequest/);
 assert.match(admin,/crm-profile-tabs/);
 assert.match(admin,/crm-profile-edit/);
 assert.match(admin,/window\.FxCustomerCreate\.openFromRequest/);
 assert.match(admin,/window\.FxCustomerCreate\.open\(\)/);
 assert.doesNotMatch(admin,/Save & continue to vehicle/);
 assert.doesNotMatch(admin,/Continue to vehicle/);
 assert.match(page,/customer-create-flow\.js/);
 assert.match(page,/customer-create-flow\.css/);
 const html=adminPage();
 assert.match(html,/customer-create-flow\.js/);
});

test('new customer has a clear end and request import preserves the original lead',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'fx-customer-flow-'));
 const db=openDatabase(dir),password='Example long secure password 1234';
 const config={...defaults,dataDir:dir,port:0,passwordHash:hashPassword(password),sessionSecret:'c'.repeat(96),production:false};
 const server=createApp({db,config});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 let cookie='';
 const request=(url,payload)=>fetch(base+url,{method:payload?'POST':'GET',headers:{origin:base,'Content-Type':'application/json',cookie},...(payload?{body:JSON.stringify(payload)}:{})});
 try{
  const login=await request('/api/login',{username:'owner',password});
  assert.equal(login.status,200);
  cookie=login.headers.get('set-cookie').split(';')[0];

  const customer=await request('/api/admin/crm',{action:'customer',name:'New Customer',phone:'519-555-8199',email:'new@example.com'});
  assert.equal(customer.status,200,await customer.clone().text());
  const customerId=(await customer.json()).id;
  assert.equal(db.prepare('SELECT name FROM customers WHERE id=?').get(customerId).name,'New Customer');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM work_orders WHERE customer_id=?').get(customerId).n,0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM bookings').get().n,0);

  const leadId=randomUUID();
  const lead={id:leadId,name:'Jane Request',phone:'519-555-0123',service:'Tire',email:'jane@example.com',city:'Waterloo',website:''};
  const created=await request('/api/leads',lead);
  assert.equal(created.status,201,await created.clone().text());
  const importPayload={action:'create_customer_from_request',lead_id:leadId,name:'Jane Confirmed',phone:lead.phone,email:lead.email,city:'Kitchener',address:'77 King Street',postal_code:'N2J 2B1',notes:'Use side door'};
  const imported=await request('/api/admin/crm',importPayload);
  assert.equal(imported.status,200,await imported.clone().text());
  const result=await imported.json();
  const saved=db.prepare('SELECT * FROM customers WHERE id=?').get(result.customer_id);
  assert.equal(saved.name,'Jane Confirmed');
  assert.equal(saved.address,'77 King Street');
  assert.equal(saved.postal_code,'N2J 2B1');
  assert.equal(saved.city,'Kitchener');
  assert.match(saved.notes,/Use side door/);
  assert.equal(db.prepare('SELECT name FROM leads WHERE id=?').get(leadId).name,'Jane Request','Original service request is not overwritten');
  const job=db.prepare('SELECT * FROM work_orders WHERE lead_id=?').get(leadId);
  assert.equal(job.customer_id,saved.id);
  assert.equal(job.status,'draft');
  assert.equal(job.booking_id,null,'Import does not force scheduling');
  const again=await request('/api/admin/crm',importPayload);
  assert.equal(again.status,200);
  assert.equal((await again.json()).existing,true);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM work_orders WHERE lead_id=?').get(leadId).n,1);

  const invalid=await request('/api/admin/crm',{...importPayload,lead_id:randomUUID()});
  assert.equal(invalid.status,404);
 }finally{
  await new Promise(resolve=>server.close(resolve));db.close();rmSync(dir,{recursive:true,force:true});
 }
});
