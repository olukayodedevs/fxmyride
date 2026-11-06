import {randomUUID,randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {existsSync,lstatSync,rmSync} from 'node:fs';
import path from 'node:path';
import {createEncryptedBackup,verifyEncryptedBackup,backupKey} from './backup.mjs';
import {can,requirePermission} from './permissions.mjs';
import {verifyPassword,verifySecondFactor} from './security.mjs';

const DEFAULT_POLICY=Object.freeze({enabled:false,frequency_hours:24,retention_count:14});
const POLICY_KEY='data_protection.backups';
const activeBackups=new WeakSet();
const digest=value=>createHash('sha256').update(value).digest('hex');
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const hasTable=(db,name)=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
const columns=(db,table)=>new Set(db.prepare('PRAGMA table_info('+table+')').all().map(x=>x.name));

export function migrateDataProtection(db){
 db.exec(`CREATE TABLE IF NOT EXISTS backup_history(
 id TEXT PRIMARY KEY,filename TEXT NOT NULL DEFAULT '',status TEXT NOT NULL,
 trigger_kind TEXT NOT NULL,user_id TEXT NOT NULL DEFAULT '',bytes INTEGER NOT NULL DEFAULT 0,
 sha256 TEXT NOT NULL DEFAULT '',key_id TEXT NOT NULL DEFAULT '',file_count INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL,verified_at INTEGER,restore_verified_at INTEGER,
 error TEXT NOT NULL DEFAULT '',legal_hold INTEGER NOT NULL DEFAULT 0,hold_reason TEXT NOT NULL DEFAULT '',deleted_at INTEGER
 );
 CREATE INDEX IF NOT EXISTS idx_backup_history_created ON backup_history(created_at);
 CREATE TABLE IF NOT EXISTS data_exports(
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL,modules_json TEXT NOT NULL,token_hash TEXT NOT NULL,
 payload_json TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,downloaded_at INTEGER
 );
 CREATE INDEX IF NOT EXISTS idx_data_exports_expiry ON data_exports(expires_at);
 CREATE TABLE IF NOT EXISTS privacy_requests(
 id TEXT PRIMARY KEY,customer_id TEXT NOT NULL REFERENCES customers(id),kind TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending',reason TEXT NOT NULL,created_by TEXT NOT NULL,created_at INTEGER NOT NULL,
 applied_by TEXT NOT NULL DEFAULT '',applied_at INTEGER
 );
 CREATE TABLE IF NOT EXISTS privacy_legal_holds(
 id TEXT PRIMARY KEY,customer_id TEXT NOT NULL REFERENCES customers(id),reason TEXT NOT NULL,
 active INTEGER NOT NULL DEFAULT 1,created_by TEXT NOT NULL,created_at INTEGER NOT NULL,
 released_by TEXT NOT NULL DEFAULT '',released_at INTEGER
 );`);
 if(!columns(db,'customers').has('privacy_anonymized_at'))db.exec('ALTER TABLE customers ADD COLUMN privacy_anonymized_at INTEGER');
 db.prepare('INSERT OR IGNORE INTO migrations(name) VALUES(?)').run('data-protection-v1');
}

export function readBackupPolicy(db){
 let raw;try{raw=JSON.parse(db.prepare('SELECT value FROM settings WHERE key=?').get(POLICY_KEY)?.value||'{}');}catch{return {...DEFAULT_POLICY};}
 return {
  enabled:raw?.enabled===true,
  frequency_hours:[1,6,12,24,168].includes(raw?.frequency_hours)?raw.frequency_hours:DEFAULT_POLICY.frequency_hours,
  retention_count:Number.isSafeInteger(raw?.retention_count)&&raw.retention_count>=1&&raw.retention_count<=365?raw.retention_count:DEFAULT_POLICY.retention_count
 };
}

function storage(db,config={}){
 const database=db.prepare('PRAGMA database_list').all().find(x=>x.name==='main')?.file;
 if(!database)fail('Backups require a file-backed database.',503);
 const dataDir=path.dirname(path.resolve(database));
 if(config.dataDir&&path.resolve(config.dataDir)!==dataDir)fail('The configured data directory does not match this database.',503);
 const root=path.resolve(config.backupRoot||process.env.BACKUP_ROOT||path.join(dataDir,'backups'));
 let check=path.parse(root).root;
 for(const part of root.slice(check.length).split(path.sep).filter(Boolean)){
  check=path.join(check,part);
  if(existsSync(check)&&lstatSync(check).isSymbolicLink())fail('Backup storage cannot use symbolic links.',503);
 }
 return {dataDir,root,key:config.backupEncryptionKey||process.env.BACKUP_ENCRYPTION_KEY};
}

function keyState(key){try{backupKey(key);return {configured:true};}catch{return {configured:false};}}

export function backupStatus(db,config={}){
 const policy=readBackupPolicy(db),options=storage(db,config),configured=keyState(options.key).configured;
 const latest=db.prepare("SELECT created_at,verified_at,status FROM backup_history WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 1").get();
 const lastVerified=db.prepare("SELECT created_at,verified_at,restore_verified_at FROM backup_history WHERE status='verified' AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1").get();
 return {policy,policy_source:POLICY_KEY,enforcement:'Scheduled in-process while the app is running; encrypted archives are verified before retention rotation.',
  encryption:{algorithm:'AES-256-GCM',configured,key_source:'server environment'},
  scheduler:{enabled:policy.enabled,state:!policy.enabled?'disabled':!configured?'blocked_missing_key':activeBackups.has(db)?'running':'ready',next_due_at:policy.enabled?(latest?.created_at||0)+policy.frequency_hours*3600000:null},
  latest:latest||null,last_verified:lastVerified||null,offsite:{state:'not_configured',note:'This application has no offsite transport configured. Existing deployment backups are managed separately.'},
  limits:{max_uncompressed_bytes:128*1024*1024,max_files:5000},
  history:db.prepare('SELECT id,filename,status,trigger_kind,user_id,bytes,sha256,key_id,file_count,created_at,verified_at,restore_verified_at,error,legal_hold,hold_reason,deleted_at FROM backup_history ORDER BY created_at DESC LIMIT 200').all()};
}

function auditEvent(db,user,action,target){
 db.prepare('INSERT INTO audit(user_id,action,target,created_at) VALUES(?,?,?,?)').run(user?.id||'system',action,String(target||''),Date.now());
}

function backupPath(options,record){
 if(!/^[a-zA-Z0-9-]+\.fxbackup$/.test(record.filename||''))fail('Backup metadata has an unsafe filename.',409);
 const file=path.join(options.root,record.filename);
 if(!existsSync(file)||lstatSync(file).isSymbolicLink()||!lstatSync(file).isFile())fail('Backup archive is unavailable.',404);
 return file;
}

function pruneBackups(db,options,retain){
 const records=db.prepare("SELECT id,filename FROM backup_history WHERE status='verified' AND deleted_at IS NULL AND legal_hold=0 ORDER BY created_at DESC,id DESC").all();
 let pruned=0;
 for(const record of records.slice(retain)){
  // Only archives registered by this system can be removed; arbitrary files and
  // held archives are never candidates for retention rotation.
  const file=backupPath(options,record);rmSync(file);
  db.prepare('UPDATE backup_history SET status=?,deleted_at=? WHERE id=? AND legal_hold=0').run('pruned',Date.now(),record.id);pruned++;
 }
 return pruned;
}

export function runProtectedBackup({db,config={},user=null,trigger='manual'}){
 if(activeBackups.has(db))fail('A backup is already running.',409);
 const options=storage(db,config);backupKey(options.key);
 const id=randomUUID(),now=Date.now();
 db.prepare("INSERT INTO backup_history(id,status,trigger_kind,user_id,created_at) VALUES(?,'running',?,?,?)").run(id,trigger,user?.id||'system',now);
 activeBackups.add(db);
 return createEncryptedBackup(options.dataDir,options.root,options.key).then(result=>{
  db.prepare("UPDATE backup_history SET filename=?,status='verified',bytes=?,sha256=?,key_id=?,file_count=?,verified_at=?,restore_verified_at=? WHERE id=?").run(result.filename,result.bytes,result.sha256,result.key_id,result.files,result.verified_at,result.verified_at,id);
  auditEvent(db,user,'backup.created',id);
  let retention_warning='';let pruned=0;
  try{pruned=pruneBackups(db,options,readBackupPolicy(db).retention_count);}catch{retention_warning='Backup verified; retention rotation needs review because an older archive is unavailable.';}
  return {ok:true,id,...result,pruned,retention_warning,offsite:'not_configured'};
 }).catch(error=>{
  db.prepare("UPDATE backup_history SET status='failed',error=? WHERE id=?").run('Backup creation or integrity verification failed. Check server storage and key configuration.',id);
  auditEvent(db,user,'backup.failed',id);throw error;
 }).finally(()=>activeBackups.delete(db));
}

export function startBackupScheduler({db,config={}}){
 let stopped=false;
 const tick=()=>{
  if(stopped||activeBackups.has(db))return;
  try{
   db.prepare('DELETE FROM data_exports WHERE expires_at<=?').run(Date.now());
   const policy=readBackupPolicy(db);if(!policy.enabled)return;
   const options=storage(db,config);if(!keyState(options.key).configured)return;
   const last=db.prepare('SELECT MAX(created_at) AS created_at FROM backup_history').get()?.created_at||0;
   if(Date.now()-last<policy.frequency_hours*3600000)return;
   runProtectedBackup({db,config,trigger:'scheduled'}).catch(()=>{});
  }catch{/* Keep the server alive; configuration and history remain visible. */}
 };
 const timer=setInterval(tick,60000);timer.unref();queueMicrotask(tick);
 return ()=>{stopped=true;clearInterval(timer);};
}

function requireApproval(db,user,data){
 const current=db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(user.id);
 if(!current||!verifyPassword(data.approval_password||data.current_password||'',current.password_hash)||!verifySecondFactor(db,current,data.approval_code))fail('Confirm your current password and authenticator or recovery code before this sensitive action.',403);
}

const EXPORT_MODULES={
 customers:{table:'customers',permission:'leads.view',fields:['id','name','email','phone','address','city','postal_code','created_at','updated_at']},
 vehicles:{table:'vehicles',permission:'leads.view',fields:['id','customer_id','year','make','model','plate','created_at']},
 leads:{table:'leads',permission:'leads.view',fields:['id','name','phone','email','service','city','status','created_at']},
 work_orders:{table:'work_orders',permission:'leads.view',fields:['id','customer_id','vehicle_id','lead_id','booking_id','title','status','created_at','updated_at']},
 invoices:{table:'invoices',permission:'finance.view',fields:['id','estimate_id','work_order_id','customer_id','status','currency','subtotal_cents','tax_cents','total_cents','created_at','updated_at']},
 payments:{table:'payment_records',permission:'finance.view',fields:['id','invoice_id','provider','status','amount_cents','created_at','updated_at']},
 inventory:{table:'inventory_items',permission:'inventory.view',fields:['id','sku','name','quantity','reorder_level','unit_cost_cents','created_at','updated_at']},
 posts:{table:'posts',permission:'posts.editAll',fields:['id','slug','title','excerpt','body','published','created_at','updated_at']},
 reviews:{table:'reviews',permission:'reviews.manage',fields:['id','name','quote','rating','source','published','created_at']},
 bookings:{table:'bookings',permission:'bookings.manage',fields:['id','title','lead_id','start_at','end_at','kind','status']}
};

function exportRecords(db,user,data){
 if(!Array.isArray(data.modules)||!data.modules.length||data.modules.length>10||data.modules.some(m=>typeof m!=='string'||!Object.hasOwn(EXPORT_MODULES,m)))fail('Choose supported export modules.');
 const modules=[...new Set(data.modules)],records={},truncated={};
 const from=data.from_at===undefined?null:data.from_at,to=data.to_at===undefined?null:data.to_at;
 if((from!==null&&(!Number.isSafeInteger(from)||from<0))||(to!==null&&(!Number.isSafeInteger(to)||to<0))||(from!==null&&to!==null&&to<from))fail('Enter a valid export date range.');
 if(data.fields!==undefined&&(!data.fields||typeof data.fields!=='object'||Array.isArray(data.fields)||Object.keys(data.fields).some(key=>!modules.includes(key))))fail('Choose fields only for the requested modules.');
 let rows=0;
 for(const module of modules){
  const spec=EXPORT_MODULES[module];requirePermission(user,spec.permission);
  const requested=data.fields?.[module]||spec.fields;
  if(!Array.isArray(requested)||!requested.length||requested.some(field=>!spec.fields.includes(field)))fail('Unsupported fields in '+module+' export.');
  const fields=[...new Set(requested)],dateField=module==='bookings'?'start_at':'created_at',clauses=[],params=[];
  if(from!==null){clauses.push(dateField+'>=?');params.push(from);}
  if(to!==null){clauses.push(dateField+'<=?');params.push(to);}
  const values=db.prepare('SELECT '+fields.join(',')+' FROM '+spec.table+(clauses.length?' WHERE '+clauses.join(' AND '):'')+' ORDER BY '+dateField+' DESC LIMIT 5001').all(...params);
  truncated[module]=values.length>5000;records[module]=values.slice(0,5000);rows+=records[module].length;
  if(rows>10000)fail('Export exceeds 10,000 records. Narrow the date range.',413);
 }
 const payload={generated_at:Date.now(),modules,records,truncated,financial_snapshots_excluded:true};
 if(Buffer.byteLength(JSON.stringify(payload))>10*1024*1024)fail('Export exceeds 10 MB. Narrow the selected fields or dates.',413);
 return payload;
}

function customerForPrivacy(db,id){
 if(typeof id!=='string'||!id||id.length>100)fail('Choose a valid customer.');
 const customer=db.prepare('SELECT * FROM customers WHERE id=?').get(id);
 if(!customer)fail('Customer not found.',404);return customer;
}

function privacyPreview(db,customerId){
 const customer=customerForPrivacy(db,customerId);
 const holds=db.prepare('SELECT id,reason,created_at FROM privacy_legal_holds WHERE customer_id=? AND active=1').all(customer.id);
 const financialHolds=hasTable(db,'financial_legal_holds')?db.prepare('SELECT h.id,h.reason,h.created_at FROM financial_legal_holds h JOIN invoices i ON i.id=h.invoice_id WHERE i.customer_id=? AND h.active=1').all(customer.id):[];
 const activeJobs=db.prepare("SELECT COUNT(*) AS n FROM work_orders WHERE customer_id=? AND status NOT IN ('completed','cancelled','draft')").get(customer.id).n;
 const count=table=>db.prepare('SELECT COUNT(*) AS n FROM '+table+' WHERE customer_id=?').get(customer.id).n;
 return {customer_id:customer.id,already_anonymized:!!customer.privacy_anonymized_at,holds,financial_holds:financialHolds,active_jobs:activeJobs,
  blocked:holds.length>0||financialHolds.length>0||activeJobs>0,
  affected:{customers:1,vehicles:count('vehicles'),work_orders:count('work_orders'),communications:count('notification_outbox'),maintenance_reminders:count('maintenance_reminders')},
  retained:{financial_records:count('invoices'),estimates:count('estimates'),note:'Financial records and immutable issued snapshots, consent timestamps, audit history and encrypted backup copies are retained. Export files expire within one hour. Legacy backups and third-party copies require a separate retention review.'}};
}

function anonymizeRelatedGrowth(db,customerId,now){
 if(hasTable(db,'review_metadata')){
  const cols=columns(db,'review_metadata');
  if(cols.has('customer_id')&&cols.has('review_id')){
   const reviews=db.prepare('SELECT review_id FROM review_metadata WHERE customer_id=?').all(customerId);
   for(const review of reviews)db.prepare("UPDATE reviews SET name='Anonymous customer',quote='Review withdrawn at the customer request.',published=0 WHERE id=?").run(review.review_id);
   const updates=[['consent','0'],['moderation',"'withdrawn'"],['response_published','0'],['response',"''"]].filter(([key])=>cols.has(key)).map(([key,value])=>key+'='+value);
   if(updates.length)db.prepare('UPDATE review_metadata SET '+updates.join(',')+' WHERE customer_id=?').run(customerId);
  }
 }
 if(hasTable(db,'review_requests')){
  const cols=columns(db,'review_requests');
  const assignments=[['revoked_at',String(now)],['status',"'withdrawn'"],['expires_at',String(now)]].filter(([key])=>cols.has(key)).map(([key,value])=>key+'='+value);
  if(cols.has('customer_id')&&assignments.length)db.prepare('UPDATE review_requests SET '+assignments.join(',')+' WHERE customer_id=?').run(customerId);
 }
}

function anonymizeRelatedEvents(db,customerId,leadIds){
 if(!hasTable(db,'event_registrations'))return;
 const cols=columns(db,'event_registrations');
 const updates=[['phone_normalized',"''"],['unit',"''"],['vehicle_json',"'{}'"],['fingerprint',"'anonymized:' || id"]].filter(([key])=>cols.has(key)).map(([key,value])=>key+'='+value);
 if(!updates.length)return;
 const criteria=[],values=[];
 if(cols.has('customer_id')){criteria.push('customer_id=?');values.push(customerId);}
 if(cols.has('lead_id')&&leadIds.length){criteria.push('lead_id IN ('+leadIds.map(()=>'?').join(',')+')');values.push(...leadIds);}
 if(criteria.length)db.prepare('UPDATE event_registrations SET '+updates.join(',')+' WHERE '+criteria.join(' OR ')).run(...values);
}

function anonymizeCustomer(db,user,data){
 const request=db.prepare("SELECT * FROM privacy_requests WHERE id=? AND kind='anonymize'").get(String(data.request_id||''));
 if(!request)fail('Privacy request not found.',404);
 if(request.status==='applied')return {ok:true,id:request.id,existing:true};
 if(request.status!=='pending')fail('Only pending privacy requests can be applied.',409);
 if(data.confirm!==request.customer_id)fail('Confirm the exact customer ID before anonymizing.');
 requireApproval(db,user,data);
 const preview=privacyPreview(db,request.customer_id);
 if(preview.blocked)fail('Legal holds or active jobs prevent anonymization. Resolve the blocking records first.',409);
 const now=Date.now(),id=request.customer_id;
 db.exec('BEGIN IMMEDIATE');
 try{
  const leads=db.prepare("SELECT DISTINCT lead_id FROM work_orders WHERE customer_id=? AND lead_id!=''").all(id).map(x=>x.lead_id);
  for(const lead of leads)db.prepare("UPDATE leads SET name='Anonymous customer',phone='',email='',city='',notes='',details='{}',follow_up_at=NULL,archived_at=?,deleted_at=? WHERE id=?").run(now,now,lead);
  db.prepare("UPDATE customers SET name=?,email='',phone='',notes='',address='',city='',postal_code='',archived_at=?,deleted_at=?,privacy_anonymized_at=?,updated_at=? WHERE id=?").run('Anonymized customer '+id.slice(0,8),now,now,now,now,id);
  db.prepare("UPDATE vehicles SET plate='',notes='' WHERE customer_id=?").run(id);
  db.prepare("UPDATE work_orders SET title='Service record',description='',updated_at=? WHERE customer_id=?").run(now,id);
  db.prepare("UPDATE notification_outbox SET payload_json='{}',consent_recorded=0,status=CASE WHEN status='sent' THEN 'sent' ELSE 'cancelled' END,last_error='',updated_at=? WHERE customer_id=?").run(now,id);
  db.prepare("UPDATE maintenance_reminders SET description='Anonymized service reminder',status='cancelled' WHERE customer_id=?").run(id);
  anonymizeRelatedGrowth(db,id,now);anonymizeRelatedEvents(db,id,leads);
  if(hasTable(db,'communication_consents'))db.prepare("UPDATE communication_consents SET status='withdrawn',evidence='',source='privacy request',updated_at=? WHERE customer_id=?").run(now,id);
  if(hasTable(db,'communication_consent_history'))db.prepare("UPDATE communication_consent_history SET evidence='',source='privacy request' WHERE customer_id=?").run(id);
  if(hasTable(db,'platform_automation_runs'))db.prepare("UPDATE platform_automation_runs SET status='blocked',error_code='privacy_request',approved_by=NULL,approved_at=NULL WHERE customer_id=?").run(id);
  // Exports are derived temporary caches. Invalidate them after anonymization so
  // a previously generated download cannot resurrect the removed contact data.
  db.prepare('DELETE FROM data_exports').run();
  db.prepare("UPDATE privacy_requests SET status='applied',applied_by=?,applied_at=? WHERE id=?").run(user.id,now,request.id);
  auditEvent(db,user,'privacy.anonymized',id);db.exec('COMMIT');
 }catch(error){db.exec('ROLLBACK');throw error;}
 return {ok:true,id:request.id,customer_id:id,retained:preview.retained};
}

export function handleDataProtectionAPI({db,user,route,method,data={},query=new URLSearchParams(),config={}}){
 if(!['backups','exports','export','privacy'].includes(route))return undefined;
 if(route==='backups'){
  requirePermission(user,'backups.view');
  if(method==='GET')return backupStatus(db,config);
  if(method!=='POST')fail('Method not allowed.',405);requirePermission(user,'backups.manage');
  if(data.action==='policy'){
   const values=data.values;
   if(!values||typeof values!=='object'||Array.isArray(values)||Object.keys(values).some(k=>!Object.hasOwn(DEFAULT_POLICY,k)))fail('Choose supported backup policy settings.');
   const next={...readBackupPolicy(db),...values};
   if(typeof next.enabled!=='boolean'||![1,6,12,24,168].includes(next.frequency_hours)||!Number.isSafeInteger(next.retention_count)||next.retention_count<1||next.retention_count>365)fail('Check backup frequency and retention.');
   if(next.enabled)backupKey(storage(db,config).key);
   db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(POLICY_KEY,JSON.stringify(next));
   auditEvent(db,user,'backup.policy_changed',POLICY_KEY);return {ok:true,policy:next,enforced:true};
  }
  if(data.action==='create')return runProtectedBackup({db,config,user});
  const record=db.prepare('SELECT * FROM backup_history WHERE id=? AND deleted_at IS NULL').get(String(data.id||''));
  if(!record)fail('Backup record not found.',404);
  if(data.action==='verify_restore'){
   requirePermission(user,'backups.restore');
   const options=storage(db,config),result=verifyEncryptedBackup(backupPath(options,record),options.key);
   if(result.sha256!==record.sha256)fail('The archive checksum differs from its recorded checksum.',409);
   db.prepare('UPDATE backup_history SET restore_verified_at=? WHERE id=?').run(result.verified_at,record.id);
   auditEvent(db,user,'backup.restore_verified',record.id);return {id:record.id,...result};
  }
  if(data.action==='hold'){
   if(typeof data.active!=='boolean'||typeof data.reason!=='string'||data.reason.trim().length<3||data.reason.length>500)fail('Enter a backup hold reason and active state.');
   if(!data.active)requireApproval(db,user,data);
   db.prepare('UPDATE backup_history SET legal_hold=?,hold_reason=? WHERE id=?').run(data.active?1:0,data.reason.trim(),record.id);
   auditEvent(db,user,data.active?'backup.hold_created':'backup.hold_released',record.id);return {ok:true};
  }
  fail('Unknown backup action.');
 }
 if(route==='export'){
  requirePermission(user,'data.export');if(method!=='GET')fail('Method not allowed.',405);
  const modules=['leads','posts','reviews','bookings'].filter(module=>can(user,EXPORT_MODULES[module].permission));
  if(!modules.length)fail('No module export access is granted.',403);
  const payload=exportRecords(db,user,{modules});auditEvent(db,user,'data.exported','legacy-minimized');return {...payload.records,truncated:payload.truncated};
 }
 if(route==='exports'){
  requirePermission(user,'data.export');db.prepare('DELETE FROM data_exports WHERE expires_at<=?').run(Date.now());
  if(method==='GET'){
   if(query.get('action')==='download'){
    const id=query.get('id'),token=query.get('token')||'';
    const record=db.prepare('SELECT * FROM data_exports WHERE id=? AND user_id=? AND expires_at>?').get(id,user.id,Date.now());
    if(!record||!/^[a-f0-9]{64}$/.test(token)||!timingSafeEqual(Buffer.from(record.token_hash,'hex'),Buffer.from(digest(token),'hex')))fail('Export link is invalid or expired.',404);
    const modules=JSON.parse(record.modules_json);for(const module of modules)requirePermission(user,EXPORT_MODULES[module].permission);
    db.prepare('UPDATE data_exports SET downloaded_at=? WHERE id=?').run(Date.now(),id);auditEvent(db,user,'data.export_downloaded',id);
    return {id,...JSON.parse(record.payload_json)};
   }
   return {modules:Object.entries(EXPORT_MODULES).filter(([,spec])=>can(user,spec.permission)).map(([id,spec])=>({id,fields:spec.fields})),max_ttl_seconds:3600,history:db.prepare('SELECT id,modules_json,created_at,expires_at,downloaded_at FROM data_exports WHERE user_id=? ORDER BY created_at DESC LIMIT 100').all(user.id)};
  }
  if(method!=='POST')fail('Method not allowed.',405);
  const ttl=data.ttl_seconds??900;if(!Number.isSafeInteger(ttl)||ttl<60||ttl>3600)fail('Export expiry must be between 60 and 3600 seconds.');
  const payload=exportRecords(db,user,data),id=randomUUID(),token=randomBytes(32).toString('hex'),now=Date.now();
  db.prepare('INSERT INTO data_exports(id,user_id,modules_json,token_hash,payload_json,created_at,expires_at) VALUES(?,?,?,?,?,?,?)').run(id,user.id,JSON.stringify(payload.modules),digest(token),JSON.stringify(payload),now,now+ttl*1000);
  auditEvent(db,user,'data.export_created',id);return {ok:true,id,token,expires_at:now+ttl*1000,modules:payload.modules,truncated:payload.truncated};
 }
 requirePermission(user,'privacy.manage');
 if(method==='GET'){
  if(query.get('customer_id'))return privacyPreview(db,query.get('customer_id'));
  return {requests:db.prepare('SELECT * FROM privacy_requests ORDER BY created_at DESC LIMIT 200').all(),holds:db.prepare('SELECT * FROM privacy_legal_holds ORDER BY created_at DESC LIMIT 200').all(),scope:'Anonymize CRM contact data after approval while retaining financial evidence and history. No automatic source-record deletion is enabled.'};
 }
 if(method!=='POST')fail('Method not allowed.',405);
 if(data.action==='apply')return anonymizeCustomer(db,user,data);
 if(data.action==='preview')return privacyPreview(db,String(data.customer_id||''));
 if(data.action==='hold_release'){
  const hold=db.prepare('SELECT * FROM privacy_legal_holds WHERE id=? AND active=1').get(String(data.id||''));if(!hold)fail('Active legal hold not found.',404);
  requireApproval(db,user,data);db.prepare('UPDATE privacy_legal_holds SET active=0,released_by=?,released_at=? WHERE id=?').run(user.id,Date.now(),hold.id);
  auditEvent(db,user,'privacy.hold_released',hold.id);return {ok:true};
 }
 if(data.action==='cancel'){
  const change=db.prepare("UPDATE privacy_requests SET status='cancelled' WHERE id=? AND status='pending'").run(String(data.id||''));
  if(!change.changes)fail('Pending privacy request not found.',404);auditEvent(db,user,'privacy.request_cancelled',data.id);return {ok:true};
 }
 const customer=customerForPrivacy(db,data.customer_id);
 if(typeof data.reason!=='string'||data.reason.trim().length<3||data.reason.length>500)fail('Enter a reason between 3 and 500 characters.');
 const id=randomUUID(),now=Date.now();
 if(data.action==='hold_create'){
  db.prepare('INSERT INTO privacy_legal_holds(id,customer_id,reason,created_by,created_at) VALUES(?,?,?,?,?)').run(id,customer.id,data.reason.trim(),user.id,now);
  auditEvent(db,user,'privacy.hold_created',id);return {ok:true,id};
 }
 if(data.action==='request'){
  if(!['anonymize','export'].includes(data.kind))fail('Choose a supported privacy request type.');
  if(db.prepare("SELECT id FROM privacy_requests WHERE customer_id=? AND kind=? AND status='pending'").get(customer.id,data.kind))fail('This customer already has a pending request of this type.',409);
  db.prepare('INSERT INTO privacy_requests(id,customer_id,kind,reason,created_by,created_at) VALUES(?,?,?,?,?,?)').run(id,customer.id,data.kind,data.reason.trim(),user.id,now);
  auditEvent(db,user,'privacy.request_created',id);return {ok:true,id};
 }
 fail('Unknown privacy action.');
}
