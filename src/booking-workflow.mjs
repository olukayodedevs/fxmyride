/* Single entry point for booking a lead or a phone customer.
 * A confirmed booking is one transaction: customer, optional vehicle, job,
 * calendar appointment, optional technician, and lead status.
 * Financial documents remain separate, immutable business records.
 */
import {randomUUID} from 'node:crypto';
import {can,requirePermission} from './permissions.mjs';
import {assertScheduleAllowed} from './workspace-operations.mjs';

const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const string=(value,max=300)=>String(value??'').trim().slice(0,max+1);
const emailValid=s=>!s||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const normPhone=value=>String(value||'').replace(/\D/g,'').slice(-10);
const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id);
const scoped=user=>!user.is_owner&&user.record_scope==='assigned';
const authorizeJob=(db,user,jobId)=>{
 if(scoped(user)&&!db.prepare('SELECT 1 FROM job_assignments WHERE work_order_id=? AND user_id=?').get(jobId,user.id))
  fail('This job is outside your assigned work.',403);
};
const fullAccess=user=>requirePermission(user,'leads.view');
const priceCents=value=>{
 if(value===undefined||value===null||value==='')return null;
 if(!Number.isSafeInteger(value)||value<0||value>100000000)fail('Enter a valid service price in cents, or leave it blank.');
 return value;
};
const priceSelection=item=>({
 service_id:string(item.service_id,100),catalogue_price_id:string(item.catalogue_price_id,100),
 unit_cents:priceCents(item.unit_cents)
});
const catalogueChoices=db=>{
 const now=Date.now();
 return db.prepare(`SELECT s.id,s.name,s.category,p.id AS price_id,
  (p.labour_cents+p.materials_cents) AS unit_cents
  FROM service_catalogue s LEFT JOIN catalogue_prices p ON p.id=(
   SELECT current.id FROM catalogue_prices current
   WHERE current.service_id=s.id AND current.effective_from<=?
    AND (current.effective_to IS NULL OR current.effective_to>?)
   ORDER BY current.effective_from DESC LIMIT 1)
  WHERE s.active=1 ORDER BY s.category,s.name LIMIT 200`).all(now,now);
};
const resolveService=(db,selection)=>{
 if(!selection.service_id)return {...selection,service:selection.service,catalogue_price_id:''};
 const s=db.prepare('SELECT name,active FROM service_catalogue WHERE id=?').get(selection.service_id);
 if(!s||!s.active)fail('The selected service is no longer available. Choose another.',409);
 const p=db.prepare(`SELECT id FROM catalogue_prices WHERE service_id=? AND effective_from<=?
  AND (effective_to IS NULL OR effective_to>?) ORDER BY effective_from DESC LIMIT 1`)
  .get(selection.service_id,Date.now(),Date.now());
 if(selection.catalogue_price_id&&selection.catalogue_price_id!==p?.id)
  fail('The catalogue price changed. Please reopen the booking to review the current price.',409);
 return {...selection,service:s.name,catalogue_price_id:p?.id||''};
};
const savePrice=(db,id,selection,now,sortOrder=0)=>{
 db.prepare(`INSERT INTO work_order_pricing(work_order_id,service_id,catalogue_price_id,unit_cents,sort_order,updated_at)
  VALUES(?,?,?,?,?,?) ON CONFLICT(work_order_id) DO UPDATE SET
  service_id=excluded.service_id,catalogue_price_id=excluded.catalogue_price_id,
  unit_cents=excluded.unit_cents,updated_at=excluded.updated_at`)
  .run(id,selection.service_id,selection.catalogue_price_id,selection.unit_cents,sortOrder,now);
};
const cleanInputs=data=>{
 const v={
  name:string(data.name,120),phone:string(data.phone,40),email:string(data.email,180).toLowerCase(),
  service:string(data.service,140),...priceSelection(data),address:string(data.address,250),city:string(data.city,100),
  postal_code:string(data.postal_code,20),description:string(data.description,4000),
  year:string(data.year,4),make:string(data.make,100),model:string(data.model,100),
  plate:string(data.plate,30),staff_id:string(data.staff_id,100),
  extra_jobs:data.extra_jobs===undefined?[]:data.extra_jobs,
  start_at:data.start_at===undefined||data.start_at===null||data.start_at===''?null:Number(data.start_at),
  end_at:data.end_at===undefined||data.end_at===null||data.end_at===''?null:Number(data.end_at)
 };
 if(v.name.length<2||v.name.length>120||!v.phone||v.phone.length>40||normPhone(v.phone).length<10||
   v.email.length>180||!emailValid(v.email)||v.service.length<2||v.service.length>140||
   v.address.length>250||v.city.length>100||v.postal_code.length>20||v.description.length>4000)
  fail('Check the customer, phone and service details.');
 if(!Array.isArray(v.extra_jobs)||v.extra_jobs.length>10)fail('Choose no more than 10 additional jobs.');
 v.extra_jobs=v.extra_jobs.map(item=>{
  if(!item||typeof item!=='object'||typeof item.service!=='string'||typeof (item.description??'')!=='string')
   fail('Check the additional jobs.');
  const service=item.service.trim(),description=(item.description??'').trim();
  if(service.length<2||service.length>140||description.length>4000)fail('Check each additional job type and notes.');
  return {service,description,...priceSelection(item)};
 });
 // A customer and job can be confirmed without choosing a calendar slot.
 // If a time is supplied, both dates must be valid; no half-booked records.
 if((v.start_at===null)!==(v.end_at===null))
  fail('Enter both appointment times, or leave both blank to schedule later.');
 if(v.start_at!==null&&(!Number.isSafeInteger(v.start_at)||!Number.isSafeInteger(v.end_at)||v.start_at<=0||
  v.end_at<=v.start_at||v.end_at-v.start_at>86400000))
  fail('Enter a valid start and end time (maximum 24 hours), or leave them blank.');
 // Vehicle information is optional and may be collected gradually.
 if(v.year&&(!/^\d{4}$/.test(v.year)||+v.year<1900||+v.year>new Date().getFullYear()+2))
  fail('Check the vehicle year, or leave it blank.');
 return v;
};
const chooseCustomer=(db,v,explicitId)=>{
 if(explicitId){
  if(!validId(explicitId))fail('Choose a valid customer.');
  const c=db.prepare('SELECT * FROM customers WHERE id=?').get(explicitId);
  if(!c||c.deleted_at||c.archived_at)fail('This customer is unavailable. Restore the profile first.',409);
  return c;
 }
 const customers=db.prepare('SELECT * FROM customers').all();
 const byPhone=customers.filter(c=>normPhone(c.phone)&&normPhone(c.phone)===normPhone(v.phone));
 const byEmail=v.email?customers.filter(c=>c.email&&c.email.toLowerCase()===v.email):[];
 const matched=[...new Map([...byPhone,...byEmail].map(c=>[c.id,c])).values()];
 if(matched.length>1)fail('Contact details match multiple customer profiles. Open the correct profile to book without creating duplicates.',409);
 if(matched[0]?.deleted_at||matched[0]?.archived_at)fail('A matching customer is archived or in Trash. Restore the profile first.',409);
 return matched[0]||null;
};
const vehicleFor=(db,customerId,v,now)=>{
 if(!v.year&&!v.make&&!v.model&&!v.plate)return null;
 const existing=db.prepare('SELECT * FROM vehicles WHERE customer_id=? AND year=? AND lower(make)=lower(?) AND lower(model)=lower(?) AND lower(plate)=lower(?) LIMIT 1').get(customerId,v.year,v.make,v.model,v.plate);
 if(existing)return existing.id;
 const id=randomUUID();
 db.prepare('INSERT INTO vehicles(id,customer_id,year,make,model,plate,notes,created_at) VALUES(?,?,?,?,?,?,?,?)')
  .run(id,customerId,v.year,v.make,v.model,v.plate,'',now);
 return id;
};
const staffFor=(db,id)=>{
 if(!id)return null;
 const staff=db.prepare('SELECT id FROM users WHERE id=? AND active=1').get(id);
 if(!staff)fail('Choose an active technician.');
 return staff;
};
const auditWrite=(db,user,action,target)=>db.prepare('INSERT INTO audit(user_id,action,target,created_at) VALUES(?,?,?,?)').run(user.id,action,target,Date.now());
const invoiceSummary=(db,jobId)=>{
 const invoices=db.prepare(`SELECT DISTINCT i.id,i.status,i.total_cents,i.currency,i.lines_json,i.tax_cents,i.subtotal_cents,i.created_at,i.work_order_id
  FROM invoices i LEFT JOIN invoice_work_orders link ON link.invoice_id=i.id
  WHERE (i.work_order_id=? OR link.work_order_id=?) AND i.status!='deleted' ORDER BY i.created_at DESC`).all(jobId,jobId);
 return invoices.map(inv=>{
  const paid=db.prepare("SELECT COALESCE(SUM(amount_cents),0) AS paid FROM payment_records WHERE invoice_id=? AND status='received'").get(inv.id).paid;
  const credited=db.prepare('SELECT COALESCE(SUM(total_cents),0) AS total FROM financial_credit_notes WHERE invoice_id=?').get(inv.id).total;
  const jobCount=db.prepare('SELECT COUNT(*) n FROM invoice_work_orders WHERE invoice_id=?').get(inv.id).n;
  return {...inv,job_count:Math.max(1,jobCount),paid_cents:paid,credited_cents:credited,balance_cents:Math.max(0,inv.total_cents-paid-credited)};
 });
};
const getJob=(db,id,user)=>{
 if(!validId(id))fail('Choose a valid job.');
 const job=db.prepare('SELECT * FROM work_orders WHERE id=? AND deleted_at IS NULL').get(id);
 if(!job)fail('Job not found.',404);
 const customer=db.prepare('SELECT * FROM customers WHERE id=?').get(job.customer_id);
 const booking=job.booking_id?db.prepare('SELECT * FROM bookings WHERE id=?').get(job.booking_id):null;
 const vehicle=job.vehicle_id?db.prepare('SELECT * FROM vehicles WHERE id=?').get(job.vehicle_id):null;
 const staff=db.prepare('SELECT a.user_id,u.name FROM job_assignments a JOIN users u ON u.id=a.user_id WHERE a.work_order_id=?').all(id);
 const groupId=job.booking_group_id||job.id;
 let related=db.prepare(`SELECT w.id,w.title,w.status,w.booking_id,w.completed_at,p.unit_cents,p.service_id
  FROM work_orders w LEFT JOIN work_order_pricing p ON p.work_order_id=w.id
  WHERE (w.booking_group_id=? OR w.id=?) AND w.deleted_at IS NULL ORDER BY p.sort_order,w.created_at,w.id`).all(groupId,groupId);
 if(scoped(user))related=related.filter(row=>row.id===job.id||db.prepare('SELECT 1 FROM job_assignments WHERE work_order_id=? AND user_id=?').get(row.id,user.id));
 const quote=db.prepare('SELECT service_id,catalogue_price_id,unit_cents FROM work_order_pricing WHERE work_order_id=?').get(id)||null;
 const result={job,customer,booking,vehicle,staff,quote,related_jobs:related,financial_access:can(user,'finance.view')};
 if(can(user,'finance.manage')&&!scoped(user))result.customer_jobs=db.prepare("SELECT id,title,status,booking_id FROM work_orders WHERE customer_id=? AND status!='cancelled' AND deleted_at IS NULL ORDER BY created_at DESC,id").all(job.customer_id);
 if(result.financial_access){
  result.invoices=invoiceSummary(db,id);
  const ids=related.map(row=>row.id);
  if(ids.length){
   const marks=ids.map(()=>'?').join(',');
   result.group_invoice_count=db.prepare(`SELECT COUNT(DISTINCT i.id) AS n FROM invoices i
    LEFT JOIN invoice_work_orders link ON link.invoice_id=i.id
    WHERE i.status!='deleted' AND (i.work_order_id IN (${marks}) OR link.work_order_id IN (${marks}))`)
    .get(...ids,...ids).n;
  }else result.group_invoice_count=0;
 }
 return result;
};
export function handleBookingWorkflow({db,user,route,method,data={},query=new URLSearchParams()}){
 if(route!=='booking-workflow')return undefined;
 fullAccess(user);
 if(method==='GET'){
  if(query.get('booking_id')){
   const match=db.prepare(`SELECT id FROM work_orders WHERE booking_id=? AND deleted_at IS NULL ORDER BY CASE WHEN status IN ('cancelled','completed') THEN 1 ELSE 0 END,created_at,id LIMIT 1`).get(query.get('booking_id'));
   if(!match)return {job:null,unlinked_booking:true};
   authorizeJob(db,user,match.id);
   return getJob(db,match.id,user);
  }
  if(query.get('job_id')){authorizeJob(db,user,query.get('job_id'));return getJob(db,query.get('job_id'),user);}
  if(query.get('customer_id')){
   const id=query.get('customer_id');
   if(!validId(id))fail('Choose a valid customer.');
   const customer=db.prepare('SELECT * FROM customers WHERE id=?').get(id);
   if(!customer)fail('Customer not found.',404);
   let jobs=db.prepare(`SELECT w.*,b.start_at,b.end_at,b.status AS booking_status,p.unit_cents AS quoted_cents
    FROM work_orders w LEFT JOIN bookings b ON b.id=w.booking_id
    LEFT JOIN work_order_pricing p ON p.work_order_id=w.id
    WHERE w.customer_id=? AND w.deleted_at IS NULL ORDER BY w.created_at DESC`).all(id);
   if(scoped(user)){
    const assigned=new Set(db.prepare('SELECT work_order_id FROM job_assignments WHERE user_id=?').all(user.id).map(row=>row.work_order_id));
    jobs=jobs.filter(job=>assigned.has(job.id));
    if(!jobs.length)fail('This customer is outside your assigned work.',403);
   }
   const vehicle=db.prepare('SELECT * FROM vehicles WHERE customer_id=? ORDER BY created_at DESC').all(id)
    .filter(v=>!scoped(user)||jobs.some(job=>job.vehicle_id===v.id));
   return {customer,jobs,vehicles:vehicle,financial_access:can(user,'finance.view'),
    invoices:can(user,'finance.view')?jobs.flatMap(job=>invoiceSummary(db,job.id)) : []};
  }
  const leadId=query.get('lead_id');
  if(scoped(user)&&leadId)fail('Service request is outside your assigned workspace.',403);
  const lead=leadId?db.prepare('SELECT * FROM leads WHERE id=? AND deleted_at IS NULL').get(leadId):null;
  if(leadId&&!lead)fail('Service request not found.',404);
  const existingLeadJob=lead?db.prepare('SELECT id FROM work_orders WHERE lead_id=? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1').get(lead.id):null;
  return {
   lead:lead||null,linked_job_id:existingLeadJob?.id||null,
   staff:!scoped(user)&&can(user,'dispatch.manage')?db.prepare('SELECT id,name FROM users WHERE active=1 AND is_owner=0 ORDER BY name').all():[],
   can_book:!scoped(user)&&can(user,'leads.edit')&&can(user,'bookings.manage'),
   can_assign:!scoped(user)&&can(user,'dispatch.manage'),
   can_change_status:can(user,'leads.edit'),
   can_delete:!!user.is_owner,
   can_finance:can(user,'finance.view'),
   can_manage_finance:!scoped(user)&&can(user,'finance.manage'),
   service_choices:!scoped(user)&&can(user,'leads.edit')?catalogueChoices(db):[]
  };
 }
 if(method!=='POST')fail('Method not allowed.',405);
 const action=string(data.action,40);
 if(action==='book'||action==='modify'){
  if(scoped(user))fail('Only unrestricted booking staff can create or modify calendar bookings.',403);
  requirePermission(user,'leads.edit');
  requirePermission(user,'bookings.manage');
  const v=cleanInputs(data),now=Date.now(),modifying=action==='modify';
  const mainService=resolveService(db,v);
  const extraServices=v.extra_jobs.map(extra=>resolveService(db,extra));
  const prior=modifying?db.prepare('SELECT * FROM work_orders WHERE id=? AND deleted_at IS NULL').get(data.job_id):null;
  if(modifying&&!prior)fail('Job not found.',404);
  if(modifying&&['completed','cancelled'].includes(prior.status))fail('Reopen the job before modifying its booking.',409);
  if(!modifying&&v.start_at!==null&&v.start_at<now-3600000)fail('Choose a current or future appointment.');
  if(v.staff_id&&!can(user,'dispatch.manage'))fail('Assigning a technician requires dispatch permission.',403);
  const staff=staffFor(db,v.staff_id);
  const leadId=modifying?prior.lead_id:string(data.lead_id,100);
  const lead=leadId?db.prepare('SELECT * FROM leads WHERE id=? AND deleted_at IS NULL').get(leadId):null;
  if(!modifying&&leadId&&(!lead||lead.archived_at))fail('This service request must be active before booking.',409);
  const current=modifying?db.prepare('SELECT * FROM customers WHERE id=?').get(prior.customer_id):null;
  if(modifying&&(!current||current.deleted_at||current.archived_at))fail('The customer profile must be active.',409);
  const existing=modifying?current:chooseCustomer(db,v,data.customer_id);
  // A modification or explicit returning-customer booking must not silently
  // assign another customer's phone/email to the selected profile.
  if(existing&&(modifying||data.customer_id)){
   const other=db.prepare('SELECT id,phone,email FROM customers WHERE id!=? AND deleted_at IS NULL').all(existing.id);
   if(other.some(row=>(normPhone(v.phone)&&normPhone(row.phone)===normPhone(v.phone))||
       (v.email&&String(row.email||'').toLowerCase()===v.email)))
    fail('Those contact details match a different customer. Open the correct profile before booking.',409);
  }
  if(!modifying&&leadId){
   const linked=db.prepare('SELECT id FROM work_orders WHERE lead_id=? AND deleted_at IS NULL').get(leadId);
   if(linked)fail('This request already has a job. Open that job to change its booking.',409);
   const calendar=db.prepare("SELECT id FROM bookings WHERE lead_id=? AND kind='job' AND status!='cancelled'").get(leadId);
   if(calendar)fail('This request already has a calendar booking. Review it before making another.',409);
  }
  if(modifying&&existing.id!==prior.customer_id)fail('A job cannot be moved to another customer.',409);
  // A time is optional on first booking. Preserve existing confirmed calendar
  // appointments unless a replacement time is explicitly supplied.
  const previousBooking=modifying&&prior.booking_id?db.prepare('SELECT * FROM bookings WHERE id=?').get(prior.booking_id):null;
  const scheduled=v.start_at!==null;
  if(previousBooking&&!scheduled)
   fail('This job already has a calendar appointment. Enter its start and end times to modify it.',409);
  const editingStaff=can(user,'dispatch.manage')&&Object.hasOwn(data,'staff_id');
  const currentStaff=modifying?db.prepare('SELECT user_id FROM job_assignments WHERE work_order_id=?').all(prior.id).map(s=>s.user_id):[];
  if(scheduled)assertScheduleAllowed(db,{workOrderId:prior?.id||'',bookingId:previousBooking?.id||'',start:v.start_at,end:v.end_at,
   staffIds:editingStaff?(staff?[staff.id]:[]):currentStaff});
  const customerId=existing?.id||randomUUID(),jobId=prior?.id||randomUUID(),groupId=prior?.booking_group_id||jobId,
   bookingId=scheduled?(previousBooking?.id||randomUUID()):null;
  const addedJobIds=v.extra_jobs.map(()=>randomUUID());
  const title=(mainService.service+' — '+v.name).slice(0,150);
  db.exec('BEGIN IMMEDIATE');
  try{
   if(!existing)db.prepare('INSERT INTO customers(id,name,phone,email,notes,created_at,updated_at,address,city,postal_code) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .run(customerId,v.name,v.phone,v.email,'',now,now,v.address,v.city,v.postal_code);
   else if(modifying||!!data.customer_id){
    db.prepare('UPDATE customers SET name=?,phone=?,email=?,address=?,city=?,postal_code=?,updated_at=? WHERE id=?')
     .run(v.name,v.phone,v.email,v.address,v.city,v.postal_code,now,customerId);
   }else{
    // Booking a returning customer must never overwrite their existing profile.
    // Any desired contact corrections belong in Modify booking or the profile.
   }
   const vehicleId=v.year||v.make||v.model||v.plate?vehicleFor(db,customerId,v,now):modifying?prior.vehicle_id:null;
   if(scheduled)db.prepare('INSERT INTO bookings(id,title,lead_id,start_at,end_at,kind,status,notes) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,start_at=excluded.start_at,end_at=excluded.end_at,status=excluded.status,notes=excluded.notes')
    .run(bookingId,title,leadId||'',v.start_at,v.end_at,'job','confirmed',v.description);
   if(modifying){
    // A previously imported draft is confirmed when staff books it; only a
    // real calendar time changes its status to scheduled. Never reset a job
    // already in progress when details are edited.
    const nextStatus=previousBooking?prior.status:prior.status==='draft'?(scheduled?'scheduled':'confirmed'):
     scheduled&&prior.status==='confirmed'?'scheduled':prior.status;
    db.prepare("UPDATE work_orders SET title=?,vehicle_id=?,booking_id=?,booking_group_id=?,status=?,description=?,updated_at=? WHERE id=?")
     .run(title,vehicleId,bookingId||'',groupId,nextStatus,v.description,now,jobId);
   }else{
    db.prepare('INSERT INTO work_orders(id,customer_id,vehicle_id,lead_id,booking_id,booking_group_id,title,status,description,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
     .run(jobId,customerId,vehicleId,leadId||'',bookingId||'',groupId,title,scheduled?'scheduled':'confirmed',v.description,now,now);
   }
   // New appointment dates apply to all services from this visit, not just
   // whichever service card happened to open the booking form.
   if(modifying&&scheduled)db.prepare(`UPDATE work_orders SET booking_id=?,updated_at=?,
    status=CASE WHEN status='confirmed' OR status='draft' THEN 'scheduled' ELSE status END
    WHERE booking_group_id=? AND id!=? AND deleted_at IS NULL`).run(bookingId,now,groupId,jobId);
   for(let index=0;index<v.extra_jobs.length;index++){
    const extra=extraServices[index],extraId=addedJobIds[index];
    db.prepare('INSERT INTO work_orders(id,customer_id,vehicle_id,lead_id,booking_id,booking_group_id,title,status,description,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
     .run(extraId,customerId,vehicleId,'',bookingId||'',groupId,(extra.service+' — '+v.name).slice(0,150),scheduled?'scheduled':'confirmed',extra.description,now,now);
    const techId=editingStaff?staff?.id:(currentStaff[0]||null);
    if(techId)db.prepare('INSERT INTO job_assignments(id,work_order_id,user_id,created_at) VALUES(?,?,?,?)').run(randomUUID(),extraId,techId,now);
   }
   if(!modifying||Object.hasOwn(data,'unit_cents'))savePrice(db,jobId,mainService,now);
   const maxOrder=db.prepare(`SELECT COALESCE(MAX(p.sort_order),0) AS n
    FROM work_order_pricing p JOIN work_orders w ON w.id=p.work_order_id
    WHERE (w.booking_group_id=? OR w.id=?) AND w.deleted_at IS NULL`).get(groupId,groupId).n;
   for(let index=0;index<extraServices.length;index++)
    savePrice(db,addedJobIds[index],extraServices[index],now,maxOrder+index+1);
   if(editingStaff){
    db.prepare('DELETE FROM job_assignments WHERE work_order_id=?').run(jobId);
    if(staff)db.prepare('INSERT INTO job_assignments(id,work_order_id,user_id,created_at) VALUES(?,?,?,?)').run(randomUUID(),jobId,staff.id,now);
   }
   if(leadId)db.prepare("UPDATE leads SET status='booked' WHERE id=?").run(leadId);
   auditWrite(db,user,modifying?'workflow.booking.modified':'workflow.booking.created',jobId);
   for(const extraId of addedJobIds)auditWrite(db,user,'workflow.booking.extra_job_created',extraId);
   db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
  return {ok:true,customer_id:customerId,job_id:jobId,job_ids:[jobId,...addedJobIds],booking_id:bookingId,
   scheduled,existing_customer:!!existing,modified:modifying};
 }
 if(action==='job_update'){
  if(scoped(user))fail('Only unrestricted booking staff can edit job details.',403);
  requirePermission(user,'leads.edit');
  const job=db.prepare('SELECT * FROM work_orders WHERE id=? AND deleted_at IS NULL').get(data.job_id);
  if(!job)fail('Job not found.',404);
  const title=string(data.title,150),description=string(data.description,5000);
  if(title.length<2||title.length>150||description.length>5000)fail('Check job title and notes.');
  db.prepare('UPDATE work_orders SET title=?,description=?,updated_at=? WHERE id=?')
   .run(title,description,Date.now(),job.id);
  if(job.booking_id)db.prepare('UPDATE bookings SET title=? WHERE id=? AND title=?').run(title,job.booking_id,job.title);
  auditWrite(db,user,'workflow.job.updated',job.id);
  return {ok:true,job_id:job.id};
 }
 if(action==='job_delete'){
  // Hide mistaken work orders without erasing accounting or historical audits.
  if(!user.is_owner)fail('Only the owner can remove a job.',403);
  requirePermission(user,'leads.edit');
  const job=db.prepare('SELECT * FROM work_orders WHERE id=? AND deleted_at IS NULL').get(data.job_id);
  if(!job)fail('Job not found.',404);
  if(db.prepare("SELECT 1 FROM invoices i LEFT JOIN invoice_work_orders x ON x.invoice_id=i.id WHERE (i.work_order_id=? OR x.work_order_id=?) AND i.status!='deleted' LIMIT 1").get(job.id,job.id)||
     db.prepare('SELECT 1 FROM estimates WHERE work_order_id=? LIMIT 1').get(job.id)||
     db.prepare('SELECT 1 FROM inventory_usage WHERE work_order_id=? LIMIT 1').get(job.id))
   fail('Remove its unused draft invoices first. Jobs with issued invoices, estimates or inventory usage must stay in the audit history.',409);
  const now=Date.now();
  db.exec('BEGIN IMMEDIATE');
  try{
   db.prepare("UPDATE work_orders SET deleted_at=?,status='cancelled',updated_at=? WHERE id=?").run(now,now,job.id);
   if(job.booking_id){
    const remaining=db.prepare("SELECT status FROM work_orders WHERE booking_id=? AND deleted_at IS NULL").all(job.booking_id);
    const active=remaining.some(row=>!['cancelled','completed'].includes(row.status));
    const done=remaining.some(row=>row.status==='completed');
    const next=db.prepare("SELECT title FROM work_orders WHERE booking_id=? AND deleted_at IS NULL AND status NOT IN ('cancelled','completed') ORDER BY created_at,id LIMIT 1").get(job.booking_id);
    db.prepare('UPDATE bookings SET status=?,title=COALESCE(?,title) WHERE id=?').run(active?'confirmed':done?'completed':'cancelled',next?.title||null,job.booking_id);
   }
   auditWrite(db,user,'workflow.job.removed',job.id);
   db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
  return {ok:true,job_id:job.id,removed:true};
 }
 if(action==='assign'){
  if(scoped(user))fail('Only unrestricted dispatchers can reassign technicians.',403);
  requirePermission(user,'dispatch.manage');
  requirePermission(user,'leads.edit');
  const job=db.prepare('SELECT * FROM work_orders WHERE id=? AND deleted_at IS NULL').get(data.job_id);
  if(!job)fail('Job not found.',404);
  const staffId=string(data.staff_id,100);
  if(staffId)staffFor(db,staffId);
  const booking=job.booking_id?db.prepare('SELECT * FROM bookings WHERE id=?').get(job.booking_id):null;
  if(booking&&booking.status==='confirmed')assertScheduleAllowed(db,{workOrderId:job.id,bookingId:booking.id,start:booking.start_at,end:booking.end_at,staffIds:staffId?[staffId]:[]});
  db.exec('BEGIN IMMEDIATE');try{
   db.prepare('DELETE FROM job_assignments WHERE work_order_id=?').run(job.id);
   if(staffId)db.prepare('INSERT INTO job_assignments(id,work_order_id,user_id,created_at) VALUES(?,?,?,?)').run(randomUUID(),job.id,staffId,Date.now());
   auditWrite(db,user,'workflow.technician.assigned',job.id);db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
  return {ok:true,job_id:job.id};
 }
 fail('Unknown booking workflow action.');
}
