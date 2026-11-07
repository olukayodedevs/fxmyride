import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../src/db.mjs';
import {adminAPI} from '../src/admin-api.mjs';
import {hashPassword} from '../src/security.mjs';

const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const admin=file('public/admin.js'),addon=file('public/admin-batch3.js'),manager=file('public/business-manager.js');
const experience=file('public/business-controls-experience.js'),css=file('public/admin-batch3.css');
const pages=file('src/pages.mjs'),app=file('src/app.mjs'),backend=file('src/governance.mjs'),documents=file('src/financial-documents.mjs');

test('Batch 3 scripts parse and new client assets are actually delivered',()=>{
 for(const js of [admin,addon,manager,experience])assert.doesNotThrow(()=>new Function(js));
 for(const name of ['/admin-batch3.js?v=20261106-batch3','/admin-batch3.css?v=20261106-batch3-collapse','/admin.js?v=20261107-customer-dialog','/business-manager.js?v=20261106-mobile-workspace','/business-controls-experience.js?v=20261106-batch3'])assert.ok(pages.includes(name),name);
 assert.ok(app.includes("'/admin-batch3.js':['admin-batch3.js','application/javascript']"));
 assert.ok(app.includes("'/admin-batch3.css':['admin-batch3.css','text/css']"));
});
test('Staff roles and main staff access keep every permission visible and controlled',()=>{
 for(const preset of ['Blogger','Blog publisher','Review moderator','Customer support','Technician','Inventory clerk','Event coordinator','Finance viewer','Finance manager','Reports viewer','Operations manager'])assert.ok(admin.includes(preset),preset);
 for(const term of ['Select all','Clear all','Username must be 3–50 lowercase','fx3-staff-review'])assert.ok(admin.includes(term),term);
 for(const term of ['bm-role-groups','Built-in roles are read-only','Combine existing job role presets'])assert.ok(manager.includes(term),term);
 assert.ok(backend.includes("assertSensitiveAction(db,user,data,'staff.privileged_change')"));
 assert.ok(backend.includes('record_scope=excluded.record_scope'));
 assert.ok(backend.includes('if(old)ensureCanManage(user,old)'));
});
test('Account, activity and export hub provide focused workflows',()=>{
 for(const term of ['fx3-audit-timeline','Latest 500 recorded events','Secure time-limited exports','Open backups & recovery'])assert.ok(admin.includes(term),term);
 for(const name of ['Profile','Password','Two-step verification','Sessions','prepare2fa','enable2fa','disable2fa','revoke_all','fx3-recovery-codes'])assert.ok(addon.includes(name),name);
 assert.ok(addon.includes('clean(startForm);clean(finishForm)'));
 assert.ok(!addon.includes('localStorage'));
 assert.ok(!addon.includes('console.log'));
});
test('All eight Batch 3 specialist tools preserve existing authoritative workflows',()=>{
 for(const name of ['documents','staff','automations','integrations','backups','exports','privacy','system-health'])assert.ok(manager.includes("if(name==='"+name+"')"),name);
 for(const term of ['Preview privacy impact','Prepare a private export','Create encrypted backup','Add a draft automation','Your providers','PDF downloads'])assert.ok(addon.includes(term)||manager.includes(term),term);
 for(const term of ['impact_acknowledged','internal message drafts only','I reviewed the request, customer impact'])assert.ok(addon.includes(term),term);
 for(const term of ['Copy invitation / review link','No message was sent','lastVerified','Export ready','Expires '])assert.ok(manager.includes(term),term);
});
test('Financial document labels use permitted customer data but retain original evidence',()=>{
 assert.ok(documents.includes('customer.name customer_name'));
 assert.ok(documents.includes('LEFT JOIN customers customer ON customer.id=i.customer_id'));
 assert.ok(manager.includes('Invoice / customer'));
 assert.ok(manager.includes('PDF · '));
 assert.ok(documents.includes('financial_invoice_snapshots'));
});
test('Small-screen admin uses accessible confirmation and readable status design',()=>{
 for(const cls of ['fx3-permission-items','fx3-account-tabs','fx3-business-guide','bm-role-groups','bm-secure-export-ready','fx3-sensitive-confirm','fx3-audit-timeline'])assert.ok(css.includes(cls),cls);
 assert.ok(css.includes('@media(max-width:760px)'));
 assert.ok(css.includes('@media(max-width:400px)'));
 assert.ok(css.includes('focus-visible'));
 assert.ok(css.includes('prefers-reduced-motion'));
});
test('Staff scope is enforced in the database and privilege escalation is blocked',()=>{
 const dir=mkdtempSync(join(tmpdir(),'fx-admin3-')),db=openDatabase(dir);
 try{
  const password=hashPassword('Owner test password 12345');
  db.prepare("INSERT INTO users(id,username,name,password_hash,permissions,is_owner,created_at) VALUES('owner','owner','Owner',?,'[]',1,1)").run(password);
  const owner=db.prepare("SELECT * FROM users WHERE id='owner'").get();
  const data={username:'technician1',name:'First technician',password:'Example test password 123',active:true,record_scope:'assigned',permissions:['leads.view','dispatch.view']};
  assert.equal(adminAPI(db,owner,'users','POST',data,new URLSearchParams()).ok,true);
  const staff=db.prepare("SELECT * FROM users WHERE username='technician1'").get();
  assert.equal(staff.record_scope,'assigned');
  assert.equal(staff.role_id,'custom');
  assert.deepEqual(JSON.parse(staff.permissions).sort(),data.permissions.slice().sort());
  assert.throws(()=>adminAPI(db,owner,'users','POST',{...data,username:'invalid user'},new URLSearchParams()),{status:400});
  const manager={...staff,permissions:'["users.manage"]'};
  assert.throws(()=>adminAPI(db,manager,'users','POST',{...data,username:'othertech',record_scope:'all'},new URLSearchParams()),{status:403});
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
