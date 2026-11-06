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
 CREATE TABLE IF NOT EXISTS staff_weekly_availability(
  id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),
  weekday INTEGER NOT NULL CHECK(weekday BETWEEN 0 AND 6),
  start_minute INTEGER NOT NULL CHECK(start_minute BETWEEN 0 AND 1439),
  end_minute INTEGER NOT NULL CHECK(end_minute BETWEEN 1 AND 1440),
  start_date TEXT NOT NULL,end_date TEXT,notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,CHECK(start_minute<end_minute)
 );
 CREATE INDEX IF NOT EXISTS idx_staff_weekly ON staff_weekly_availability(user_id,weekday,start_date,end_date);
 INSERT OR IGNORE INTO migrations(name) VALUES('workspace-operations-v1');`);
}

// Always interpret repeating hours in the service area's timezone, not the device timezone.
// Iterating actual UTC minutes also handles missing and repeated local clock hours at DST changes.
export const staffAvailabilityTimeZone='America/Toronto';
const weeklyFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:staffAvailabilityTimeZone,weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const weekdayNumbers={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6};
const minuteValue=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value)?Number(value.slice(0,2))*60+Number(value.slice(3)):NaN;
const validLocalDate=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
const localMinute=t=>{
 const parts=Object.fromEntries(weeklyFormatter.formatToParts(t).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
 return {weekday:weekdayNumbers[parts.weekday],day:parts.year+'-'+parts.month+'-'+parts.day,minute:Number(parts.hour)*60+Number(parts.minute)};
};
export function hasCoverage(db,userId,start,end){
 const weekly=db.prepare('SELECT weekday,start_minute,end_minute,start_date,end_date FROM staff_weekly_availability WHERE user_id=?').all(userId);
 const exceptions=db.prepare("SELECT start_at,end_at FROM staff_availability WHERE user_id=? AND kind='available'").all(userId);
 if(!weekly.length&&!exceptions.length)return true;
 const covers=t=>{
  if(exceptions.some(x=>x.start_at<=t&&x.end_at>t))return true;
  const loc=localMinute(t);
  return weekly.some(r=>r.weekday===loc.weekday&&r.start_date<=loc.day&&(!r.end_date||loc.day<=r.end_date)&&r.start_minute<=loc.minute&&loc.minute<r.end_minute);
 };
 if(!covers(start)||!covers(end-1))return false;
 for(let t=Math.ceil(start/60000)*60000;t<end;t+=60000)if(!covers(t))return false;
 return true;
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
  if(!hasCoverage(db,id,start,end))fail('Appointment is outside the technician’s effective recurring or one-off availability.',409);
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
 if(method==='GET')return {
  availability:db.prepare('SELECT a.*,u.name FROM staff_availability a JOIN users u ON u.id=a.user_id ORDER BY start_at DESC LIMIT 2000').all(),
  weekly:db.prepare('SELECT w.*,u.name FROM staff_weekly_availability w JOIN users u ON u.id=w.user_id ORDER BY u.name,w.weekday,w.start_minute LIMIT 2000').all(),
  timezone:staffAvailabilityTimeZone,
  staff:db.prepare('SELECT id,name FROM users WHERE active=1 ORDER BY name').all()
 };
 if(method!=='POST')fail('Method not allowed.',405);
 requirePermission(user,'dispatch.manage');
 if(data.action==='save_weekly_batch'){
  const userId=String(data.user_id||''),days=data.days,notes=String(data.notes||'').trim();
  const startDate=data.start_date||'1970-01-01',endDate=data.end_date||null;
  if(!db.prepare('SELECT id FROM users WHERE id=? AND active=1').get(userId))fail('Choose active staff.');
  if(!validLocalDate(startDate)||(endDate&&(!validLocalDate(endDate)||endDate<startDate))||notes.length>500)
   fail('Choose valid effective dates and notes.');
  if(!Array.isArray(days)||days.length<1||days.length>7)fail('Select at least one weekday, up to seven.');
  const seen=new Set(),rules=[];
  for(const entry of days){
   if(!entry||typeof entry!=='object'||Array.isArray(entry))fail('Choose valid weekday hours.');
   const day=Number(entry.weekday),from=minuteValue(entry.start_time),until=minuteValue(entry.end_time);
   if(!Number.isInteger(day)||day<0||day>6||seen.has(day)||!Number.isInteger(from)||!Number.isInteger(until)||until<=from)
    fail('Each selected day needs unique, valid start and end times. Split overnight shifts into two days.');
   seen.add(day);
   const existing=db.prepare('SELECT * FROM staff_weekly_availability WHERE user_id=? AND weekday=?').all(userId,day);
   if(existing.some(x=>from<x.end_minute&&until>x.start_minute&&(!x.end_date||x.end_date>=startDate)&&(!endDate||endDate>=x.start_date)))
    fail('The technician already has overlapping recurring hours on '+['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][day]+'.',409);
   rules.push({day,from,until,id:randomUUID()});
  }
  db.exec('SAVEPOINT weekly_batch');
  try{
   const insert=db.prepare('INSERT INTO staff_weekly_availability(id,user_id,weekday,start_minute,end_minute,start_date,end_date,notes,created_at) VALUES(?,?,?,?,?,?,?,?,?)');
   for(const r of rules)insert.run(r.id,userId,r.day,r.from,r.until,startDate,endDate,notes,Date.now());
   const future=db.prepare("SELECT b.start_at,b.end_at FROM job_assignments a JOIN work_orders w ON w.id=a.work_order_id JOIN bookings b ON b.id=w.booking_id WHERE a.user_id=? AND b.status='confirmed' AND b.start_at>=?").all(userId,Date.now());
   for(const booking of future)if(!hasCoverage(db,userId,booking.start_at,booking.end_at))
    fail('Reschedule confirmed future appointments before restricting recurring hours.',409);
   db.exec('RELEASE weekly_batch');
  }catch(error){db.exec('ROLLBACK TO weekly_batch; RELEASE weekly_batch');throw error;}
  audit('availability.weekly_batch_saved',userId);return {ok:true,count:rules.length,ids:rules.map(r=>r.id)};
 }
 if(data.action==='save_weekly'){
  const day=Number(data.weekday),from=minuteValue(data.start_time),until=minuteValue(data.end_time);
  const startDate=data.start_date||'1970-01-01',endDate=data.end_date||null,notes=String(data.notes||'').trim(),id=randomUUID();
  if(!Number.isInteger(day)||day<0||day>6||!Number.isInteger(from)||!Number.isInteger(until)||until<=from||!validLocalDate(startDate)||(endDate&&(!validLocalDate(endDate)||endDate<startDate))||notes.length>500)
   fail('Choose a weekday, valid start and end times, and an effective date. Split overnight shifts into two days.');
  if(!db.prepare('SELECT id FROM users WHERE id=? AND active=1').get(String(data.user_id||'')))fail('Choose active staff.');
  const existing=db.prepare('SELECT * FROM staff_weekly_availability WHERE user_id=? AND weekday=?').all(data.user_id,day);
  if(existing.some(x=>from<x.end_minute&&until>x.start_minute&&(!x.end_date||x.end_date>=startDate)&&(!endDate||endDate>=x.start_date)))
   fail('The technician has overlapping recurring hours on this weekday.',409);
  db.exec('SAVEPOINT weekly_add');
  try{
   db.prepare('INSERT INTO staff_weekly_availability(id,user_id,weekday,start_minute,end_minute,start_date,end_date,notes,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(id,data.user_id,day,from,until,startDate,endDate,notes,Date.now());
   const future=db.prepare("SELECT b.start_at,b.end_at FROM job_assignments a JOIN work_orders w ON w.id=a.work_order_id JOIN bookings b ON b.id=w.booking_id WHERE a.user_id=? AND b.status='confirmed' AND b.start_at>=?").all(data.user_id,Date.now());
   for(const booking of future)if(!hasCoverage(db,data.user_id,booking.start_at,booking.end_at))
    fail('Reschedule confirmed future appointments before restricting recurring hours.',409);
   db.exec('RELEASE weekly_add');
  }catch(error){db.exec('ROLLBACK TO weekly_add; RELEASE weekly_add');throw error;}
  audit('availability.weekly_saved',id);return {ok:true,id};
 }
 if(data.action==='end_weekly'){
  const rule=db.prepare('SELECT * FROM staff_weekly_availability WHERE id=?').get(String(data.id||''));
  if(!rule)fail('Recurring hours rule not found.',404);
  const until=String(data.end_date||'');
  if(!validLocalDate(until)||until<rule.start_date||(rule.end_date&&until>rule.end_date))fail('Use an end date within the rule’s effective dates.');
  const future=db.prepare("SELECT b.start_at,b.end_at FROM job_assignments a JOIN work_orders w ON w.id=a.work_order_id JOIN bookings b ON b.id=w.booking_id WHERE a.user_id=? AND b.status='confirmed' AND b.start_at>=?").all(rule.user_id,Date.now());
  db.exec('SAVEPOINT weekly_end');
  try{
   db.prepare('UPDATE staff_weekly_availability SET end_date=? WHERE id=?').run(until,rule.id);
   for(const booking of future)if(!hasCoverage(db,rule.user_id,booking.start_at,booking.end_at))
    fail('Reschedule the technician’s confirmed future appointments before ending these hours.',409);
   db.exec('RELEASE weekly_end');
  }catch(error){db.exec('ROLLBACK TO weekly_end; RELEASE weekly_end');throw error;}
  audit('availability.weekly_ended',rule.id);return {ok:true};
 }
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
