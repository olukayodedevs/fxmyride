import {randomBytes,randomUUID} from 'node:crypto';
import {PERMISSIONS,can,permissionList,publicUser,requirePermission,ADMINISTRATOR_PERMISSIONS,NON_DELEGABLE_ADMIN_PERMISSIONS,OWNER_ONLY_PERMISSIONS} from './permissions.mjs';
import {digest,hashPassword,verifyPassword,verifySecondFactor} from './security.mjs';
import {settings as publicSettings} from './settings.mjs';

const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const field=(label,defaultValue,choices,extra={})=>({label,default:defaultValue,type:typeof defaultValue,choices,enforcement:'saved_default',...extra});
export const preferenceDefinitions={
 business:{legal_name:field('Legal business name','FxMyRide',null,{max_length:150}),address:field('Business mailing address','',null,{max_length:400}),registration_number:field('Business registration number','',null,{max_length:80}),tax_registration:field('Tax registration number','',null,{max_length:80}),customer_policy:field('Customer policy','Requests require a callback and do not confirm appointments.',null,{max_length:3000})},
 scheduling:{timezone:field('Business timezone','America/Toronto',['America/Toronto','America/Vancouver','America/Edmonton','America/Winnipeg','America/Halifax','America/St_Johns']),week_start:field('First day of week','monday',['monday','sunday']),booking_buffer_minutes:field('Travel buffer in minutes',15,[0,15,30,45,60,90,120],{enforcement:'enforced',effect:'Checked when scheduling calendar jobs and event residents.'}),default_job_minutes:field('Default job length',60,[30,60,90,120,180,240])},
 jobs:{default_priority:field('Default priority','normal',['normal','high','urgent']),require_completion_notes:field('Require completion notes',false,[false,true],{enforcement:'enforced',effect:'Required by the job progress workflow before completion.'}),require_completion_checklist:field('Require completion checklist',false,[false,true],{enforcement:'enforced',effect:'Required by the job progress workflow before completion.'})},
 customers:{duplicate_phone_warning:field('Warn about duplicate phone numbers',true,[false,true]),require_email:field('Require an email for new customers',false,[false,true]),archive_retention_days:field('Archive review interval in days',90,[30,90,180,365])},
 inventory:{default_reorder_level:field('Default reorder level',5,[1,2,5,10,20]),low_stock_alerts:field('Show low stock alerts',true,[false,true]),stock_adjustment_approval:field('Require stock adjustment approval',false,[false,true])},
 billing:{currency:field('Currency','CAD',['CAD']),estimate_valid_days:field('Estimate validity in days',30,[7,14,30,60]),payment_terms_days:field('Payment terms in days',14,[0,7,14,30,60]),default_labour_rate_cents:field('Default labour rate in cents',10000,[5000,7500,10000,12500,15000,20000])},
 documents:{invoice_pdf_cache_days:field('Generated PDF cache in days',30,[1,7,30,90],{enforcement:'enforced',effect:'Expires regenerated PDF cache only. Financial snapshots and invoice records are retained.'})},
 communications:{preferred_channel:field('Preferred communication channel','email',['email','sms']),quiet_hours_start:field('Quiet hours start','21:00',null,{pattern:'time'}),quiet_hours_end:field('Quiet hours end','08:00',null,{pattern:'time'}),email_delivery_enabled:field('Live customer email delivery',false,[false],{enforcement:'enforced',effect:'Live customer sending remains disabled in this development workflow.'}),sms_delivery_enabled:field('Live customer SMS delivery',false,[false],{enforcement:'enforced',effect:'Live SMS delivery remains disabled in this development workflow.'})},
 privacy:{request_review_days:field('Privacy request review target in days',30,[7,14,30,60]),export_link_minutes:field('Export review validity in minutes',15,[5,15,30,60]),privacy_contact:field('Privacy contact email','info@fxmyride.ca',null,{pattern:'email',max_length:254})},
 security:{session_hours:field('Maximum session duration in hours',12,[1,4,8,12],{enforcement:'enforced',effect:'New sessions expire at this limit. Existing sessions are capped using their creation time.'}),require_sensitive_approval:field('Reauthenticate for privileged access changes',true,[true,false],{enforcement:'enforced',effect:'Privileged grants, custom role changes and configured sensitive operations require the current password and an enrolled second factor.'}),invitation_hours:field('Staff invitation expiry in hours',24,[1,6,12,24,48,72],{enforcement:'enforced',effect:'New invitations expire after this interval and can only be used once.'})}
};
const externalSections=[
 {id:'website',label:'Website, contact and branding',source:'settings',route:'settings',enforcement:'enforced',effect:'Existing public website settings are the authoritative values.'},
 {id:'locations',label:'Locations, service areas, hours and holidays',source:'governance.locations',route:'governance',enforcement:'saved_default',effect:'Structured locations and holiday defaults are available for planning. They do not close public intake.'},
 {id:'catalogue',label:'Service pricing, eligibility and taxes',source:'service catalogue',route:'catalogue',enforcement:'enforced',effect:'Use the pricing catalogue and quote calculation API for current rules.'},
 {id:'backups',label:'Backup frequency and retention',source:'data_protection.backups',route:'backups',enforcement:'enforced',effect:'The backup module owns policy, integrity and restore verification. Encryption credentials remain server-side.'},
 {id:'automation',label:'Automation and approvals',source:'automation rules',route:'automations',enforcement:'enforced',effect:'Rules create consent-checked drafts. Customer delivery is disabled.'},
 {id:'integrations',label:'Integrations and provider credentials',source:'integration configuration',route:'integrations',enforcement:'enforced',effect:'Provider configuration and secret handling belong to the Integration Centre.'},
 {id:'health',label:'Operational health',source:'system telemetry',route:'system-health',enforcement:'enforced',effect:'Read operational checks instead of saving a health setting.'}
];
const readJSON=(db,key,fallback={})=>{try{return JSON.parse(db.prepare('SELECT value FROM settings WHERE key=?').get(key)?.value||JSON.stringify(fallback));}catch{return fallback;}};
const saveJSON=(db,key,value)=>db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value));
function validField(def,value){
 if(def.choices)return def.choices.includes(value);
 if(typeof value!=='string'||value.length>(def.max_length||3000))return false;
 if(def.pattern==='time')return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
 if(def.pattern==='email')return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
 return !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value);
}
export function readBusinessPreferences(db){return Object.fromEntries(Object.entries(preferenceDefinitions).map(([group,definitions])=>{const saved=readJSON(db,'business_preferences.'+group);return [group,Object.fromEntries(Object.entries(definitions).map(([key,def])=>[key,validField(def,saved?.[key])?saved[key]:def.default]))];}));}
export function settingsCatalogue(db){return {preferences:readBusinessPreferences(db),definitions:preferenceDefinitions,sections:externalSections,operational_enforcement:'per_setting',notice:'Saved defaults only affect operations where the individual setting explicitly says enforced. No legal compliance certification is implied.'};}

export const ROLE_TEMPLATES={
 owner:{name:'Owner',assignable:false,permissions:Object.keys(PERMISSIONS)},
 administrator:{name:'Administrator',permissions:ADMINISTRATOR_PERMISSIONS},
 manager:{name:'Manager',permissions:Object.keys(PERMISSIONS).filter(p=>!['roles.manage','settings.edit','backups.restore','privacy.manage','data.export','finance.approve','documents.hold','integrations.manage'].includes(p))},
 technician:{name:'Technician',record_scope:'assigned',permissions:['leads.view','dispatch.view','inventory.view','events.view','events.checkin']},
 finance:{name:'Finance',permissions:['finance.view','finance.manage','finance.approve','documents.view','documents.manage','reports.view']},
 dispatcher:{name:'Dispatcher',permissions:['leads.view','leads.edit','bookings.manage','dispatch.view','dispatch.manage','events.view','events.manage','events.checkin','events.assign','communications.view','communications.manage']},
 content_editor:{name:'Content editor',permissions:['posts.create','posts.editOwn','media.upload','reviews.request','reviews.respond','growth.view']}
};

export function migrateGovernance(db){
 db.exec(`CREATE TABLE IF NOT EXISTS staff_roles(id TEXT PRIMARY KEY,name TEXT NOT NULL,permissions_json TEXT NOT NULL,builtin INTEGER NOT NULL DEFAULT 0,version INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS staff_invitations(id TEXT PRIMARY KEY,token_hash TEXT NOT NULL UNIQUE,username TEXT NOT NULL,name TEXT NOT NULL,email TEXT NOT NULL DEFAULT '',permissions_json TEXT NOT NULL,role_id TEXT NOT NULL DEFAULT 'custom',invited_by TEXT NOT NULL REFERENCES users(id),status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','revoked')),expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL,accepted_at INTEGER);
 CREATE INDEX IF NOT EXISTS idx_staff_invitations_status ON staff_invitations(status,expires_at);
 CREATE TABLE IF NOT EXISTS configuration_history(id TEXT PRIMARY KEY,group_name TEXT NOT NULL,changed_keys TEXT NOT NULL,user_id TEXT NOT NULL,created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS ownership_transfers(id TEXT PRIMARY KEY,from_user_id TEXT NOT NULL REFERENCES users(id),to_user_id TEXT NOT NULL REFERENCES users(id),status TEXT NOT NULL CHECK(status IN ('pending','accepted','cancelled')),created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,accepted_at INTEGER);
 `);
 const add=(table,name,definition)=>{if(!db.prepare('PRAGMA table_info('+table+')').all().some(c=>c.name===name))db.exec('ALTER TABLE '+table+' ADD COLUMN '+name+' '+definition);};
 add('users','role_id',"TEXT NOT NULL DEFAULT 'custom'");add('users','record_scope',"TEXT NOT NULL DEFAULT 'all'");add('users','removed_at','INTEGER NOT NULL DEFAULT 0');
 add('users','email',"TEXT NOT NULL DEFAULT ''");
 db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_login ON users(lower(email)) WHERE email!=''");
 add('staff_invitations','record_scope',"TEXT NOT NULL DEFAULT 'all'");
 add('sessions','id',"TEXT NOT NULL DEFAULT ''");add('sessions','created_at','INTEGER NOT NULL DEFAULT 0');
 add('sessions','device_name',"TEXT NOT NULL DEFAULT ''");add('sessions','device_kind',"TEXT NOT NULL DEFAULT 'computer'");add('sessions','location_label',"TEXT NOT NULL DEFAULT ''");
 for(const row of db.prepare("SELECT token_hash,expires_at FROM sessions WHERE id='' OR created_at=0").all())db.prepare('UPDATE sessions SET id=?,created_at=? WHERE token_hash=?').run(randomUUID(),Math.max(0,row.expires_at-12*3600000),row.token_hash);
 db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_public_id ON sessions(id) WHERE id!=\'\'');
 const now=Date.now();
 for(const [id,role] of Object.entries(ROLE_TEMPLATES))db.prepare('INSERT INTO staff_roles(id,name,permissions_json,builtin,created_at,updated_at) VALUES(?,?,?,1,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,permissions_json=excluded.permissions_json WHERE staff_roles.builtin=1').run(id,role.name,JSON.stringify(role.permissions),now,now);
 db.prepare('INSERT OR IGNORE INTO migrations(name) VALUES(?)').run('governance-v1');
}

const protectedAdminGrant=new Set(NON_DELEGABLE_ADMIN_PERMISSIONS);
const privileged=new Set(['users.manage','roles.manage','settings.edit','data.export','backups.manage','backups.restore','privacy.manage','finance.approve','documents.hold','integrations.manage']);
export function assertSensitiveAction(db,user,data={},action='sensitive_action'){
 if(!readBusinessPreferences(db).security.require_sensitive_approval)return true;
 const fresh=db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(user?.id);
 if(!fresh||!verifyPassword(data.approval_password??data.current_password??'',fresh.password_hash))fail('Enter your current password to approve this sensitive action.',403);
 if(!verifySecondFactor(db,fresh,data.approval_code??data.current_code))fail('Enter a fresh authenticator or recovery code to approve this action.',403);
 return true;
}
function validatePermissions(actor,list){if(!Array.isArray(list)||list.length>Object.keys(PERMISSIONS).length||list.some(p=>typeof p!=='string'||!Object.hasOwn(PERMISSIONS,p)))fail('Choose valid permissions.');const unique=[...new Set(list)];if(unique.some(p=>!can(actor,p)))fail('You may only grant permissions you hold.',403);if(unique.some(p=>OWNER_ONLY_PERMISSIONS.includes(p)))fail('Owner-only capabilities cannot be delegated.',403);if(!actor.is_owner&&unique.some(p=>protectedAdminGrant.has(p)))fail('Only the owner can grant administrator-level permissions.',403);return unique;}
function ensureCanManage(actor,target){if(target.is_owner)fail('Owner access cannot be changed here.',403);if(target.removed_at&&!actor.is_owner)fail('Only the owner can restore a removed staff account.',403);if(!actor.is_owner&&(target.role_id==='administrator'||permissionList(target).some(p=>protectedAdminGrant.has(p))))fail('Only the owner may manage an administrator account.',403);if(permissionList(target).some(p=>!can(actor,p))||(actor.record_scope==='assigned'&&target.record_scope!=='assigned'))fail('You cannot manage an account with permissions or record scope you do not hold.',403);}
function requestedRole(db,data,actor){
 let roleId=String(data.role_id||'custom'),permissions;
 if(roleId==='owner')fail('Owner access cannot be assigned to staff.',403);if(roleId==='administrator'&&!actor.is_owner)fail('Only the owner can appoint an administrator.',403);
 if(roleId==='custom')permissions=validatePermissions(actor,data.permissions||[]);
 else {const role=db.prepare('SELECT * FROM staff_roles WHERE id=?').get(roleId);if(!role)fail('Choose an existing role.');permissions=validatePermissions(actor,JSON.parse(role.permissions_json));}
 const recordScope=String(data.record_scope||ROLE_TEMPLATES[roleId]?.record_scope||'all');if(!['all','assigned'].includes(recordScope))fail('Choose a valid record scope.');if(actor.record_scope==='assigned'&&recordScope!=='assigned')fail('You may only grant your assigned-record scope.',403);
 return {roleId,permissions,recordScope};
}
export function canAccessWorkOrder(db,user,workOrderId){return !!user&&user.active!==0&&user.active!==false&&(user.is_owner===1||user.is_owner===true||user.record_scope!=='assigned'||!!db.prepare('SELECT 1 FROM job_assignments WHERE work_order_id=? AND user_id=?').get(workOrderId,user.id));}
export function effectiveAccess(user){return {user:publicUser(user),record_scope:user.record_scope||'all',permissions:Object.fromEntries(Object.keys(PERMISSIONS).map(p=>[p,can(user,p)]))};}
function tx(db,fn){db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}
function safeUsername(value){const username=String(value||'').trim().toLowerCase();if(!/^[a-z0-9._-]{3,50}$/.test(username))fail('Use a username of 3 to 50 lowercase letters, numbers, dots, dashes or underscores.');return username;}
function safeName(value){if(typeof value!=='string'||value.trim().length<2||value.length>100)fail('Enter a display name between 2 and 100 characters.');return value.trim();}
function emitAudit(db,user,audit,action,target=''){if(audit)audit(action,target);else db.prepare('INSERT INTO audit(user_id,action,target,created_at) VALUES(?,?,?,?)').run(user.id,action,target,Date.now());}

export function acceptStaffInvitation(db,data){
 const token=String(data?.token||'');if(!/^[a-f0-9]{64}$/.test(token))fail('This invitation is invalid or has expired.',400);
 const hash=hashPassword(data.password),now=Date.now();
 return tx(db,()=>{
  const invitation=db.prepare("SELECT * FROM staff_invitations WHERE token_hash=? AND status='pending' AND expires_at>?").get(digest(token),now);
  if(!invitation)fail('This invitation is invalid or has expired.',400);
  const inviter=db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(invitation.invited_by);
  if(!inviter||!can(inviter,'users.manage'))fail('This invitation is no longer authorized. Request a new invitation.',403);
  const permissions=validatePermissions(inviter,JSON.parse(invitation.permissions_json));
  if(db.prepare('SELECT id FROM users WHERE username=?').get(invitation.username))fail('This username is already registered. Request a new invitation.',409);
  const id=randomUUID(),scope=invitation.record_scope;if(inviter.record_scope==='assigned'&&scope!=='assigned')fail('This invitation is no longer authorized for its record scope.',403);
  const email=String(invitation.email||'').trim().toLowerCase();
  if(email&&db.prepare('SELECT id FROM users WHERE lower(email)=?').get(email))fail('This email is already linked to another staff account. Ask for a different invitation.',409);
  db.prepare('INSERT INTO users(id,username,name,password_hash,permissions,active,created_at,role_id,record_scope,email) VALUES(?,?,?,?,?,1,?,?,?,?)').run(id,invitation.username,invitation.name,hash,JSON.stringify(permissions),now,invitation.role_id,scope,email);
  db.prepare("UPDATE staff_invitations SET status='accepted',accepted_at=? WHERE id=? AND status='pending'").run(now,invitation.id);
  emitAudit(db,{id},null,'staff.invitation.accepted',invitation.id);
  return {ok:true,username:invitation.username,signIn:true};
 });
}

function validateLocations(value){
 if(!Array.isArray(value)||value.length>30)fail('Use up to 30 valid locations.');
 const ids=new Set();return value.map(location=>{
  if(!location||typeof location!=='object'||Array.isArray(location))fail('Invalid location.');
  const allowed=['id','name','address','city','service_areas','weekly_hours','holidays'];if(Object.keys(location).some(k=>!allowed.includes(k)))fail('Unknown location field.');
  const id=String(location.id||'');if(!/^[a-z0-9-]{1,50}$/.test(id)||ids.has(id))fail('Give every location a unique identifier.');ids.add(id);
  const name=safeName(location.name),address=String(location.address||''),city=String(location.city||'');if(address.length>300||city.length>100)fail('Location address is too long.');
  const areas=location.service_areas||[];if(!Array.isArray(areas)||areas.length>100||areas.some(v=>typeof v!=='string'||!v.trim()||v.length>100))fail('Check service areas.');
  const hours=location.weekly_hours||{};if(!hours||typeof hours!=='object'||Array.isArray(hours)||Object.keys(hours).some(k=>!['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].includes(k)))fail('Check operating weekdays.');
  for(const intervals of Object.values(hours)){if(!Array.isArray(intervals)||intervals.length>4||intervals.some(t=>!Array.isArray(t)||t.length!==2||!t.every(x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(x))||t[0]>=t[1]))fail('Check opening and closing times.');}
  const holidays=location.holidays||[];if(!Array.isArray(holidays)||holidays.length>366||holidays.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d))fail('Check holiday dates.');
  return {id,name,address,city,service_areas:areas,weekly_hours:hours,holidays:[...new Set(holidays)]};
 });
}

export function handleGovernanceAPI({db,user,route,method,data={},query=new URLSearchParams(),config={},audit}){
 if(!['business-preferences','governance','roles','users','staff-invitations','sessions','ownership-transfer'].includes(route))return undefined;
 const log=(action,target='')=>emitAudit(db,user,audit,action,target);
 if(route==='business-preferences'||route==='governance'){
  if(!(can(user,'settings.edit')||(method==='GET'&&can(user,'settings.view'))))requirePermission(user,'settings.edit');
  if(method==='GET')return route==='business-preferences'?settingsCatalogue(db):{...settingsCatalogue(db),website:publicSettings(db),locations:readJSON(db,'governance.locations',[]),effective_access:effectiveAccess(user),history:db.prepare('SELECT * FROM configuration_history ORDER BY created_at DESC LIMIT 100').all()};
  if(method!=='POST')fail('Method not allowed.',405);
  if(route==='governance'&&data.action==='locations'){
   const locations=validateLocations(data.locations);return tx(db,()=>{saveJSON(db,'governance.locations',locations);db.prepare('INSERT INTO configuration_history VALUES(?,?,?,?,?)').run(randomUUID(),'locations',JSON.stringify(['locations']),user.id,Date.now());log('settings.locations.updated');return {ok:true,locations,operational_enforcement:false};});
  }
  const group=String(data.group||''),values=data.values;
  if(!Object.hasOwn(preferenceDefinitions,group)||!values||typeof values!=='object'||Array.isArray(values)||Object.keys(values).length===0)fail('Invalid preference group or empty values.');
  const definitions=preferenceDefinitions[group];if(Object.keys(values).some(key=>!Object.hasOwn(definitions,key)||!validField(definitions[key],values[key])))fail('Invalid business preference value.');
  if(group==='security')assertSensitiveAction(db,user,data,'security.settings');
  const merged={...readBusinessPreferences(db)[group],...values};
  return tx(db,()=>{saveJSON(db,'business_preferences.'+group,merged);db.prepare('INSERT INTO configuration_history VALUES(?,?,?,?,?)').run(randomUUID(),group,JSON.stringify(Object.keys(values)),user.id,Date.now());if(group==='security')db.prepare('DELETE FROM sessions WHERE created_at<? OR expires_at<=?').run(Date.now()-merged.session_hours*3600000,Date.now());log('business_preferences.updated',group);return {ok:true,group,preferences:merged,definitions,operational_enforcement:'per_setting'};});
 }
 if(route==='roles'){
  if(method==='GET'){requirePermission(user,'users.manage');return {roles:db.prepare('SELECT * FROM staff_roles ORDER BY builtin DESC,name').all().map(r=>({id:r.id,name:r.name,builtin:!!r.builtin,version:r.version,assignable:r.id!=='owner',permissions:JSON.parse(r.permissions_json)})),permissions:PERMISSIONS};}
  requirePermission(user,'roles.manage');if(method!=='POST')fail('Method not allowed.',405);
  const old=data.id?db.prepare('SELECT * FROM staff_roles WHERE id=?').get(data.id):null;if(old?.builtin)fail('Built-in role templates cannot be changed. Create a custom role.',403);if(!user.is_owner&&old&&JSON.parse(old.permissions_json).some(p=>protectedAdminGrant.has(p)))fail('Only the owner may manage roles granting administrator access.',403);
  const permissions=validatePermissions(user,data.permissions),name=safeName(data.name),id=old?.id||randomUUID();
  if(old&&JSON.parse(old.permissions_json).some(p=>!can(user,p)))fail('You cannot modify a role with permissions you do not hold.',403);
  if(old&&data.version!==old.version)fail('This role changed. Reload before saving.',409);
  for(const target of db.prepare('SELECT * FROM users WHERE role_id=?').all(id))ensureCanManage(user,target);
  assertSensitiveAction(db,user,data,'roles.change');const now=Date.now();
  return tx(db,()=>{db.prepare('INSERT INTO staff_roles(id,name,permissions_json,builtin,version,created_at,updated_at) VALUES(?,?,?,0,1,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,permissions_json=excluded.permissions_json,version=staff_roles.version+1,updated_at=excluded.updated_at').run(id,name,JSON.stringify(permissions),now,now);db.prepare('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE role_id=?)').run(id);db.prepare('UPDATE users SET permissions=? WHERE role_id=? AND is_owner=0').run(JSON.stringify(permissions),id);log('staff.role.updated',id);return {ok:true,id};});
 }
 if(route==='users'){
  requirePermission(user,'users.manage');if(method==='GET')return db.prepare('SELECT * FROM users ORDER BY created_at').all().map(publicUser);
  if(!['POST','PATCH'].includes(method))fail('Method not allowed.',405);
  if(data.action==='remove'){
   if(!user.is_owner)fail('Only the owner can remove a staff account.',403);
   const target=db.prepare('SELECT * FROM users WHERE id=? AND is_owner=0').get(String(data.id||''));
   if(!target)fail('Staff account not found, or it is the Owner.',404);
   if(String(data.confirmation||'')!=='REMOVE '+target.username)fail('Type REMOVE followed by the exact username.',400);
   const fresh=db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(user.id);
   if(!fresh||!verifyPassword(String(data.approval_password||''),fresh.password_hash)||!verifySecondFactor(db,fresh,data.approval_code))
    fail('Enter your current password and, if enabled, authenticator code.',403);
   return tx(db,()=>{
    db.prepare("UPDATE users SET active=0,removed_at=?,permissions='[]',role_id='custom',record_scope='assigned' WHERE id=? AND is_owner=0").run(Date.now(),target.id);
    db.prepare("DELETE FROM sessions WHERE user_id=?").run(target.id);
    db.prepare("UPDATE staff_invitations SET status='revoked' WHERE username=? AND status='pending'").run(target.username);
    log('staff.access.removed',target.id);return {ok:true,archived:true,notice:'Staff access revoked. The account record is retained for legal and audit history.'};
   });
  }
  const old=data.id?db.prepare('SELECT * FROM users WHERE id=?').get(data.id):null;if(data.id&&!old)fail('Staff account not found.',404);if(old)ensureCanManage(user,old);
  const username=safeUsername(data.username),name=safeName(data.name),{roleId,permissions,recordScope}=requestedRole(db,data,user);
  if(typeof data.active!=='boolean'&&![0,1].includes(data.active))fail('Choose whether the staff account is active.');
  if(!old&&!data.password)fail('A new staff account needs a password.');
  if(permissions.some(p=>privileged.has(p))||(old&&permissionList(old).some(p=>privileged.has(p))))assertSensitiveAction(db,user,data,'staff.privileged_change');
  const hash=data.password?hashPassword(data.password):old.password_hash,id=old?.id||randomUUID();
  if(db.prepare('SELECT id FROM users WHERE username=? AND id!=?').get(username,id))fail('Username already exists.',409);
  return tx(db,()=>{db.prepare('INSERT INTO users(id,username,name,password_hash,permissions,active,created_at,role_id,record_scope) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET username=excluded.username,name=excluded.name,password_hash=excluded.password_hash,permissions=excluded.permissions,active=excluded.active,role_id=excluded.role_id,record_scope=excluded.record_scope,removed_at=0').run(id,username,name,hash,JSON.stringify(permissions),data.active?1:0,Date.now(),roleId,recordScope);db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);log('staff.saved',id);log('staff.permissions.changed',id);return {ok:true,id};});
 }
 if(route==='staff-invitations'){
  requirePermission(user,'users.manage');
  if(method==='GET')return db.prepare('SELECT id,username,name,email,role_id,record_scope,invited_by,status,expires_at,created_at,accepted_at FROM staff_invitations ORDER BY created_at DESC LIMIT 500').all();
  if(method!=='POST')fail('Method not allowed.',405);
  if(data.action==='revoke'){const invite=db.prepare("SELECT * FROM staff_invitations WHERE id=? AND status='pending'").get(String(data.id||''));if(!invite)fail('Pending invitation not found.',404);validatePermissions(user,JSON.parse(invite.permissions_json));const result=db.prepare("UPDATE staff_invitations SET status='revoked' WHERE id=? AND status='pending'").run(invite.id);if(!result.changes)fail('Pending invitation not found.',404);log('staff.invitation.revoked',data.id);return {ok:true};}
  if(data.action!=='create')fail('Unknown invitation action.');
  const username=safeUsername(data.username),name=safeName(data.name),email=String(data.email||'').trim().toLowerCase(),{roleId,permissions,recordScope}=requestedRole(db,data,user);
  if(email&&(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))fail('Check the invitation email.');
  if(db.prepare('SELECT id FROM users WHERE username=?').get(username))fail('Username already exists.',409);
  if(permissions.some(p=>privileged.has(p)))assertSensitiveAction(db,user,data,'staff.invite');
  const id=randomUUID(),token=randomBytes(32).toString('hex'),now=Date.now(),expires=now+readBusinessPreferences(db).security.invitation_hours*3600000;
  return tx(db,()=>{db.prepare("UPDATE staff_invitations SET status='revoked' WHERE username=? AND status='pending'").run(username);db.prepare('INSERT INTO staff_invitations(id,token_hash,username,name,email,permissions_json,role_id,record_scope,invited_by,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,digest(token),username,name,email,JSON.stringify(permissions),roleId,recordScope,user.id,expires,now);log('staff.invitation.created',id);return {ok:true,id,token,expires_at:expires,delivery:'manual_only',notice:'Copy this token now. It is shown once. No invitation message was sent.'};});
 }
 if(route==='ownership-transfer'){
  // Neither administrators nor invited staff can unilaterally grant or claim ownership.
  // A transfer requires the current owner's approval and the recipient's separate acceptance.
  const pending=db.prepare("SELECT t.id,t.from_user_id,t.to_user_id,t.expires_at,t.created_at,source.username from_username,target.username to_username FROM ownership_transfers t JOIN users source ON source.id=t.from_user_id JOIN users target ON target.id=t.to_user_id WHERE t.status='pending' AND t.expires_at>? AND (t.from_user_id=? OR t.to_user_id=?) ORDER BY t.created_at DESC LIMIT 1").get(Date.now(),user.id,user.id);
  if(method==='GET')return {pending:pending||null,owner:!!user.is_owner};
  if(method!=='POST')fail('Method not allowed.',405);
  const fresh=db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(user.id);
  if(!fresh)fail('Account not available.',403);
  const approve=()=>{
   if(!verifyPassword(String(data.approval_password||''),fresh.password_hash))fail('Enter your account password to approve ownership changes.',403);
   if(!verifySecondFactor(db,fresh,data.approval_code))fail('Enter your current authenticator or recovery code.',403);
  };
  if(data.action==='prepare'){
   if(!fresh.is_owner)fail('Only the owner may initiate an ownership transfer.',403);
   const target=db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(String(data.target_id||''));
   if(!target||target.is_owner||target.role_id!=='administrator'||target.record_scope!=='all')
    fail('Select an active Administrator with all-record access.',400);
   if(String(data.confirmation||'')!=='TRANSFER TO '+target.username)
    fail('Type TRANSFER TO followed by the Administrator username exactly.',400);
   approve();
   return tx(db,()=>{
    db.prepare("UPDATE ownership_transfers SET status='cancelled' WHERE from_user_id=? AND status='pending'").run(user.id);
    const id=randomUUID(),now=Date.now();
    db.prepare("INSERT INTO ownership_transfers(id,from_user_id,to_user_id,status,created_at,expires_at) VALUES(?,?,?,'pending',?,?)").run(id,user.id,target.id,now,now+24*3600000);
    log('ownership.transfer.prepared',target.id);
    return {ok:true,pending:true,expires_at:now+24*3600000,recipient:target.username,notice:'The Administrator must sign in and accept within 24 hours. Ownership has not changed.'};
   });
  }
  if(data.action==='cancel'){
   if(!fresh.is_owner||!pending||pending.from_user_id!==fresh.id)fail('Only the initiating owner may cancel this transfer.',403);
   approve();
   return tx(db,()=>{
    const changed=db.prepare("UPDATE ownership_transfers SET status='cancelled' WHERE id=? AND from_user_id=? AND status='pending'").run(pending.id,user.id).changes;
    if(!changed)fail('This transfer is no longer pending.',409);
    log('ownership.transfer.cancelled',pending.to_user_id);
    return {ok:true};
   });
  }
  if(data.action==='accept'){
   if(!pending||pending.to_user_id!==fresh.id||fresh.role_id!=='administrator'||fresh.is_owner)
    fail('Only the designated Administrator may accept the pending transfer.',403);
   if(String(data.confirmation||'')!=='ACCEPT OWNERSHIP')fail('Type ACCEPT OWNERSHIP to continue.',400);
   approve();
   return tx(db,()=>{
    const current=db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(pending.from_user_id);
    const recipient=db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(pending.to_user_id);
    if(!current?.is_owner||!recipient||recipient.role_id!=='administrator'||recipient.record_scope!=='all')
      fail('The owner or Administrator account has changed. The transfer was not completed.',409);
    if(!db.prepare("UPDATE ownership_transfers SET status='accepted',accepted_at=? WHERE id=? AND status='pending' AND expires_at>?").run(Date.now(),pending.id,Date.now()).changes)
      fail('The transfer expired or was already processed.',409);
    db.prepare("UPDATE users SET is_owner=0,role_id='administrator',record_scope='all',permissions=? WHERE id=?").run(JSON.stringify(ADMINISTRATOR_PERMISSIONS),current.id);
    db.prepare("UPDATE users SET is_owner=1,role_id='owner',record_scope='all',permissions=? WHERE id=?").run(JSON.stringify(Object.keys(PERMISSIONS)),recipient.id);
    db.prepare('DELETE FROM sessions WHERE user_id IN (?,?)').run(current.id,recipient.id);
    log('ownership.transfer.completed',recipient.id);
    return {ok:true,signIn:true,notice:'Ownership transferred. Both accounts have been signed out.'};
   });
  }
  fail('Unknown ownership transfer action.',400);
 }
 if(route==='sessions'){
  const requested=String(query.get('user_id')||data.user_id||user.id),target=db.prepare('SELECT * FROM users WHERE id=?').get(requested);
  if(!target)fail('Account not found.',404);
  if(requested!==user.id){requirePermission(user,'users.manage');ensureCanManage(user,target);}
  if(method==='GET')return db.prepare('SELECT id,user_id,created_at,expires_at,device_name,device_kind,location_label FROM sessions WHERE user_id=? AND expires_at>? ORDER BY created_at DESC').all(requested,Date.now());
  if(method!=='POST')fail('Method not allowed.',405);
  if(data.action==='revoke_all'){db.prepare('DELETE FROM sessions WHERE user_id=?').run(requested);log('staff.sessions.revoked',requested);return {ok:true,signIn:requested===user.id};}
  if(data.action==='revoke'){const result=db.prepare('DELETE FROM sessions WHERE id=? AND user_id=?').run(String(data.id||''),requested);if(!result.changes)fail('Session not found.',404);log('staff.session.revoked',String(data.id));return {ok:true};}
  fail('Unknown session action.');
 }
}
