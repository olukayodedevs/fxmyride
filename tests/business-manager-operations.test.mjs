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
