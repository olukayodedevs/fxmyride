import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../src/db.mjs';
import {adminAPI} from '../src/admin-api.mjs';
import {getInvoiceDocument} from '../src/financial-documents.mjs';

function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'fx-multi-job-')),db=openDatabase(dir);
 const owner={id:'owner',is_owner:1,active:1,record_scope:'all'};
 const call=(route,method='GET',data={},query={})=>adminAPI(db,owner,route,method,data,new URLSearchParams(query));
 try{return fn({db,owner,call});}
 finally{db.close();rmSync(dir,{recursive:true,force:true});}
}
const book=(call,extra={})=>call('booking-workflow','POST',{
 action:'book',name:'Test Customer',phone:'5195550134',service:'Mobile tire change',
 extra_jobs:[{service:'Oil change',description:'Synthetic oil'}, {service:'Battery replacement',description:'Battery inspection first'}],
 ...extra
});
const invoice=(call,ids)=>call('finance','POST',{action:'invoice_direct',work_order_id:ids[0],work_order_ids:ids,
 lines:[{description:'Mobile tire change',quantity:1,unit_cents:12000},{description:'Oil change',quantity:1,unit_cents:8000}],tax_rate:0.13});

test('Booking one customer with three services creates three linked jobs and only one appointment',()=>fixture(({db,call})=>{
 const start=Date.now()+3*86400000;
 const result=book(call,{start_at:start,end_at:start+3600000});
 assert.equal(result.job_ids.length,3);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM customers').get().n,1);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM work_orders').get().n,3);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM bookings').get().n,1);
 const jobs=db.prepare('SELECT * FROM work_orders ORDER BY created_at,id').all();
 assert.deepEqual(new Set(jobs.map(x=>x.customer_id)),new Set([result.customer_id]));
 assert.deepEqual(new Set(jobs.map(x=>x.booking_group_id)),new Set([result.job_id]));
 assert.deepEqual(new Set(jobs.map(x=>x.booking_id)),new Set([result.booking_id]));
 assert.ok(jobs.every(x=>x.status==='scheduled'));
 assert.equal(call('booking-workflow','GET',{}, {job_id:result.job_ids[1]}).related_jobs.length,3);
 assert.equal(call('service-history','GET',{}, {customer_id:result.customer_id}).bookings.length,1);
}));

test('Adding a date later schedules all services together without duplicate appointments',()=>fixture(({db,call})=>{
 const result=book(call);
 assert.equal(result.booking_id,null);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM bookings').get().n,0);
 const start=Date.now()+4*86400000;
 const revised=call('booking-workflow','POST',{
 action:'modify',job_id:result.job_ids[1],name:'Test Customer',phone:'5195550134',
 service:'Oil change',description:'Synthetic oil',start_at:start,end_at:start+3600000
 });
 assert.ok(revised.booking_id);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM bookings').get().n,1);
 const linked=db.prepare('SELECT booking_id,status FROM work_orders WHERE booking_group_id=?').all(result.job_id);
 assert.equal(linked.length,3);
 assert.ok(linked.every(j=>j.booking_id===revised.booking_id&&j.status==='scheduled'));
}));

test('Bad extra jobs fail before creating customer, appointment or job',()=>fixture(({db,call})=>{
 assert.throws(()=>book(call,{extra_jobs:[{service:'',description:''}]}),{status:400});
 assert.throws(()=>book(call,{extra_jobs:'Oil change'}),{status:400});
 assert.equal(db.prepare('SELECT COUNT(*) n FROM customers').get().n,0);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM work_orders').get().n,0);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM bookings').get().n,0);
}));

test('One invoice covers multiple jobs, keeps a single total and is visible from either job',()=>fixture(({db,call})=>{
 const result=book(call);
 const saved=invoice(call,result.job_ids.slice(0,2));
 assert.equal(call('finance').invoices[0].total_cents,22600);
 assert.deepEqual(new Set(call('finance').invoices[0].work_order_ids),new Set(result.job_ids.slice(0,2)));
 for(const jobId of result.job_ids.slice(0,2)){
  const job=call('booking-workflow','GET',{}, {job_id:jobId});
  assert.equal(job.invoices.length,1);
  assert.equal(job.invoices[0].id,saved.id);
  assert.equal(job.invoices[0].job_count,2);
 }
 assert.equal(call('booking-workflow','GET',{}, {job_id:result.job_ids[2]}).invoices.length,0);
 const doc=getInvoiceDocument(db,saved.id);
 assert.equal(doc.snapshot.schema_version,3);
 assert.equal(doc.snapshot.jobs.length,2);
 assert.ok(doc.pdf.toString('latin1').includes('2 linked jobs'));
}));

test('Invoice cannot link a work order from another customer',()=>fixture(({db,call})=>{
 const original=book(call);
 const other=book(call,{name:'Another Customer',phone:'2265550144',extra_jobs:[]});
 const before=db.prepare('SELECT COUNT(*) n FROM invoices').get().n;
 assert.throws(()=>invoice(call,[original.job_id,other.job_id]),{status:409});
 assert.equal(db.prepare('SELECT COUNT(*) n FROM invoices').get().n,before);
}));

test('Owner can delete only unissued draft invoices; deletion retains an audit tombstone',()=>fixture(({db,call,owner})=>{
 const result=book(call);
 const saved=invoice(call,result.job_ids.slice(0,2));
 const staff={id:'staff',is_owner:0,active:1,record_scope:'all',permissions:'["finance.view","finance.manage"]'};
 assert.throws(()=>adminAPI(db,staff,'finance','POST',{action:'invoice_delete',id:saved.id}),{status:403});
 assert.equal(call('finance','POST',{action:'invoice_delete',id:saved.id}).deleted,true);
 assert.equal(db.prepare('SELECT status FROM invoices WHERE id=?').get(saved.id).status,'deleted');
 assert.equal(db.prepare("SELECT COUNT(*) n FROM financial_document_events WHERE invoice_id=? AND action='invoice.draft_deleted'").get(saved.id).n,1);
 assert.equal(call('finance').invoices.length,0);
 assert.equal(call('booking-workflow','GET',{}, {job_id:result.job_id}).invoices.length,0);
 assert.throws(()=>getInvoiceDocument(db,saved.id),{status:404});
 assert.throws(()=>call('finance','POST',{action:'invoice_delete',id:saved.id}),{status:409});
 const issued=invoice(call,[result.job_id]);
 call('finance','POST',{action:'invoice_issue',id:issued.id});
 assert.throws(()=>call('finance','POST',{action:'invoice_delete',id:issued.id}),{status:409});
 assert.equal(db.prepare('SELECT COUNT(*) n FROM financial_invoice_snapshots WHERE invoice_id=?').get(issued.id).n,1);
}));

test('Completing one of the jobs does not mark the shared calendar booking as completed',()=>fixture(({db,call})=>{
 const start=Date.now()+3*86400000;
 const result=book(call,{start_at:start,end_at:start+3600000});
 for(const id of result.job_ids){
  const task=call('job-checklists','POST',{action:'add',work_order_id:id,label:'Service done',required:true});
  call('job-checklists','POST',{action:'complete',work_order_id:id,id:task.id,completed:true});
 }
 call('crm','POST',{action:'job_progress',id:result.job_ids[0],status:'completed',notes:'Tire change complete'});
 assert.equal(db.prepare('SELECT status FROM bookings WHERE id=?').get(result.booking_id).status,'confirmed');
 assert.equal(db.prepare('SELECT status FROM work_orders WHERE id=?').get(result.job_ids[1]).status,'scheduled');
}));
