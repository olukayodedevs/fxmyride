import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../src/db.mjs';
import {adminAPI} from '../src/admin-api.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'fx-overview-')),db=openDatabase(dir);
 const owner={id:'owner',is_owner:1,active:1,record_scope:'all'};
 const call=(route,method='GET',data={},query={})=>adminAPI(db,owner,route,method,data,new URLSearchParams(query));
 try{return fn({db,call});}
 finally{db.close();rmSync(dir,{recursive:true,force:true});}
}
const book=(call,phone,price,service='Tire change')=>call('booking-workflow','POST',
 {action:'book',name:'Test customer '+phone,phone,service,unit_cents:price,extra_jobs:[]});
test('Open job value excludes completed, cancelled, deleted and unpriced work while counting unpriced jobs',()=>fixture(({db,call})=>{
 const pending=book(call,'5195550190',8000,'Oil change');
 book(call,'5195550191',null,'Brake inspection');
 const completed=book(call,'5195550192',16000,'Tire change');
 const cancelled=book(call,'5195550193',75000,'Battery replacement');
 const removed=book(call,'5195550194',25000,'Tire purchase');
 const now=Date.now(),start=now+2*86400000;
 for(const [idx,job] of [completed,cancelled].entries()){
  const slot=start+idx*3*3600000;
  call('crm','POST',{action:'schedule',id:job.job_id,start_at:slot,end_at:slot+3600000});
 }
 call('crm','POST',{action:'job_progress',id:completed.job_id,status:'completed',notes:'Done'});
 call('crm','POST',{action:'job_progress',id:cancelled.job_id,status:'cancelled',notes:'Cancelled'});
 call('booking-workflow','POST',{action:'job_delete',job_id:removed.job_id});
 const earnings=call('operations','GET',{}, {view:'overview'}).earnings;
 assert.equal(earnings.pending.jobs,2);
 assert.equal(earnings.pending.priced_jobs,1);
 assert.equal(earnings.pending.unpriced_jobs,1);
 assert.equal(earnings.pending.quoted_cents,8000);
 assert.equal(earnings.current.completed_jobs,1);
 assert.equal(earnings.current.quoted_work_cents,16000);
 assert.ok(earnings.pending.service_mix.some(row=>row.service==='Oil change'&&row.quoted_work_cents===8000));
 assert.ok(earnings.pending.statuses.every(row=>!['completed','cancelled'].includes(row.status)));
}));
test('Issued sales, open quotes and payments are separate aggregates without invoice duplication',()=>fixture(({db,call})=>{
 const booked=book(call,'5195550180',8000);
 const issued=call('finance','POST',{action:'invoice_from_booking',work_order_id:booked.job_id});
 let earn=call('operations','GET',{}, {view:'reports'}).earnings;
 assert.equal(earn.current.issued_sales_cents,0,'Unissued draft is not a sale');
 assert.equal(earn.current.received_cents,0);
 assert.equal(earn.pending.quoted_cents,8000);
 call('finance','POST',{action:'invoice_issue',id:issued.id});
 earn=call('operations','GET',{}, {view:'reports'}).earnings;
 assert.equal(earn.current.issued_sales_cents,9040);
 assert.equal(earn.current.received_cents,0);
 call('finance','POST',{action:'payment',invoice_id:issued.id,amount_cents:9040,provider:'cash',provider_reference:'sale01'});
 earn=call('operations','GET',{}, {view:'reports'}).earnings;
 assert.equal(earn.current.issued_sales_cents,9040);
 assert.equal(earn.current.received_cents,9040);
 assert.equal(earn.pending.quoted_cents,8000,'Job remains open until completed independently of invoicing');
 assert.equal(earn.months.length,12);
}));
test('Booking date flow presents one calendar and automatically advances from start to finish',()=>{
 const js=read('public/booking-workflow.js'),css=read('public/booking-workflow.css');
 assert.doesNotThrow(()=>new Function(js));
 assert.match(js,/id="fxw-appointment-picker"/);
 assert.match(js,/data-fxw-open-slot="start"/);
 assert.match(js,/data-fxw-open-slot="end"/);
 assert.match(js,/data-fxw-day/);
 assert.match(js,/clock\.onchange=commitSlot/);
 assert.match(js,/chooseStep\('end'\)/);
 assert.match(js,/Finish 1 hour later/);
 assert.match(js,/86400000/);
 assert.doesNotMatch(js,/text\('start_at','Start date & time'/);
 assert.match(css,/\.fxw-picker-days\{display:grid;grid-template-columns:repeat\(7/);
});
test('Business performance has quick period controls and three simple visuals with accessible details',()=>{
 const js=read('public/admin.js'),css=read('public/operations.css');
 assert.doesNotThrow(()=>new Function(js));
 assert.match(js,/id="ops-period"/);
 assert.match(js,/data\.earnings/);
 assert.match(js,/id="ops-chart-view"/);
 assert.match(js,/id="ops-chart-style"/);
 assert.match(js,/ops-service-donut/);
 assert.match(js,/ops-status-chart/);
 assert.match(js,/ops-earnings-details/);
 assert.match(css,/\.ops-pending-head/);
});
