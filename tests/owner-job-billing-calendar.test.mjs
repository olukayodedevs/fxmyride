import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../src/db.mjs';
import {adminAPI} from '../src/admin-api.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function fixture(run){
 const dir=mkdtempSync(join(tmpdir(),'fx-owner-controls-')),db=openDatabase(dir);
 const owner={id:'owner',is_owner:1,active:1,record_scope:'all'};
 const staff={id:'staff',is_owner:0,active:1,record_scope:'all',permissions:'["leads.view","leads.edit","bookings.manage","finance.view","finance.manage"]'};
 const call=(route,data,person=owner)=>adminAPI(db,person,route,'POST',data);
 const get=(route,params={})=>adminAPI(db,owner,route,'GET',{},new URLSearchParams(params));
 try{return run({db,owner,staff,call,get});}
 finally{db.close();rmSync(dir,{recursive:true,force:true});}
}
const booking=(call,other={})=>call('booking-workflow',{action:'book',name:'Example Customer',phone:'5195550199',service:'Tire change',...other});
const invoice=(call,id,price=10000)=>call('finance',{action:'invoice_direct',work_order_id:id,lines:[{description:'Tire change',quantity:1,unit_cents:price}],tax_rate:.13});
test('Editing a draft price replaces its amount in place instead of creating a second invoice',()=>fixture(({db,call,get})=>{
 const job=booking(call),inv=invoice(call,job.job_id);
 const saved=call('finance',{action:'invoice_edit',id:inv.id,lines:[{description:'Tire change corrected',quantity:1,unit_cents:16500}],tax_rate:.13});
 assert.equal(saved.id,inv.id);
 assert.equal(saved.total_cents,18645);
 assert.equal(get('finance').invoices.length,1);
 assert.equal(get('finance').invoices[0].total_cents,18645);
 assert.match(get('finance').invoices[0].lines_json,/corrected/);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM financial_document_events WHERE invoice_id=? AND action='invoice.draft_edited'").get(inv.id).n,1);
 call('finance',{action:'invoice_issue',id:inv.id});
 assert.throws(()=>call('finance',{action:'invoice_edit',id:inv.id,lines:[{description:'Not allowed',quantity:1,unit_cents:100}],tax_rate:0}),{status:409});
 assert.equal(db.prepare('SELECT total_cents FROM invoices WHERE id=?').get(inv.id).total_cents,18645);
}));
test('Credits reduce issued totals rather than double counting a corrected price',()=>fixture(({call,get})=>{
 const job=booking(call),bill=invoice(call,job.job_id,10000);
 call('finance',{action:'invoice_issue',id:bill.id});
 const before=get('operations',{view:'overview'});
 assert.equal(before.total_invoiced_cents,11300);
 call('finance',{action:'credit_note',invoice_id:bill.id,amount_cents:11300,reason:'Wrong invoice amount'});
 const after=get('operations',{view:'overview'});
 assert.equal(after.total_invoiced_cents,0);
 assert.equal(after.outstanding_cents,0);
}));
test('Owner can remove mistaken jobs after deleting draft invoices; issued invoices are protected',()=>fixture(({db,call,get,staff})=>{
 const job=booking(call),inv=invoice(call,job.job_id);
 assert.throws(()=>call('booking-workflow',{action:'job_delete',job_id:job.job_id}),{status:409});
 assert.throws(()=>call('booking-workflow',{action:'job_delete',job_id:job.job_id},staff),{status:403});
 call('finance',{action:'invoice_delete',id:inv.id});
 assert.equal(call('booking-workflow',{action:'job_delete',job_id:job.job_id}).removed,true);
 assert.ok(db.prepare('SELECT deleted_at FROM work_orders WHERE id=?').get(job.job_id).deleted_at);
 assert.equal(get('crm').orders.length,0);
 assert.equal(get('booking-workflow',{customer_id:job.customer_id}).jobs.length,0);
 assert.throws(()=>get('booking-workflow',{job_id:job.job_id}),{status:404});
 const another=booking(call,{name:'Other Customer',phone:'2265550166'});
 const issued=invoice(call,another.job_id);
 call('finance',{action:'invoice_issue',id:issued.id});
 assert.throws(()=>call('booking-workflow',{action:'job_delete',job_id:another.job_id}),{status:409});
}));
test('Removing one grouped job preserves the other appointment and relabels it',()=>fixture(({db,call})=>{
 const date=Date.now()+3*86400000;
 const booked=booking(call,{start_at:date,end_at:date+3600000,extra_jobs:[{service:'Oil change'}]});
 call('booking-workflow',{action:'job_delete',job_id:booked.job_id});
 const appointment=db.prepare('SELECT * FROM bookings WHERE id=?').get(booked.booking_id);
 assert.equal(appointment.status,'confirmed');
 assert.match(appointment.title,/Oil change/);
 call('booking-workflow',{action:'job_delete',job_id:booked.job_ids[1]});
 assert.equal(db.prepare('SELECT status FROM bookings WHERE id=?').get(booked.booking_id).status,'cancelled');
}));
test('Renaming a job updates its appointment without creating a duplicate',()=>fixture(({db,call})=>{
 const start=Date.now()+4*86400000;
 const result=booking(call,{start_at:start,end_at:start+3600000});
 call('booking-workflow',{action:'job_update',job_id:result.job_id,title:'New service description',description:'Corrected details'});
 assert.equal(db.prepare('SELECT title FROM work_orders WHERE id=?').get(result.job_id).title,'New service description');
 assert.equal(db.prepare('SELECT title FROM bookings WHERE id=?').get(result.booking_id).title,'New service description');
 assert.equal(db.prepare('SELECT COUNT(*) n FROM bookings').get().n,1);
 assert.throws(()=>call('crm',{action:'order',id:result.job_id,customer_id:result.customer_id,title:'New service description',status:'cancelled'}),{status:409});
}));
test('Service request Delete selected moves records to Trash and Restore recovers them',()=>fixture(({db,call,get})=>{
 const now=Date.now();
 const id='ecedaa12-2acb-477e-a007-90dc4689c05a';
 db.prepare("INSERT INTO leads(id,name,phone,service,city,status,created_at) VALUES(?,?,?,?,?,?,?)").run(id,'Test','5195550135','Tire','Kitchener','new',now);
 assert.equal(call('leads',{action:'bulk_trash',ids:[id]}).count,1);
 assert.equal(get('leads').length,0);
 assert.equal(get('leads',{view:'trash'}).length,1);
 assert.equal(call('leads',{action:'bulk_restore',ids:[id]}).count,1);
 assert.equal(get('leads').length,1);
}));
test('Mobile calendar agenda and editor assets compile and retain the key controls',()=>{
 for(const p of ['public/admin.js','public/booking-workflow.js'])assert.doesNotThrow(()=>new Function(read(p)),p);
 const admin=read('public/admin.js');
 assert.match(admin,/id="calendar-month-details"/);
 assert.match(admin,/id="calendar-day-list"/);
 assert.match(admin,/data-calendar-day/);
 assert.match(admin,/r\.status==='cancelled'\|\|r\.end_at<now/);
 assert.match(admin,/id="lead-bulk-feedback"/);
 assert.match(admin,/Edit draft prices/);
 const flow=read('public/booking-workflow.js');
 assert.match(flow,/invoice_edit/);assert.match(flow,/job_delete/);assert.match(flow,/invoice-edit:/);
});
