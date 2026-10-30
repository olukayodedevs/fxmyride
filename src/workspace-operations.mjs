import {randomUUID} from 'node:crypto';
import {requirePermission} from './permissions.mjs';

const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const parsed=(db,group)=>{try{return JSON.parse(db.prepare('SELECT value FROM settings WHERE key=?').get('business_preferences.'+group)?.value||'{}');}catch{return {};}};
export function migrateWorkspaceOperations(db){
 db.exec(`CREATE TABLE IF NOT EXISTS job_checklist_items(
  id TEXT PRIMARY KEY,work_order_id TEXT NOT NULL REFERENCES work_orders(id),
  label TEXT NOT NULL,required INTEGER NOT NULL DEFAULT 1,completed INTEGER NOT NULL DEFAULT 0,
  completed_by TEXT NOT NULL DEFAULT '',completed_at INTEGER,created_at INTEGER NOT NULL
 );
 CREATE INDEX IF NOT EXISTS idx_checklist_job ON job_checklist_items(work_order_id);
 CREATE TABLE IF NOT EXISTS staff_availability(
  id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),start_at INTEGER NOT NULL,
  end_at INTEGER NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('available','unavailable')),
  notes TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,CHECK(end_at>start_at)
 );
 CREATE INDEX IF NOT EXISTS idx_availability_staff ON staff_availability(user_id,start_at,end_at);
 INSERT OR IGNORE INTO migrations(name) VALUES('workspace-operations-v1');`);
}

export function assertScheduleAllowed(db,{workOrderId='',bookingId='',start,end,staffIds}={}){
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<=0||end<=start||end-start>86400000)fail('Enter valid appointment times (maximum 24 hours).');
 const pref=parsed(db,'scheduling');
 const minutes=Number.isInteger(pref.booking_buffer_minutes)&&pref.booking_buffer_minutes>=0&&pref.booking_buffer_minutes<=120?pref.booking_buffer_minutes:15;
 const buffer=minutes*60000;
 const staff=staffIds||db.prepare('SELECT user_id FROM job_assignments WHERE work_order_id=?').all(workOrderId).map(x=>x.user_id);
 const potential=db.prepare(`SELECT b.id,b.kind,o.id work_order_id FROM bookings b
 LEFT JOIN work_orders o ON o.booking_id=b.id
 WHERE b.status!='cancelled' AND b.id!=? AND b.start_at<? AND b.end_at>?`).all(bookingId,end+buffer,start-buffer);
 for(const b of potential){
  const other=b.work_order_id?db.prepare('SELECT user_id FROM job_assignments WHERE work_order_id=?').all(b.work_order_id).map(x=>x.user_id):[];
  if(b.kind==='block'||!staff.length||!other.length||staff.some(id=>other.includes(id)))fail('This time overlaps another booking, blocked time, or travel buffer.',409);
 }
 for(const id of staff){
  if(!db.prepare('SELECT id FROM users WHERE id=? AND active=1').get(id))fail('Choose an active technician.');
  if(db.prepare("SELECT id FROM staff_availability WHERE user_id=? AND kind='unavailable' AND start_at<? AND end_at>?").get(id,end+buffer,start-buffer))fail('A technician is unavailable during this appointment.',409);
  const configured=db.prepare("SELECT id FROM staff_availability WHERE user_id=? AND kind='available' LIMIT 1").get(id);
  if(configured&&!db.prepare("SELECT id FROM staff_availability WHERE user_id=? AND kind='available' AND start_at<=? AND end_at>=?").get(id,start,end))fail('The appointment is outside a technician’s recorded availability.',409);
 }
 return {buffer_minutes:minutes};
}

export function assertCompletionAllowed(db,data){
 if(data.status!=='completed')return;
 const pref=parsed(db,'jobs');
 if(pref.require_completion_notes===true&&!String(data.notes||'').trim())fail('Add completion notes before completing this job.',409);
 if(pref.require_completion_checklist===true){
  const items=db.prepare('SELECT required,completed FROM job_checklist_items WHERE work_order_id=?').all(data.id);
  if(!items.length||items.some(x=>x.required&&!x.completed))fail('Complete the required job checklist before completing this job.',409);
 }
}

export function handleWorkspaceOperationsAPI({db,user,route,method,data={},query=new URLSearchParams(),audit}){
 if(route!=='job-checklists'&&route!=='staff-availability')return undefined;
 if(route==='job-checklists'){
  requirePermission(user,'leads.view');
  const jobId=method==='GET'?query.get('work_order_id'):data.work_order_id;
  if(!db.prepare('SELECT id FROM work_orders WHERE id=?').get(String(jobId||'')))fail('Choose a valid work order.',404);
  if(method==='GET')return {items:db.prepare('SELECT * FROM job_checklist_items WHERE work_order_id=? ORDER BY created_at,id').all(jobId)};
  if(method!=='POST')fail('Method not allowed.',405);
  requirePermission(user,'leads.edit');
  if(data.action==='add'){
   const label=String(data.label||'').trim();
   if(!label||label.length>250||typeof data.required!=='boolean')fail('Add a checklist label and required flag.');
   const id=randomUUID();
   db.prepare('INSERT INTO job_checklist_items(id,work_order_id,label,required,created_at) VALUES(?,?,?,?,?)').run(id,jobId,label,data.required?1:0,Date.now());
   audit('checklist.item_added',id);return {ok:true,id};
  }
  if(data.action==='complete'){
   if(typeof data.completed!=='boolean')fail('Choose a checklist completion state.');
   const item=db.prepare('SELECT id FROM job_checklist_items WHERE id=? AND work_order_id=?').get(String(data.id||''),jobId);
   if(!item)fail('Checklist item not found.',404);
   db.prepare('UPDATE job_checklist_items SET completed=?,completed_by=?,completed_at=? WHERE id=?').run(data.completed?1:0,data.completed?user.id:'',data.completed?Date.now():null,item.id);
   audit('checklist.item_updated',item.id);return {ok:true};
  }
  fail('Unknown checklist action.');
 }
 requirePermission(user,'dispatch.view');
 if(method==='GET')return {availability:db.prepare('SELECT a.*,u.name FROM staff_availability a JOIN users u ON u.id=a.user_id ORDER BY start_at DESC LIMIT 2000').all(),staff:db.prepare('SELECT id,name FROM users WHERE active=1 ORDER BY name').all()};
 if(method!=='POST')fail('Method not allowed.',405);
 requirePermission(user,'dispatch.manage');
 if(data.action==='remove'){
  const row=db.prepare('SELECT id FROM staff_availability WHERE id=?').get(String(data.id||''));
  if(!row)fail('Availability entry not found.',404);
  db.prepare('DELETE FROM staff_availability WHERE id=?').run(row.id);audit('availability.removed',row.id);return {ok:true};
 }
 if(data.action!=='save')fail('Unknown availability action.');
 const start=data.start_at,end=data.end_at;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<=0||end<=start||end-start>90*86400000||!['available','unavailable'].includes(data.kind))fail('Enter valid availability dates and type.');
 if(!db.prepare('SELECT id FROM users WHERE id=? AND active=1').get(String(data.user_id||'')))fail('Choose an active staff member.');
 const notes=String(data.notes||'').trim();if(notes.length>500)fail('Keep availability notes under 500 characters.');
 if(data.kind==='unavailable'){
  const scheduled=db.prepare(`SELECT o.id,o.booking_id,b.start_at,b.end_at FROM job_assignments a JOIN work_orders o ON o.id=a.work_order_id JOIN bookings b ON b.id=o.booking_id WHERE a.user_id=? AND b.status='confirmed' AND b.start_at<? AND b.end_at>?`).get(data.user_id,end,start);
  if(scheduled)fail('Reschedule this technician’s confirmed job before marking this time unavailable.',409);
 }
 const id=randomUUID();db.prepare('INSERT INTO staff_availability(id,user_id,start_at,end_at,kind,notes,created_at) VALUES(?,?,?,?,?,?,?)').run(id,data.user_id,start,end,data.kind,notes,Date.now());
 audit('availability.saved',id);return {ok:true,id};
}
