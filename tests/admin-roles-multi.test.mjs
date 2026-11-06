import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openDatabase} from '../src/db.mjs';
import {migrateGovernance,handleGovernanceAPI} from '../src/governance.mjs';
import {adminAPI} from '../src/admin-api.mjs';
import {PERMISSIONS,ADMINISTRATOR_PERMISSIONS,OWNER_ONLY_PERMISSIONS,can} from '../src/permissions.mjs';
import {hashPassword} from '../src/security.mjs';
const password='Approved FxMyRide password 2026';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'fx-multirole-')),db=openDatabase(dir);
 try{
  migrateGovernance(db);
  db.prepare("INSERT INTO users(id,username,name,password_hash,is_owner,active,created_at) VALUES('owner','owner','Owner',?,1,1,1)").run(hashPassword(password));
  const row=id=>db.prepare('SELECT * FROM users WHERE id=?').get(id);
  const call=(route,method='GET',data={},user=row('owner'))=>handleGovernanceAPI({db,user,route,method,data,query:new URLSearchParams(),config:{dataDir:dir}});
  return fn({db,row,call});
 }finally{db.close();rmSync(dir,{force:true,recursive:true});}
}
function createAdmin({db,row,call},username='admin1'){
 const result=call('users','POST',{username,name:'Trusted Administrator',password,active:true,role_id:'administrator',record_scope:'all',approval_password:password});
 return row(result.id);
}
test('Administrator can perform Blogger, Finance, Dispatcher and all ordinary duties, unlike Owner-only actions',()=>fixture(ctx=>{
 const admin=createAdmin(ctx),permissions=JSON.parse(admin.permissions);
 assert.equal(admin.role_id,'administrator');
 for(const action of ['posts.create','posts.editAll','posts.publish','media.upload','finance.view','finance.manage','finance.approve','dispatch.view','dispatch.manage','bookings.manage','users.manage','roles.manage','reports.view','services.edit','reviews.manage','communications.manage','inventory.manage'])assert.ok(can(admin,action),action);
 for(const ownerOnly of OWNER_ONLY_PERMISSIONS)assert.equal(can(admin,ownerOnly),false,ownerOnly);
 assert.equal(permissions.length,ADMINISTRATOR_PERMISSIONS.length);
 assert.equal(Object.keys(PERMISSIONS).length-OWNER_ONLY_PERMISSIONS.length,permissions.length);
 assert.equal(can(ctx.row('owner'),'privacy.manage'),true);
}));
test('Only Owner can assign Administrator role or grant administrator-level staff permissions',()=>fixture(ctx=>{
 const admin=createAdmin(ctx);
 assert.throws(()=>ctx.call('users','POST',{username:'another',name:'Other Admin',password,active:true,role_id:'administrator',record_scope:'all',approval_password:password},admin),{status:403});
 assert.throws(()=>ctx.call('users','POST',{username:'otherstaff',name:'Other staff',password,active:true,permissions:['users.manage']},admin),{status:403});
 assert.throws(()=>ctx.call('users','POST',{username:'mediauser',name:'Media user',password,active:true,permissions:['media.delete'],approval_password:password}),{status:403});
 assert.throws(()=>ctx.call('users','PATCH',{id:admin.id,username:admin.username,name:admin.name,active:true,role_id:'administrator',approval_password:password},admin),{status:403});
 const ordinary=ctx.call('users','POST',{username:'writer',name:'Regular writer',password,active:true,permissions:['posts.create','posts.editOwn','finance.view']},admin);
 assert.equal(ctx.row(ordinary.id).is_owner,0);
 assert.ok(can(ctx.row(ordinary.id),'posts.create'));
}));
test('Multiple role presets combine visible permissions without removing user custom edits',()=>{
 const admin=read('public/admin.js'),manager=read('public/business-manager.js'),css=read('public/admin-batch3.css');
 assert.match(admin,/data-staff-preset/);
 assert.match(admin,/selected\.flatMap\(item=>item\[2\]\)/);
 assert.match(admin,/combined\.has\(c\.name\)/);
 assert.match(admin,/Combine role presets/);
 assert.match(admin,/Only jobs assigned to them/);
 assert.match(admin,/All records allowed by their permissions/);
 assert.match(manager,/selected\.flatMap\(role=>role\.permissions\)/);
 assert.match(manager,/bm-role-presets/);
 assert.match(css,/fx3-presets-list/);
});
test('Owner-only staff removal is audited, revokes permissions and retains work history',()=>fixture(ctx=>{
 const admin=createAdmin(ctx);
 assert.throws(()=>ctx.call('users','POST',{action:'remove',id:ctx.row('owner').id,confirmation:'REMOVE owner',approval_password:password},admin),{status:403});
 assert.throws(()=>ctx.call('users','POST',{action:'remove',id:admin.id,confirmation:'REMOVE admin1',approval_password:'wrong password'}),{status:403});
 const result=ctx.call('users','POST',{action:'remove',id:admin.id,confirmation:'REMOVE admin1',approval_password:password});
 assert.equal(result.archived,true);
 const removed=ctx.row(admin.id);
 assert.equal(removed.active,0);
 assert.equal(removed.removed_at>0,true);
 assert.deepEqual(JSON.parse(removed.permissions),[]);
 assert.equal(ctx.db.prepare("SELECT COUNT(*) n FROM audit WHERE action='staff.access.removed' AND target=?").get(admin.id).n,1);
 assert.equal(can(removed,'posts.publish'),false);
}));
test('Owner-only delete protection is enforced on API, not just hidden in UI',()=>fixture(ctx=>{
 const admin=createAdmin(ctx);
 assert.throws(()=>adminAPI(ctx.db,admin,'crm','POST',{action:'bulk_trash_customers',ids:['record']},new URLSearchParams(),{dataDir:'irrelevant'}),{status:403});
 assert.throws(()=>adminAPI(ctx.db,admin,'leads','POST',{action:'bulk_purge',ids:['record']},new URLSearchParams(),{dataDir:'irrelevant'}),{status:403});
 assert.throws(()=>adminAPI(ctx.db,admin,'automations','POST',{action:'delete',id:'rule'},new URLSearchParams(),{dataDir:'irrelevant'}),{status:403});
}));
test('Ownership transfer requires active appointed Administrator, two separate approvals and revokes sessions',()=>fixture(ctx=>{
 const admin=createAdmin(ctx);
 assert.equal(ctx.call('ownership-transfer','GET',{},admin).pending,null);
 assert.throws(()=>ctx.call('ownership-transfer','POST',{action:'prepare',target_id:admin.id,confirmation:'TRANSFER TO admin1',approval_password:password},admin),{status:403});
 assert.throws(()=>ctx.call('ownership-transfer','POST',{action:'prepare',target_id:admin.id,confirmation:'TRANSFER TO admin1',approval_password:'wrong'}),{status:403});
 const prepared=ctx.call('ownership-transfer','POST',{action:'prepare',target_id:admin.id,confirmation:'TRANSFER TO admin1',approval_password:password});
 assert.equal(prepared.pending,true);
 assert.equal(ctx.row('owner').is_owner,1);
 const visible=ctx.call('ownership-transfer','GET',{},admin).pending;
 assert.equal(visible.to_user_id,admin.id);
 assert.throws(()=>ctx.call('ownership-transfer','POST',{action:'accept',confirmation:'ACCEPT OWNERSHIP',approval_password:'wrong'},admin),{status:403});
 const done=ctx.call('ownership-transfer','POST',{action:'accept',confirmation:'ACCEPT OWNERSHIP',approval_password:password},admin);
 assert.equal(done.signIn,true);
 assert.equal(ctx.row('owner').is_owner,0);
 assert.equal(ctx.row('owner').role_id,'administrator');
 assert.equal(ctx.row(admin.id).is_owner,1);
 assert.equal(ctx.row(admin.id).role_id,'owner');
 assert.equal(ctx.db.prepare("SELECT COUNT(*) n FROM ownership_transfers WHERE status='accepted'").get().n,1);
 assert.throws(()=>ctx.call('ownership-transfer','POST',{action:'accept',confirmation:'ACCEPT OWNERSHIP',approval_password:password},admin),{status:403});
}));
test('Expired or cancelled ownership requests can never complete',()=>fixture(ctx=>{
 const admin=createAdmin(ctx);
 ctx.call('ownership-transfer','POST',{action:'prepare',target_id:admin.id,confirmation:'TRANSFER TO admin1',approval_password:password});
 ctx.db.prepare("UPDATE ownership_transfers SET expires_at=? WHERE to_user_id=?").run(Date.now()-1,admin.id);
 assert.throws(()=>ctx.call('ownership-transfer','POST',{action:'accept',confirmation:'ACCEPT OWNERSHIP',approval_password:password},admin),{status:403});
 assert.equal(ctx.row('owner').is_owner,1);
 const prepared=ctx.call('ownership-transfer','POST',{action:'prepare',target_id:admin.id,confirmation:'TRANSFER TO admin1',approval_password:password});
 assert.ok(prepared.expires_at>Date.now());
 ctx.call('ownership-transfer','POST',{action:'cancel',approval_password:password});
 assert.throws(()=>ctx.call('ownership-transfer','POST',{action:'accept',confirmation:'ACCEPT OWNERSHIP',approval_password:password},admin),{status:403});
 assert.equal(ctx.row(admin.id).is_owner,0);
}));
