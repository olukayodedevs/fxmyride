import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {randomUUID,createHmac} from 'node:crypto';
import {openDatabase} from '../src/db.mjs';
import {adminAPI} from '../src/admin-api.mjs';
import {hashPassword} from '../src/security.mjs';
import {getInvoiceDocument} from '../src/financial-documents.mjs';
import {registerEventRequest,quoteService} from '../src/commercial-events.mjs';
import {verifyIntegrationWebhook} from '../src/automation-platform.mjs';
import {createApp} from '../src/app.mjs';

const password='Isolated test password 123',hash=hashPassword(password);
async function fixture(fn){
 const dir=mkdtempSync('/tmp/fx-platform-'),db=openDatabase(dir);
 db.prepare("INSERT INTO users(id,username,name,password_hash,is_owner,created_at) VALUES('owner','owner','Owner',?,1,1)").run(hash);
 const owner=db.prepare("SELECT * FROM users WHERE id='owner'").get(),config={dataDir:dir,backupRoot:dir+'/backups',backupEncryptionKey:'ab'.repeat(32)};
 const api=(route,data,query={},user=owner)=>adminAPI(db,user,route,data?'POST':'GET',data||{},new URLSearchParams(query),config);
 const customer=()=>api('crm',{action:'customer',name:'Test Customer',email:'test@example.invalid',phone:'5195550199'}).id;
 const job=c=>api('crm',{action:'order',customer_id:c,title:'Tire change'}).id;
 try{await fn({db,dir,api,owner,config,customer,job});}finally{db.close();rmSync(dir,{recursive:true,force:true});}
}

test('issued documents regenerate unchanged after cache expiry and customer edits; credits preserve evidence',()=>fixture(({db,api,customer,job})=>{
 const c=customer(),j=job(c),id=api('finance',{action:'invoice_direct',work_order_id:j,lines:[{description:'Changeover',quantity:1,unit_cents:10000}],tax_rate:.13}).id;
 api('finance',{action:'invoice_issue',id});
 const first=getInvoiceDocument(db,id,{userId:'owner',download:true});
 assert.equal(first.invoice.total_cents,11300);assert.equal(first.issued,true);
 db.prepare('UPDATE customers SET name=? WHERE id=?').run('Changed Name',c);
 db.prepare('UPDATE invoice_pdf_cache SET expires_at=1 WHERE invoice_id=?').run(id);
 const regenerated=getInvoiceDocument(db,id,{userId:'owner',download:true});
 assert.equal(regenerated.regenerated,true);assert.deepEqual(first.pdf,regenerated.pdf);
 assert.throws(()=>db.prepare('UPDATE invoices SET total_cents=1 WHERE id=?').run(id),/immutable/);
 assert.throws(()=>api('finance',{action:'invoice_status',id,status:'draft'}),{status:409});
 api('finance',{action:'credit_note',invoice_id:id,amount_cents:1130,reason:'Approved adjustment',idempotency_key:'credit-one'});
 assert.equal(api('finance').invoices[0].balance_cents,10170);
 assert.throws(()=>api('finance',{action:'payment',invoice_id:id,amount_cents:11300,provider:'cash'}));
 assert.ok(api('documents',null,{id}).events.some(e=>e.action==='document.downloaded'));
}));

test('module permissions, finance redaction and assigned-record boundaries are enforced through dispatcher',()=>fixture(({db,api,customer,job})=>{
 const c=customer(),j=job(c),c2=customer(),j2=job(c2);
 const staff=p=>({id:'limited',active:1,is_owner:0,permissions:JSON.stringify(p)});
 const inv=staff(['inventory.manage']);assert.ok(api('operations',{action:'inventory_item',sku:'PART',name:'Part',quantity:2,reorder_level:1,unit_cost_cents:100},{},inv).id);
 for(const route of ['governance','roles','documents','finance','backups','exports','privacy','catalogue','event-operations','growth','automations','integrations','analytics','system-health'])assert.throws(()=>api(route,null,{},staff([])),{status:403},route);
 api('finance',{action:'invoice_direct',work_order_id:j,lines:[{description:'Service',quantity:1,unit_cents:100}],tax_rate:0});
 assert.equal(api('service-history',null,{customer_id:c},staff(['leads.view'])).invoices.length,0);
 db.prepare("INSERT INTO users(id,username,name,password_hash,permissions,record_scope,created_at) VALUES('limited','limited','Limited',?,'[\"leads.view\",\"leads.edit\"]','assigned',1)").run(hash);
 db.prepare('INSERT INTO job_assignments(id,work_order_id,user_id,created_at) VALUES(?,?,?,1)').run(randomUUID(),j,'limited');
 const scoped=db.prepare("SELECT * FROM users WHERE id='limited'").get();
 assert.deepEqual(api('crm',null,{},scoped).orders.map(r=>r.id),[j]);
 assert.throws(()=>api('crm',{action:'job_progress',id:j2,status:'cancelled'},{},scoped),{status:403});
 assert.throws(()=>api('exports',null,{},scoped),{status:403});
}));

test('schedule buffers, staff availability and required completion checklist are operational',()=>fixture(({api,customer,job})=>{
 const c=customer(),a=job(c),b=job(c),start=Date.now()+86400000;
 api('crm',{action:'schedule',id:a,start_at:start,end_at:start+3600000});
 assert.throws(()=>api('crm',{action:'schedule',id:b,start_at:start+3600000,end_at:start+7200000}),{status:409});
 api('business-preferences',{group:'jobs',values:{require_completion_notes:true,require_completion_checklist:true}});
 assert.throws(()=>api('crm',{action:'job_progress',id:a,status:'completed',notes:'Done'}),{status:409});
 const item=api('job-checklists',{action:'add',work_order_id:a,label:'Torque checked',required:true});
 api('job-checklists',{action:'complete',work_order_id:a,id:item.id,completed:true});
 assert.equal(api('crm',{action:'job_progress',id:a,status:'completed',notes:'Torque verified'}).status,'completed');
}));

test('catalogue prices, eligibility, promotions and financial quotes use integer cents',()=>fixture(({api,db,customer,job})=>{
 const service=api('catalogue',{action:'save_service',service:{slug:'on-rim',name:'On rim',eligibility:{makes:['Ford']}}});
 api('catalogue',{action:'save_price',service_id:service.id,labour_cents:6000,materials_cents:1000,labour_cost_cents:2000,materials_cost_cents:500,tax_rate_bps:1300,effective_from:1});
 assert.throws(()=>quoteService(db,{service_id:service.id,vehicle:{make:'Honda'}}),{status:409});
 const q=quoteService(db,{service_id:service.id,vehicle:{make:'Ford'}});assert.equal(q.total_cents,7910);assert.equal(q.margin_cents,4500);
 api('catalogue',{action:'save_promotion',code:'WINTER',kind:'percent',amount:1000,starts_at:1,ends_at:Date.now()+86400000});
 assert.equal(quoteService(db,{service_id:service.id,vehicle:{make:'Ford'},promotion_code:'WINTER'}).total_cents,7119);
}));

test('event capacity waitlists requests and conversion never confirms appointments',()=>fixture(({db,api})=>{
 const date=new Date(Date.now()+10*86400000).toISOString().slice(0,10),event={slug:'test-building',name:'Test Building',serviceDate:date,deadline:date,price:40,capacity:1,open:true};
 api('event-operations',{action:'save_event',event,waitlist_enabled:true});
 const register=n=>{const id=randomUUID();db.prepare('INSERT INTO leads(id,name,phone,service,created_at) VALUES(?,?,?,?,?)').run(id,'Resident '+n,'519555010'+n,'Tire',Date.now());return registerEventRequest(db,event,{id,name:'Resident '+n,phone:'519555010'+n,unit:String(n),year:'2020',make:'Ford',model:'Fusion',choice:'on-rim',consent:true});};
 const first=register(1),second=register(2);assert.equal(first.status,'pending');assert.equal(second.status,'waitlisted');
 const converted=api('event-operations',{action:'convert',id:first.id});assert.equal(converted.appointment_confirmed,false);
 assert.equal(db.prepare('SELECT status,booking_id FROM work_orders WHERE id=?').get(converted.id).status,'draft');
 assert.equal(db.prepare('SELECT count(*) n FROM bookings').get().n,0);
 assert.throws(()=>api('event-operations',{action:'registration_status',id:second.id,status:'accepted'}),{status:409});
}));

test('encrypted backups verify restoration and exports exclude credentials',()=>fixture(async({db,dir,api,customer})=>{
 customer();mkdirSync(dir+'/uploads');writeFileSync(dir+'/uploads/test.txt','isolated media');
 const backup=await api('backups',{action:'create'});assert.ok(backup.id);
 const restored=await api('backups',{action:'verify_restore',id:backup.id});assert.ok(restored.verified_at);
 const status=api('backups');assert.equal(status.history[0].status,'verified');
 const raw=readFileSync(dir+'/backups/'+status.history[0].filename);assert.equal(raw.includes(Buffer.from('Test Customer')),false);
 const exported=api('exports',{modules:['customers'],ttl_seconds:60});
 const downloaded=api('exports',null,{action:'download',id:exported.id,token:exported.token});assert.equal(downloaded.records.customers.length,1);
 assert.doesNotMatch(JSON.stringify(downloaded),/password_hash|totp_secret|sessionSecret|backupEncryptionKey/);
 assert.throws(()=>api('exports',null,{action:'download',id:exported.id,token:'0'.repeat(64)}),{status:404});
}));

test('signed integration envelopes reject forgery and deduplicate without external actions',()=>fixture(({db,api})=>{
 api('integrations',{action:'save',provider:'stripe',enabled:true,environment:'sandbox',label:'Test gateway'});
 const secret='test gateway secret '.repeat(3),config={integrationSecrets:{stripe:{webhook:secret}}},timestamp=String(Math.floor(Date.now()/1000)),rawBody=Buffer.from('{"id":"event-1","type":"invoice.test"}');
 // Environment keys are server-only; never stored or returned by the Integration Centre.
 const previous=process.env.STRIPE_WEBHOOK_SECRET;process.env.STRIPE_WEBHOOK_SECRET=secret;
 try{const signature='sha256='+createHmac('sha256',secret).update(timestamp+'.').update(rawBody).digest('hex');
 assert.throws(()=>verifyIntegrationWebhook(db,'stripe',{rawBody,timestamp,signature:'sha256='+'0'.repeat(64)},config),{status:401});
 const first=verifyIntegrationWebhook(db,'stripe',{rawBody,timestamp,signature},config);assert.equal(first.external_actions_executed,false);
 assert.equal(verifyIntegrationWebhook(db,'stripe',{rawBody,timestamp,signature},config).duplicate,true);
 }finally{if(previous===undefined)delete process.env.STRIPE_WEBHOOK_SECRET;else process.env.STRIPE_WEBHOOK_SECRET=previous;}
}));

test('HTTP exposes new authenticated routes and preserves public pages',async()=>{
 const dir=mkdtempSync('/tmp/fx-http-'),db=openDatabase(dir),config={dataDir:dir,passwordHash:hash,sessionSecret:'test'.repeat(16),production:false,port:3000,url:'http://localhost:3000',trustedProxyIps:[]};
 const server=createApp({db,config});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 try{
  const logged=await fetch(base+'/api/login',{method:'POST',headers:{Origin:config.url,'Content-Type':'application/json'},body:JSON.stringify({username:'owner',password})});assert.equal(logged.status,200);const cookie=logged.headers.get('set-cookie').split(';')[0];
  for(const route of ['governance','documents','backups','catalogue','event-operations','blog-editorial','integrations','analytics','system-health']){const response=await fetch(base+'/api/admin/'+route,{headers:{cookie}});assert.equal(response.status,200,route+': '+await response.text());}
  assert.equal((await fetch(base+'/api/admin/documents')).status,401);
  for(const route of ['/','/services','/blog','/collegeview-commons'])assert.equal((await fetch(base+route)).status,200,route);
 }finally{await new Promise(resolve=>server.close(resolve));rmSync(dir,{recursive:true,force:true});}
});

test('credit-note PDFs require login and valid IDs, and preserve issued financial evidence',async()=>{
 const dir=mkdtempSync('/tmp/fx-credit-http-'),db=openDatabase(dir),config={dataDir:dir,passwordHash:hash,sessionSecret:'test'.repeat(16),production:false,port:3000,url:'http://localhost:3000',trustedProxyIps:[]};
 const server=createApp({db,config});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 try{
  const login=await fetch(base+'/api/login',{method:'POST',headers:{Origin:config.url,'Content-Type':'application/json'},body:JSON.stringify({username:'owner',password})});
  assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
  const unauth=await fetch(base+'/api/admin/credit-note-pdf?id='+randomUUID());assert.equal(unauth.status,401);
  assert.equal((await fetch(base+'/api/admin/credit-note-pdf?id=invalid',{headers:{cookie}})).status,400);
  const api=(route,data)=>adminAPI(db,db.prepare("SELECT * FROM users WHERE id='owner'").get(),route,'POST',data,new URLSearchParams(),config);
  const customer=api('crm',{action:'customer',name:'PDF Customer',phone:'5195550188'}).id;
  const job=api('crm',{action:'order',customer_id:customer,title:'PDF credit test'}).id;
  const invoice=api('finance',{action:'invoice_direct',work_order_id:job,lines:[{description:'Service',quantity:1,unit_cents:10000}]}).id;
  api('finance',{action:'invoice_issue',id:invoice});
  const credit=api('finance',{action:'credit_note',invoice_id:invoice,amount_cents:1130,reason:'Credit document test',idempotency_key:'pdf-credit-test'});
  const response=await fetch(base+'/api/admin/credit-note-pdf?id='+credit.id+'&download=1',{headers:{cookie}});
  assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/^application\/pdf(?:;|$)/);
  assert.match(response.headers.get('content-disposition'),/^attachment;/);
  const bytes=Buffer.from(await response.arrayBuffer());assert.equal(bytes.subarray(0,4).toString(),'%PDF');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM financial_document_events WHERE action='credit_note.downloaded'").get().n,1);
 }finally{await new Promise(resolve=>server.close(resolve));rmSync(dir,{recursive:true,force:true});}
});

test('job events create consent-checked drafts once and withdrawal blocks approval',()=>fixture(({db,api,customer,job})=>{
 const c=customer(),j=job(c),now=Date.now();
 db.prepare("INSERT INTO message_templates(id,name,channel,subject,body,created_at,updated_at) VALUES('safe-test','Safe test','email','Service update','Thank you for choosing FxMyRide.',?,?)").run(now,now);
 api('automations',{action:'save_rule',name:'After service',trigger_kind:'job_completed',channel:'email',template_id:'safe-test',enabled:true,approval_required:true,quiet_start:0,quiet_end:0});
 api('automations',{action:'consent',customer_id:c,channel:'email',purpose:'transactional',status:'granted',source:'Test fixture',evidence:'Customer explicitly requested service updates.'});
 api('crm',{action:'schedule',id:j,start_at:now+86400000,end_at:now+90000000});
 const originalFetch=globalThis.fetch;globalThis.fetch=()=>{throw Error('Unexpected external network action');};
 try{api('crm',{action:'job_progress',id:j,status:'completed',notes:'Completed'});api('crm',{action:'job_progress',id:j,status:'completed',notes:'Rechecked'});}finally{globalThis.fetch=originalFetch;}
 const data=api('automations');assert.equal(data.runs.length,1);assert.equal(data.runs[0].status,'draft');
 assert.equal(db.prepare('SELECT status FROM notification_outbox WHERE id=?').get(data.runs[0].outbox_id).status,'draft');
 api('automations',{action:'consent',customer_id:c,channel:'email',purpose:'transactional',status:'withdrawn',source:'Customer request'});
 assert.throws(()=>api('automations',{action:'approve_run',id:data.runs[0].id}));
 assert.equal(api('automations').runs[0].status,'blocked');
}));

test('privacy applies atomically, expires multiple review tokens and respects holds',()=>fixture(({db,api,customer,job})=>{
 const c=customer(),a=job(c),b=job(c);db.prepare("UPDATE work_orders SET status='completed' WHERE customer_id=?").run(c);
 const first=api('review-requests',{action:'create',work_order_id:a,consent:true});api('review-requests',{action:'create',work_order_id:b,consent:true});
 const hold=api('privacy',{action:'hold_create',customer_id:c,reason:'Pending review'});
 const request=api('privacy',{action:'request',customer_id:c,kind:'anonymize',reason:'Verified customer request'});
 const apply={action:'apply',request_id:request.id,confirm:c,approval_password:password};
 assert.throws(()=>api('privacy',apply),{status:409});
 api('privacy',{action:'hold_release',id:hold.id,approval_password:password});
 assert.equal(api('privacy',apply).ok,true);
 assert.equal(db.prepare('SELECT email FROM customers WHERE id=?').get(c).email,'');
 assert.equal(db.prepare('SELECT count(*) n FROM review_requests WHERE customer_id=? AND revoked_at IS NOT NULL').get(c).n,2);
 assert.equal(db.prepare('SELECT count(*) n FROM work_orders WHERE customer_id=?').get(c).n,2);
}));

test('legacy issued invoices are snapshotted on additive migration and survive reopen',async()=>{
 const dir=mkdtempSync('/tmp/fx-migration-');let db=openDatabase(dir);
 try{db.prepare("INSERT INTO customers(id,name,created_at,updated_at) VALUES('legacy','Legacy customer',1,1)").run();
 db.prepare("INSERT INTO invoices(id,customer_id,status,lines_json,total_cents,subtotal_cents,created_at,updated_at) VALUES('legacy-invoice','legacy','sent','[]',500,500,1,1)").run();
 db.prepare("DELETE FROM migrations WHERE name='financial-documents-v1'").run();db.close();db=openDatabase(dir);
 assert.equal(db.prepare("SELECT origin FROM financial_invoice_snapshots WHERE invoice_id='legacy-invoice'").get().origin,'legacy_import');
 assert.equal(db.prepare("SELECT name FROM customers WHERE id='legacy'").get().name,'Legacy customer');
 assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
 db.close();db=openDatabase(dir);assert.equal(db.prepare('SELECT count(*) n FROM financial_invoice_snapshots').get().n,1);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});

test('editorial autosave recovery is private and supports new unsaved articles',()=>fixture(({db,api,owner})=>{
 const saved=api('blog-editorial',{action:'autosave',draft_key:'new-article-recovery',content:{title:'Recovered title',body:'<p>Recovered text</p>',slug:'recovered-title'}});
 assert.equal(saved.ok,true);
 const result=adminAPI(db,owner,'blog-editorial','GET',{},new URLSearchParams({draft_key:'new-article-recovery'}),{});
 assert.equal(result.content.title,'Recovered title');
 assert.equal(result.post_id,null);
 assert.equal(result.current_version,0);
 assert.throws(()=>adminAPI(db,owner,'blog-editorial','GET',{},new URLSearchParams({draft_key:'../unsafe'}),{}),{status:400});
});

