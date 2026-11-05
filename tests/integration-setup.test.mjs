import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHmac} from 'node:crypto';
import {openDatabase} from '../src/db.mjs';
import {adminAPI} from '../src/admin-api.mjs';
import {hashPassword} from '../src/security.mjs';
import {verifyIntegrationWebhook} from '../src/automation-platform.mjs';

const password='Isolated test password 456';

function fixture(run){
 const dir=mkdtempSync(join(tmpdir(),'fx-integration-config-'));
 const db=openDatabase(dir);
 db.prepare("INSERT INTO users(id,username,name,password_hash,is_owner,created_at) VALUES('owner','owner','Owner',?,1,1)").run(hashPassword(password));
 const owner=db.prepare("SELECT * FROM users WHERE id='owner'").get();
 const config={dataDir:dir,integrationEncryptionKey:'ab'.repeat(32)};
 const api=(data,user=owner,overrides={})=>adminAPI(db,user,'integrations',data?'POST':'GET',data||{},new URLSearchParams(),{...config,...overrides});
 try{return run({db,owner,api,config});}
 finally{db.close();rmSync(dir,{recursive:true,force:true});}
}

test('integration setup encrypts API credentials, never returns secrets and requires privileged reauthentication',()=>fixture(({db,api})=>{
 const credential='resend-test-api-key-987654321',webhook='gateway-secret-'.repeat(4);
 const limited={id:'other',active:1,is_owner:0,permissions:'[]'};
 assert.throws(()=>api({action:'secrets',provider:'resend',credential,approval_password:password},limited),{status:403});
 assert.throws(()=>api({action:'secrets',provider:'resend',credential,approval_password:'wrong password'}),{status:403});
 assert.throws(()=>api({action:'secrets',provider:'resend',credential,approval_password:password},{...undefined},{integrationEncryptionKey:''}),{status:503});
 const saved=api({action:'secrets',provider:'resend',credential,webhook_secret:webhook,approval_password:password,approval_code:''});
 assert.equal(saved.ok,true);
 assert.equal(saved.delivery_enabled,false);
 assert.equal(saved.credentials_never_returned,true);
 const row=db.prepare("SELECT sealed_value FROM integration_secrets WHERE provider='resend' AND kind='credential'").get();
 assert.ok(row.sealed_value);
 assert.equal(row.sealed_value.includes(credential),false);
 assert.equal(row.sealed_value.includes('resend-test'),false);
 const data=api();
 const resend=data.connections.find(c=>c.provider==='resend');
 assert.equal(resend.credential_configured,true);
 assert.equal(resend.webhook_configured,true);
 assert.equal(resend.credential_source,'encrypted_vault');
 assert.equal(resend.status,'credentials_saved_not_connected');
 assert.equal(resend.delivery_enabled,false);
 assert.equal(resend.native_provider_signature_supported,false);
 assert.equal(JSON.stringify(data).includes(credential),false);
 assert.equal(JSON.stringify(data).includes(webhook),false);
 const audit=db.prepare("SELECT action,target FROM audit WHERE action='integration.credentials_updated'").get();
 assert.equal(audit.target,'resend');
}));

test('encrypted webhook key verifies FxMyRide gateway events but rejects forgery and replay collisions',()=>fixture(({db,api,config})=>{
 const secret='c9'.repeat(32);
 api({action:'secrets',provider:'resend',webhook_secret:secret,approval_password:password});
 api({action:'save',provider:'resend',enabled:true,environment:'sandbox',label:'Development'});
 const rawBody=Buffer.from(JSON.stringify({id:'test-evt-1',type:'message.test'}));
 const timestamp=String(Math.floor(Date.now()/1000));
 const signature='sha256='+createHmac('sha256',secret).update(timestamp+'.').update(rawBody).digest('hex');
 assert.throws(()=>verifyIntegrationWebhook(db,'resend',{rawBody,timestamp,signature:'sha256='+'0'.repeat(64)},config),{status:401});
 const first=verifyIntegrationWebhook(db,'resend',{rawBody,timestamp,signature},config);
 assert.equal(first.external_actions_executed,false);
 assert.equal(first.duplicate,false);
 const again=verifyIntegrationWebhook(db,'resend',{rawBody,timestamp,signature},config);
 assert.equal(again.duplicate,true);
 assert.equal(db.prepare("SELECT count(*) as count FROM integration_webhook_receipts").get().count,1);
 api({action:'secrets',provider:'resend',remove_webhook:true,approval_password:password});
 assert.equal(api().connections.find(c=>c.provider==='resend').webhook_configured,false);
 assert.throws(()=>verifyIntegrationWebhook(db,'resend',{rawBody,timestamp,signature},config),{status:503});
}));

test('integration credentials are never accepted as ordinary connection settings',()=>fixture(({api})=>{
 assert.throws(()=>api({action:'save',provider:'stripe',enabled:true,environment:'sandbox',label:'Test',credential:'forbidden'}),{status:400});
 assert.throws(()=>api({action:'secrets',provider:'square',credential:'not-available',approval_password:password}),{status:400});
 const connection=api({action:'save',provider:'stripe',enabled:true,environment:'sandbox',label:'Draft'});
 assert.equal(connection.connection.enabled,true);
 assert.equal(connection.connection.health_verified,false);
 assert.equal(connection.connection.delivery_enabled,false);
}));
