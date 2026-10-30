import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../src/db.mjs';
import {adminAPI} from '../src/admin-api.mjs';

const owner={id:'owner',username:'owner',name:'Owner',is_owner:1,permissions:'[]',active:1};
const staff={id:'staff',username:'staff',name:'Staff',is_owner:0,permissions:'[]',active:1};
function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'fxmyride-operations-'));
 const db=openDatabase(dir);
 const api=(route,method='GET',data={},params={})=>adminAPI(db,owner,route,method,data,new URLSearchParams(params),{});
 try{
  db.prepare("INSERT INTO users(id,username,name,password_hash,is_owner,created_at) VALUES('owner','owner','Owner','test',1,1)").run();
  return fn({db,api});
 } finally {db.close();rmSync(dir,{recursive:true,force:true});}
}
const customer={action:'customer',name:'Sample Customer',phone:'5195551234',email:'sample@example.com',address:'123 Test Street',city:'Kitchener',postal_code:'N2G 1A1'};
const vehicle=id=>({action:'vehicle',customer_id:id,year:'2020',make:'Toyota',model:'Corolla',plate:'TEST123'});
const order=(id,vid)=>({action:'order',customer_id:id,vehicle_id:vid,title:'Seasonal tire change',description:'Four wheels'});
test('customer, vehicle and work order are linked in service history',()=>{
 fixture(({api})=>{
  const customerId=api('crm','POST',customer).id;
  const vehicleId=api('crm','POST',vehicle(customerId)).id;
  const jobId=api('crm','POST',order(customerId,vehicleId)).id;
  const history=api('service-history','GET',{}, {customer_id:customerId});
  assert.equal(history.customer.id,customerId);
  assert.equal(history.vehicles[0].id,vehicleId);
  assert.equal(history.orders[0].id,jobId);
  assert.equal(history.invoices.length,0);
 });
});
test('service history requires permission and a valid customer',()=>{
 fixture(({db,api})=>{
  const id=api('crm','POST',customer).id;
  assert.throws(()=>adminAPI(db,staff,'service-history','GET',{},new URLSearchParams({customer_id:id}),{}),{status:403});
  assert.throws(()=>api('service-history','GET',{}, {customer_id:'not-found'}),{status:404});
  assert.throws(()=>api('service-history','POST',{}, {customer_id:id}),{status:405});
 });
});
test('archived and trashed customers cannot receive new vehicles or jobs',()=>{
 fixture(({api})=>{
  const id=api('crm','POST',customer).id;
  api('crm','POST',{action:'bulk_archive_customers',ids:[id]});
  assert.throws(()=>api('crm','POST',vehicle(id)),{status:404});
  assert.throws(()=>api('crm','POST',order(id,null)),{status:404});
  api('crm','POST',{action:'bulk_restore_customers',ids:[id]});
  assert.ok(api('crm','POST',vehicle(id)).id);
  api('crm','POST',{action:'bulk_trash_customers',ids:[id]});
  assert.throws(()=>api('service-history','GET',{}, {customer_id:id}),{status:404});
 });
});
test('work order cannot attach another customer vehicle',()=>{
 fixture(({api})=>{
  const a=api('crm','POST',{...customer,name:'First Customer'}).id;
  const b=api('crm','POST',{...customer,name:'Second Customer'}).id;
  const v=api('crm','POST',vehicle(a)).id;
  assert.throws(()=>api('crm','POST',order(b,v)),{status:400});
 });
});
test('job scheduling rejects overlapping bookings without overwriting the first',()=>{
 fixture(({api,db})=>{
  const id=api('crm','POST',customer).id;
  const first=api('crm','POST',order(id,null)).id;
  const second=api('crm','POST',{...order(id,null),title:'Second job'}).id;
  const start=Date.now()+86400000,end=start+3600000;
  const scheduled=api('crm','POST',{action:'schedule',id:first,start_at:start,end_at:end});
  assert.ok(scheduled.booking_id);
  assert.throws(()=>api('crm','POST',{action:'schedule',id:second,start_at:start+1000,end_at:end+1000}),{status:409});
  assert.equal(db.prepare('SELECT count(*) AS n FROM bookings').get().n,1);
  assert.equal(db.prepare('SELECT status FROM work_orders WHERE id=?').get(second).status,'draft');
 });
});
test('assignments require an active staff account',()=>{
 fixture(({api,db})=>{
  const id=api('crm','POST',customer).id;
  const job=api('crm','POST',order(id,null)).id;
  db.prepare("INSERT INTO users(id,username,name,password_hash,active,created_at) VALUES('tech','tech','Technician','test',1,1)").run();
  api('crm','POST',{action:'assign',id:job,user_id:'tech'});
  api('crm','POST',{action:'assign',id:job,user_id:'tech'});
  assert.equal(db.prepare('SELECT count(*) AS n FROM job_assignments WHERE work_order_id=?').get(job).n,1);
  db.prepare("UPDATE users SET active=0 WHERE id='tech'").run();
  assert.throws(()=>api('crm','POST',{action:'assign',id:job,user_id:'tech'}),{status:400});
  api('crm','POST',{action:'unassign',id:job,user_id:'tech'});
  assert.equal(db.prepare('SELECT count(*) AS n FROM job_assignments WHERE work_order_id=?').get(job).n,0);
 });
});

test('job progress requires a calendar booking before work starts',()=>{
 fixture(({api})=>{
  const customerId=api('crm','POST',customer).id;
  const jobId=api('crm','POST',order(customerId,null)).id;
  assert.throws(()=>api('crm','POST',{action:'job_progress',id:jobId,status:'in_progress',notes:'Arrived'}),{status:409});
  assert.throws(()=>api('crm','POST',{action:'job_progress',id:jobId,status:'completed'}),{status:409});
 });
});
test('schedule, reschedule, complete and preserve service notes',()=>{
 fixture(({api,db})=>{
  const customerId=api('crm','POST',customer).id;
  const jobId=api('crm','POST',order(customerId,null)).id;
  const start=Date.now()+86400000;
  const scheduled=api('crm','POST',{action:'schedule',id:jobId,start_at:start,end_at:start+3600000});
  const changed=api('crm','POST',{action:'reschedule',id:jobId,start_at:start+7200000,end_at:start+10800000});
  assert.equal(changed.booking_id,scheduled.booking_id);
  assert.equal(db.prepare('SELECT start_at FROM bookings WHERE id=?').get(scheduled.booking_id).start_at,start+7200000);
  api('crm','POST',{action:'job_progress',id:jobId,status:'in_progress',notes:'Arrived and inspected wheels'});
  api('crm','POST',{action:'job_progress',id:jobId,status:'completed',notes:'Torque checked'});
  const history=api('service-history','GET',{}, {customer_id:customerId});
  assert.equal(history.orders[0].status,'completed');
  assert.match(history.orders[0].description,/Torque checked/);
  assert.equal(history.bookings[0].status,'completed');
  assert.throws(()=>api('crm','POST',{action:'reschedule',id:jobId,start_at:start+14400000,end_at:start+18000000}),{status:409});
 });
});
test('rescheduling does not overwrite conflicting bookings',()=>{
 fixture(({api,db})=>{
  const customerId=api('crm','POST',customer).id;
  const a=api('crm','POST',order(customerId,null)).id;
  const b=api('crm','POST',{...order(customerId,null),title:'Second job'}).id;
  const start=Date.now()+86400000;
  const first=api('crm','POST',{action:'schedule',id:a,start_at:start,end_at:start+3600000});
  const second=api('crm','POST',{action:'schedule',id:b,start_at:start+7200000,end_at:start+10800000});
  assert.throws(()=>api('crm','POST',{action:'reschedule',id:b,start_at:start+1000,end_at:start+1800000}),{status:409});
  assert.equal(db.prepare('SELECT start_at FROM bookings WHERE id=?').get(second.booking_id).start_at,start+7200000);
  assert.equal(db.prepare('SELECT status FROM bookings WHERE id=?').get(first.booking_id).status,'confirmed');
 });
});
test('cancelling a job cancels its calendar reservation',()=>{
 fixture(({api,db})=>{
  const customerId=api('crm','POST',customer).id;
  const jobId=api('crm','POST',order(customerId,null)).id;
  const start=Date.now()+86400000;
  const scheduled=api('crm','POST',{action:'schedule',id:jobId,start_at:start,end_at:start+3600000});
  api('crm','POST',{action:'job_progress',id:jobId,status:'cancelled',notes:'Customer cancelled'});
  assert.equal(db.prepare('SELECT status FROM bookings WHERE id=?').get(scheduled.booking_id).status,'cancelled');
 });
});
test('estimate, invoice and manual payment remain linked to the job',()=>{
 fixture(({api})=>{
  const customerId=api('crm','POST',customer).id;
  const jobId=api('crm','POST',order(customerId,null)).id;
  const estimate=api('finance','POST',{action:'estimate',work_order_id:jobId,lines:[{description:'Tire change',quantity:1,unit_cents:10000}],tax_rate:0.13});
  const invoice=api('finance','POST',{action:'invoice',estimate_id:estimate.id});
  api('finance','POST',{action:'payment',invoice_id:invoice.id,provider:'cash',amount_cents:11300});
  const history=api('service-history','GET',{}, {customer_id:customerId});
  assert.equal(history.estimates.length,1);
  assert.equal(history.invoices.length,1);
  assert.equal(history.payments.length,1);
  assert.equal(history.payments[0].amount_cents,11300);
  assert.throws(()=>api('finance','POST',{action:'payment',invoice_id:invoice.id,provider:'cash',amount_cents:100}),{status:400});
 });
});

test('operations overview and reports summarize linked business records',()=>{
 fixture(({api})=>{
  const id=api('crm','POST',customer).id;
  api('crm','POST',order(id,null));
  const summary=api('operations','GET',{}, {view:'overview'});
  assert.ok(summary.jobs.some(x=>x.status==='draft'));
  assert.ok(summary.unassigned>=1);
  assert.ok(summary.customers>=1);
  assert.ok(Array.isArray(api('operations','GET',{}, {view:'reports'}).byService));
 });
});
test('inventory usage is transactional and cannot consume beyond stock',()=>{
 fixture(({api,db})=>{
  const customerId=api('crm','POST',customer).id;
  const jobId=api('crm','POST',order(customerId,null)).id;
  const itemId=api('operations','POST',{action:'inventory_item',sku:'VALVE-01',name:'Valve stem',quantity:5,reorder_level:2,unit_cost_cents:125}).id;
  api('operations','POST',{action:'inventory_use',item_id:itemId,work_order_id:jobId,quantity:3});
  assert.equal(db.prepare('SELECT quantity FROM inventory_items WHERE id=?').get(itemId).quantity,2);
  assert.throws(()=>api('operations','POST',{action:'inventory_use',item_id:itemId,work_order_id:jobId,quantity:3}),{status:409});
  assert.equal(db.prepare('SELECT quantity FROM inventory_items WHERE id=?').get(itemId).quantity,2);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM inventory_usage WHERE work_order_id=?').get(jobId).n,1);
 });
});
test('communication drafts are saved without outbound delivery or consent assumptions',()=>{
 fixture(({api,db})=>{
  const customerId=api('crm','POST',customer).id;
  const id=api('operations','POST',{action:'communication_draft',customer_id:customerId,channel:'sms',template_key:'appointment_reminder',message:'Your appointment is tomorrow.'}).id;
  const record=db.prepare('SELECT * FROM notification_outbox WHERE id=?').get(id);
  assert.equal(record.status,'draft');
  assert.equal(record.consent_recorded,0);
  assert.equal(JSON.parse(record.payload_json).message,'Your appointment is tomorrow.');
  assert.throws(()=>api('operations','POST',{action:'communication_draft',customer_id:customerId,channel:'push',template_key:'custom',message:'Hello'}),{status:400});
 });
});
test('operations writes require editing permission',()=>{
 fixture(({db,api})=>{
  assert.throws(()=>adminAPI(db,staff,'operations','POST',{action:'inventory_item',sku:'A',name:'B',quantity:1,reorder_level:0,unit_cost_cents:100},new URLSearchParams(),{}),{status:403});
  assert.throws(()=>adminAPI(db,staff,'operations','GET',{},new URLSearchParams({view:'dispatch'}),{}),{status:403});
  assert.ok(Array.isArray(api('operations','GET',{}, {view:'dispatch'}).orders));
 });
});

test('delivery preview is read-only and sending is disabled',()=>{
 fixture(({api,db})=>{
  const customerId=api('crm','POST',customer).id;
  const id=api('operations','POST',{action:'communication_draft',customer_id:customerId,channel:'email',template_key:'custom',message:'Hello',subject:'Update'}).id;
  const preview=api('operations','POST',{action:'communication_delivery_preview',id});
  assert.equal(preview.delivery_enabled,false);
  assert.equal(preview.subject,'Update');
  assert.equal(preview.checks.ready,false);
  assert.equal(preview.checks.destination,true);
  assert.throws(()=>api('operations','POST',{action:'communication_send',id}),{status:409});
  const record=db.prepare('SELECT status,delivery_attempts FROM notification_outbox WHERE id=?').get(id);
  assert.equal(record.status,'draft');
  assert.equal(record.delivery_attempts,0);
 });
});

test('automation rules start disabled and manual draft generation is idempotent',()=>{
 fixture(({api,db})=>{
  const initial=api('operations','GET',{}, {view:'automation'});
  assert.equal(initial.rules.length,3);
  assert.ok(initial.rules.every(rule=>rule.enabled===0));
  assert.throws(()=>api('operations','POST',{action:'automation_generate_drafts',kind:'appointment_reminder'}),{status:409});
  api('operations','POST',{action:'automation_rule',kind:'appointment_reminder',enabled:true,channel:'email',lead_hours:24});
  const first=api('operations','POST',{action:'automation_generate_drafts',kind:'appointment_reminder'});
  const second=api('operations','POST',{action:'automation_generate_drafts',kind:'appointment_reminder'});
  assert.equal(first.created,0);
  assert.equal(second.created,0);
  assert.equal(first.delivery_enabled,false);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM notification_outbox').get().n,0);
  assert.throws(()=>api('operations','POST',{action:'automation_rule',kind:'appointment_reminder',enabled:true,channel:'email',lead_hours:0}),{status:400});
 });
});
