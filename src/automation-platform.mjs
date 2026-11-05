import {createHash, createHmac, createCipheriv, createDecipheriv, randomBytes, randomUUID, timingSafeEqual} from 'node:crypto';
import {existsSync, statSync} from 'node:fs';
import path from 'node:path';
import {can, requirePermission} from './permissions.mjs';
import {assertSensitiveAction} from './governance.mjs';

const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const channels=['email','sms'];
const purposes=['transactional','marketing'];
const triggers=['job_completed','invoice_issued','estimate_created','appointment_scheduled','maintenance_due','manual'];
const providers={
 resend:{label:'Resend email',credential:'RESEND_API_KEY',webhook:'RESEND_WEBHOOK_SECRET'},
 twilio:{label:'Twilio SMS',credential:'TWILIO_AUTH_TOKEN',webhook:'TWILIO_WEBHOOK_SECRET'},
 stripe:{label:'Stripe payments',credential:'STRIPE_SECRET_KEY',webhook:'STRIPE_WEBHOOK_SECRET'},
 calendar:{label:'Calendar',credential:'CALENDAR_ACCESS_TOKEN',webhook:'CALENDAR_WEBHOOK_SECRET'},
 accounting:{label:'Accounting',credential:'ACCOUNTING_ACCESS_TOKEN',webhook:'ACCOUNTING_WEBHOOK_SECRET'}
};
const json=(value,fallback={})=>{try{return JSON.parse(value);}catch{return fallback;}};
const text=(value,max=100)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
const int=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const hash=value=>createHash('sha256').update(value).digest('hex');
const tableExists=(db,name)=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
const rows=(db,sql,...params)=>db.prepare(sql).all(...params);
const one=(db,sql,...params)=>db.prepare(sql).get(...params);
const transact=(db,fn)=>{db.exec('SAVEPOINT platform_automation');try{const value=fn();db.exec('RELEASE platform_automation');return value;}catch(error){db.exec('ROLLBACK TO platform_automation');db.exec('RELEASE platform_automation');throw error;}};
const auditEvent=(db,user,action,target,now=Date.now())=>db.prepare('INSERT INTO audit(user_id,action,target,created_at) VALUES(?,?,?,?)').run(user?.id||'system',action,String(target||'').slice(0,200),now);

export function migrateAutomationPlatform(db){
 db.exec(`CREATE TABLE IF NOT EXISTS communication_consents(
  customer_id TEXT NOT NULL REFERENCES customers(id),channel TEXT NOT NULL CHECK(channel IN ('email','sms')),
  purpose TEXT NOT NULL CHECK(purpose IN ('transactional','marketing')),status TEXT NOT NULL CHECK(status IN ('granted','withdrawn')),
  evidence TEXT NOT NULL DEFAULT '',source TEXT NOT NULL DEFAULT '',updated_by TEXT NOT NULL,updated_at INTEGER NOT NULL,
  PRIMARY KEY(customer_id,channel,purpose));
 CREATE TABLE IF NOT EXISTS communication_consent_history(
  id TEXT PRIMARY KEY,customer_id TEXT NOT NULL REFERENCES customers(id),channel TEXT NOT NULL,purpose TEXT NOT NULL,
  status TEXT NOT NULL,evidence TEXT NOT NULL DEFAULT '',source TEXT NOT NULL,recorded_by TEXT NOT NULL,created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS platform_automation_rules(
  id TEXT PRIMARY KEY,name TEXT NOT NULL,trigger_kind TEXT NOT NULL,channel TEXT NOT NULL,purpose TEXT NOT NULL,
  template_id TEXT NOT NULL REFERENCES message_templates(id),conditions_json TEXT NOT NULL DEFAULT '{}',
  enabled INTEGER NOT NULL DEFAULT 0,approval_required INTEGER NOT NULL DEFAULT 1,
  max_attempts INTEGER NOT NULL DEFAULT 3,retry_delay_minutes INTEGER NOT NULL DEFAULT 15,
  quiet_start INTEGER NOT NULL DEFAULT 21,quiet_end INTEGER NOT NULL DEFAULT 8,timezone TEXT NOT NULL DEFAULT 'America/Toronto',
  version INTEGER NOT NULL DEFAULT 1,created_by TEXT NOT NULL,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS platform_automation_runs(
  id TEXT PRIMARY KEY,rule_id TEXT NOT NULL REFERENCES platform_automation_rules(id),source_key TEXT NOT NULL,
  trigger_kind TEXT NOT NULL,source_id TEXT NOT NULL,customer_id TEXT NOT NULL REFERENCES customers(id),
  status TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,outbox_id TEXT REFERENCES notification_outbox(id),
  error_code TEXT NOT NULL DEFAULT '',next_attempt_at INTEGER,approved_by TEXT,approved_at INTEGER,
  rule_version INTEGER NOT NULL,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,
  UNIQUE(rule_id,source_key));
 CREATE INDEX IF NOT EXISTS idx_platform_automation_status ON platform_automation_runs(status,next_attempt_at);
 CREATE TABLE IF NOT EXISTS platform_automation_history(
  id TEXT PRIMARY KEY,run_id TEXT NOT NULL REFERENCES platform_automation_runs(id),action TEXT NOT NULL,
  error_code TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS integration_connections(
  provider TEXT PRIMARY KEY,label TEXT NOT NULL DEFAULT '',enabled INTEGER NOT NULL DEFAULT 0,
  environment TEXT NOT NULL DEFAULT 'sandbox',last_webhook_at INTEGER,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS integration_secrets(
  provider TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('credential','webhook')),
  sealed_value TEXT NOT NULL,updated_at INTEGER NOT NULL,
  PRIMARY KEY(provider,kind));
 CREATE TABLE IF NOT EXISTS integration_webhook_receipts(
  provider TEXT NOT NULL REFERENCES integration_connections(provider),event_id TEXT NOT NULL,body_hash TEXT NOT NULL,
  event_type TEXT NOT NULL,received_at INTEGER NOT NULL,PRIMARY KEY(provider,event_id));
 CREATE TABLE IF NOT EXISTS integration_logs(
  id TEXT PRIMARY KEY,provider TEXT NOT NULL,action TEXT NOT NULL,status TEXT NOT NULL,code TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS idx_integration_logs_created ON integration_logs(created_at);
 CREATE TABLE IF NOT EXISTS platform_system_errors(
  id TEXT PRIMARY KEY,code TEXT NOT NULL,route TEXT NOT NULL,created_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS idx_platform_system_errors_created ON platform_system_errors(created_at);`);
 db.prepare('INSERT OR IGNORE INTO migrations(name) VALUES(?)').run('phase8-automation-platform-v1');
}

export function currentCommunicationConsent(db,customerId,channel,purpose='transactional'){
 if(!channels.includes(channel)||!purposes.includes(purpose))return false;
 const customer=one(db,'SELECT id,deleted_at,archived_at FROM customers WHERE id=?',customerId);
 if(!customer||customer.deleted_at||customer.archived_at)return false;
 return one(db,'SELECT status FROM communication_consents WHERE customer_id=? AND channel=? AND purpose=?',customerId,channel,purpose)?.status==='granted';
}

function recordConsent(db,user,data,now){
 requirePermission(user,'communications.manage');
 const {customer_id,channel,purpose='transactional',status}=data;
 if(!channels.includes(channel)||!purposes.includes(purpose)||!['granted','withdrawn'].includes(status))fail('Choose a valid channel, purpose and consent status.');
 if(!one(db,'SELECT id FROM customers WHERE id=? AND deleted_at IS NULL',customer_id))fail('Customer not found.',404);
 const evidence=String(data.evidence||'').trim(),source=String(data.source||'').trim();
 if(!text(source,100)||evidence.length>1000||(status==='granted'&&evidence.length<5))fail('Record the consent source and supporting evidence.');
 return transact(db,()=>{
  db.prepare(`INSERT INTO communication_consents(customer_id,channel,purpose,status,evidence,source,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?)
   ON CONFLICT(customer_id,channel,purpose) DO UPDATE SET status=excluded.status,evidence=excluded.evidence,source=excluded.source,updated_by=excluded.updated_by,updated_at=excluded.updated_at`).run(customer_id,channel,purpose,status,evidence,source,user.id,now);
  db.prepare('INSERT INTO communication_consent_history(id,customer_id,channel,purpose,status,evidence,source,recorded_by,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run(randomUUID(),customer_id,channel,purpose,status,evidence,source,user.id,now);
  if(status==='withdrawn'){
   // An old checkbox on an outbox row is never sufficient evidence of current consent.
   const affected=rows(db,"SELECT id,payload_json FROM notification_outbox WHERE customer_id=? AND channel=? AND status IN ('draft','ready')",customer_id,channel);
   for(const item of affected){if((json(item.payload_json).purpose||'transactional')===purpose)db.prepare("UPDATE notification_outbox SET status='draft',consent_recorded=0,updated_at=? WHERE id=?").run(now,item.id);}
   db.prepare("UPDATE platform_automation_runs SET status='blocked',error_code='consent_withdrawn',approved_by=NULL,approved_at=NULL,updated_at=? WHERE customer_id=? AND status IN ('draft','approved') AND rule_id IN (SELECT id FROM platform_automation_rules WHERE channel=? AND purpose=?)").run(now,customer_id,channel,purpose);
  }
  auditEvent(db,user,'communication.consent_'+status,customer_id,now);
  return {ok:true,customer_id,channel,purpose,status};
 });
}

function localHour(now,timezone){return Number(new Intl.DateTimeFormat('en-CA',{timeZone:timezone,hour:'2-digit',hourCycle:'h23'}).format(new Date(now)));}
function quiet(rule,now){
 const hour=localHour(now,rule.timezone);
 if(rule.quiet_start===rule.quiet_end)return false;
 return rule.quiet_start<rule.quiet_end?hour>=rule.quiet_start&&hour<rule.quiet_end:hour>=rule.quiet_start||hour<rule.quiet_end;
}
function nextAllowed(rule,now){
 for(let timestamp=now+60000;timestamp<=now+48*3600000;timestamp+=60000)if(!quiet(rule,timestamp))return timestamp;
 return now+48*3600000;
}

function validateRule(db,data,old){
 const rule={name:data.name,trigger_kind:data.trigger_kind,channel:data.channel,purpose:data.purpose||'transactional',template_id:data.template_id,
  enabled:data.enabled??false,approval_required:data.approval_required??true,max_attempts:data.max_attempts??3,retry_delay_minutes:data.retry_delay_minutes??15,
  quiet_start:data.quiet_start??21,quiet_end:data.quiet_end??8,timezone:data.timezone||'America/Toronto'};
 if(!text(rule.name,100)||!triggers.includes(rule.trigger_kind)||!channels.includes(rule.channel)||!purposes.includes(rule.purpose))fail('Check the automation name, trigger, channel and purpose.');
 if(typeof rule.enabled!=='boolean'||typeof rule.approval_required!=='boolean'||!int(rule.max_attempts,1,5)||!int(rule.retry_delay_minutes,1,1440)||!int(rule.quiet_start,0,23)||!int(rule.quiet_end,0,23))fail('Check automation retries, approval and quiet hours.');
 try{localHour(Date.now(),rule.timezone);}catch{fail('Choose a valid timezone.');}
 if(data.execution_mode!==undefined&&data.execution_mode!=='draft_only')fail('Only draft-only automation is supported.',409);
 const template=one(db,'SELECT channel FROM message_templates WHERE id=?',rule.template_id);
 if(!template||template.channel!==rule.channel)fail('Choose an existing template for the selected channel.');
 const conditions=data.conditions||{};
 if(!conditions||typeof conditions!=='object'||Array.isArray(conditions)||Object.keys(conditions).some(key=>!['job_status','city','minimum_total_cents','maximum_total_cents'].includes(key)))fail('Unknown automation condition.');
 if(conditions.job_status!==undefined&&!['draft','scheduled','in_progress','completed','cancelled'].includes(conditions.job_status))fail('Invalid job status condition.');
 if(conditions.city!==undefined&&!text(conditions.city,100))fail('Invalid city condition.');
 for(const key of ['minimum_total_cents','maximum_total_cents'])if(conditions[key]!==undefined&&!int(conditions[key],0,100000000))fail('Invalid amount condition.');
 if(conditions.minimum_total_cents!==undefined&&conditions.maximum_total_cents!==undefined&&conditions.minimum_total_cents>conditions.maximum_total_cents)fail('Minimum amount exceeds maximum amount.');
 if(old&&data.version!==old.version)fail('This automation changed. Reload before saving.',409);
 return {...rule,conditions_json:JSON.stringify(conditions)};
}

function eventContext(db,event){
 if(!triggers.includes(event.kind)||!text(event.source_id,100))fail('Choose a supported trigger and source record.');
 let customerId,job,invoice,estimate,booking,reminder;
 if(event.kind==='job_completed'){
  job=one(db,'SELECT * FROM work_orders WHERE id=?',event.source_id);
  if(!job||job.status!=='completed')fail('Choose a completed job.',409);customerId=job.customer_id;
 }else if(event.kind==='invoice_issued'){
  invoice=one(db,'SELECT * FROM invoices WHERE id=?',event.source_id);
  if(!invoice||['draft','void'].includes(invoice.status))fail('Choose an issued invoice.',409);customerId=invoice.customer_id;
 }else if(event.kind==='estimate_created'){
  estimate=one(db,'SELECT * FROM estimates WHERE id=?',event.source_id);
  if(!estimate)fail('Estimate not found.',404);customerId=estimate.customer_id;
 }else if(event.kind==='appointment_scheduled'){
  booking=one(db,"SELECT * FROM bookings WHERE id=? AND status='confirmed'",event.source_id);
  job=booking&&one(db,'SELECT * FROM work_orders WHERE booking_id=?',booking.id);
  if(!booking||!job)fail('Choose an appointment linked to a job.',409);customerId=job.customer_id;
 }else if(event.kind==='maintenance_due'){
  reminder=one(db,'SELECT * FROM maintenance_reminders WHERE id=?',event.source_id);
  if(!reminder||reminder.status==='cancelled')fail('Choose a maintenance reminder.',409);customerId=reminder.customer_id;
 }else customerId=event.source_id;
 if(!job&&(invoice?.work_order_id||estimate?.work_order_id))job=one(db,'SELECT * FROM work_orders WHERE id=?',invoice?.work_order_id||estimate.work_order_id);
 const customer=one(db,'SELECT * FROM customers WHERE id=? AND deleted_at IS NULL AND archived_at IS NULL',customerId);
 if(!customer)fail('Choose an active customer.',404);
 if(event.customer_id!==undefined&&event.customer_id!==customer.id)fail('Trigger source does not belong to that customer.',409);
 if(job?.customer_id!==customer.id&&job)fail('Trigger source has inconsistent customer links.',409);
 if(!booking&&job?.booking_id)booking=one(db,'SELECT * FROM bookings WHERE id=?',job.booking_id);
 const vehicle=job?.vehicle_id?one(db,'SELECT * FROM vehicles WHERE id=? AND customer_id=?',job.vehicle_id,customer.id):null;
 return {customer,job,invoice,estimate,booking,reminder,vehicle,total_cents:invoice?.total_cents??estimate?.total_cents??0};
}

function matches(rule,context){
 const conditions=json(rule.conditions_json);
 if(conditions.job_status&&conditions.job_status!==context.job?.status)return false;
 if(conditions.city&&conditions.city.toLowerCase()!==String(context.customer.city||'').toLowerCase())return false;
 if(conditions.minimum_total_cents!==undefined&&context.total_cents<conditions.minimum_total_cents)return false;
 if(conditions.maximum_total_cents!==undefined&&context.total_cents>conditions.maximum_total_cents)return false;
 return true;
}

function renderTemplate(template,context,rule){
 const money=cents=>new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(cents/100);
 const paid=context.invoice?one(context.db,"SELECT COALESCE(SUM(amount_cents),0) paid FROM payment_records WHERE invoice_id=? AND status='received'",context.invoice.id).paid:0;
 const start=context.booking?.start_at;
 const params={customer_name:context.customer.name,customer_email:context.customer.email,customer_phone:context.customer.phone,
  service_location:[context.customer.address,context.customer.city].filter(Boolean).join(', '),job_title:context.job?.title||context.reminder?.description||'',
  job_price:context.total_cents?money(context.total_cents):'',invoice_number:context.invoice?'FX-'+context.invoice.id.slice(0,8).toUpperCase():'',
  invoice_total:context.invoice?money(context.invoice.total_cents):'',invoice_balance:context.invoice?money(Math.max(0,context.invoice.total_cents-paid)):'',
  appointment_date:start?new Intl.DateTimeFormat('en-CA',{timeZone:rule.timezone,dateStyle:'medium'}).format(new Date(start)):'',
  appointment_time:start?new Intl.DateTimeFormat('en-CA',{timeZone:rule.timezone,timeStyle:'short'}).format(new Date(start)):'',
  vehicle:context.vehicle?[context.vehicle.year,context.vehicle.make,context.vehicle.model].join(' '):'',company_name:'FxMyRide'};
 let unresolved=false;
 const render=value=>String(value||'').replace(/{{\s*([a-z_]+)\s*}}/g,(_,key)=>{if(!(key in params)||params[key]===''){unresolved=true;return '';}return String(params[key]);});
 const subject=render(template.subject),message=render(template.body);
 if(unresolved||subject.includes('{{')||message.includes('{{'))return {error:'unresolved_template_parameter'};
 if(!message.trim()||message.length>5000||subject.length>180)return {error:'invalid_template_content'};
 return {subject,message,invoice_id:context.invoice?.id||'',purpose:rule.purpose};
}

function recordRunHistory(db,id,action,code,now){db.prepare('INSERT INTO platform_automation_history(id,run_id,action,error_code,created_at) VALUES(?,?,?,?,?)').run(randomUUID(),id,action,code||'',now);}
function runChecks(db,rule,context,now){
 if(!rule.enabled)return {eligible:false,status:'blocked',code:'rule_disabled'};
 if(!matches(rule,context))return {eligible:false,status:'skipped',code:'conditions_not_met'};
 if(!currentCommunicationConsent(db,context.customer.id,rule.channel,rule.purpose))return {eligible:false,status:'blocked',code:'consent_required'};
 if(!(rule.channel==='email'?context.customer.email:context.customer.phone))return {eligible:false,status:'blocked',code:'destination_missing'};
 if(quiet(rule,now))return {eligible:false,status:'deferred',code:'quiet_hours',next:nextAllowed(rule,now)};
 const template=one(db,'SELECT * FROM message_templates WHERE id=?',rule.template_id);
 if(!template||template.channel!==rule.channel)return {eligible:false,status:'failed',code:'template_unavailable'};
 const payload=renderTemplate(template,{...context,db},rule);
 if(payload.error)return {eligible:false,status:'failed',code:payload.error};
 return {eligible:true,status:'draft',payload};
}

function executeRun(db,rule,run,context,now){
 const checks=runChecks(db,rule,context,now);
 let attempts=run.attempts||0;
 if(checks.status==='failed'||checks.eligible)attempts++;
 const next=checks.next||(checks.status==='failed'&&attempts<rule.max_attempts?now+rule.retry_delay_minutes*60000:null);
 let outboxId=run.outbox_id||null;
 if(checks.eligible){
  outboxId=outboxId||randomUUID();
  db.prepare(`INSERT INTO notification_outbox(id,customer_id,channel,template_key,payload_json,status,consent_recorded,created_at,updated_at)
   VALUES(?,?,?,?,?,'draft',1,?,?) ON CONFLICT(id) DO UPDATE SET payload_json=excluded.payload_json,status='draft',consent_recorded=1,updated_at=excluded.updated_at`).run(outboxId,context.customer.id,rule.channel,'automation:'+rule.id,JSON.stringify(checks.payload),now,now);
 }
 db.prepare('UPDATE platform_automation_runs SET status=?,attempts=?,outbox_id=?,error_code=?,next_attempt_at=?,updated_at=? WHERE id=?').run(checks.status,attempts,outboxId,checks.code||'',next,now,run.id);
 recordRunHistory(db,run.id,checks.status,checks.code,now);
 return {id:run.id,status:checks.status,error_code:checks.code||'',attempts,outbox_id:outboxId,next_attempt_at:next,delivery_enabled:false};
}

export function runAutomationEvent(db,event,{user,now=Date.now(),dryRun=false}={}){
 const context=eventContext(db,event);
 const rules=rows(db,'SELECT * FROM platform_automation_rules WHERE trigger_kind=? AND enabled=1 ORDER BY created_at,id',event.kind);
 const sourceKey=event.kind+':'+event.source_id;
 if(dryRun)return {dry_run:true,delivery_enabled:false,results:rules.map(rule=>{
  const existing=one(db,'SELECT id,status FROM platform_automation_runs WHERE rule_id=? AND source_key=?',rule.id,sourceKey);
  const checks=runChecks(db,rule,context,now);
  return {rule_id:rule.id,existing_run_id:existing?.id||null,eligible:!existing&&checks.eligible,status:existing?'duplicate':checks.status,error_code:checks.code||''};
 })};
 return transact(db,()=>{
  const results=[];
  for(const rule of rules){
   const existing=one(db,'SELECT id,status FROM platform_automation_runs WHERE rule_id=? AND source_key=?',rule.id,sourceKey);
   if(existing){results.push({id:existing.id,status:existing.status,duplicate:true});continue;}
   const id=randomUUID();
   db.prepare('INSERT INTO platform_automation_runs(id,rule_id,source_key,trigger_kind,source_id,customer_id,status,rule_version,created_at,updated_at) VALUES(?,?,?,?,?,?,\'pending\',?,?,?)').run(id,rule.id,sourceKey,event.kind,event.source_id,context.customer.id,rule.version,now,now);
   results.push(executeRun(db,rule,{id,attempts:0},context,now));
  }
  auditEvent(db,user,'automation.event_processed',event.kind+':'+event.source_id,now);
  return {ok:true,delivery_enabled:false,results};
 });
}

function retryAutomationRun(db,user,data,now){
 requirePermission(user,'communications.automations');
 const run=one(db,'SELECT * FROM platform_automation_runs WHERE id=?',String(data.id||''));
 if(!run)fail('Automation run not found.',404);
 if(!['blocked','deferred','failed'].includes(run.status))fail('Only blocked, deferred or failed draft generation can be retried.',409);
 const rule=one(db,'SELECT * FROM platform_automation_rules WHERE id=?',run.rule_id);
 if(run.attempts>=rule.max_attempts)fail('Retry limit reached.',409);
 if(run.next_attempt_at&&run.next_attempt_at>now)fail('Wait until the next retry time.',409);
 const context=eventContext(db,{kind:run.trigger_kind,source_id:run.source_id,customer_id:run.customer_id});
 return transact(db,()=>{const result=executeRun(db,rule,run,context,now);auditEvent(db,user,'automation.retried',run.id,now);return result;});
}

function approveRun(db,user,data,now){
 requirePermission(user,'communications.approve');
 const run=one(db,'SELECT * FROM platform_automation_runs WHERE id=?',String(data.id||''));
 if(!run)fail('Automation run not found.',404);
 if(run.status!=='draft'||!run.outbox_id)fail('Only a generated draft may be approved.',409);
 const rule=one(db,'SELECT * FROM platform_automation_rules WHERE id=?',run.rule_id);
 if(!currentCommunicationConsent(db,run.customer_id,rule.channel,rule.purpose))fail('Current consent is required before approval.',409);
 return transact(db,()=>{
  const changed=db.prepare("UPDATE notification_outbox SET status='ready',updated_at=? WHERE id=? AND status='draft'").run(now,run.outbox_id).changes;
  if(!changed)fail('The communication draft changed. Reload before approving.',409);
  db.prepare("UPDATE platform_automation_runs SET status='approved',approved_by=?,approved_at=?,updated_at=? WHERE id=?").run(user.id,now,now,run.id);
  recordRunHistory(db,run.id,'approved','',now);auditEvent(db,user,'automation.draft_approved',run.id,now);
  return {ok:true,id:run.id,status:'approved',delivery_enabled:false};
 });
}

function integrationKey(config){
 const raw=config?.integrationEncryptionKey??process.env.INTEGRATION_ENCRYPTION_KEY;
 return typeof raw==='string'&&/^[a-f0-9]{64}$/i.test(raw)?Buffer.from(raw,'hex'):null;
}
function sealIntegrationSecret(key,provider,kind,value){
 const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);
 cipher.setAAD(Buffer.from('fxmyride.integration.v1:'+provider+':'+kind));
 const encrypted=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
 return JSON.stringify({version:1,nonce:nonce.toString('hex'),tag:cipher.getAuthTag().toString('hex'),data:encrypted.toString('base64')});
}
function integrationSecret(db,config,provider,kind){
 const definition=providers[provider];if(!definition)return '';
 const configured=kind==='webhook'?config?.integrationWebhookSecrets?.[provider]:config?.integrationCredentials?.[provider];
 const environment=typeof configured==='string'?configured:process.env[definition[kind]]||'';
 if(environment)return environment;
 const record=one(db,'SELECT sealed_value FROM integration_secrets WHERE provider=? AND kind=?',provider,kind),key=integrationKey(config);
 if(!record||!key)return '';
 try{
  const packed=JSON.parse(record.sealed_value);
  if(packed.version!==1||!/^[a-f0-9]{24}$/.test(packed.nonce)||!/^[a-f0-9]{32}$/.test(packed.tag))return '';
  const decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(packed.nonce,'hex'));
  decipher.setAAD(Buffer.from('fxmyride.integration.v1:'+provider+':'+kind));
  decipher.setAuthTag(Buffer.from(packed.tag,'hex'));
  return Buffer.concat([decipher.update(Buffer.from(packed.data,'base64')),decipher.final()]).toString('utf8');
 }catch{return '';}
}
function integrationState(db,config){
 const connections=rows(db,'SELECT * FROM integration_connections'),stored=rows(db,'SELECT provider,kind FROM integration_secrets');
 const vaultKeyConfigured=!!integrationKey(config);
 return Object.entries(providers).map(([provider,definition])=>{
  const saved=connections.find(item=>item.provider===provider);
  const secretStatus=kind=>{
   const configured=kind==='webhook'?config?.integrationWebhookSecrets?.[provider]:config?.integrationCredentials?.[provider];
   const fromEnv=typeof configured==='string'?configured:process.env[definition[kind]]||'';
   return fromEnv?'environment':stored.some(x=>x.provider===provider&&x.kind===kind)?'encrypted_vault':'missing';
  };
  const credentialSource=secretStatus('credential'),webhookSource=secretStatus('webhook');
  return {provider,name:definition.label,label:saved?.label||'',enabled:!!saved?.enabled,environment:saved?.environment||'sandbox',
   credential_configured:credentialSource!=='missing',webhook_configured:webhookSource!=='missing',
   credential_source:credentialSource,webhook_source:webhookSource,vault_key_configured:vaultKeyConfigured,
   status:saved?.last_webhook_at?'signed_gateway_event_recorded':credentialSource!=='missing'?'credentials_saved_not_connected':'setup_required',
   last_webhook_at:saved?.last_webhook_at||null,required_credential_env:definition.credential,required_webhook_env:definition.webhook,
   health_verified:false,delivery_enabled:false,verification_protocol:'fxmyride_hmac_v1',native_provider_signature_supported:false};
 });
}

/** FxMyRide gateway protocol; native provider signatures require an adapter before use.
 * Headers: x-fx-timestamp (seconds), x-fx-signature sha256=<hex>; signed bytes timestamp+'.'+rawBody.
 * JSON must have id/event_id and type. A valid duplicate is acknowledged without a second action.
 */
export function verifyIntegrationWebhook(db,provider,{rawBody,timestamp,signature,now=Date.now()}={},config={}){
 if(!Object.hasOwn(providers,provider))fail('Integration not found.',404);
 const connection=one(db,'SELECT * FROM integration_connections WHERE provider=?',provider);
 const secret=integrationSecret(db,config,provider,'webhook');
 const log=(status,code)=>db.prepare('INSERT INTO integration_logs(id,provider,action,status,code,created_at) VALUES(?,?,?,?,?,?)').run(randomUUID(),provider,'webhook',status,code,now);
 if(!connection?.enabled||secret.length<32){log('rejected','not_configured');fail('Webhook verification is not configured.',503);}
 const body=Buffer.isBuffer(rawBody)?rawBody:Buffer.from(typeof rawBody==='string'?rawBody:'');
 const stamp=String(timestamp||''),sig=String(signature||'');
 if(body.length<2||body.length>1048576||!/^\d{10}$/.test(stamp)||Math.abs(now-Number(stamp)*1000)>300000||!/^sha256=[a-f0-9]{64}$/.test(sig)){log('rejected','invalid_envelope');fail('Invalid webhook verification.',401);}
 const expected=createHmac('sha256',secret).update(stamp+'.').update(body).digest();
 const supplied=Buffer.from(sig.slice(7),'hex');
 if(!timingSafeEqual(expected,supplied)){log('rejected','invalid_signature');fail('Invalid webhook verification.',401);}
 let payload;try{payload=JSON.parse(body.toString('utf8'));}catch{log('rejected','invalid_json');fail('Invalid webhook JSON.');}
 const eventId=payload?.id||payload?.event_id,eventType=payload?.type;
 if(!text(eventId,150)||!/^[a-zA-Z0-9_.:\/-]+$/.test(eventId)||!text(eventType,100)||!/^[a-zA-Z0-9_.:-]+$/.test(eventType)){log('rejected','invalid_event');fail('Invalid webhook event.');}
 const digest=hash(body);
 return transact(db,()=>{
  const prior=one(db,'SELECT body_hash FROM integration_webhook_receipts WHERE provider=? AND event_id=?',provider,eventId);
  if(prior){if(prior.body_hash!==digest){log('rejected','event_collision');fail('Webhook event ID was already used for different content.',409);}return {ok:true,duplicate:true,event_id:eventId,external_actions_executed:false};}
  db.prepare('INSERT INTO integration_webhook_receipts(provider,event_id,body_hash,event_type,received_at) VALUES(?,?,?,?,?)').run(provider,eventId,digest,eventType,now);
  db.prepare('UPDATE integration_connections SET last_webhook_at=?,updated_at=? WHERE provider=?').run(now,now,provider);
  log('verified','recorded_only');
  return {ok:true,duplicate:false,event_id:eventId,event_type:eventType,external_actions_executed:false};
 });
}

export function recordSystemError(db,{code='unhandled_error',route='unknown',now=Date.now()}={}){
 // Only fixed codes and pathname are retained. Exception messages, headers and credentials are excluded.
 const safeCode=/^[a-z0-9_.-]{1,80}$/.test(code)?code:'unhandled_error';
 const safeRoute=String(route).split('?')[0].replace(/[^a-zA-Z0-9_\/-]/g,'').slice(0,150)||'unknown';
 db.prepare('INSERT INTO platform_system_errors(id,code,route,created_at) VALUES(?,?,?,?)').run(randomUUID(),safeCode,safeRoute,now);
}

function reportRange(query){
 const now=Date.now(),parse=value=>{
  if(value===null||value===undefined||value==='')return null;
  if(/^\d{1,13}$/.test(String(value)))return Number(value);
  if(/^\d{4}-\d{2}-\d{2}$/.test(String(value))){const n=Date.parse(value+'T00:00:00Z');if(new Date(n).toISOString().slice(0,10)===value)return n;}
  fail('Use an ISO date or timestamp for the reporting period.');
 };
 const from=parse(query?.get('from'))??now-30*86400000,to=parse(query?.get('to'))??now;
 if(!int(from,0,8640000000000000)||!int(to,0,8640000000000000)||from>=to||to-from>366*86400000)fail('Choose a reporting period of no more than 366 days.');
 return {from,to};
}

function analytics(db,user,query){
 requirePermission(user,'reports.view');
 const {from,to}=reportRange(query),result={period:{from,to,boundaries:'from inclusive; to exclusive'},financial_access:can(user,'finance.view'),delivery_enabled:false};
 const leads=one(db,'SELECT COUNT(*) count FROM leads WHERE created_at>=? AND created_at<? AND deleted_at IS NULL',from,to).count;
 const converted=one(db,"SELECT COUNT(DISTINCT l.id) count FROM leads l JOIN work_orders w ON w.lead_id=l.id WHERE l.created_at>=? AND l.created_at<? AND l.deleted_at IS NULL",from,to).count;
 result.conversion={requests:leads,converted_requests:converted,rate:leads?converted/leads:0};
 result.jobs=rows(db,'SELECT status,COUNT(*) count FROM work_orders WHERE created_at>=? AND created_at<? GROUP BY status',from,to);
 result.repeat_customers={completed_customers:one(db,"SELECT COUNT(DISTINCT customer_id) count FROM work_orders WHERE status='completed' AND updated_at>=? AND updated_at<?",from,to).count,
  repeat_customers:one(db,"SELECT COUNT(*) count FROM (SELECT customer_id FROM work_orders WHERE status='completed' AND customer_id IS NOT NULL GROUP BY customer_id HAVING COUNT(*)>1 AND MAX(updated_at)>=? AND MAX(updated_at)<?)",from,to).count,definition:'Customers with multiple completed jobs, with their latest completion in the period.'};
 result.technician_workload=rows(db,`SELECT u.id,u.name,COUNT(DISTINCT w.id) assigned_jobs,
  COALESCE(SUM(CASE WHEN b.end_at>b.start_at THEN b.end_at-b.start_at ELSE 0 END)/60000,0) scheduled_minutes
  FROM users u JOIN job_assignments a ON a.user_id=u.id JOIN work_orders w ON w.id=a.work_order_id
  LEFT JOIN bookings b ON b.id=w.booking_id WHERE w.created_at>=? AND w.created_at<? GROUP BY u.id,u.name ORDER BY assigned_jobs DESC`,from,to);
 result.inventory={low_stock:one(db,'SELECT COUNT(*) count FROM inventory_items WHERE quantity<=reorder_level').count,
  usage_units:one(db,'SELECT COALESCE(SUM(quantity),0) count FROM inventory_usage WHERE created_at>=? AND created_at<?',from,to).count};
 result.communications=rows(db,'SELECT channel,status,COUNT(*) count FROM notification_outbox WHERE created_at>=? AND created_at<? GROUP BY channel,status',from,to);
 result.automations=rows(db,'SELECT status,COUNT(*) count FROM platform_automation_runs WHERE created_at>=? AND created_at<? GROUP BY status',from,to);
 result.integrations=rows(db,'SELECT provider,status,COUNT(*) count FROM integration_logs WHERE created_at>=? AND created_at<? GROUP BY provider,status',from,to);
 if(can(user,'finance.view')){
  result.finance={invoiced_subtotal_cents:one(db,"SELECT COALESCE(SUM(subtotal_cents),0) value FROM invoices WHERE status NOT IN ('draft','void') AND created_at>=? AND created_at<?",from,to).value,
   invoice_tax_cents:one(db,"SELECT COALESCE(SUM(tax_cents),0) value FROM invoices WHERE status NOT IN ('draft','void') AND created_at>=? AND created_at<?",from,to).value,
   payments_received_cents:one(db,"SELECT COALESCE(SUM(amount_cents),0) value FROM payment_records WHERE status='received' AND created_at>=? AND created_at<?",from,to).value,
   inventory_cost_cents:one(db,'SELECT COALESCE(SUM(quantity*unit_cost_cents),0) value FROM inventory_usage WHERE created_at>=? AND created_at<?',from,to).value};
  result.service_profitability=rows(db,`SELECT w.title,COUNT(DISTINCT w.id) jobs,
   COALESCE(SUM((SELECT COALESCE(SUM(i.subtotal_cents),0) FROM invoices i WHERE i.work_order_id=w.id AND i.status NOT IN ('draft','void'))),0) invoiced_subtotal_cents,
   COALESCE(SUM((SELECT COALESCE(SUM(s.quantity*s.unit_cost_cents),0) FROM inventory_usage s WHERE s.work_order_id=w.id)),0) recorded_material_cost_cents
   FROM work_orders w WHERE w.created_at>=? AND w.created_at<? GROUP BY w.title ORDER BY invoiced_subtotal_cents DESC LIMIT 100`,from,to).map(row=>({...row,contribution_before_labour_cents:row.invoiced_subtotal_cents-row.recorded_material_cost_cents,labour_cost_complete:false}));
  result.finance.definition='Issued invoice amounts and received manual payment records; draft invoices excluded. Material contribution excludes unrecorded labour and overhead.';
 }
 return result;
}

function systemHealth(db,config){
 const now=Date.now(),integrations=integrationState(db,config);
 const check=one(db,'PRAGMA quick_check');
 const errors=rows(db,'SELECT code,COUNT(*) count,MAX(created_at) latest_at FROM platform_system_errors WHERE created_at>? GROUP BY code ORDER BY count DESC',now-86400000);
 let databaseBytes=null;const file=config?.dataDir&&path.join(config.dataDir,'fxmyride.sqlite');if(file&&existsSync(file))databaseBytes=statSync(file).size;
 const backupTables=['backup_runs','backup_records','backup_history'].filter(name=>tableExists(db,name));
 return {checked_at:now,database:{ok:Object.values(check||{}).every(value=>value==='ok'),bytes:databaseBytes,foreign_keys_enabled:one(db,'PRAGMA foreign_keys').foreign_keys===1},
  errors_last_24h:errors,automations:{failed:one(db,"SELECT COUNT(*) count FROM platform_automation_runs WHERE status='failed'").count,deferred:one(db,"SELECT COUNT(*) count FROM platform_automation_runs WHERE status='deferred'").count,sending_enabled:false,scheduler:'manual draft generation only'},
  integrations,backups:{status:backupTables.length?'available_in_backup_centre':'not_configured',detail_route:'backups'},
  external_actions:{messages:false,sms:false,payments:false,provider_requests:false},release_status:'development; production verification required'};
}

/** Shared admin dispatcher. Unknown routes return undefined before any side effects. */
export function handleAutomationPlatformAPI({db,user,route,method,data={},query=new URLSearchParams(),config={}}){
 const now=Date.now();
 if(route==='message-templates'&&method==='POST'&&data.action==='delete'){
  if(one(db,'SELECT id FROM platform_automation_rules WHERE template_id=? LIMIT 1',String(data.id||'')))fail('This template is used by an automation. Change the rule before deleting it.',409);
  return undefined;
 }
 if(!['automations','integrations','analytics','system-health'].includes(route))return undefined;
 if(route==='system-health'){requirePermission(user,'system.view');if(method!=='GET')fail('Method not allowed.',405);return systemHealth(db,config);}
 if(route==='analytics'){if(method!=='GET')fail('Method not allowed.',405);return analytics(db,user,query);}
 if(route==='integrations'){
  if(method==='GET'){requirePermission(user,'integrations.view');return {connections:integrationState(db,config),logs:rows(db,'SELECT * FROM integration_logs ORDER BY created_at DESC LIMIT 200'),delivery_enabled:false};}
  requirePermission(user,'integrations.manage');if(method!=='POST')fail('Method not allowed.',405);
  if(data.action==='secrets'){
   const provider=String(data.provider||''),key=integrationKey(config);
   if(!Object.hasOwn(providers,provider))fail('Choose an integration provider.');
   if(!key)fail('Set INTEGRATION_ENCRYPTION_KEY on the server before storing API credentials.',503);
   const allowed=['action','provider','credential','webhook_secret','remove_credential','remove_webhook','approval_password','approval_code'];
   if(Object.keys(data).some(name=>!allowed.includes(name)))fail('Unsupported credential field.');
   const credential=data.credential??'',webhook=data.webhook_secret??'';
   if(typeof credential!=='string'||typeof webhook!=='string'||typeof data.remove_credential!=='undefined'&&typeof data.remove_credential!=='boolean'||typeof data.remove_webhook!=='undefined'&&typeof data.remove_webhook!=='boolean')fail('Check credential fields.');
   if((credential&&credential.length<8)||(webhook&&webhook.length<32)||credential.length>8000||webhook.length>8000)fail('API credentials must be at least 8 characters and webhook keys at least 32 characters.');
   if((credential&&data.remove_credential)||(webhook&&data.remove_webhook))fail('Choose to replace or remove a credential, not both.');
   if(!credential&&!webhook&&!data.remove_credential&&!data.remove_webhook)fail('Enter a credential or choose a credential to remove.');
   assertSensitiveAction(db,user,data,'integration.credential_update');
   transact(db,()=>{
    for(const [kind,value,remove] of [['credential',credential,data.remove_credential],['webhook',webhook,data.remove_webhook]]){
     if(remove)db.prepare('DELETE FROM integration_secrets WHERE provider=? AND kind=?').run(provider,kind);
     else if(value)db.prepare(`INSERT INTO integration_secrets(provider,kind,sealed_value,updated_at) VALUES(?,?,?,?)
      ON CONFLICT(provider,kind) DO UPDATE SET sealed_value=excluded.sealed_value,updated_at=excluded.updated_at`).run(provider,kind,sealIntegrationSecret(key,provider,kind,value),now);
    }
    auditEvent(db,user,'integration.credentials_updated',provider,now);
   });
   return {ok:true,delivery_enabled:false,credentials_never_returned:true,connection:integrationState(db,config).find(row=>row.provider===provider)};
  }
  if(data.action!=='save')fail('Unknown integration action.');
  const {provider,enabled,environment='sandbox'}=data,label=String(data.label||'').trim();
  if(!Object.hasOwn(providers,provider)||typeof enabled!=='boolean'||!['sandbox','live'].includes(environment)||label.length>100)fail('Check integration configuration.');
  if(Object.keys(data).some(key=>!['action','provider','enabled','environment','label'].includes(key)))fail('Credentials must be configured through the protected credentials action.');
  db.prepare(`INSERT INTO integration_connections(provider,label,enabled,environment,created_at,updated_at) VALUES(?,?,?,?,?,?)
   ON CONFLICT(provider) DO UPDATE SET label=excluded.label,enabled=excluded.enabled,environment=excluded.environment,updated_at=excluded.updated_at`).run(provider,label,enabled?1:0,environment,now,now);
  auditEvent(db,user,'integration.configuration_saved',provider,now);return {ok:true,delivery_enabled:false,connection:integrationState(db,config).find(row=>row.provider===provider)};
 }
 if(method==='GET'){
  requirePermission(user,'communications.view');
  const customerId=query.get('customer_id');
  return {rules:rows(db,'SELECT * FROM platform_automation_rules ORDER BY created_at DESC').map(rule=>({...rule,conditions:json(rule.conditions_json),execution_mode:'draft_only',enabled:!!rule.enabled,approval_required:!!rule.approval_required})),
   runs:rows(db,'SELECT * FROM platform_automation_runs ORDER BY created_at DESC LIMIT 500'),
   history:rows(db,'SELECT * FROM platform_automation_history ORDER BY created_at DESC LIMIT 500'),
   consents:customerId?rows(db,'SELECT customer_id,channel,purpose,status,source,updated_at FROM communication_consents WHERE customer_id=?',customerId):[],
   triggers,delivery_enabled:false,scheduler:'manual; event hooks only generate unsent drafts'};
 }
 if(method!=='POST')fail('Method not allowed.',405);
 if(data.action==='consent')return recordConsent(db,user,data,now);
 if(data.action==='approve_run')return approveRun(db,user,data,now);
 requirePermission(user,'communications.automations');
 if(data.action==='save_rule'){
  const old=data.id?one(db,'SELECT * FROM platform_automation_rules WHERE id=?',data.id):null;
  if(data.id&&!old)fail('Automation rule not found.',404);
  const rule=validateRule(db,data,old),id=old?.id||randomUUID();
  const financialTokens=/{{\s*(?:job_price|invoice_number|invoice_total|invoice_balance)\s*}}/;
  const template=one(db,'SELECT subject,body FROM message_templates WHERE id=?',rule.template_id);
  if(rule.trigger_kind==='invoice_issued'||rule.trigger_kind==='estimate_created'||financialTokens.test(template.subject+' '+template.body)||Object.keys(json(rule.conditions_json)).some(key=>key.includes('total_cents')))requirePermission(user,'finance.view');
  db.prepare(`INSERT INTO platform_automation_rules(id,name,trigger_kind,channel,purpose,template_id,conditions_json,enabled,approval_required,max_attempts,retry_delay_minutes,quiet_start,quiet_end,timezone,created_by,created_at,updated_at)
   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,trigger_kind=excluded.trigger_kind,channel=excluded.channel,purpose=excluded.purpose,template_id=excluded.template_id,conditions_json=excluded.conditions_json,enabled=excluded.enabled,approval_required=excluded.approval_required,max_attempts=excluded.max_attempts,retry_delay_minutes=excluded.retry_delay_minutes,quiet_start=excluded.quiet_start,quiet_end=excluded.quiet_end,timezone=excluded.timezone,version=version+1,updated_at=excluded.updated_at`).run(id,rule.name,rule.trigger_kind,rule.channel,rule.purpose,rule.template_id,rule.conditions_json,rule.enabled?1:0,rule.approval_required?1:0,rule.max_attempts,rule.retry_delay_minutes,rule.quiet_start,rule.quiet_end,rule.timezone,user.id,now,now);
  auditEvent(db,user,'automation.rule_saved',id,now);return {ok:true,id,execution_mode:'draft_only',delivery_enabled:false};
 }
 if(data.action==='trigger'||data.action==='dry_run'){
  if(['invoice_issued','estimate_created'].includes(data.kind))requirePermission(user,'finance.view');
  return runAutomationEvent(db,{kind:data.kind,source_id:data.source_id,customer_id:data.customer_id},{user,now,dryRun:data.action==='dry_run'});
 }
 if(data.action==='retry_run')return retryAutomationRun(db,user,data,now);
 if(data.action==='send')fail('External customer actions require separate authorization. Delivery is disabled.',409);
 fail('Unknown automation action.');
}
