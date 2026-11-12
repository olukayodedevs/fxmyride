import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../src/db.mjs';
import {adminAPI} from '../src/admin-api.mjs';

const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'fx-prices-')),db=openDatabase(dir);
 const owner={id:'owner',is_owner:1,active:1,record_scope:'all'};
 const call=(route,method='GET',data={},query={},user=owner)=>
  adminAPI(db,user,route,method,data,new URLSearchParams(query));
 try{return fn({db,call,owner});}
 finally{db.close();rmSync(dir,{recursive:true,force:true});}
}
const book=(call,extra={})=>call('booking-workflow','POST',{
 action:'book',name:'Pricing Customer',phone:'5195550117',service:'Tire change — on rims',unit_cents:8000,
 extra_jobs:[{service:'Oil change',description:'Synthetic oil',unit_cents:9500},
  {service:'Tire purchase',description:'Confirm fitment',unit_cents:25000}],...extra
});

test('Book job saves each quoted service price but no automatic payment or invoice',()=>fixture(({db,call})=>{
 const start=Date.now()+3*86400000;
 const result=book(call,{start_at:start,end_at:start+3600000});
 assert.equal(result.job_ids.length,3);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM bookings').get().n,1);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM invoices').get().n,0);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM payment_records').get().n,0);
 const prices=result.job_ids.map(id=>db.prepare('SELECT unit_cents FROM work_order_pricing WHERE work_order_id=?').get(id).unit_cents);
 assert.deepEqual(prices,[8000,9500,25000]);
 const detail=call('booking-workflow','GET',{}, {job_id:result.job_id});
 assert.deepEqual(detail.related_jobs.map(x=>x.unit_cents).sort((a,b)=>a-b),[8000,9500,25000]);
 assert.equal(detail.group_invoice_count,0);
}));

test('Catalogue service choices prefill prices but a custom price never overwrites the catalogue',()=>fixture(({db,call})=>{
 const choices=call('booking-workflow','GET').service_choices;
 const oil=choices.find(row=>row.id==='oil-essential');
 assert.ok(oil);
 assert.ok(Number.isSafeInteger(oil.unit_cents));
 const customPrice=oil.unit_cents+575;
 const booked=book(call,{service:'Oil change',service_id:oil.id,catalogue_price_id:oil.price_id,
  unit_cents:customPrice,extra_jobs:[]});
 const row=db.prepare('SELECT * FROM work_order_pricing WHERE work_order_id=?').get(booked.job_id);
 assert.equal(row.unit_cents,customPrice);
 assert.equal(row.service_id,oil.id);
 const unchanged=call('booking-workflow','GET').service_choices.find(x=>x.id===oil.id);
 assert.equal(unchanged.unit_cents,oil.unit_cents);
 assert.throws(()=>book(call,{phone:'2265550116',service_id:'missing-service',extra_jobs:[]}),{status:409});
}));

test('One action generates three invoice lines from saved quote with correct tax and no duplicates',()=>fixture(({db,call})=>{
 const result=book(call);
 const issued=call('finance','POST',{action:'invoice_from_booking',work_order_id:result.job_id});
 const invoice=call('finance').invoices.find(x=>x.id===issued.id);
 assert.equal(invoice.status,'draft');
 assert.equal(invoice.subtotal_cents,42500);
 assert.equal(invoice.tax_cents,5525);
 assert.equal(invoice.total_cents,48025);
 assert.deepEqual(JSON.parse(invoice.lines_json).items.map(x=>x.unit_cents),[8000,9500,25000]);
 assert.deepEqual(new Set(invoice.work_order_ids),new Set(result.job_ids));
 assert.equal(db.prepare('SELECT COUNT(*) n FROM invoices').get().n,1);
 assert.throws(()=>call('finance','POST',{action:'invoice_from_booking',work_order_id:result.job_ids[1]}),{status:409});
 assert.equal(db.prepare('SELECT COUNT(*) n FROM invoices').get().n,1);
}));

test('Missing price blocks invoice, but zero cost and later booking price edits are valid',()=>fixture(({db,call})=>{
 const result=book(call,{unit_cents:null,extra_jobs:[]});
 assert.throws(()=>call('finance','POST',{action:'invoice_from_booking',work_order_id:result.job_id}),{status:409});
 const modified=call('booking-workflow','POST',{
  action:'modify',job_id:result.job_id,name:'Pricing Customer',phone:'5195550117',
  service:'Complimentary check',unit_cents:0
 });
 assert.equal(modified.job_id,result.job_id);
 assert.equal(db.prepare('SELECT unit_cents FROM work_order_pricing WHERE work_order_id=?').get(result.job_id).unit_cents,0);
 const invoice=call('finance','POST',{action:'invoice_from_booking',work_order_id:result.job_id});
 assert.equal(call('finance').invoices.find(i=>i.id===invoice.id).total_cents,0);
}));

test('Completed work value differs from actual receipts in month-to-date reporting',()=>fixture(({db,call})=>{
 const start=Date.now()+3*86400000,booked=book(call,{start_at:start,end_at:start+3600000,extra_jobs:[]});
 const before=call('operations','GET',{}, {view:'reports'}).earnings.current;
 assert.equal(before.completed_jobs,0);
 const item=call('job-checklists','POST',{action:'add',work_order_id:booked.job_id,label:'Work finished',required:true});
 call('job-checklists','POST',{action:'complete',work_order_id:booked.job_id,id:item.id,completed:true});
 call('crm','POST',{action:'job_progress',id:booked.job_id,status:'completed',notes:'Work checked'});
 const job=db.prepare('SELECT completed_at FROM work_orders WHERE id=?').get(booked.job_id);
 assert.ok(Number.isSafeInteger(job.completed_at));
 const after=call('operations','GET',{}, {view:'reports'}).earnings.current;
 assert.equal(after.completed_jobs,1);
 assert.equal(after.priced_jobs,1);
 assert.equal(after.quoted_work_cents,8000);
 assert.equal(after.received_cents,0);
 const inv=call('finance','POST',{action:'invoice_from_booking',work_order_id:booked.job_id});
 call('finance','POST',{action:'payment',invoice_id:inv.id,amount_cents:9040,provider:'cash',provider_reference:'paid-check'});
 const received=call('operations','GET',{}, {view:'overview'}).earnings.current;
 assert.equal(received.quoted_work_cents,8000);
 assert.equal(received.received_cents,9040);
 assert.equal(received.completed_jobs,1);
}));

test('Priced booking UI remains one modal with progressive detail; earnings are optional',()=>{
 const form=file('public/booking-workflow.js'),admin=file('public/admin.js'),css=file('public/booking-workflow.css');
 assert.doesNotThrow(()=>new Function(form));
 assert.doesNotThrow(()=>new Function(admin));
 for(const text of ['serviceOptions','data-fxw-service-price','fxw-book-total','invoice_from_booking','Confirm job completed','extra_jobs'])
  assert.ok(form.includes(text),text);
 assert.match(admin,/data-calendar-complete/);
 assert.match(admin,/ops-earnings-details/);
 assert.match(css,/fxw-service-inputs/);
});
