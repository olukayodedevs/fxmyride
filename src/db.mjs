import {migratePlatform} from './platform.mjs';
import {DatabaseSync} from 'node:sqlite';import {mkdirSync,readFileSync} from 'node:fs';import {config} from './config.mjs';
import {defaultMessageTemplates} from './default-message-templates.mjs';
export function openDatabase(directory=config.dataDir){mkdirSync(directory,{recursive:true});const db=new DatabaseSync(directory+'/fxmyride.sqlite');db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
db.exec(`CREATE TABLE IF NOT EXISTS leads(id TEXT PRIMARY KEY,name TEXT NOT NULL,phone TEXT NOT NULL,service TEXT NOT NULL,city TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'new',notes TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,notification TEXT NOT NULL DEFAULT 'not_configured'); CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at);CREATE TABLE IF NOT EXISTS posts(id TEXT PRIMARY KEY,slug TEXT NOT NULL UNIQUE,title TEXT NOT NULL,excerpt TEXT NOT NULL,body TEXT NOT NULL,published INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS reviews(id TEXT PRIMARY KEY,name TEXT NOT NULL,quote TEXT NOT NULL,rating INTEGER NOT NULL,source TEXT NOT NULL DEFAULT '',published INTEGER NOT NULL DEFAULT 0,is_demo INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,expires_at INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires_at INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY);`);
if(!db.prepare('SELECT name FROM migrations WHERE name=?').get('initial-content-v2')){const posts=JSON.parse(readFileSync(new URL('../content/articles.json',import.meta.url),'utf8'));db.exec('BEGIN');try{for(const p of posts)db.prepare('INSERT INTO posts VALUES(?,?,?,?,?,?,?,?)').run(p.slug,p.slug,p.title,p.excerpt,p.body,1,Date.now(),Date.now());for(const [id,name,quote] of [['demo-1','Sample customer A','Example review: A convenient way to arrange a seasonal tire change at home.'],['demo-2','Sample customer B','Example review: The callback made it easy to discuss the service and next steps.']])db.prepare('INSERT INTO reviews VALUES(?,?,?,?,?,?,?,?)').run(id,name,quote,5,'Preview only',1,1,Date.now());db.prepare('INSERT INTO migrations VALUES(?)').run('initial-content-v2');db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}}

// Additive migrations preserve v2 leads and edited articles.
const add=(table,name,type)=>{if(!db.prepare('PRAGMA table_info('+table+')').all().some(c=>c.name===name))db.exec('ALTER TABLE '+table+' ADD COLUMN '+name+' '+type);};
add('leads','email',"TEXT NOT NULL DEFAULT ''");add('leads','details',"TEXT NOT NULL DEFAULT '{}'");add('leads','follow_up_at','INTEGER');
for(const [n,t] of [['author_id',"TEXT NOT NULL DEFAULT 'owner'"],['author_name',"TEXT NOT NULL DEFAULT 'FxMyRide'"],['category',"TEXT NOT NULL DEFAULT 'Car Care'"],['format',"TEXT NOT NULL DEFAULT 'text'"],['cover',"TEXT NOT NULL DEFAULT ''"],['cover_alt',"TEXT NOT NULL DEFAULT ''"],['seo_title',"TEXT NOT NULL DEFAULT ''"],['publish_at','INTEGER'],['workflow',"TEXT NOT NULL DEFAULT 'draft'"],['version','INTEGER NOT NULL DEFAULT 1']])add('posts',n,t);
add('sessions','user_id',"TEXT NOT NULL DEFAULT 'owner'");
db.exec(`CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,name TEXT NOT NULL,password_hash TEXT NOT NULL,permissions TEXT NOT NULL DEFAULT '[]',is_owner INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1,totp_secret TEXT NOT NULL DEFAULT '',totp_pending TEXT NOT NULL DEFAULT '',recovery_codes TEXT NOT NULL DEFAULT '[]',last_totp INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS revisions(id TEXT PRIMARY KEY,post_id TEXT NOT NULL,snapshot TEXT NOT NULL,user_id TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY,path TEXT UNIQUE NOT NULL,alt TEXT NOT NULL,filename TEXT NOT NULL,user_id TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS bookings(id TEXT PRIMARY KEY,title TEXT NOT NULL,lead_id TEXT NOT NULL DEFAULT '',start_at INTEGER NOT NULL,end_at INTEGER NOT NULL,kind TEXT NOT NULL DEFAULT 'job',status TEXT NOT NULL DEFAULT 'confirmed',notes TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS metrics(day TEXT NOT NULL,event TEXT NOT NULL,count INTEGER NOT NULL,PRIMARY KEY(day,event));`);

 // Business Manager 2.0: additive foundational entities. Existing leads/bookings remain intact.
 db.exec(`CREATE TABLE IF NOT EXISTS customers(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL DEFAULT '',phone TEXT NOT NULL DEFAULT '',notes TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS vehicles(id TEXT PRIMARY KEY,customer_id TEXT NOT NULL REFERENCES customers(id),year TEXT NOT NULL DEFAULT '',make TEXT NOT NULL DEFAULT '',model TEXT NOT NULL DEFAULT '',plate TEXT NOT NULL DEFAULT '',notes TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS idx_vehicles_customer ON vehicles(customer_id);
 CREATE TABLE IF NOT EXISTS work_orders(id TEXT PRIMARY KEY,customer_id TEXT REFERENCES customers(id),vehicle_id TEXT REFERENCES vehicles(id),lead_id TEXT NOT NULL DEFAULT '',booking_id TEXT NOT NULL DEFAULT '',title TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft',description TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS idx_work_orders_customer ON work_orders(customer_id);
 CREATE TABLE IF NOT EXISTS job_assignments(id TEXT PRIMARY KEY,work_order_id TEXT NOT NULL REFERENCES work_orders(id),user_id TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,UNIQUE(work_order_id,user_id));
 CREATE TABLE IF NOT EXISTS estimates(id TEXT PRIMARY KEY,work_order_id TEXT REFERENCES work_orders(id),customer_id TEXT REFERENCES customers(id),status TEXT NOT NULL DEFAULT 'draft',currency TEXT NOT NULL DEFAULT 'CAD',lines_json TEXT NOT NULL DEFAULT '[]',subtotal_cents INTEGER NOT NULL DEFAULT 0,tax_cents INTEGER NOT NULL DEFAULT 0,total_cents INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS invoices(id TEXT PRIMARY KEY,estimate_id TEXT REFERENCES estimates(id),work_order_id TEXT REFERENCES work_orders(id),customer_id TEXT REFERENCES customers(id),status TEXT NOT NULL DEFAULT 'draft',currency TEXT NOT NULL DEFAULT 'CAD',lines_json TEXT NOT NULL DEFAULT '[]',subtotal_cents INTEGER NOT NULL DEFAULT 0,tax_cents INTEGER NOT NULL DEFAULT 0,total_cents INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS payment_records(id TEXT PRIMARY KEY,invoice_id TEXT NOT NULL REFERENCES invoices(id),provider TEXT NOT NULL,provider_reference TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'pending',amount_cents INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS inventory_items(id TEXT PRIMARY KEY,sku TEXT NOT NULL UNIQUE,name TEXT NOT NULL,quantity INTEGER NOT NULL DEFAULT 0,reorder_level INTEGER NOT NULL DEFAULT 0,unit_cost_cents INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS inventory_usage(id TEXT PRIMARY KEY,work_order_id TEXT NOT NULL REFERENCES work_orders(id),item_id TEXT NOT NULL REFERENCES inventory_items(id),quantity INTEGER NOT NULL,unit_cost_cents INTEGER NOT NULL,created_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS idx_inventory_usage_job ON inventory_usage(work_order_id);
 CREATE TABLE IF NOT EXISTS invoice_pdf_cache(invoice_id TEXT PRIMARY KEY REFERENCES invoices(id),pdf BLOB NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS idx_invoice_pdf_expiry ON invoice_pdf_cache(expires_at);
 CREATE TABLE IF NOT EXISTS message_templates(id TEXT PRIMARY KEY,name TEXT NOT NULL,channel TEXT NOT NULL,subject TEXT NOT NULL DEFAULT '',body TEXT NOT NULL,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS notification_outbox(id TEXT PRIMARY KEY,customer_id TEXT REFERENCES customers(id),channel TEXT NOT NULL,template_key TEXT NOT NULL,payload_json TEXT NOT NULL DEFAULT '{}',status TEXT NOT NULL DEFAULT 'draft',consent_recorded INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS managed_pages(id TEXT PRIMARY KEY,path TEXT NOT NULL UNIQUE,title TEXT NOT NULL,content_json TEXT NOT NULL DEFAULT '{}',seo_json TEXT NOT NULL DEFAULT '{}',status TEXT NOT NULL DEFAULT 'draft',version INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS page_revisions(id TEXT PRIMARY KEY,page_id TEXT NOT NULL REFERENCES managed_pages(id),snapshot_json TEXT NOT NULL,user_id TEXT NOT NULL,created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS url_redirects(old_path TEXT PRIMARY KEY,new_path TEXT NOT NULL,created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS maintenance_reminders(id TEXT PRIMARY KEY,customer_id TEXT NOT NULL REFERENCES customers(id),vehicle_id TEXT REFERENCES vehicles(id),description TEXT NOT NULL,due_at INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'draft',created_at INTEGER NOT NULL);
 `);
// Several services can share one confirmed booking, even before they are scheduled.
// Legacy work orders without a group ID remain valid single-job bookings.
add('work_orders','booking_group_id',"TEXT NOT NULL DEFAULT ''");
add('work_orders','deleted_at','INTEGER');
add('work_orders','completed_at','INTEGER');
// Service prices are immutable per booking quote until an authorized booking edit.
// NULL means no price agreed; zero is a legitimate complimentary service.
db.exec(`CREATE TABLE IF NOT EXISTS work_order_pricing(
 work_order_id TEXT PRIMARY KEY REFERENCES work_orders(id),
 service_id TEXT NOT NULL DEFAULT '',
 catalogue_price_id TEXT NOT NULL DEFAULT '',
 unit_cents INTEGER CHECK(unit_cents IS NULL OR (unit_cents>=0 AND unit_cents<=100000000)),
 sort_order INTEGER NOT NULL DEFAULT 0,
 updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_work_orders_completed_at ON work_orders(completed_at);`);
add('work_order_pricing','sort_order','INTEGER NOT NULL DEFAULT 0');
db.exec('CREATE INDEX IF NOT EXISTS idx_work_orders_active_customer ON work_orders(customer_id,deleted_at)');
db.exec('CREATE INDEX IF NOT EXISTS idx_work_orders_booking_group ON work_orders(booking_group_id)');
// Business Manager lifecycle and customer contact migrations are additive.
for(const [table,fields] of [
 ['leads',[['archived_at','INTEGER'],['deleted_at','INTEGER']]],
 ['customers',[['address',"TEXT NOT NULL DEFAULT ''"],['city',"TEXT NOT NULL DEFAULT ''"],['postal_code',"TEXT NOT NULL DEFAULT ''"],['archived_at','INTEGER'],['deleted_at','INTEGER']]]
])for(const [field,type] of fields)add(table,field,type);
// Delivery tracking metadata; existing draft records remain unchanged.
const outboxFields=db.prepare('PRAGMA table_info(notification_outbox)').all().map(col=>col.name);
const deliveryFields=[
 ['delivery_attempts','INTEGER NOT NULL DEFAULT 0'],
 ['last_error',"TEXT NOT NULL DEFAULT ''"],
 ['provider_message_id',"TEXT NOT NULL DEFAULT ''"],
 ['sent_at','INTEGER']
];
for(const [field,definition] of deliveryFields){
 if(!outboxFields.includes(field))db.exec('ALTER TABLE notification_outbox ADD COLUMN '+field+' '+definition);
}
db.exec('CREATE INDEX IF NOT EXISTS idx_outbox_status_created ON notification_outbox(status,created_at)');
// Automation rules are disabled by default; generated messages are drafts only.
db.exec(`CREATE TABLE IF NOT EXISTS communication_automation_rules(
 id TEXT PRIMARY KEY,kind TEXT NOT NULL UNIQUE,enabled INTEGER NOT NULL DEFAULT 0,
 lead_hours INTEGER NOT NULL DEFAULT 24,channel TEXT NOT NULL DEFAULT 'email',
 updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS communication_automation_runs(
 id TEXT PRIMARY KEY,rule_id TEXT NOT NULL REFERENCES communication_automation_rules(id),
 source_id TEXT NOT NULL,outbox_id TEXT NOT NULL REFERENCES notification_outbox(id),
 created_at INTEGER NOT NULL,UNIQUE(rule_id,source_id)
);`);
for(const [kind,hours] of [['appointment_reminder',24],['estimate_followup',72],['payment_reminder',168]]){
 db.prepare('INSERT OR IGNORE INTO communication_automation_rules(id,kind,lead_hours,channel) VALUES(?,?,?,?)').run(kind,kind,hours,'email');
}
// Template categories are editable and persist independently of default content.
const columns=db.prepare('PRAGMA table_info(message_templates)').all().map(x=>x.name);
if(!columns.includes('category'))db.exec("ALTER TABLE message_templates ADD COLUMN category TEXT NOT NULL DEFAULT 'other'");
const categoryByName={
 'New Inquiry Acknowledgement':'new_customer','Request More Details':'new_customer',
 'Estimate Ready':'estimates','Estimate Follow-up':'estimates',
 'Booking Confirmation':'booking','Appointment Reminder':'booking','Reschedule Request':'booking','Customer Reschedule Confirmation':'booking','Missed Appointment Follow-up':'booking',
 'Technician On The Way':'service_updates','Technician Delayed':'issues','Service Started':'service_updates','Service Completed':'service_updates',
 'Additional Work Approval':'issues','Weather or Safety Delay':'issues','Customer Support Follow-up':'issues',
 'Invoice Ready':'invoices','Payment Reminder':'payments','Payment Received':'payments',
 'Post-service Check-in':'follow_ups','Review Request':'follow_ups','Thank You':'follow_ups',
 'Seasonal Tire Change Reminder':'marketing','Fleet or Group Service Inquiry':'new_customer'
};
const categorize=db.prepare("UPDATE message_templates SET category=? WHERE id=? AND category='other'");

// Seed built-in message drafts once. Never overwrite customer-created edits.
const seedVersion='default_message_templates_v1';
const seedFlag=db.prepare('SELECT value FROM settings WHERE key=?').get(seedVersion);
if(!seedFlag){
 db.exec('BEGIN');
 try{
  const insert=db.prepare('INSERT OR IGNORE INTO message_templates(id,name,channel,subject,body,created_at,updated_at) VALUES(?,?,?,?,?,?,?)');
  const now=Date.now();
  for(const t of defaultMessageTemplates)insert.run(t.id,t.name,t.channel,t.subject,t.body,now,now);
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run(seedVersion,String(now));
  db.exec('COMMIT');
 }catch(error){db.exec('ROLLBACK');throw error;}
}
const categoryFlag='default_message_categories_v1';
if(!db.prepare('SELECT value FROM settings WHERE key=?').get(categoryFlag)){
 db.exec('BEGIN');
 try{
  for(const t of defaultMessageTemplates)categorize.run(categoryByName[t.name]||'other',t.id);
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run(categoryFlag,String(Date.now()));
  db.exec('COMMIT');
 }catch(error){db.exec('ROLLBACK');throw error;}
}
migratePlatform(db);
return db;
}