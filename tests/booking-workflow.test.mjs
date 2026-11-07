import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../src/db.mjs';
import {adminAPI} from '../src/admin-api.mjs';

function fixture(run){
 const dir=mkdtempSync(join(tmpdir(),'fx-book-flow-'));
 const db=openDatabase(dir);
 const owner={id:'owner',is_owner:1,active:1,record_scope:'all'};
 const call=(method='GET',data={},params={})=>adminAPI(db,owner,'booking-workflow',method,data,new URLSearchParams(params));
 const start=Date.now()+3*86400000;
 const input=(extra={})=>({action:'book',name:'Jordan Example',phone:'519-555-0199',email:'jordan@example.com',service:'Tire change',
  start_at:start,end_at:start+3600000,description:'Swap the mounted wheels',...extra});
 try{return run({db,call,input,start,owner});}
 finally{db.close();rmSync(dir,{recursive:true,force:true});}
}
function insertLead(db,id,status='new'){
 db.prepare("INSERT INTO leads(id,name,phone,email,service,city,status,details,created_at) VALUES(?,?,?,?,?,?,?,?,?)")
  .run(id,'Jordan Example','519-555-0199','jordan@example.com','Tire change','Kitchener',status,
   JSON.stringify({'vehicle-year':'2021','vehicle-make':'Toyota','vehicle-model':'Corolla'}),Date.now());
}
const count=(db,table)=>db.prepare('SELECT COUNT(*) n FROM '+table).get().n;
test('A service request stays a lead until Book job atomically creates customer, calendar event, job and links',()=>fixture(({db,call,input,owner})=>{
 const leadId='00000000-0000-4000-8000-000000000001';
 insertLead(db,leadId);
 const options=call('GET',{}, {lead_id:leadId});
 assert.equal(options.lead.status,'new');
 assert.equal(count(db,'customers'),0);
 assert.equal(count(db,'work_orders'),0);
 assert.throws(()=>adminAPI(db,owner,'leads','PATCH',{id:leadId,status:'booked',notes:'',follow_up_at:null}),{status:409});
 const saved=call('POST',input({lead_id:leadId,year:'2021',make:'Toyota',model:'Corolla',plate:''}));
 assert.equal(saved.ok,true);
 assert.equal(saved.existing_customer,false);
 assert.equal(count(db,'customers'),1);
 assert.equal(count(db,'vehicles'),1);
 assert.equal(count(db,'work_orders'),1);
 assert.equal(count(db,'bookings'),1);
 assert.equal(db.prepare('SELECT status FROM leads WHERE id=?').get(leadId).status,'booked');
 assert.equal(adminAPI(db,owner,'leads','PATCH',{id:leadId,status:'booked',notes:'',follow_up_at:null}).ok,true);
 const job=db.prepare('SELECT * FROM work_orders WHERE id=?').get(saved.job_id);
 assert.equal(job.lead_id,leadId);
 assert.equal(job.customer_id,saved.customer_id);
 assert.equal(job.booking_id,saved.booking_id);
 assert.equal(job.status,'scheduled');
 assert.equal(call('GET',{}, {booking_id:saved.booking_id}).job.id,saved.job_id);
 assert.equal(call('GET',{}, {customer_id:saved.customer_id}).jobs.length,1);
 assert.throws(()=>call('POST',input({lead_id:leadId,start_at:input().start_at+7200000,end_at:input().end_at+7200000})),{status:409});
 assert.equal(count(db,'work_orders'),1);
}));
test('A previously imported lead with a draft job is reused rather than duplicated',()=>fixture(({db,call,input,owner})=>{
 const leadId='00000000-0000-4000-8000-000000000006';
 insertLead(db,leadId);
 const prior=adminAPI(db,owner,'crm','POST',{action:'create_customer_from_request',lead_id:leadId},new URLSearchParams());
 assert.equal(count(db,'customers'),1);
 assert.equal(count(db,'work_orders'),1);
 assert.equal(count(db,'bookings'),0);
 const options=call('GET',{}, {lead_id:leadId});
 assert.equal(options.linked_job_id,prior.work_order_id);
 const saved=call('POST',input({action:'modify',job_id:prior.work_order_id,lead_id:leadId,phone:'519-555-0199'}));
 assert.equal(saved.job_id,prior.work_order_id);
 assert.equal(saved.customer_id,prior.customer_id);
 assert.equal(db.prepare('SELECT status FROM work_orders WHERE id=?').get(saved.job_id).status,'scheduled');
 assert.equal(count(db,'work_orders'),1);
 assert.equal(count(db,'customers'),1);
 assert.equal(count(db,'bookings'),1);
 assert.equal(db.prepare('SELECT status FROM leads WHERE id=?').get(leadId).status,'booked');
}));
test('Phone booking reuses the correct existing customer, creates a separate job and avoids duplicates',()=>fixture(({db,call,input,start})=>{
 const first=call('POST',input());
 const second=call('POST',input({phone:'(519) 555-0199',start_at:start+7200000,end_at:start+10800000}));
 assert.equal(second.existing_customer,true);
 assert.equal(second.customer_id,first.customer_id);
 assert.equal(count(db,'customers'),1);
 assert.equal(count(db,'work_orders'),2);
 assert.equal(count(db,'bookings'),2);
 assert.throws(()=>call('POST',input({phone:'519-555-0198',email:'bad@@',start_at:start+4*3600000,end_at:start+5*3600000})));
 assert.equal(count(db,'customers'),1);
}));
test('Selecting a returning customer cannot take contact details already linked to another profile',()=>fixture(({db,call,input,start})=>{
 const first=call('POST',input());
 const second=call('POST',input({name:'Avery Example',phone:'2265550123',email:'avery@example.com',
  start_at:start+86400000,end_at:start+86400000+3600000}));
 const before=JSON.stringify(db.prepare('SELECT id,name,phone,email FROM customers ORDER BY id').all());
 assert.throws(()=>call('POST',input({customer_id:first.customer_id,phone:'2265550123',
  email:'jordan@example.com',start_at:start+2*86400000,end_at:start+2*86400000+3600000})),{status:409});
 assert.throws(()=>call('POST',input({action:'modify',job_id:first.job_id,phone:'2265550123',
  start_at:start+2*86400000,end_at:start+2*86400000+3600000})),{status:409});
 assert.equal(JSON.stringify(db.prepare('SELECT id,name,phone,email FROM customers ORDER BY id').all()),before);
 assert.equal(count(db,'customers'),2);
 assert.equal(count(db,'work_orders'),2);
}));
test('Modify booking reuses the booking ID, updates calendar and retains invoices',()=>fixture(({db,call,input,start})=>{
 const first=call('POST',input());
 const invoice='00000000-0000-4000-8000-000000000008';
 db.prepare("INSERT INTO invoices(id,work_order_id,customer_id,status,currency,lines_json,subtotal_cents,tax_cents,total_cents,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
  .run(invoice,first.job_id,first.customer_id,'draft','CAD','[]',10000,1300,11300,Date.now(),Date.now());
 const moved=call('POST',input({action:'modify',job_id:first.job_id,service:'Battery assistance',
  start_at:start+86400000,end_at:start+86400000+3600000,address:'123 Sample Street'}));
 assert.equal(moved.job_id,first.job_id);
 assert.equal(moved.booking_id,first.booking_id);
 assert.equal(count(db,'bookings'),1);
 const detail=call('GET',{}, {job_id:first.job_id});
 assert.equal(detail.booking.start_at,start+86400000);
 assert.match(detail.job.title,/Battery assistance/);
 assert.equal(detail.customer.address,'123 Sample Street');
 assert.equal(detail.invoices.length,1);
 assert.equal(detail.invoices[0].balance_cents,11300);
}));
test('Partial optional vehicle details can be saved without forcing year, make or model',()=>fixture(({db,call,input,start})=>{
 const saved=call('POST',input({plate:'ABC123',year:'',make:'',model:''}));
 assert.equal(count(db,'vehicles'),1);
 const detail=call('GET',{}, {job_id:saved.job_id});
 assert.equal(detail.vehicle.plate,'ABC123');
 assert.equal(detail.vehicle.year,'');
 assert.equal(detail.customer.id,saved.customer_id);
}));
test('Modifying an in-progress booking does not erase job progress',()=>fixture(({db,call,input,start})=>{
 const saved=call('POST',input());
 db.prepare("UPDATE work_orders SET status='in_progress' WHERE id=?").run(saved.job_id);
 const modified=call('POST',input({action:'modify',job_id:saved.job_id,start_at:start+86400000,end_at:start+86400000+3600000}));
 assert.equal(modified.job_id,saved.job_id);
 assert.equal(db.prepare('SELECT status FROM work_orders WHERE id=?').get(saved.job_id).status,'in_progress');
 assert.equal(db.prepare('SELECT start_at FROM bookings WHERE id=?').get(saved.booking_id).start_at,start+86400000);
}));
test('An incomplete service enquiry can be completed through the same booking form',()=>fixture(({db,call,input})=>{
 const leadId='00000000-0000-4000-8000-000000000010';
 insertLead(db,leadId,'incomplete');
 const result=call('POST',input({lead_id:leadId}));
 assert.equal(db.prepare('SELECT status FROM leads WHERE id=?').get(leadId).status,'booked');
 assert.equal(result.ok,true);
}));
test('Booking conflict prevents an orphan customer, job, or calendar event',()=>fixture(({db,call,input})=>{
 call('POST',input());
 const before=[count(db,'customers'),count(db,'work_orders'),count(db,'bookings')];
 assert.throws(()=>call('POST',input({name:'Another Person',phone:'226-555-0111',email:'another@example.com'})),{status:409});
 assert.deepEqual([count(db,'customers'),count(db,'work_orders'),count(db,'bookings')],before);
}));
test('Assigned technicians can see only their jobs; new bookings and other customer details stay restricted',()=>fixture(({db,call,input,start,owner})=>{
 const first=call('POST',input());
 const second=call('POST',input({name:'Another Person',phone:'2265550111',email:'another@example.com',
  start_at:start+86400000,end_at:start+86400000+3600000}));
 db.prepare("INSERT INTO users(id,username,name,password_hash,permissions,is_owner,active,created_at,record_scope) VALUES(?,?,?,?,?,?,?,?,?)")
  .run('technician','tech','Technician','unused','["leads.view","leads.edit","bookings.manage"]',0,1,Date.now(),'assigned');
 call('POST',{action:'assign',job_id:first.job_id,staff_id:'technician'});
 const tech=db.prepare("SELECT * FROM users WHERE id='technician'").get();
 const scoped=(method,data={},q={})=>adminAPI(db,tech,'booking-workflow',method,data,new URLSearchParams(q));
 assert.equal(scoped('GET',{},{}).can_book,false);
 assert.equal(scoped('GET',{}, {job_id:first.job_id}).job.id,first.job_id);
 assert.equal(scoped('GET',{}, {booking_id:first.booking_id}).job.id,first.job_id);
 assert.equal(scoped('GET',{}, {customer_id:first.customer_id}).jobs.length,1);
 assert.throws(()=>scoped('GET',{}, {job_id:second.job_id}),{status:403});
 assert.throws(()=>scoped('GET',{}, {customer_id:second.customer_id}),{status:403});
 assert.throws(()=>scoped('POST',input({start_at:start+3*86400000,end_at:start+3*86400000+3600000})),{status:403});
 assert.throws(()=>scoped('POST',input({action:'modify',job_id:first.job_id})),{status:403});
 const unprivileged={...owner,is_owner:0,permissions:'[]',record_scope:'all'};
 assert.throws(()=>adminAPI(db,unprivileged,'booking-workflow','GET',{},new URLSearchParams()),{status:403});
}));
test('Unified workflow is mounted on the admin page, and source has no unverified payment completion',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const app=read('src/app.mjs'),page=read('src/pages.mjs'),ui=read('public/booking-workflow.js'),admin=read('public/admin.js');
 assert.match(app,/booking-workflow\.js/);
 assert.match(page,/booking-workflow\.js/);
 assert.match(ui,/data-fxw-action/);
 // Menus render actions after the dialog opens; event delegation keeps them working.
 assert.match(ui,/d\.addEventListener\('click',event=>/);
 assert.match(ui,/data-fxw-check/);
 assert.match(ui,/openFromCalendar/);
 assert.match(admin,/data-workflow-lead/);
 assert.match(admin,/data-job-id/);
 assert.match(admin,/data-workflow-customer/);
 assert.match(ui,/Never|never|does not send|does not.*charge/i);
});
