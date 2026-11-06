import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openDatabase} from '../src/db.mjs';
import {migrateGovernance,handleGovernanceAPI,acceptStaffInvitation,readBusinessPreferences,assertSensitiveAction,canAccessWorkOrder} from '../src/governance.mjs';
import {can,PERMISSIONS} from '../src/permissions.mjs';
import {hashPassword,createSession,sessionKey,currentUser,verifySecondFactor,newTotpSecret,totp,digest} from '../src/security.mjs';

const password='Owner secure test passphrase 123',passwordHash=hashPassword(password);
function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'fx-governance-')),db=openDatabase(dir);
 try{
  migrateGovernance(db);
  db.prepare("INSERT INTO users(id,username,name,password_hash,is_owner,created_at) VALUES('owner','owner','Owner',?,1,1)").run(passwordHash);
  const get=id=>db.prepare('SELECT * FROM users WHERE id=?').get(id),owner=()=>get('owner');
  const insert=(id,permissions=[],extra={})=>{db.prepare('INSERT INTO users(id,username,name,password_hash,permissions,active,created_at,record_scope) VALUES(?,?,?,?,?,?,?,?)').run(id,id,'Test '+id,passwordHash,JSON.stringify(permissions),1,1,extra.record_scope||'all');return get(id);};
  const call=(route,method='GET',data={},user=owner(),params={})=>handleGovernanceAPI({db,user,route,method,data,query:new URLSearchParams(params),config:{dataDir:dir}});
  return fn({db,dir,call,get,owner,insert});
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
}

test('governance migrations are repeatable and retain original customer and permission data',()=>fixture(({db,insert})=>{
 insert('legacy',['leads.view']);
 db.prepare("INSERT INTO customers(id,name,created_at,updated_at) VALUES('customer','Original',1,1)").run();
 migrateGovernance(db);migrateGovernance(db);
 assert.equal(db.prepare('SELECT name FROM customers').get().name,'Original');
 assert.equal(db.prepare("SELECT permissions FROM users WHERE id='legacy'").get().permissions,'["leads.view"]');
 assert.equal(db.prepare("SELECT COUNT(*) n FROM staff_roles WHERE builtin=1").get().n,7);
 assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
}));

test('settings return per-field enforcement and reject unknown keys without partial writes',()=>fixture(({db,call})=>{
 const initial=call('business-preferences');
 assert.equal(initial.preferences.documents.invoice_pdf_cache_days,30);
 assert.equal(initial.definitions.documents.invoice_pdf_cache_days.enforcement,'enforced');
 assert.equal(initial.definitions.security.session_hours.enforcement,'enforced');
 assert.equal(initial.sections.find(s=>s.id==='backups').source,'data_protection.backups');
 call('business-preferences','POST',{group:'scheduling',values:{timezone:'America/Vancouver'}});
 assert.equal(readBusinessPreferences(db).scheduling.timezone,'America/Vancouver');
 assert.throws(()=>call('business-preferences','POST',{group:'scheduling',values:{week_start:'sunday',unknown:true}}),{status:400});
 assert.equal(readBusinessPreferences(db).scheduling.week_start,'monday');
 assert.throws(()=>call('business-preferences','POST',{group:'communications',values:{sms_delivery_enabled:true}}),{status:400});
 assert.throws(()=>call('business-preferences','POST',{group:'documents',values:{invoice_pdf_cache_days:'7'}}),{status:400});
 assert.equal(db.prepare('SELECT COUNT(*) n FROM configuration_history').get().n,1);
}));

test('governance view-only permissions cannot change settings or see server secrets',()=>fixture(({db,call,insert})=>{
 const viewer=insert('viewer',['settings.view']);
 db.prepare("INSERT INTO settings(key,value) VALUES('bootstrapHash','\"secret hash\"')").run();
 const response=call('governance','GET',{},viewer);
 assert.equal(response.website.bootstrapHash,undefined);
 assert.equal(response.effective_access.permissions['settings.edit'],false);
 assert.throws(()=>call('business-preferences','POST',{group:'documents',values:{invoice_pdf_cache_days:7}},viewer),{status:403});
 assert.throws(()=>call('governance','GET',{},insert('none',[])),{status:403});
}));

test('location defaults validate dates and weekday intervals and do not claim appointment enforcement',()=>fixture(({call})=>{
 const location={id:'waterloo',name:'Waterloo',address:'Test address',city:'Waterloo',service_areas:['Waterloo','Kitchener'],weekly_hours:{monday:[['09:00','17:00']]},holidays:['2026-12-25']};
 const result=call('governance','POST',{action:'locations',locations:[location]});
 assert.equal(result.operational_enforcement,false);
 assert.equal(call('governance').locations[0].id,'waterloo');
 assert.throws(()=>call('governance','POST',{action:'locations',locations:[{...location,holidays:['2026-02-31']}]}),{status:400});
 assert.throws(()=>call('governance','POST',{action:'locations',locations:[{...location,weekly_hours:{monday:[['17:00','09:00']]}}]}),{status:400});
 assert.throws(()=>call('governance','POST',{action:'locations',locations:[location,location]}),{status:400});
}));

test('permission checks fail closed for inactive users, malformed storage and unknown actions',()=>{
 assert.equal(can({is_owner:1,active:0,permissions:'[]'},'users.manage'),false);
 assert.equal(can({active:1,permissions:'{broken'},'leads.view'),false);
 assert.equal(can({is_owner:1,active:1,permissions:'[]'},'made.up.permission'),false);
 assert.equal(can({active:1,permissions:'["leads.view"]'},'leads.view'),true);
 assert.ok(PERMISSIONS['events.checkin']);assert.ok(PERMISSIONS['backups.restore']);
});

test('staff management prevents privilege escalation and account takeover through password resets',()=>fixture(({call,insert})=>{
 const manager=insert('manager',['users.manage','leads.view']);
 const finance=insert('finance',['finance.view']);
 assert.throws(()=>call('users','POST',{username:'newstaff',name:'New staff',password,active:true,permissions:['finance.view']},manager),{status:403});
 assert.throws(()=>call('users','PATCH',{id:finance.id,username:'finance',name:'Finance',password,active:true,permissions:['leads.view']},manager),{status:403});
 assert.throws(()=>call('users','PATCH',{id:'owner',username:'owner',name:'Owner',password,active:true,permissions:[]},manager),{status:403});
 assert.throws(()=>call('users','POST',{username:'elevated',name:'Elevated',password,active:true,permissions:['users.manage']}),{status:403});
}));

test('staff updates revoke all target sessions and audit permission changes',()=>fixture(({db,call,get})=>{
 const {id}=call('users','POST',{username:'writer',name:'Writer',password,active:true,permissions:['posts.create']});
 createSession(db,'test secret',id);createSession(db,'test secret',id);
 const before=db.prepare('SELECT COUNT(*) n FROM sessions WHERE user_id=?').get(id).n;assert.equal(before,2);
 call('users','PATCH',{id,username:'writer',name:'Writer',active:false,permissions:['posts.create']});
 assert.equal(get(id).active,0);assert.equal(db.prepare('SELECT COUNT(*) n FROM sessions WHERE user_id=?').get(id).n,0);
 assert.ok(db.prepare("SELECT 1 FROM audit WHERE action='staff.permissions.changed' AND target=?").get(id));
}));

test('custom role changes reauthenticate, enforce versions and revoke linked sessions',()=>fixture(({db,call,get})=>{
 assert.throws(()=>call('roles','POST',{name:'Custom role',permissions:['leads.view']}),{status:403});
 assert.throws(()=>call('roles','POST',{id:'manager',version:1,name:'Changed manager',permissions:[],approval_password:password}),{status:403});
 const role=call('roles','POST',{name:'Custom operator',permissions:['leads.view'],approval_password:password});
 const staff=call('users','POST',{username:'operator',name:'Operator',password,active:true,role_id:role.id});
 createSession(db,'secret',staff.id);
 call('roles','POST',{id:role.id,version:1,name:'Custom operator',permissions:['leads.view','bookings.manage'],approval_password:password});
 assert.deepEqual(JSON.parse(get(staff.id).permissions),['leads.view','bookings.manage']);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM sessions WHERE user_id=?').get(staff.id).n,0);
 assert.throws(()=>call('roles','POST',{id:role.id,version:1,name:'Stale role',permissions:['leads.view'],approval_password:password}),{status:409});
}));

test('staff invitation tokens are hashed, single-use, expire and never deliver messages',()=>fixture(({db,call})=>{
 const invite=call('staff-invitations','POST',{action:'create',username:'invited',name:'Invited writer',permissions:['posts.create']});
 assert.equal(invite.delivery,'manual_only');
 assert.notEqual(db.prepare('SELECT token_hash FROM staff_invitations WHERE id=?').get(invite.id).token_hash,invite.token);
 assert.equal(call('staff-invitations')[0].token_hash,undefined);
 assert.equal(acceptStaffInvitation(db,{token:invite.token,password}).signIn,true);
 assert.throws(()=>acceptStaffInvitation(db,{token:invite.token,password}),{status:400});
 const expired=call('staff-invitations','POST',{action:'create',username:'expired',name:'Expired writer',permissions:[]});
 db.prepare('UPDATE staff_invitations SET expires_at=? WHERE id=?').run(Date.now()-1,expired.id);
 assert.throws(()=>acceptStaffInvitation(db,{token:expired.token,password}),{status:400});
 assert.equal(db.prepare('SELECT COUNT(*) n FROM notification_outbox').get().n,0);
}));

test('invitation acceptance rechecks the active inviter and current permission authority',()=>fixture(({db,call,insert})=>{
 const manager=insert('manager',['users.manage','posts.create']);
 const invite=call('staff-invitations','POST',{action:'create',username:'writer',name:'Writer',permissions:['posts.create']},manager);
 db.prepare("UPDATE users SET permissions='[\"users.manage\"]' WHERE id='manager'").run();
 assert.throws(()=>acceptStaffInvitation(db,{token:invite.token,password}),{status:403});
 assert.equal(db.prepare("SELECT COUNT(*) n FROM users WHERE username='writer'").get().n,0);
 assert.equal(db.prepare('SELECT status FROM staff_invitations WHERE id=?').get(invite.id).status,'pending');
}));

test('assigned-record scopes survive invitations and cannot grant unrestricted records',()=>fixture(({db,call,insert,get})=>{
 const manager=insert('assignedmanager',['users.manage','posts.create'],{record_scope:'assigned'});
 assert.throws(()=>call('staff-invitations','POST',{action:'create',username:'broad',name:'Broad writer',permissions:['posts.create']},manager),{status:403});
 const invite=call('staff-invitations','POST',{action:'create',username:'scoped',name:'Scoped writer',permissions:['posts.create'],record_scope:'assigned'},manager);
 acceptStaffInvitation(db,{token:invite.token,password});
 assert.equal(db.prepare("SELECT record_scope FROM users WHERE username='scoped'").get().record_scope,'assigned');
 const technician=call('users','POST',{username:'tech',name:'Technician',password,active:true,role_id:'technician'});
 assert.equal(get(technician.id).record_scope,'assigned');
 db.prepare("INSERT INTO work_orders(id,title,created_at,updated_at) VALUES('job','Test job',1,1)").run();
 assert.equal(canAccessWorkOrder(db,get(technician.id),'job'),false);
 db.prepare("INSERT INTO job_assignments(id,work_order_id,user_id,created_at) VALUES('assignment','job',?,1)").run(technician.id);
 assert.equal(canAccessWorkOrder(db,get(technician.id),'job'),true);
}));

test('session policy caps existing and new sessions without exposing session tokens',()=>fixture(({db,call,owner})=>{
 const token=createSession(db,'session secret');
 const request={headers:{cookie:'fx_session='+token}};
 assert.equal(currentUser(db,request,'session secret').id,'owner');
 db.prepare('UPDATE sessions SET created_at=? WHERE token_hash=?').run(Date.now()-2*3600000,sessionKey(token,'session secret'));
 call('business-preferences','POST',{group:'security',values:{session_hours:1},approval_password:password});
 assert.equal(currentUser(db,request,'session secret'),null);
 const next=createSession(db,'session secret');const row=db.prepare('SELECT * FROM sessions WHERE token_hash=?').get(sessionKey(next,'session secret'));
 assert.ok(row.expires_at-row.created_at===3600000);
 const sessions=call('sessions');assert.ok(sessions[0].id);assert.equal(sessions[0].token_hash,undefined);
 call('sessions','POST',{action:'revoke',id:sessions[0].id});
 assert.equal(currentUser(db,{headers:{cookie:'fx_session='+next}},'session secret'),null);
 assert.throws(()=>call('business-preferences','POST',{group:'security',values:{require_sensitive_approval:false}},owner()),{status:403});
}));

test('sensitive approvals and second factors reject replay even with a stale user object',()=>fixture(({db,owner})=>{
 const secret=newTotpSecret(),recovery='0123456789abcdef';
 db.prepare("UPDATE users SET totp_secret=?,recovery_codes=?,last_totp=0 WHERE id='owner'").run(secret,JSON.stringify([digest(recovery)]));
 const stale=owner(),code=totp(secret);
 assert.throws(()=>assertSensitiveAction(db,stale,{approval_password:'wrong',approval_code:code}),{status:403});
 assert.equal(verifySecondFactor(db,stale,code),true);
 assert.equal(verifySecondFactor(db,stale,code),false);
 assert.equal(verifySecondFactor(db,stale,recovery),true);
 assert.equal(verifySecondFactor(db,stale,recovery),false);
 assert.throws(()=>assertSensitiveAction(db,stale,{approval_password:password,approval_code:code}),{status:403});
}));

test('governance dispatch leaves unrelated modules untouched',()=>fixture(({call})=>{
 assert.equal(call('finance'),undefined);assert.equal(call('backups'),undefined);
}));
