import {syncApartmentEventOperations,unallocatedInventoryQuantity} from './commercial-events.mjs';
import {platformAPI,enforceRecordScope,filterLegacyResult} from './platform.mjs';
import {assertScheduleAllowed,assertCompletionAllowed} from './workspace-operations.mjs';
import {readBusinessPreferences} from './governance.mjs';
import {currentCommunicationConsent,runAutomationEvent,recordSystemError} from './automation-platform.mjs';
import {apartmentEvents,validateApartmentEvent} from './apartment-events.mjs';
import {randomUUID,randomBytes} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {can,requirePermission,PERMISSIONS,publicUser} from './permissions.mjs';
import {settings,saveSetting,defaultServices} from './settings.mjs';
import {hashPassword,verifyPassword,newTotpSecret,totp,verifySecondFactor,digest,validatePost} from './security.mjs';
import {cleanHTML,safeImage} from './content.mjs';
const fail=(text,status=400)=>{throw Object.assign(Error(text),{status});};
// Service quotes and collected money are separate measures. A completed job
// contributes to completed-work value, never to payments received.
const reportMonthFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit'});
const reportMonth=timestamp=>{
 const p=Object.fromEntries(reportMonthFormatter.formatToParts(timestamp).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
 return p.year+'-'+p.month;
};
function businessEarnings(db,now){
 const current=reportMonth(now),[year,month]=current.split('-').map(Number);
 const months=Array.from({length:12},(_,i)=>{
  const key=new Date(Date.UTC(year,month-12+i,1)).toISOString().slice(0,7);
  return {month:key,completed_jobs:0,priced_jobs:0,quoted_work_cents:0,received_cents:0,
   issued_sales_cents:0,booked_jobs:0};
 });
 const byMonth=new Map(months.map(row=>[row.month,row]));
 const jobs=db.prepare(`SELECT w.id,w.title,w.status,w.created_at,
   COALESCE(w.completed_at,w.updated_at) AS completed_at,p.unit_cents,
   b.start_at,b.end_at
   FROM work_orders w LEFT JOIN work_order_pricing p ON p.work_order_id=w.id
   LEFT JOIN bookings b ON b.id=w.booking_id
   WHERE w.deleted_at IS NULL ORDER BY w.created_at DESC LIMIT 50000`).all();
 const pending={jobs:0,priced_jobs:0,unpriced_jobs:0,quoted_cents:0,service_mix:[],statuses:[]};
 const pendingServices=new Map(),statuses=new Map(),serviceMonths=new Map();
 const completed=[];
 const addService=(map,label,cents)=>{const existing=map.get(label)||{service:label,jobs:0,priced_jobs:0,quoted_work_cents:0};
  existing.jobs++;if(cents!==null&&cents!==undefined){existing.priced_jobs++;existing.quoted_work_cents+=cents;}
  map.set(label,existing);
 };
 for(const job of jobs){
  const label=job.title.split(' — ')[0],amount=job.unit_cents;
  if(['draft','quoted','confirmed','scheduled','in_progress'].includes(job.status)){
   pending.jobs++;pending.priced_jobs+=amount!==null&&amount!==undefined?1:0;
   pending.quoted_cents+=amount||0;
   addService(pendingServices,label,amount);
   statuses.set(job.status,(statuses.get(job.status)||0)+1);
  }
  const created=byMonth.get(reportMonth(job.created_at));
  if(created)created.booked_jobs++;
  if(job.status!=='completed')continue;
  completed.push(job);
  const period=reportMonth(job.completed_at),m=byMonth.get(period);
  if(!m)continue;
  m.completed_jobs++;
  if(amount!==null&&amount!==undefined){m.priced_jobs++;m.quoted_work_cents+=amount;}
  const key=period+'|'+label,part=serviceMonths.get(key)||{month:period,service:label,jobs:0,priced_jobs:0,quoted_work_cents:0};
  part.jobs++;
  if(amount!==null&&amount!==undefined){part.priced_jobs++;part.quoted_work_cents+=amount;}
  serviceMonths.set(key,part);
 }
 pending.unpriced_jobs=pending.jobs-pending.priced_jobs;
 pending.service_mix=[...pendingServices.values()].sort((a,b)=>b.quoted_work_cents-a.quoted_work_cents).slice(0,10);
 pending.statuses=[...statuses].map(([status,jobs])=>({status,jobs}));
 for(const payment of db.prepare("SELECT amount_cents,created_at FROM payment_records WHERE status='received' ORDER BY created_at DESC LIMIT 50000").all()){
  const row=byMonth.get(reportMonth(payment.created_at));
  if(row)row.received_cents+=payment.amount_cents;
 }
 const issued=db.prepare(`SELECT i.id,i.total_cents,COALESCE(i.issued_at,i.created_at) AS at,
  COALESCE((SELECT SUM(c.total_cents) FROM financial_credit_notes c WHERE c.invoice_id=i.id),0) AS credited
  FROM invoices i WHERE i.status IN ('sent','issued','paid') ORDER BY at DESC LIMIT 50000`).all();
 for(const invoice of issued){
  const row=byMonth.get(reportMonth(invoice.at));
  if(row)row.issued_sales_cents+=Math.max(0,invoice.total_cents-invoice.credited);
 }
 const currentMonth=byMonth.get(current);
 const topServices=[...serviceMonths.values()].filter(x=>x.month===current)
  .sort((a,b)=>b.quoted_work_cents-a.quoted_work_cents).slice(0,7);
 return {month:current,current:currentMonth,months,pending,
  top_services:topServices,service_months:[...serviceMonths.values()],
  recent_jobs:completed.slice(0,18)};
}
function legacyAdminAPI(db,u,route,method,d,query,config){
const check=p=>requirePermission(u,p),audit=(action,target='')=>db.prepare('INSERT INTO audit(user_id,action,target,created_at) VALUES(?,?,?,?)').run(u.id,action,target,Date.now());
const get=id=>db.prepare('SELECT * FROM posts WHERE id=?').get(id);
const allowed=p=>!!p&&(can(u,'posts.editAll')||(p.author_id===u.id&&can(u,'posts.editOwn')));
if(route==='me')return {user:publicUser(u),permissions:PERMISSIONS,emailConfigured:!!(process.env.RESEND_API_KEY&&process.env.EMAIL_FROM)};
const lifecycleFilter={active:'deleted_at IS NULL AND archived_at IS NULL',archived:'deleted_at IS NULL AND archived_at IS NOT NULL',trash:'deleted_at IS NOT NULL'};
const selectedView=()=>{const view=query?.get('view')||'active';if(!Object.hasOwn(lifecycleFilter,view))fail('Unknown record view.');return view;};
const checkedIds=(ids,limit=100)=>{if(!Array.isArray(ids)||!ids.length||ids.length>limit||ids.some(id=>typeof id!=='string'||!id.trim()||id.length>100))fail('Select between 1 and '+limit+' valid records.');return [...new Set(ids)];};
if(route==='leads'){
 check('leads.view');
 if(method==='GET')return db.prepare('SELECT * FROM leads WHERE '+lifecycleFilter[selectedView()]+' ORDER BY created_at DESC LIMIT 3000').all();
 check('leads.edit');
 if(method==='POST'){
  const action=String(d.action||'');
  const updates={
   bulk_close:"UPDATE leads SET status='closed' WHERE id=? AND deleted_at IS NULL AND archived_at IS NULL",
   bulk_archive:'UPDATE leads SET archived_at=? WHERE id=? AND archived_at IS NULL AND deleted_at IS NULL',
   bulk_trash:'UPDATE leads SET deleted_at=? WHERE id=? AND deleted_at IS NULL',
   bulk_restore:'UPDATE leads SET archived_at=NULL,deleted_at=NULL WHERE id=? AND (archived_at IS NOT NULL OR deleted_at IS NOT NULL)',
   bulk_purge:'DELETE FROM leads WHERE id=? AND deleted_at IS NOT NULL'
  };
  if(!Object.hasOwn(updates,action))fail('Unknown request action.');
  const ids=checkedIds(d.ids),now=Date.now(),stmt=db.prepare(updates[action]);
  const linked=db.prepare('SELECT id FROM work_orders WHERE lead_id=? LIMIT 1');
  const booked=db.prepare('SELECT id FROM bookings WHERE lead_id=? LIMIT 1');
  let count=0;db.exec('BEGIN');
  try{
   for(const id of ids){
    if(action==='bulk_purge'&&(linked.get(id)||booked.get(id)))fail('Cannot permanently remove a request linked to a job or booking. Keep it in Trash to preserve work history.',409);
    count+=['bulk_archive','bulk_trash'].includes(action)?stmt.run(now,id).changes:stmt.run(id).changes;
   }
   audit('leads.'+action,String(count));
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return {ok:true,count};
 }
 if(method!=='PATCH')fail('Method not allowed.',405);
 if(!['incomplete','new','contacted','booked','completed','closed'].includes(d.status)||typeof d.notes!=='string'||d.notes.length>5000)fail('Invalid status or notes.');
 if(d.status==='booked'){
  // Booking a lead creates a confirmed work order even when the appointment
  // date is still pending. Do not require a calendar event for that job.
  const linked=db.prepare("SELECT id FROM work_orders WHERE lead_id=? AND status NOT IN ('draft','cancelled') LIMIT 1").get(d.id);
  if(!linked)fail('Use Book job to confirm the customer and job before marking this lead as booked.',409);
 }
 if(d.follow_up_at!==null&&(!Number.isFinite(d.follow_up_at)||d.follow_up_at<0))fail('Invalid reminder.');
 const update=db.prepare('UPDATE leads SET status=?,notes=?,follow_up_at=? WHERE id=? AND deleted_at IS NULL AND archived_at IS NULL').run(d.status,d.notes,d.follow_up_at,d.id);
 if(!update.changes)fail('Request not found in active records. Restore it before editing.',404);
 audit('lead.updated',d.id);return {ok:true};
}
if(route==='finance'){
 check('finance.view');
 if(method==='GET')return {estimates:db.prepare('SELECT * FROM estimates ORDER BY created_at DESC LIMIT 2000').all(),invoices:db.prepare('SELECT * FROM invoices ORDER BY created_at DESC LIMIT 2000').all(),payments:db.prepare('SELECT * FROM payment_records ORDER BY created_at DESC LIMIT 3000').all()};
 check('finance.manage');
 const now=Date.now(),action=String(d.action||'');
 const money=x=>Number.isSafeInteger(x)&&x>=0&&x<=100000000;
 if(action==='estimate'){
  const job=db.prepare('SELECT * FROM work_orders WHERE id=?').get(d.work_order_id);
  if(!job)fail('Choose a valid work order.');
  const lines=Array.isArray(d.lines)?d.lines:[],taxRate=Number(d.tax_rate);
  if(!lines.length||lines.length>40||!Number.isFinite(taxRate)||taxRate<0||taxRate>0.3)fail('Check estimate lines and tax rate.');
  let subtotal=0;
  for(const l of lines){if(typeof l.description!=='string'||!l.description.trim()||l.description.length>250||!Number.isInteger(l.quantity)||l.quantity<1||l.quantity>10000||!money(l.unit_cents))fail('Check estimate line items.');subtotal+=l.quantity*l.unit_cents;}
  const tax=Math.round(subtotal*taxRate),total=subtotal+tax;
  if(!money(subtotal)||!money(tax)||!money(total))fail('Estimate total is too large.');
  const id=randomUUID();
  db.prepare('INSERT INTO estimates(id,work_order_id,customer_id,status,currency,lines_json,subtotal_cents,tax_cents,total_cents,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,job.id,job.customer_id,'draft','CAD',JSON.stringify({items:lines,tax_rate:taxRate}),subtotal,tax,total,now,now);
  audit('estimate.created',id);return {ok:true,id};
 }
 if(action==='estimate_status'){
  const e=db.prepare('SELECT * FROM estimates WHERE id=?').get(d.id);if(!e)fail('Estimate not found.',404);
  if(!['draft','sent','accepted','declined'].includes(d.status))fail('Invalid estimate status.');
  if(db.prepare('SELECT id FROM invoices WHERE estimate_id=?').get(e.id))fail('An invoiced estimate cannot be changed.',409);
  db.prepare('UPDATE estimates SET status=?,updated_at=? WHERE id=?').run(d.status,now,e.id);audit('estimate.status',e.id);return {ok:true};
 }
 if(action==='invoice'){
  const e=db.prepare('SELECT * FROM estimates WHERE id=?').get(d.estimate_id);if(!e)fail('Estimate not found.',404);
  const prior=db.prepare('SELECT id FROM invoices WHERE estimate_id=?').get(e.id);if(prior)return {ok:true,id:prior.id,existing:true};
  const id=randomUUID();db.prepare('INSERT INTO invoices(id,estimate_id,work_order_id,customer_id,status,currency,lines_json,subtotal_cents,tax_cents,total_cents,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(id,e.id,e.work_order_id,e.customer_id,'draft',e.currency,e.lines_json,e.subtotal_cents,e.tax_cents,e.total_cents,now,now);audit('invoice.created',id);return {ok:true,id};
 }
 if(action==='invoice_direct'){
  const job=db.prepare('SELECT * FROM work_orders WHERE id=?').get(d.work_order_id);
  if(!job)fail('Choose a valid work order.');
  const lines=Array.isArray(d.lines)?d.lines:[],taxRate=Number(d.tax_rate);
  if(!lines.length||lines.length>40||!Number.isFinite(taxRate)||taxRate<0||taxRate>0.3)fail('Check invoice lines and tax rate.');
  let subtotal=0;
  for(const l of lines){if(typeof l.description!=='string'||!l.description.trim()||l.description.length>250||!Number.isInteger(l.quantity)||l.quantity<1||l.quantity>10000||!money(l.unit_cents))fail('Check invoice line items.');subtotal+=l.quantity*l.unit_cents;}
  const tax=Math.round(subtotal*taxRate),total=subtotal+tax;
  if(!money(subtotal)||!money(tax)||!money(total))fail('Invoice total is too large.');
  const id=randomUUID();
  db.prepare('INSERT INTO invoices(id,estimate_id,work_order_id,customer_id,status,currency,lines_json,subtotal_cents,tax_cents,total_cents,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(id,null,job.id,job.customer_id,'draft','CAD',JSON.stringify({items:lines,tax_rate:taxRate}),subtotal,tax,total,now,now);
  audit('invoice.created',id);return {ok:true,id};
 }
 if(action==='invoice_status'){
  const i=db.prepare('SELECT * FROM invoices WHERE id=?').get(d.id);if(!i)fail('Invoice not found.',404);
  if(!['draft','sent','void'].includes(d.status))fail('Invalid invoice status.');
  if(db.prepare("SELECT id FROM payment_records WHERE invoice_id=? AND status='received'").get(i.id))fail('Cannot change status of an invoice with received payments.');
  db.prepare('UPDATE invoices SET status=?,updated_at=? WHERE id=?').run(d.status,now,i.id);db.prepare('DELETE FROM invoice_pdf_cache WHERE invoice_id=?').run(i.id);audit('invoice.status',i.id);return {ok:true};
 }
 if(action==='payment'){
  const i=db.prepare('SELECT * FROM invoices WHERE id=?').get(d.invoice_id);if(!i||i.status==='void')fail('Choose an active invoice.');
  if(!money(d.amount_cents)||d.amount_cents===0)fail('Enter a valid payment amount.');
  const paid=db.prepare("SELECT COALESCE(SUM(amount_cents),0) AS total FROM payment_records WHERE invoice_id=? AND status='received'").get(i.id).total;
  if(d.amount_cents>i.total_cents-paid)fail('Payment exceeds the outstanding invoice balance.');
  const provider=String(d.provider||'').trim(),reference=String(d.provider_reference||'').trim();
  if(!['cash','etransfer','card','cheque','other'].includes(provider)||reference.length>150)fail('Choose a payment method.');
  const id=randomUUID();db.prepare('INSERT INTO payment_records(id,invoice_id,provider,provider_reference,status,amount_cents,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').run(id,i.id,provider,reference,'received',d.amount_cents,now,now);db.prepare('DELETE FROM invoice_pdf_cache WHERE invoice_id=?').run(i.id);audit('payment.recorded',id);return {ok:true,id};
 }
 fail('Unknown finance action.');
}
if(route==='service-history') {
 check('leads.view');
 if(method!=='GET')fail('Method not allowed.',405);
 const customerId=String(query?.get('customer_id')||'');
 if(!customerId||customerId.length>100)fail('Choose a customer.');
 const customer=db.prepare('SELECT * FROM customers WHERE id=? AND deleted_at IS NULL').get(customerId);
 if(!customer)fail('Customer not found.',404);
 const vehicles=db.prepare('SELECT * FROM vehicles WHERE customer_id=? ORDER BY created_at DESC').all(customerId);
 const orders=db.prepare('SELECT * FROM work_orders WHERE customer_id=? AND deleted_at IS NULL ORDER BY created_at DESC').all(customerId);
 const estimates=db.prepare('SELECT * FROM estimates WHERE customer_id=? ORDER BY created_at DESC').all(customerId);
 const invoices=db.prepare("SELECT * FROM invoices WHERE customer_id=? AND status!='deleted' ORDER BY created_at DESC").all(customerId);
 const payments=db.prepare('SELECT p.* FROM payment_records p JOIN invoices i ON i.id=p.invoice_id WHERE i.customer_id=? ORDER BY p.created_at DESC').all(customerId);
 const bookings=db.prepare('SELECT DISTINCT b.* FROM bookings b JOIN work_orders w ON w.booking_id=b.id WHERE w.customer_id=? AND w.deleted_at IS NULL ORDER BY b.start_at DESC').all(customerId);
 return {customer,vehicles,orders,estimates,invoices,payments,bookings};
}
if(route==='crm'){
 check('leads.view');
 if(method==='GET'){
  // Listing CRM records must be read-only. Previously, opening this page recreated
  // customers from legacy leads, including profiles the owner permanently deleted.
  // Import from service requests is now an explicit user action in the dashboard.
  const known=db.prepare('SELECT phone,email FROM customers').all();
  const norm=p=>String(p||'').replace(/\D/g,'').slice(-10);
  const phoneMap=new Map(),emailMap=new Map();
  for(const c of known){
   if(norm(c.phone))phoneMap.set(norm(c.phone),true);
   const email=String(c.email||'').trim().toLowerCase();
   if(email)emailMap.set(email,true);
  }
  return {knownCustomerPhones:[...phoneMap.keys()],knownCustomerEmails:[...emailMap.keys()],customers:db.prepare('SELECT * FROM customers WHERE '+lifecycleFilter[selectedView()]+' ORDER BY updated_at DESC LIMIT 2000').all(),vehicles:db.prepare('SELECT * FROM vehicles ORDER BY created_at DESC LIMIT 4000').all(),orders:db.prepare('SELECT * FROM work_orders WHERE deleted_at IS NULL ORDER BY updated_at DESC LIMIT 3000').all(),assignments:db.prepare('SELECT a.work_order_id,a.user_id,u.name FROM job_assignments a JOIN users u ON u.id=a.user_id').all(),staff:db.prepare('SELECT id,name FROM users WHERE active=1 ORDER BY name').all(),bookings:db.prepare('SELECT id,title,start_at,end_at,status FROM bookings ORDER BY start_at DESC LIMIT 1000').all()};
 }
 check('leads.edit');
 const action=String(d.action||''),now=Date.now();
 if(['bulk_delete_customers','bulk_archive_customers','bulk_trash_customers','bulk_restore_customers','bulk_purge_customers'].includes(action)){
  const op=action==='bulk_delete_customers'?'bulk_trash_customers':action;
  const ids=checkedIds(d.ids,50);
  const updates={
   bulk_archive_customers:'UPDATE customers SET archived_at=?,updated_at=? WHERE id=? AND deleted_at IS NULL AND archived_at IS NULL',
   bulk_trash_customers:'UPDATE customers SET deleted_at=?,updated_at=? WHERE id=? AND deleted_at IS NULL',
   bulk_restore_customers:'UPDATE customers SET deleted_at=NULL,archived_at=NULL,updated_at=? WHERE id=? AND (deleted_at IS NOT NULL OR archived_at IS NOT NULL)'
  };
  const stmt=updates[op]?db.prepare(updates[op]):null;
  const checkTrash=db.prepare('SELECT id FROM customers WHERE id=? AND deleted_at IS NOT NULL');
  const billing=db.prepare('SELECT id FROM invoices WHERE customer_id=? UNION SELECT id FROM estimates WHERE customer_id=? LIMIT 1');
  const ordersForCustomer=db.prepare('SELECT id,booking_id FROM work_orders WHERE customer_id=?');
  const dropAssignments=db.prepare('DELETE FROM job_assignments WHERE work_order_id=?');
  const dropBooking=db.prepare("DELETE FROM bookings WHERE id=? AND kind='job'");
  const dropOrders=db.prepare('DELETE FROM work_orders WHERE customer_id=?');
  const dropReminders=db.prepare('DELETE FROM maintenance_reminders WHERE customer_id=?');
  const dropOutbox=db.prepare('DELETE FROM notification_outbox WHERE customer_id=?');
  const dropVehicles=db.prepare('DELETE FROM vehicles WHERE customer_id=?');
  const dropCustomer=db.prepare('DELETE FROM customers WHERE id=? AND deleted_at IS NOT NULL');
  let count=0;db.exec('BEGIN');
  try{
   for(const id of ids){
    if(op==='bulk_purge_customers'){
     if(!checkTrash.get(id))continue;
     if(billing.get(id,id))fail('Cannot permanently erase a customer with estimates or invoices. The customer can remain in Trash while billing history is retained.',409);
     const linkedOrders=ordersForCustomer.all(id);
     for(const job of linkedOrders){
      dropAssignments.run(job.id);
      if(job.booking_id)dropBooking.run(job.booking_id);
     }
     dropOrders.run(id);
     dropReminders.run(id);
     dropOutbox.run(id);
     dropVehicles.run(id);
     count+=dropCustomer.run(id).changes;
    }else{
     count+=op==='bulk_restore_customers'?stmt.run(now,id).changes:stmt.run(now,now,id).changes;
    }
   }
   audit('customers.'+op,String(count));db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return {ok:true,count};
 }
 if(action==='create_customer_from_request'){
  const lead=db.prepare('SELECT * FROM leads WHERE id=? AND deleted_at IS NULL').get(String(d.lead_id||''));
  if(!lead)fail('Service request not found.',404);
  if(lead.status==='incomplete')fail('Finish the service request before creating a customer.',409);
  let info={};try{info=JSON.parse(lead.details||'{}');}catch{}
  // Allow a staff member to review and correct customer contact details before
  // converting a completed request. The original request is never rewritten.
  const displayName=String(d.name===undefined?lead.name:d.name).trim();
  const displayPhone=String(d.phone===undefined?lead.phone:d.phone).trim();
  const displayEmail=String(d.email===undefined?lead.email:d.email).trim().toLowerCase();
  const displayCity=String(d.city===undefined?lead.city:d.city).trim();
  const displayAddress=String(d.address||'').trim();
  const displayPostal=String(d.postal_code||'').trim();
  const extraNotes=String(d.notes||'').trim();
  if(displayName.length<2||displayName.length>120||!displayPhone||displayPhone.length>40||displayEmail.length>180
   ||displayEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(displayEmail)
   ||displayCity.length>100||displayAddress.length>250||displayPostal.length>20||extraNotes.length>2000)
   fail('Check the customer contact details.');
  const norm=p=>String(p||'').replace(/\D/g,'').slice(-10);
  const phone=norm(displayPhone),email=displayEmail;
  const customers=db.prepare('SELECT * FROM customers WHERE deleted_at IS NULL').all();
  let customer=customers.find(c=>phone&&norm(c.phone)===phone)||customers.find(c=>email&&String(c.email||'').toLowerCase()===email);
  if(customer?.archived_at)fail('A matching customer is archived. Restore the profile first.',409);
  const prior=db.prepare('SELECT * FROM work_orders WHERE lead_id=?').get(lead.id);
  if(prior)return {ok:true,customer_id:prior.customer_id,work_order_id:prior.id,existing:true};
  const year=String(info['vehicle-year']||info.year||'').trim();
  const make=String(info['vehicle-make']||info.make||'').trim();
  const model=String(info['vehicle-model']||info.model||'').trim();
  const validVehicle=/^\\d{4}$/.test(year)&&+year>=1900&&+year<=new Date().getFullYear()+2&&make&&model;
  const notes=[info.unit?'Unit: '+info.unit:'',info.apartment?'Apartment: '+info.apartment:'',info['preferred-time']?'Preferred time: '+info['preferred-time']:'',info['tire-size']?'Tire size: '+info['tire-size']:''].filter(Boolean).join(' | ').slice(0,2000);
  const customerId=customer?.id||randomUUID(),jobId=randomUUID();
  let vehicleId=null;
  db.exec('BEGIN');try{
   if(!customer)db.prepare('INSERT INTO customers(id,name,phone,email,notes,created_at,updated_at,address,city,postal_code) VALUES(?,?,?,?,?,?,?,?,?,?)').run(customerId,displayName,displayPhone,displayEmail,[notes,extraNotes].filter(Boolean).join(' | ').slice(0,2000),now,now,displayAddress||String(info.address||'').slice(0,250),displayCity,displayPostal);
   if(validVehicle){
    const existing=db.prepare('SELECT id FROM vehicles WHERE customer_id=? AND year=? AND lower(make)=lower(?) AND lower(model)=lower(?) LIMIT 1').get(customerId,year,make,model);
    vehicleId=existing?.id||randomUUID();
    if(!existing)db.prepare('INSERT INTO vehicles(id,customer_id,year,make,model,notes,created_at) VALUES(?,?,?,?,?,?,?)').run(vehicleId,customerId,year,make.slice(0,100),model.slice(0,100),notes,now);
   }
   const title=(String(info['tire-service']||lead.service||'Service')+' — '+lead.name).slice(0,150);
   const description=['Imported from service request '+lead.id,info['tire-service']||'',info.notes||'',lead.notes||'',notes].filter(Boolean).join('\\n').slice(0,5000);
   db.prepare('INSERT INTO work_orders(id,customer_id,vehicle_id,lead_id,title,status,description,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)').run(jobId,customerId,vehicleId,lead.id,title,'draft',description,now,now);
   audit('request.customer_created',lead.id);
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return {ok:true,customer_id:customerId,vehicle_id:vehicleId,work_order_id:jobId,existing:!!customer};
 }
 if(action==='convert'){
  const l=db.prepare('SELECT * FROM leads WHERE id=?').get(d.lead_id);if(!l)fail('Service request not found.',404);
  const existing=db.prepare('SELECT id FROM work_orders WHERE lead_id=?').get(l.id);if(existing)return {ok:true,id:existing.id,existing:true};
  const norm=p=>String(p||'').replace(/\D/g,'').slice(-10);
  const cs=db.prepare('SELECT * FROM customers').all();
  let c=cs.find(c=>norm(c.phone)&&norm(c.phone)===norm(l.phone))||cs.find(c=>!l.phone&&l.email&&c.email.toLowerCase()===l.email.toLowerCase());
  if(!c)fail('Open Customers first to import this request.',409);
  const title=String(l.service||'Service')+' — '+String(l.name||'Customer');
  const id=randomUUID();
  db.prepare('INSERT INTO work_orders(id,customer_id,lead_id,title,status,description,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').run(id,c.id,l.id,title.slice(0,150),'draft','Created from service request '+l.id,now,now);
  audit('work_order.converted',id);return {ok:true,id,customer_id:c.id};
 }
 if(action==='assign'){
  const o=db.prepare('SELECT id FROM work_orders WHERE id=?').get(d.id);if(!o)fail('Work order not found.',404);
  const user=db.prepare('SELECT id FROM users WHERE id=? AND active=1').get(d.user_id);if(!user)fail('Choose an active staff member.');
  const scheduled=db.prepare("SELECT b.* FROM bookings b JOIN work_orders w ON w.booking_id=b.id WHERE w.id=? AND b.status='confirmed'").get(o.id);
  if(scheduled)assertScheduleAllowed(db,{workOrderId:o.id,bookingId:scheduled.id,start:scheduled.start_at,end:scheduled.end_at,staffIds:[...db.prepare('SELECT user_id FROM job_assignments WHERE work_order_id=?').all(o.id).map(a=>a.user_id),user.id]});
  db.prepare('INSERT OR IGNORE INTO job_assignments(id,work_order_id,user_id,created_at) VALUES(?,?,?,?)').run(randomUUID(),o.id,user.id,now);
  audit('work_order.assigned',o.id);return {ok:true};
 }
 if(action==='unassign'){
  if(!db.prepare('SELECT id FROM work_orders WHERE id=?').get(d.id))fail('Work order not found.',404);
  db.prepare('DELETE FROM job_assignments WHERE work_order_id=? AND user_id=?').run(d.id,d.user_id);
  audit('work_order.unassigned',d.id);return {ok:true};
 }
 if(action==='job_progress'){
  assertCompletionAllowed(db,d);
  const o=db.prepare('SELECT * FROM work_orders WHERE id=? AND deleted_at IS NULL').get(String(d.id||''));
  if(!o)fail('Work order not found.',404);
  const status=String(d.status||'');
  if(!['draft','quoted','confirmed','scheduled','in_progress','completed','cancelled'].includes(status))fail('Invalid job status.');
  const notes=String(d.notes||'').trim();
  if(notes.length>5000)fail('Job notes must be under 5,000 characters.');
  if(status==='scheduled'&&!o.booking_id)fail('Schedule the appointment before marking this job scheduled.',409);
  if(status==='in_progress'&&!o.booking_id)fail('Schedule the appointment before starting this job.',409);
  if(status==='completed'&&!o.booking_id)fail('A scheduled appointment is required to complete the job.',409);
  const booking=o.booking_id?db.prepare('SELECT * FROM bookings WHERE id=?').get(o.booking_id):null;
  if(['scheduled','in_progress','completed'].includes(status)&&(!booking||booking.status==='cancelled'))fail('This job needs an active calendar booking.',409);
  if(status==='cancelled'&&db.prepare(`SELECT p.id FROM payment_records p JOIN invoices i ON i.id=p.invoice_id
   LEFT JOIN invoice_work_orders link ON link.invoice_id=i.id
   WHERE (i.work_order_id=? OR link.work_order_id=?) AND p.status='received' LIMIT 1`).get(o.id,o.id))
   fail('A paid job cannot be cancelled without resolving billing.',409);
  const description=notes?((o.description||'')+'\\n'+new Date().toISOString()+' — '+notes).slice(-5000):o.description;
  db.exec('BEGIN');try{
   db.prepare(`UPDATE work_orders SET status=?,description=?,completed_at=CASE WHEN ?='completed'
     THEN COALESCE(completed_at,?) ELSE NULL END,updated_at=? WHERE id=?`)
     .run(status,description,status,now,now,o.id);
   if(booking){
    const remaining=db.prepare("SELECT status FROM work_orders WHERE booking_id=? AND deleted_at IS NULL").all(booking.id);
    // A multi-service appointment remains active while any service is active.
    const active=remaining.some(row=>!['cancelled','completed'].includes(row.status));
    const finished=remaining.some(row=>row.status==='completed');
    const bookingStatus=active?'confirmed':finished?'completed':'cancelled';
    const firstActive=db.prepare("SELECT title FROM work_orders WHERE booking_id=? AND deleted_at IS NULL AND status NOT IN ('cancelled','completed') ORDER BY created_at,id LIMIT 1").get(booking.id);
    db.prepare('UPDATE bookings SET status=?,title=COALESCE(?,title) WHERE id=?').run(bookingStatus,firstActive?.title||null,booking.id);
   }
   audit('work_order.progress',o.id);db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return {ok:true,id:o.id,status};
 }
 if(action==='reschedule'){
  check('bookings.manage');
  const o=db.prepare('SELECT * FROM work_orders WHERE id=? AND deleted_at IS NULL').get(String(d.id||''));
  if(!o||!o.booking_id)fail('Schedule the job before rescheduling.',404);
  if(['completed','cancelled'].includes(o.status))fail('Reopen this job before rescheduling.',409);
  const start=Number(d.start_at),end=Number(d.end_at);
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<=0||end<=start||end-start>86400000)fail('Enter valid appointment times.');
  assertScheduleAllowed(db,{workOrderId:o.id,bookingId:o.booking_id,start,end});
  db.exec('BEGIN');try{
   db.prepare("UPDATE bookings SET start_at=?,end_at=?,status='confirmed' WHERE id=?").run(start,end,o.booking_id);
   db.prepare("UPDATE work_orders SET status='scheduled',updated_at=? WHERE id=?").run(now,o.id);
   audit('work_order.rescheduled',o.id);db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return {ok:true,id:o.id,booking_id:o.booking_id};
 }
 if(action==='schedule'){
  check('bookings.manage');
  const o=db.prepare('SELECT * FROM work_orders WHERE id=?').get(d.id);if(!o)fail('Work order not found.',404);
  const start=Number(d.start_at),end=Number(d.end_at);
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<=0||end<=start||end-start>24*3600000)fail('Enter valid start and end times (maximum 24 hours).');
  if(['cancelled','completed'].includes(o.status))fail('Reopen this job before scheduling.');
  const existing=o.booking_id?db.prepare('SELECT * FROM bookings WHERE id=?').get(o.booking_id):null;
  assertScheduleAllowed(db,{workOrderId:o.id,bookingId:existing?.id||'',start,end});
  const bookingId=existing?.id||randomUUID();
  db.exec('BEGIN');try{
   db.prepare('INSERT INTO bookings(id,title,lead_id,start_at,end_at,kind,status,notes) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,start_at=excluded.start_at,end_at=excluded.end_at,status=excluded.status').run(bookingId,o.title,o.lead_id||'',start,end,'job','confirmed','Work order '+o.id);
   db.prepare('UPDATE work_orders SET booking_id=?,status=?,updated_at=? WHERE id=?').run(bookingId,'scheduled',now,o.id);
   audit('work_order.scheduled',o.id);db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return {ok:true,id:o.id,booking_id:bookingId};
 }
 if(action==='customer'){
  if(readBusinessPreferences(db).customers.require_email&&!String(d.email||'').trim())fail('Enter a customer email address.');
  const name=String(d.name||'').trim(),phone=String(d.phone||'').trim(),email=String(d.email||'').trim(),notes=String(d.notes||'').trim();
  if(name.length<2||name.length>120||phone.length>40||email.length>180||notes.length>5000)fail('Check customer information.');
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail('Check customer email.');
  const address=String(d.address||'').trim(),city=String(d.city||'').trim(),postal=String(d.postal_code||'').trim();if(address.length>250||city.length>100||postal.length>20)fail('Check customer address.');
  const id=d.id||randomUUID();if(d.id&&!db.prepare('SELECT id FROM customers WHERE id=?').get(id))fail('Customer not found.',404);
  db.prepare('INSERT INTO customers(id,name,phone,email,notes,created_at,updated_at,address,city,postal_code) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,phone=excluded.phone,email=excluded.email,notes=excluded.notes,address=excluded.address,city=excluded.city,postal_code=excluded.postal_code,updated_at=excluded.updated_at').run(id,name,phone,email,notes,now,now,address,city,postal);audit('customer.saved',id);return {ok:true,id};
 }
 if(action==='vehicle'){
  if(!db.prepare('SELECT id FROM customers WHERE id=? AND deleted_at IS NULL AND archived_at IS NULL').get(d.customer_id))fail('Choose an active customer.',404);
  const year=String(d.year||'').trim(),make=String(d.make||'').trim(),model=String(d.model||'').trim(),plate=String(d.plate||'').trim(),notes=String(d.notes||'').trim();
  if(!/^\d{4}$/.test(year)||+year<1900||+year>new Date().getFullYear()+2||!make||!model||make.length>100||model.length>100||plate.length>30||notes.length>2000)fail('Check vehicle details.');
  const id=d.id||randomUUID();if(d.id&&!db.prepare('SELECT id FROM vehicles WHERE id=? AND customer_id=?').get(id,d.customer_id))fail('Vehicle not found.',404);
  db.prepare('INSERT INTO vehicles(id,customer_id,year,make,model,plate,notes,created_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET year=excluded.year,make=excluded.make,model=excluded.model,plate=excluded.plate,notes=excluded.notes').run(id,d.customer_id,year,make,model,plate,notes,now);audit('vehicle.saved',id);return {ok:true,id};
 }
 if(action==='order'){
  if(!db.prepare('SELECT id FROM customers WHERE id=? AND deleted_at IS NULL AND archived_at IS NULL').get(d.customer_id))fail('Choose an active customer.',404);
  if(d.vehicle_id&&!db.prepare('SELECT id FROM vehicles WHERE id=? AND customer_id=?').get(d.vehicle_id,d.customer_id))fail('Vehicle does not belong to this customer.',400);
  if(d.lead_id&&!db.prepare('SELECT id FROM leads WHERE id=?').get(d.lead_id))fail('Service request not found.',404);
  const title=String(d.title||'').trim(),description=String(d.description||'').trim(),status=String(d.status||'draft');
  if(title.length<2||title.length>150||description.length>5000||!['draft','quoted','confirmed','scheduled','in_progress','completed','cancelled'].includes(status))fail('Check work order details.');
  const id=d.id||randomUUID(),old=d.id?db.prepare('SELECT * FROM work_orders WHERE id=? AND deleted_at IS NULL').get(id):null;
  if(d.id&&!old)fail('Work order not found.',404);
  if(old&&old.customer_id!==d.customer_id)fail('Work order belongs to another customer.',403);
  if(old&&old.booking_id&&old.status!==status)fail('Change scheduled job status through Manage job so the calendar stays synchronized.',409);
  if(d.lead_id&&db.prepare('SELECT id FROM work_orders WHERE lead_id=? AND id!=?').get(d.lead_id,id))fail('This request already has a work order.',409);
  db.prepare('INSERT INTO work_orders(id,customer_id,vehicle_id,lead_id,title,status,description,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET vehicle_id=excluded.vehicle_id,lead_id=excluded.lead_id,title=excluded.title,status=excluded.status,description=excluded.description,updated_at=excluded.updated_at').run(id,d.customer_id,d.vehicle_id||null,d.lead_id||'',title,status,description,old?.created_at||now,now);
  if(old?.booking_id)db.prepare('UPDATE bookings SET title=? WHERE id=? AND title=?').run(title,old.booking_id,old.title);
  audit('work_order.saved',id);return {ok:true,id};
 }
 fail('Unknown customer action.');
}
if(route==='message-templates'){
 check('communications.view');
 const allowed=['customer_name','customer_email','customer_phone','service_location','job_title','job_price','invoice_number','invoice_total','invoice_balance','appointment_date','appointment_time','vehicle','company_name'];
 if(method==='GET')return {templates:db.prepare('SELECT * FROM message_templates ORDER BY updated_at DESC LIMIT 1000').all(),parameters:allowed};
 check('communications.manage');
 const action=String(d.action||'save');
 if(action==='delete'){
  if(!db.prepare('DELETE FROM message_templates WHERE id=?').run(String(d.id||'')).changes)fail('Template not found.',404);
  audit('message_template.deleted',String(d.id));return {ok:true};
 }
 if(action!=='save')fail('Unknown template action.');
 const name=String(d.name||'').trim(),channel=String(d.channel||''),subject=String(d.subject||'').trim(),body=String(d.body||'').trim();
 const category=String(d.category||'other');const categories=['new_customer','estimates','booking','service_updates','invoices','payments','issues','follow_ups','marketing','other'];if(!categories.includes(category))fail('Choose a valid message category.');
 if(!name||name.length>100||!['email','sms'].includes(channel)||subject.length>180||!body||body.length>5000)fail('Check template details.');
 const params=[...subject.matchAll(/{{\s*([a-z_]+)\s*}}/g),...body.matchAll(/{{\s*([a-z_]+)\s*}}/g)].map(x=>x[1]);
 if(params.some(p=>!allowed.includes(p)))fail('Template contains an unknown parameter.');
 const id=String(d.id||randomUUID()),now=Date.now();
 if(d.id&&!db.prepare('SELECT id FROM message_templates WHERE id=?').get(id))fail('Template not found.',404);
 db.prepare('INSERT INTO message_templates(id,name,channel,subject,body,category,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,channel=excluded.channel,subject=excluded.subject,body=excluded.body,category=excluded.category,updated_at=excluded.updated_at').run(id,name,channel,subject,body,category,now,now);
 audit('message_template.saved',id);return {ok:true,id};
}
if(route==='operations'){
 const view=query?.get('view')||'overview';
 const action=String(d?.action||'');
 const viewPermission={overview:'reports.view',reports:'reports.view',dispatch:'dispatch.view',inventory:'inventory.view',communications:'communications.view',automation:'communications.view'};
 if(method==='GET'){check(viewPermission[view]||'leads.view');}
 else if(action.startsWith('communication_')||action.startsWith('automation_'))check(action==='automation_rule'||action==='automation_generate_drafts'?'communications.automations':'communications.manage');
 else if(action.startsWith('inventory_'))check('inventory.manage');
 else if(action.includes('dispatch')||action.includes('assignment'))check('dispatch.manage');
 else check('leads.edit');
 const now=Date.now();
 if(method==='GET'){
  const view=query?.get('view')||'overview';
  if(view==='overview'||view==='reports'){
   const count=sql=>db.prepare(sql).get().n;
   const jobs=db.prepare('SELECT status,COUNT(*) n FROM work_orders WHERE deleted_at IS NULL GROUP BY status').all();
   const invoices=db.prepare("SELECT i.id,i.total_cents,i.status,COALESCE((SELECT SUM(p.amount_cents) FROM payment_records p WHERE p.invoice_id=i.id AND p.status='received'),0) paid_cents,COALESCE((SELECT SUM(c.total_cents) FROM financial_credit_notes c WHERE c.invoice_id=i.id),0) credited_cents FROM invoices i WHERE i.status!='deleted'").all();
   const payments=db.prepare("SELECT COALESCE(SUM(amount_cents),0) n FROM payment_records WHERE status='received'").get().n;
   const byService=db.prepare('SELECT title,COUNT(*) jobs FROM work_orders WHERE deleted_at IS NULL GROUP BY title ORDER BY jobs DESC LIMIT 15').all();
   return {jobs,byService,earnings:can(u,'finance.view')&&(u.is_owner||u.record_scope!=='assigned')?businessEarnings(db,now):null,payments_cents:payments,outstanding_cents:invoices.filter(i=>['sent','paid','issued'].includes(i.status)).reduce((s,i)=>s+Math.max(0,i.total_cents-i.credited_cents-i.paid_cents),0),total_invoiced_cents:invoices.filter(i=>['sent','paid','issued'].includes(i.status)).reduce((s,i)=>s+Math.max(0,i.total_cents-i.credited_cents),0),requests_new:count("SELECT COUNT(*) n FROM leads WHERE deleted_at IS NULL AND status='new'"),customers:count('SELECT COUNT(*) n FROM customers WHERE deleted_at IS NULL'),requests_total:count('SELECT COUNT(*) n FROM leads WHERE deleted_at IS NULL'),converted_requests:count("SELECT COUNT(DISTINCT lead_id) n FROM work_orders WHERE lead_id!=''"),upcoming:db.prepare("SELECT b.id,b.title,b.start_at,b.end_at,o.id work_order_id,c.name customer_name FROM bookings b LEFT JOIN work_orders o ON o.booking_id=b.id LEFT JOIN customers c ON c.id=o.customer_id WHERE b.status='confirmed' AND b.start_at>=? ORDER BY b.start_at LIMIT 30").all(now),unassigned:count("SELECT COUNT(*) n FROM work_orders o WHERE o.status NOT IN ('completed','cancelled') AND NOT EXISTS(SELECT 1 FROM job_assignments a WHERE a.work_order_id=o.id)"),low_stock:count('SELECT COUNT(*) n FROM inventory_items WHERE quantity<=reorder_level')};
  }
  if(view==='dispatch')return {orders:db.prepare("SELECT o.*,c.name customer_name,v.year,v.make,v.model,b.start_at,b.end_at FROM work_orders o LEFT JOIN customers c ON c.id=o.customer_id LEFT JOIN vehicles v ON v.id=o.vehicle_id LEFT JOIN bookings b ON b.id=o.booking_id WHERE o.status NOT IN ('completed','cancelled') AND o.deleted_at IS NULL ORDER BY CASE WHEN b.start_at IS NULL THEN 1 ELSE 0 END,b.start_at,o.created_at LIMIT 2000").all(),assignments:db.prepare('SELECT a.work_order_id,a.user_id,u.name FROM job_assignments a JOIN users u ON u.id=a.user_id').all(),staff:db.prepare('SELECT id,name FROM users WHERE active=1 ORDER BY name').all()};
  if(view==='inventory')return {items:db.prepare('SELECT * FROM inventory_items ORDER BY name LIMIT 2000').all(),usage:db.prepare('SELECT * FROM inventory_usage ORDER BY created_at DESC LIMIT 500').all()};
  if(view==='automation')return {rules:db.prepare('SELECT * FROM communication_automation_rules ORDER BY kind').all(),runs:db.prepare('SELECT r.*,o.status FROM communication_automation_runs r JOIN notification_outbox o ON o.id=r.outbox_id ORDER BY r.created_at DESC LIMIT 100').all(),sending_enabled:false};
  if(view==='communications')return db.prepare('SELECT o.*,c.name customer_name FROM notification_outbox o LEFT JOIN customers c ON c.id=o.customer_id ORDER BY o.created_at DESC LIMIT 1000').all();
  fail('Unknown operations view.');
 }
 if(method!=='POST')fail('Method not allowed.',405);
 if(action==='inventory_item'){
  const name=String(d.name||'').trim(),sku=String(d.sku||'').trim(),qty=Number(d.quantity),level=Number(d.reorder_level),cost=Number(d.unit_cost_cents);
  if(!name||name.length>150||!sku||sku.length>80||![qty,level,cost].every(x=>Number.isSafeInteger(x)&&x>=0)||qty>1000000||level>1000000||cost>100000000)fail('Check inventory item details.');
  const id=String(d.id||randomUUID());
  if(d.id&&!db.prepare('SELECT id FROM inventory_items WHERE id=?').get(id))fail('Inventory item not found.',404);
  db.prepare('INSERT INTO inventory_items(id,sku,name,quantity,reorder_level,unit_cost_cents,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET sku=excluded.sku,name=excluded.name,quantity=excluded.quantity,reorder_level=excluded.reorder_level,unit_cost_cents=excluded.unit_cost_cents,updated_at=excluded.updated_at').run(id,sku,name,qty,level,cost,now,now);
  audit('inventory.item_saved',id);return {ok:true,id};
 }
 if(action==='inventory_use'){
  const item=db.prepare('SELECT * FROM inventory_items WHERE id=?').get(d.item_id),job=db.prepare('SELECT id FROM work_orders WHERE id=?').get(d.work_order_id),qty=Number(d.quantity);
  if(!item||!job)fail('Choose a valid item and work order.',404);
  if(!Number.isSafeInteger(qty)||qty<1||qty>100000)fail('Enter a valid quantity.');
  if(qty>unallocatedInventoryQuantity(db,item.id))fail('This stock is reserved for an apartment event.',409);
  const id=randomUUID();db.exec('BEGIN');try{
   if(!db.prepare('UPDATE inventory_items SET quantity=quantity-?,updated_at=? WHERE id=? AND quantity>=?').run(qty,now,item.id,qty).changes)fail('Not enough inventory in stock.',409);
   db.prepare('INSERT INTO inventory_usage(id,work_order_id,item_id,quantity,unit_cost_cents,created_at) VALUES(?,?,?,?,?,?)').run(id,job.id,item.id,qty,item.unit_cost_cents,now);
   audit('inventory.used',job.id);db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}return {ok:true,id};
 }
 if(action==='automation_rule'){
  const kind=String(d.kind||''),channel=String(d.channel||''),hours=Number(d.lead_hours);
  if(!['appointment_reminder','estimate_followup','payment_reminder'].includes(kind)||!['email','sms'].includes(channel)||!Number.isSafeInteger(hours)||hours<1||hours>720||typeof d.enabled!=='boolean')fail('Invalid automation settings.');
  db.prepare('UPDATE communication_automation_rules SET enabled=?,channel=?,lead_hours=?,updated_at=? WHERE kind=?').run(d.enabled?1:0,channel,hours,now,kind);
  audit('automation.rule_updated',kind);return {ok:true};
 }
 if(action==='automation_generate_drafts'){
  const kind=String(d.kind||''),rule=db.prepare('SELECT * FROM communication_automation_rules WHERE kind=?').get(kind);
  if(!rule)fail('Unknown automation rule.',404);
  if(!rule.enabled)fail('Enable the rule before generating drafts.',409);
  const horizon=now+rule.lead_hours*3600000;
  let candidates=[];
  if(kind==='appointment_reminder')candidates=db.prepare("SELECT DISTINCT b.id source_id,o.customer_id,b.title,b.start_at due_at FROM bookings b JOIN work_orders o ON o.booking_id=b.id JOIN customers c ON c.id=o.customer_id WHERE b.status='confirmed' AND o.deleted_at IS NULL AND b.start_at>? AND b.start_at<=? AND c.deleted_at IS NULL AND c.archived_at IS NULL ORDER BY b.start_at LIMIT 100").all(now,horizon);
  if(kind==='estimate_followup')candidates=db.prepare("SELECT e.id source_id,e.customer_id,o.title,e.created_at due_at FROM estimates e LEFT JOIN work_orders o ON o.id=e.work_order_id JOIN customers c ON c.id=e.customer_id WHERE e.status='draft' AND e.created_at<=? AND c.deleted_at IS NULL AND c.archived_at IS NULL ORDER BY e.created_at LIMIT 100").all(now-rule.lead_hours*3600000);
  if(kind==='payment_reminder')candidates=db.prepare("SELECT i.id source_id,i.customer_id,o.title,i.created_at due_at FROM invoices i LEFT JOIN work_orders o ON o.id=i.work_order_id JOIN customers c ON c.id=i.customer_id WHERE i.status IN ('sent','issued') AND i.created_at<=? AND i.total_cents>COALESCE((SELECT SUM(p.amount_cents) FROM payment_records p WHERE p.invoice_id=i.id AND p.status='received'),0) AND c.deleted_at IS NULL AND c.archived_at IS NULL ORDER BY i.created_at LIMIT 100").all(now-rule.lead_hours*3600000);
  let created=0,skipped=0;db.exec('BEGIN');try{
   for(const item of candidates){
    if(db.prepare('SELECT 1 FROM communication_automation_runs WHERE rule_id=? AND source_id=?').get(kind,item.source_id)){skipped++;continue;}
    const customer=db.prepare('SELECT email,phone FROM customers WHERE id=?').get(item.customer_id);
    if(!(rule.channel==='email'?customer?.email:customer?.phone)){skipped++;continue;}
    const id=randomUUID(),title=String(item.title||'your service');
    const message=kind==='appointment_reminder'?'Reminder: your appointment for '+title+' is scheduled for '+new Date(item.due_at).toLocaleString('en-CA')+'. Please contact us if you need to reschedule.':kind==='estimate_followup'?'Following up about your estimate for '+title+'. Please contact us if you have questions.':'A payment may be outstanding for '+title+'. Please contact us to review your invoice.';
    db.prepare("INSERT INTO notification_outbox(id,customer_id,channel,template_key,payload_json,status,consent_recorded,created_at,updated_at) VALUES(?,?,?,?,?,'draft',0,?,?)").run(id,item.customer_id,rule.channel,kind,JSON.stringify({message,subject:kind.replaceAll('_',' '),invoice_id:kind==='payment_reminder'?item.source_id:''}),now,now);
    db.prepare('INSERT INTO communication_automation_runs(id,rule_id,source_id,outbox_id,created_at) VALUES(?,?,?,?,?)').run(randomUUID(),kind,item.source_id,id,now);created++;
   }
   audit('automation.drafts_generated',kind+':'+created);db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return {ok:true,created,skipped,delivery_enabled:false};
 }
 if(action==='communication_delivery_preview'){
  const record=db.prepare('SELECT o.*,c.name customer_name,c.email customer_email,c.phone customer_phone FROM notification_outbox o LEFT JOIN customers c ON c.id=o.customer_id WHERE o.id=?').get(String(d.id||''));
  if(!record)fail('Message not found.',404);
  let payload={};try{payload=JSON.parse(record.payload_json||'{}');}catch{}
  const destination=record.channel==='email'?record.customer_email:record.customer_phone;
  const invoiceId=String(payload.invoice_id||'');
  const invoiceValid=invoiceId?!!db.prepare('SELECT id FROM invoices WHERE id=? AND customer_id=?').get(invoiceId,record.customer_id):true;
  return {id:record.id,status:record.status,channel:record.channel,customer_name:record.customer_name||'',destination:destination||'',subject:String(payload.subject||''),message:String(payload.message||''),invoice_id:invoiceValid?invoiceId:'',consent_recorded:record.consent_recorded===1,delivery_enabled:false,attempts:record.delivery_attempts||0,last_error:record.last_error||'',provider_message_id:record.provider_message_id||'',sent_at:record.sent_at||null,checks:{ready:record.status==='ready',consent:record.consent_recorded===1,destination:!!destination,content:!!String(payload.message||'').trim(),invoice:invoiceValid}};
 }
 if(action==='communication_send')fail('Customer message delivery is disabled. Preview and approve drafts only.',409);
 if(action==='communication_update'){
 const record=db.prepare('SELECT * FROM notification_outbox WHERE id=?').get(String(d.id||''));
 if(!record)fail('Message not found.',404);
 if(!['draft','ready'].includes(record.status))fail('Only draft and ready messages may be edited.',409);
 const channel=String(d.channel||''),message=String(d.message||'').trim(),subject=String(d.subject||'').trim(),invoiceId=String(d.invoice_id||''),next=String(d.status||'draft');
 if(!['email','sms'].includes(channel)||!message||message.length>3000||subject.length>180||!['draft','ready'].includes(next))fail('Check message fields.');
 if(message.includes('{{')||subject.includes('{{'))fail('Resolve template parameters before saving.');
 const customer=db.prepare('SELECT id,email,phone FROM customers WHERE id=? AND deleted_at IS NULL').get(record.customer_id);
 if(!customer)fail('Customer not found.',404);
 if(invoiceId&&!db.prepare('SELECT id FROM invoices WHERE id=? AND customer_id=?').get(invoiceId,customer.id))fail('Invoice does not belong to customer.');
 if(next==='ready'&&!(channel==='email'?customer.email:customer.phone))fail('Customer has no destination for this channel.');
 if(next==='ready'){check('communications.approve');if(!currentCommunicationConsent(db,customer.id,channel,'transactional'))fail('Record customer consent before marking ready.');}
 db.prepare('UPDATE notification_outbox SET channel=?,payload_json=?,status=?,consent_recorded=?,updated_at=? WHERE id=?').run(channel,JSON.stringify({message,subject,invoice_id:invoiceId}),next,next==='ready'?1:0,Date.now(),record.id);
 audit('communication.updated',record.id);return {ok:true,id:record.id,status:next};
 }
 if(action==='communication_draft'){
  const customer=db.prepare('SELECT id FROM customers WHERE id=? AND deleted_at IS NULL').get(d.customer_id),channel=String(d.channel||''),template=String(d.template_key||'');
  if(!customer)fail('Choose a customer.',404);
  if(!['email','sms'].includes(channel)||!['appointment_confirmation','appointment_reminder','estimate_followup','service_completed','custom'].includes(template))fail('Invalid message template.');
  const message=String(d.message||'').trim();if(!message||message.length>3000)fail('Message must be 1–3,000 characters.');
  const subject=String(d.subject||'').trim();if(subject.length>180)fail('Email subject is too long.');
  const invoiceId=String(d.invoice_id||'');if(invoiceId&&!db.prepare('SELECT id FROM invoices WHERE id=? AND customer_id=?').get(invoiceId,customer.id))fail('Invoice does not belong to this customer.',400);
  const id=randomUUID();db.prepare("INSERT INTO notification_outbox(id,customer_id,channel,template_key,payload_json,status,consent_recorded,created_at,updated_at) VALUES(?,?,?,?,?,'draft',0,?,?)").run(id,customer.id,channel,template,JSON.stringify({message,subject,invoice_id:invoiceId}),now,now);
  audit('communication.drafted',id);return {ok:true,id};
 }
 fail('Unknown operations action.');
}
if(route==='metrics'){check('leads.view');return db.prepare('SELECT * FROM metrics ORDER BY day DESC LIMIT 180').all();}
if(route==='bookings'){check('bookings.manage');if(method==='GET')return db.prepare('SELECT * FROM bookings ORDER BY start_at DESC LIMIT 1000').all();if(typeof d.title!=='string'||d.title.length<2||d.title.length>150||!Number.isFinite(d.start_at)||!Number.isFinite(d.end_at)||d.end_at<=d.start_at||!['job','block'].includes(d.kind)||!['confirmed','completed','cancelled'].includes(d.status))fail('Enter a title and valid start/end times.');if(d.status!=='cancelled')assertScheduleAllowed(db,{workOrderId:db.prepare('SELECT id FROM work_orders WHERE booking_id=?').get(d.id||'')?.id||'',bookingId:d.id||'',start:d.start_at,end:d.end_at});const id=d.id||randomUUID();db.prepare('INSERT INTO bookings VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,lead_id=excluded.lead_id,start_at=excluded.start_at,end_at=excluded.end_at,kind=excluded.kind,status=excluded.status,notes=excluded.notes').run(id,d.title,String(d.lead_id||'').slice(0,100),d.start_at,d.end_at,d.kind,d.status,String(d.notes||'').slice(0,3000));audit('booking.saved',id);return {ok:true,id};}
if(route==='posts'){
if(method==='GET'){if(!['posts.create','posts.editOwn','posts.editAll','posts.publish'].some(p=>can(u,p)))fail('No blog access.',403);return db.prepare('SELECT * FROM posts ORDER BY updated_at DESC').all().filter(p=>can(u,'posts.editAll')||can(u,'posts.publish')||p.author_id===u.id);}
let old=d.id?get(d.id):null;if(d.id&&!old)fail('Article not found.',404);if(old){if(!allowed(old)&&!can(u,'posts.publish'))fail('You cannot edit this article.',403);if(old.published&&!can(u,'posts.publish'))fail('A publisher must edit or unpublish a live article.',403);if(d.version!==old.version)fail('This article changed since you opened it. Reload before saving.',409);}else check('posts.create');
if(d.published)check('posts.publish');validatePost(d);if(!['draft','review','published'].includes(d.workflow))fail('Invalid workflow.');if(d.publish_at!==null&&(!Number.isFinite(d.publish_at)||d.publish_at<0))fail('Invalid publish date.');if(db.prepare('SELECT id FROM posts WHERE slug=? AND id!=?').get(d.slug,d.id||''))fail('That URL is already used.',409);const cover=safeImage(d.cover||'')?d.cover:'';if(d.cover&&!cover)fail('Choose an uploaded cover image.');if(cover&&!String(d.cover_alt||'').trim())fail('Add descriptive alternative text for the cover image.');
const id=old?.id||randomUUID(),now=Date.now(),body=cleanHTML(d.body);if(body.replace(/<[^>]*>/g,'').trim().length<40)fail('Write at least 40 characters of article text.');
db.exec('BEGIN');try{if(old)db.prepare('INSERT INTO revisions VALUES(?,?,?,?,?)').run(randomUUID(),id,JSON.stringify(old),u.id,now);db.prepare(`INSERT INTO posts(id,slug,title,excerpt,body,published,created_at,updated_at,author_id,author_name,category,format,cover,cover_alt,seo_title,publish_at,workflow,version) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET slug=excluded.slug,title=excluded.title,excerpt=excluded.excerpt,body=excluded.body,published=excluded.published,updated_at=excluded.updated_at,category=excluded.category,format='html',cover=excluded.cover,cover_alt=excluded.cover_alt,seo_title=excluded.seo_title,publish_at=excluded.publish_at,workflow=excluded.workflow,version=excluded.version`).run(id,d.slug,d.title,d.excerpt,body,d.published?1:0,old?.created_at||now,now,old?.author_id||u.id,old?.author_name||u.name,String(d.category||'Car Care').slice(0,80),'html',cover,String(d.cover_alt||'').slice(0,300),String(d.seo_title||'').slice(0,150),d.publish_at,d.published?'published':(d.workflow==='review'?'review':'draft'),(old?.version||0)+1);audit('article.saved',id);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}return {ok:true,id};}
if(route==='revisions'){const p=get(query.get('id'));if(!allowed(p)&&!(p&&can(u,'posts.publish')))fail('No access to this article.',403);return db.prepare('SELECT * FROM revisions WHERE post_id=? ORDER BY created_at DESC LIMIT 30').all(p.id);}
if(route==='media'){check('media.upload');if(method==='GET')return db.prepare('SELECT * FROM media ORDER BY created_at DESC LIMIT 500').all();const b=Buffer.from(String(d.data||''),'base64');if(b.length>3*1024*1024||b.length<12)fail('Image must be under 3 MB.',413);let ext='';if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))ext='png';else if(b[0]===255&&b[1]===216&&b[2]===255)ext='jpg';else if(b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP')ext='webp';if(!ext)fail('Use a PNG, JPEG or WebP image.');if(!String(d.alt||'').trim())fail('Describe the image for accessibility.');const id=randomUUID(),url='/uploads/'+id+'.'+ext;mkdirSync(path.join(config.dataDir,'uploads'),{recursive:true});writeFileSync(path.join(config.dataDir,'uploads',id+'.'+ext),b,{flag:'wx'});db.prepare('INSERT INTO media VALUES(?,?,?,?,?,?)').run(id,url,String(d.alt).slice(0,300),String(d.filename||'image').slice(0,150),u.id,Date.now());audit('image.uploaded',id);return {ok:true,path:url,alt:d.alt};}
if(route==='reviews'){check('reviews.manage');if(method==='GET')return db.prepare('SELECT * FROM reviews ORDER BY created_at DESC').all();if(d.permission!==true||typeof d.name!=='string'||d.name.length<2||d.name.length>100||typeof d.quote!=='string'||d.quote.length<10||d.quote.length>2000||!Number.isInteger(d.rating)||d.rating<1||d.rating>5)fail('Enter genuine feedback and confirm permission.');if(d.id&&db.prepare('SELECT is_demo FROM reviews WHERE id=?').get(d.id)?.is_demo)fail('Create a new real review; samples cannot be relabelled.');const id=d.id||randomUUID();db.prepare('INSERT INTO reviews VALUES(?,?,?,?,?,?,0,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,quote=excluded.quote,rating=excluded.rating,source=excluded.source,published=excluded.published').run(id,d.name,d.quote,d.rating,String(d.source||'').slice(0,150),d.published?1:0,Date.now());audit('review.saved',id);return {ok:true};}
if(route==='apartment-events'){
 check('settings.edit');
 if(method==='GET')return {events:apartmentEvents(db)};
 if(!Array.isArray(d.events)||d.events.length>30)fail('Check apartment events.');
 const events=d.events.map(validateApartmentEvent);
 for(const old of apartmentEvents(db)){if(!events.some(e=>e.slug===old.slug)&&db.prepare('SELECT 1 FROM event_registrations r JOIN event_campaigns c ON c.id=r.campaign_id WHERE c.slug=?').get(old.slug))fail('Keep event URLs with resident history. Close the event instead.',409);}
 if(new Set(events.map(e=>e.slug)).size!==events.length)fail('Each apartment URL must be unique.');
 const reserved=new Set(['admin','api','services','booknow','contact','about','privacy','terms','blog','reviews','faq','sitemap','health','accessibility','service-areas']);
 if(events.some(e=>reserved.has(e.slug)))fail('This URL is reserved.');
 saveSetting(db,'apartmentEvents',events);syncApartmentEventOperations(db,events);for(const event of events)db.prepare("UPDATE event_campaigns SET status=?,updated_at=? WHERE slug=? AND status NOT IN ('completed','cancelled')").run(event.open?'open':'closed',Date.now(),event.slug);audit('apartment-events.updated');return {ok:true};
}
// Central Business Manager preferences: stored independently of public website settings.
// These are configuration defaults only; operational enforcement is a separate rollout.
if(route==='business-preferences'){
 check('settings.edit');
 const definitions={
  scheduling:{timezone:['America/Toronto','America/Vancouver','America/Edmonton','America/Winnipeg','America/Halifax','America/St_Johns'],week_start:['monday','sunday'],booking_buffer_minutes:[0,15,30,45,60,90,120],default_job_minutes:[30,60,90,120,180,240]},
  jobs:{default_priority:['normal','high','urgent'],require_completion_notes:[false,true],require_completion_checklist:[false,true]},
  customers:{duplicate_phone_warning:[false,true],require_email:[false,true],archive_retention_days:[30,90,180,365]},
  inventory:{default_reorder_level:[1,2,5,10,20],low_stock_alerts:[false,true],stock_adjustment_approval:[false,true]},
  billing:{currency:['CAD'],estimate_valid_days:[7,14,30,60],payment_terms_days:[0,7,14,30,60],default_labour_rate_cents:[5000,7500,10000,12500,15000,20000]},
  documents:{invoice_pdf_cache_days:[1,7,30,90]}
 };
 const defaults={scheduling:{timezone:'America/Toronto',week_start:'monday',booking_buffer_minutes:15,default_job_minutes:60},jobs:{default_priority:'normal',require_completion_notes:false,require_completion_checklist:false},customers:{duplicate_phone_warning:true,require_email:false,archive_retention_days:90},inventory:{default_reorder_level:5,low_stock_alerts:true,stock_adjustment_approval:false},billing:{currency:'CAD',estimate_valid_days:30,payment_terms_days:14,default_labour_rate_cents:10000},documents:{invoice_pdf_cache_days:30}};
 const read=()=>Object.fromEntries(Object.keys(definitions).map(group=>{let saved={};try{saved=JSON.parse(db.prepare('SELECT value FROM settings WHERE key=?').get('business_preferences.'+group)?.value||'{}');}catch{}return [group,Object.fromEntries(Object.keys(definitions[group]).map(key=>[key,definitions[group][key].includes(saved[key])?saved[key]:defaults[group][key]]))];}));
 if(method==='GET')return {preferences:read(),operational_enforcement:false};
 if(method!=='POST')fail('Method not allowed.',405);
 const group=String(d?.group||''),values=d?.values;
 if(!Object.hasOwn(definitions,group)||!values||typeof values!=='object'||Array.isArray(values))fail('Invalid preference group.');
 const allowed=definitions[group];
 if(Object.keys(values).some(key=>!Object.hasOwn(allowed,key)||!allowed[key].includes(values[key])))fail('Invalid business preference value.');
 const merged={...read()[group],...values};
 db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run('business_preferences.'+group,JSON.stringify(merged));
 audit('business_preferences.updated',group);return {ok:true,group,preferences:merged,operational_enforcement:false};
}
if(route==='settings'||route==='services'){check(route==='settings'?'settings.edit':'services.edit');if(method==='GET')return settings(db);if(route==='settings'){if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)||!['orange','red','yellow'].includes(d.theme)||typeof d.phone!=='string'||d.phone.length>30||typeof d.hours!=='string'||d.hours.length>300)fail('Check the email, phone, colours and hours.');if(d.phoneLive&&!/^1?\d{10}$/.test(d.phone.replace(/\D/g,'')))fail('Enter a valid phone number.');if(d.phoneLive&&d.phone.replace(/\D/g,'').includes('55501'))fail('Replace the reserved demo number before enabling calls.');if(d.googleReviews){try{if(new URL(d.googleReviews).protocol!=='https:')fail('Use an HTTPS review URL.');}catch{fail('Use a valid HTTPS review URL.');}}
const editableSettings = [
  'email',
  'phone',
  'phoneLive',
  'theme',
  'hours',
  'areas',
  'googleReviews',

  'homeHeadline',
  'homeDescription',

  'primaryCta',
  'phoneCta',
  'oilCta',
  'tireCta',
  'batteryCta',

  'mobileCallLabel',
  'mobileQuoteLabel'
];

const textLimits = {
  areas: 200,
  homeHeadline: 120,
  homeDescription: 300,
  primaryCta: 40,
  phoneCta: 40,
  oilCta: 40,
  tireCta: 40,
  batteryCta: 40,
  mobileCallLabel: 40,
  mobileQuoteLabel: 40
};

for (const [key, maxLength] of Object.entries(textLimits)) {
  if (
    typeof d[key] !== 'string' ||
    !d[key].trim() ||
    d[key].length > maxLength
  ) {
    fail(`Check the ${key} setting.`);
  }
}

for (const key of editableSettings) {
  saveSetting(db, key, d[key]);
}
}else{if(!Array.isArray(d.packages)||d.packages.length!==3||!Array.isArray(d.services)||d.services.length!==3)fail('Keep three packages and three service categories.');for(const [i,p] of d.packages.entries()){if(!Number.isFinite(p.price)||p.price<0||p.price>10000||!Array.isArray(p.items)||!p.items.length||p.items.some(x=>typeof x!=='string'||x.length>300))fail('Invalid package price or inclusions.');p.name=settings(db).packages[i].name;p.intro=String(p.intro||'').slice(0,500);}for(const [i,s] of d.services.entries()){for(const k of ['slug','name','form'])s[k]=defaultServices[i][k];for(const k of ['title','description','intro','tag'])s[k]=String(s[k]||'').slice(0,1000);}saveSetting(db,'services',d.services);saveSetting(db,'packages',d.packages);}audit(route+'.updated');return {ok:true};}
if(route==='users'){check('users.manage');if(method==='GET')return db.prepare('SELECT * FROM users ORDER BY created_at').all().map(publicUser);const old=d.id?db.prepare('SELECT * FROM users WHERE id=?').get(d.id):null;if(old?.is_owner)fail('Owner access cannot be changed here.',403);if(!/^[a-z0-9._-]{3,50}$/.test(d.username)||typeof d.name!=='string'||d.name.length<2||d.name.length>100||!Array.isArray(d.permissions)||d.permissions.some(p=>!PERMISSIONS[p]||!can(u,p)))fail('Check username, name and permissions. You may only grant permissions you hold.');if(!old&&!d.password)fail('A new staff account needs a password.');const hash=d.password?hashPassword(d.password):old.password_hash,id=old?.id||randomUUID();if(db.prepare('SELECT id FROM users WHERE username=? AND id!=?').get(d.username,id))fail('Username already exists.',409);db.prepare('INSERT INTO users(id,username,name,password_hash,permissions,active,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET username=excluded.username,name=excluded.name,password_hash=excluded.password_hash,permissions=excluded.permissions,active=excluded.active').run(id,d.username,d.name,hash,JSON.stringify([...new Set(d.permissions)]),d.active?1:0,Date.now());db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);audit('staff.saved',id);return {ok:true};}
if(route==='account'){if(!verifyPassword(d.password,u.password_hash))fail('Your current password is incorrect.',403);if(d.action==='profile'){if(!verifySecondFactor(db,u,d.code))fail('Authenticator or recovery code is incorrect.',403);const email=String(d.email||'').trim().toLowerCase();if(email.length>254||email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail('Enter a valid email address.');if(email&&db.prepare('SELECT id FROM users WHERE lower(email)=? AND id!=?').get(email,u.id))fail('Email is already used by another account.',409);db.prepare('UPDATE users SET email=? WHERE id=?').run(email,u.id);audit('account.email.updated');return {ok:true,email};}if(d.action==='password'){if(!verifySecondFactor(db,u,d.code))fail('Authenticator or recovery code is incorrect.',403);db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(d.newPassword),u.id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);audit('password.changed');return {ok:true,signIn:true};}if(d.action==='prepare2fa'){if(u.totp_secret)fail('Two-step sign-in is already enabled.');const secret=newTotpSecret();db.prepare('UPDATE users SET totp_pending=? WHERE id=?').run(secret,u.id);return {secret,uri:`otpauth://totp/FxMyRide:${encodeURIComponent(u.username)}?secret=${secret}&issuer=FxMyRide`};}if(d.action==='enable2fa'){if(!u.totp_pending||totp(u.totp_pending)!==String(d.code).trim())fail('Authenticator code did not match.');const codes=Array.from({length:8},()=>randomBytes(8).toString('hex'));db.prepare('UPDATE users SET totp_secret=totp_pending,totp_pending=?,recovery_codes=?,last_totp=? WHERE id=?').run('',JSON.stringify(codes.map(digest)),Math.floor(Date.now()/30000),u.id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);audit('2fa.enabled');return {ok:true,codes};}if(d.action==='disable2fa'){if(!verifySecondFactor(db,u,d.code))fail('Authenticator code did not match.');db.prepare("UPDATE users SET totp_secret='',totp_pending='',recovery_codes='[]',last_totp=0 WHERE id=?").run(u.id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);audit('2fa.disabled');return {ok:true,signIn:true};}fail('Unknown account action.');}
if(route==='audit'){check('audit.view');return db.prepare('SELECT a.*,u.username FROM audit a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC LIMIT 500').all();}
if(route==='export'){check('data.export');audit('data.exported');return {leads:db.prepare('SELECT * FROM leads').all(),posts:db.prepare('SELECT * FROM posts').all(),reviews:db.prepare('SELECT * FROM reviews WHERE is_demo=0').all(),bookings:db.prepare('SELECT * FROM bookings').all()};}
fail('Endpoint not found.',404);
}

export function adminAPI(db,user,route,method,data={},query=new URLSearchParams(),config={}){
 // Only the Owner can remove customer/service information or discard records.
 // Guard before dispatching to both platform and legacy implementations.
 if(method!=='GET'&&!user?.is_owner){
  const destructive=String(data?.action||'');
  if(['delete','purge','remove','discard_autosave','bulk_trash','bulk_purge',
       'bulk_delete_customers','bulk_trash_customers','bulk_purge_customers'].includes(destructive))
   fail('Only the owner can delete or permanently remove records.',403);
  if(route==='apartment-events'&&method==='PATCH'&&Array.isArray(data?.events)){
   const saved=new Set(apartmentEvents(db).map(event=>event.slug));
   if([...saved].some(slug=>!data.events.some(event=>event.slug===slug)))
    fail('Only the owner can remove apartment event pages. Close a service day instead.',403);
  }
 }
 enforceRecordScope(db,user,route,method,data,query);
 const audit=(action,target='')=>db.prepare('INSERT INTO audit(user_id,action,target,created_at) VALUES(?,?,?,?)').run(user.id,action,target,Date.now());
 const handled=platformAPI({db,user,route,method,data,query,config,audit});
 if(handled!==undefined){if(!handled?.then)emitPlatformEvent(db,user,route,data,handled);return handled;}
 if(route==='crm'&&['assign','unassign'].includes(data.action))requirePermission(user,'dispatch.manage');
 if((route==='crm'&&data.action==='bulk_purge_customers')||(route==='leads'&&data.action==='bulk_purge'))requirePermission(user,'privacy.manage');
 const result=filterLegacyResult(db,user,route,method,legacyAdminAPI(db,user,route,method,data,query,config));if(method!=='GET')emitPlatformEvent(db,user,route,data,result);return result;
}

function emitPlatformEvent(db,user,route,data,result){
 if(!result?.ok)return;let event;
 if(route==='crm'&&data.action==='job_progress'&&data.status==='completed')event={kind:'job_completed',source_id:data.id};
 if(route==='crm'&&['schedule','reschedule'].includes(data.action))event={kind:'appointment_scheduled',source_id:result.booking_id};
 if(route==='finance'&&data.action==='estimate')event={kind:'estimate_created',source_id:result.id};
 if(route==='finance'&&(data.action==='invoice_issue'||data.action==='invoice_status'&&data.status==='sent'))event={kind:'invoice_issued',source_id:data.id};
 if(!event||!db.prepare('SELECT 1 FROM platform_automation_rules WHERE trigger_kind=? AND enabled=1').get(event.kind))return;
 try{runAutomationEvent(db,event,{user});}catch{recordSystemError(db,{code:'automation.event_hook_failed',route});}
}
