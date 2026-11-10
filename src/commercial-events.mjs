import {assertScheduleAllowed} from './workspace-operations.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {apartmentEvents,validateApartmentEvent} from './apartment-events.mjs';
import {can,requirePermission} from './permissions.mjs';
import {settings,saveSetting} from './settings.mjs';

const DAY=86400000,MAX_CENTS=100000000;
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const text=(value,label,max=250,required=false)=>{if(value!==undefined&&typeof value!=='string')fail('Check '+label+'.');const v=(value||'').trim();if(v.length>max||(required&&!v))fail('Check '+label+'.');return v;};
const integer=(value,label,min=0,max=MAX_CENTS)=>{if(!Number.isSafeInteger(value)||value<min||value>max)fail('Check '+label+'.');return value;};
const parse=(value,fallback={})=>{try{return JSON.parse(value);}catch{return fallback;}};
const normalized=value=>String(value||'').normalize('NFKC').trim().toLowerCase();
const phone=value=>String(value||'').replace(/\D/g,'').slice(-10);
const stamp=(value,label,optional=false)=>value==null&&optional?null:integer(value,label,0,8640000000000000);
function transaction(db,fn){const name='commercial_'+randomUUID().replaceAll('-','');db.exec('SAVEPOINT '+name);try{const result=fn();db.exec('RELEASE '+name);return result;}catch(error){db.exec('ROLLBACK TO '+name);db.exec('RELEASE '+name);throw error;}}
const auditEvent=(db,user,action,target)=>db.prepare('INSERT INTO audit(user_id,action,target,created_at) VALUES(?,?,?,?)').run(user?.id||'system',action,String(target||''),Date.now());
const safeAudit=context=>context.audit||((action,target)=>auditEvent(context.db,context.user,action,target));
const existsTable=(db,table)=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);

export function migrateCommercialEvents(db){
 db.exec(`CREATE TABLE IF NOT EXISTS service_catalogue(
  id TEXT PRIMARY KEY,slug TEXT NOT NULL UNIQUE,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',category TEXT NOT NULL DEFAULT 'general',
  eligibility_json TEXT NOT NULL DEFAULT '{}',active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS catalogue_prices(
  id TEXT PRIMARY KEY,service_id TEXT NOT NULL REFERENCES service_catalogue(id),labour_cents INTEGER NOT NULL CHECK(labour_cents>=0),materials_cents INTEGER NOT NULL CHECK(materials_cents>=0),
  labour_cost_cents INTEGER NOT NULL CHECK(labour_cost_cents>=0),materials_cost_cents INTEGER NOT NULL CHECK(materials_cost_cents>=0),tax_rate_bps INTEGER NOT NULL CHECK(tax_rate_bps BETWEEN 0 AND 3000),
  currency TEXT NOT NULL DEFAULT 'CAD' CHECK(currency='CAD'),effective_from INTEGER NOT NULL,effective_to INTEGER,created_at INTEGER NOT NULL,
  CHECK(effective_to IS NULL OR effective_to>effective_from),UNIQUE(service_id,effective_from));
 CREATE INDEX IF NOT EXISTS idx_catalogue_price_effective ON catalogue_prices(service_id,effective_from,effective_to);
 CREATE TABLE IF NOT EXISTS catalogue_promotions(
  id TEXT PRIMARY KEY,code TEXT NOT NULL UNIQUE,service_id TEXT REFERENCES service_catalogue(id),kind TEXT NOT NULL CHECK(kind IN ('percent','fixed')),
  amount INTEGER NOT NULL CHECK(amount>=0),starts_at INTEGER NOT NULL,ends_at INTEGER NOT NULL,active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,CHECK(ends_at>starts_at));
 CREATE TABLE IF NOT EXISTS catalogue_history(id TEXT PRIMARY KEY,service_id TEXT REFERENCES service_catalogue(id),action TEXT NOT NULL,snapshot_json TEXT NOT NULL,user_id TEXT NOT NULL,created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS catalogue_publications(package_index INTEGER PRIMARY KEY CHECK(package_index BETWEEN 0 AND 2),service_id TEXT NOT NULL REFERENCES service_catalogue(id),price_id TEXT NOT NULL REFERENCES catalogue_prices(id),snapshot_json TEXT NOT NULL,published_by TEXT NOT NULL,published_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS event_properties(id TEXT PRIMARY KEY,name TEXT NOT NULL,address TEXT NOT NULL DEFAULT '',city TEXT NOT NULL DEFAULT '',contact_name TEXT NOT NULL DEFAULT '',contact_email TEXT NOT NULL DEFAULT '',contact_phone TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS event_templates(id TEXT PRIMARY KEY,name TEXT NOT NULL,config_json TEXT NOT NULL,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS event_series(id TEXT PRIMARY KEY,source_slug TEXT NOT NULL,frequency TEXT NOT NULL,interval_count INTEGER NOT NULL,occurrences INTEGER NOT NULL,created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS event_campaigns(
  id TEXT PRIMARY KEY,slug TEXT NOT NULL UNIQUE,property_id TEXT REFERENCES event_properties(id),template_id TEXT REFERENCES event_templates(id),series_id TEXT REFERENCES event_series(id),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','open','closed','completed','cancelled')),waitlist_enabled INTEGER NOT NULL DEFAULT 0 CHECK(waitlist_enabled IN (0,1)),
  start_at INTEGER,end_at INTEGER,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,CHECK(end_at IS NULL OR (start_at IS NOT NULL AND end_at>start_at)));
 CREATE TABLE IF NOT EXISTS event_registrations(
  id TEXT PRIMARY KEY,campaign_id TEXT NOT NULL REFERENCES event_campaigns(id),lead_id TEXT NOT NULL UNIQUE REFERENCES leads(id),unit TEXT NOT NULL DEFAULT '',phone_normalized TEXT NOT NULL DEFAULT '',
  vehicle_json TEXT NOT NULL DEFAULT '{}',fingerprint TEXT NOT NULL,selection TEXT NOT NULL,preference TEXT NOT NULL DEFAULT 'No preference',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','waitlisted','accepted','checked_in','completed','no_show','cancelled')),
  consent_at INTEGER NOT NULL,customer_id TEXT REFERENCES customers(id),work_order_id TEXT UNIQUE REFERENCES work_orders(id),technician_id TEXT REFERENCES users(id),start_at INTEGER,end_at INTEGER,
  created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS idx_event_registration_active_identity ON event_registrations(campaign_id,fingerprint) WHERE status!='cancelled';
 CREATE INDEX IF NOT EXISTS idx_event_registrations_queue ON event_registrations(campaign_id,status,created_at);
 CREATE TABLE IF NOT EXISTS event_staff_assignments(campaign_id TEXT NOT NULL REFERENCES event_campaigns(id),user_id TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,PRIMARY KEY(campaign_id,user_id));
 CREATE TABLE IF NOT EXISTS event_inventory_allocations(campaign_id TEXT NOT NULL REFERENCES event_campaigns(id),item_id TEXT NOT NULL REFERENCES inventory_items(id),quantity INTEGER NOT NULL CHECK(quantity>=0),used_quantity INTEGER NOT NULL DEFAULT 0 CHECK(used_quantity>=0),updated_at INTEGER NOT NULL,PRIMARY KEY(campaign_id,item_id),CHECK(used_quantity<=quantity));
 CREATE TABLE IF NOT EXISTS event_inventory_consumptions(id TEXT PRIMARY KEY,registration_id TEXT NOT NULL REFERENCES event_registrations(id),item_id TEXT NOT NULL REFERENCES inventory_items(id),usage_id TEXT NOT NULL UNIQUE REFERENCES inventory_usage(id),quantity INTEGER NOT NULL CHECK(quantity>0),created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS event_message_drafts(id TEXT PRIMARY KEY,campaign_id TEXT NOT NULL REFERENCES event_campaigns(id),registration_id TEXT NOT NULL REFERENCES event_registrations(id),outbox_id TEXT NOT NULL UNIQUE REFERENCES notification_outbox(id),dedupe_key TEXT NOT NULL UNIQUE,created_at INTEGER NOT NULL);`);
 transaction(db,()=>{
  if(!db.prepare('SELECT name FROM migrations WHERE name=?').get('commercial-catalogue-v1')){
   const now=Date.now(),packages=settings(db).packages;
   for(const [index,pkg] of packages.entries()){
    const id=['oil-essential','oil-complete','oil-major'][index];
    if(!id)continue;
    db.prepare('INSERT OR IGNORE INTO service_catalogue(id,slug,name,description,category,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(id,id,pkg.name,pkg.intro||'','oil',now,now);
    db.prepare('INSERT OR IGNORE INTO catalogue_prices(id,service_id,labour_cents,materials_cents,labour_cost_cents,materials_cost_cents,tax_rate_bps,effective_from,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run('initial-'+id,id,Math.round(pkg.price*100),0,0,0,1300,0,now);
   }
   db.prepare('INSERT INTO migrations(name) VALUES(?)').run('commercial-catalogue-v1');
  }
  syncApartmentEventOperations(db,apartmentEvents(db));
  // Link historical resident leads without changing or deleting their original records.
  for(const lead of db.prepare("SELECT * FROM leads WHERE service='Tire' AND status!='incomplete' AND id NOT IN (SELECT lead_id FROM event_registrations)").all()){
   const d=parse(lead.details),campaign=db.prepare('SELECT id FROM event_campaigns WHERE slug=?').get(d['apartment-slug']||'');
   if(!campaign)continue;
   const vehicle={year:String(d['vehicle-year']||''),make:String(d['vehicle-make']||''),model:String(d['vehicle-model']||'')};
   const unit=String(d.unit||'').slice(0,40),key=registrationFingerprint(lead.phone,unit,vehicle);
   if(db.prepare("SELECT 1 FROM event_registrations WHERE campaign_id=? AND fingerprint=? AND status!='cancelled'").get(campaign.id,key))continue;
   const status=lead.deleted_at||lead.status==='closed'?'cancelled':lead.status==='completed'?'completed':lead.status==='booked'?'accepted':'pending';
   const work=db.prepare('SELECT id,customer_id FROM work_orders WHERE lead_id=? LIMIT 1').get(lead.id);
   db.prepare('INSERT INTO event_registrations(id,campaign_id,lead_id,unit,phone_normalized,vehicle_json,fingerprint,selection,preference,status,consent_at,customer_id,work_order_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),campaign.id,lead.id,unit,phone(lead.phone),JSON.stringify(vehicle),key,String(d['tire-service']||'Resident tire service').slice(0,150),String(d['preferred-time']||'No preference'),status,lead.created_at,work?.customer_id||null,work?.id||null,lead.created_at,Date.now());
  }
  db.prepare('INSERT OR IGNORE INTO migrations(name) VALUES(?)').run('commercial-events-v1');
 });
}

function validateEligibility(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input))fail('Check vehicle eligibility.');
 const out={};
 for(const key of ['makes','models','regions'])if(input[key]!==undefined){if(!Array.isArray(input[key])||input[key].length>100)fail('Check '+key+' eligibility.');out[key]=[...new Set(input[key].map(v=>text(v,key,100,true)))];}
 for(const key of ['year_min','year_max'])if(input[key]!=null)out[key]=integer(input[key],key,1900,2200);
 if(out.year_min&&out.year_max&&out.year_min>out.year_max)fail('Check eligible vehicle years.');
 if(Object.keys(input).some(key=>!['makes','models','regions','year_min','year_max'].includes(key)))fail('Unknown vehicle eligibility field.');
 return out;
}
function assertEligibility(rule,vehicle,region){
 for(const [list,key] of [['makes','make'],['models','model']])if(rule[list]?.length&&!rule[list].some(value=>normalized(value)===normalized(vehicle?.[key])))fail('This vehicle is not eligible for the selected service.',409);
 if((rule.year_min||rule.year_max)&&(!/^\d{4}$/.test(String(vehicle?.year||''))||Number(vehicle.year)<(rule.year_min||1900)||Number(vehicle.year)>(rule.year_max||2200)))fail('This vehicle year is not eligible for the selected service.',409);
 if(rule.regions?.length&&!rule.regions.some(value=>normalized(value)===normalized(region)))fail('This service is not available in the selected region.',409);
}
function currentPrice(db,serviceId,at=Date.now()){
 return db.prepare('SELECT * FROM catalogue_prices WHERE service_id=? AND effective_from<=? AND (effective_to IS NULL OR effective_to>?) ORDER BY effective_from DESC LIMIT 1').get(serviceId,at,at);
}
export function quoteService(db,input={}){
 const service=db.prepare('SELECT * FROM service_catalogue WHERE id=? AND active=1').get(String(input.service_id||''));if(!service)fail('Choose an active service.',404);
 const at=input.at===undefined?Date.now():stamp(input.at,'pricing date');
 const price=currentPrice(db,service.id,at);if(!price)fail('No price is effective for this service on the selected date.',409);
 if(input.price_id&&input.price_id!==price.id)fail('The selected service price has changed. Review the current quote.',409);
 let vehicle=input.vehicle||{};
 if(input.vehicle_id){vehicle=db.prepare('SELECT * FROM vehicles WHERE id=?').get(String(input.vehicle_id));if(!vehicle)fail('Choose a valid vehicle.',404);if(input.customer_id&&vehicle.customer_id!==input.customer_id)fail('Vehicle does not belong to this customer.',409);}
 assertEligibility(parse(service.eligibility_json),vehicle,input.region);
 const quantity=input.quantity===undefined?1:integer(input.quantity,'service quantity',1,10000),rawUnit=price.labour_cents+price.materials_cents;
 let discountUnit=0,promotion;
 if(input.promotion_code){
  promotion=db.prepare('SELECT * FROM catalogue_promotions WHERE code=? AND active=1 AND starts_at<=? AND ends_at>?').get(String(input.promotion_code).trim().toUpperCase(),at,at);
  if(!promotion||(promotion.service_id&&promotion.service_id!==service.id))fail('Promotion is unavailable for this service or date.',409);
  discountUnit=promotion.kind==='percent'?Math.floor(rawUnit*promotion.amount/10000):promotion.amount;
  discountUnit=Math.min(rawUnit,discountUnit);
 }
 const unit=rawUnit-discountUnit,baseSubtotal=rawUnit*quantity,subtotal=unit*quantity,cost=(price.labour_cost_cents+price.materials_cost_cents)*quantity,tax=Math.round(subtotal*price.tax_rate_bps/10000),total=subtotal+tax;
 for(const [value,label] of [[baseSubtotal,'service subtotal'],[subtotal,'service subtotal'],[cost,'service costs'],[tax,'service tax'],[total,'service total']])integer(value,label);
 return {service_id:service.id,price_id:price.id,promotion_id:promotion?.id||null,description:service.name,currency:'CAD',quantity,unit_cents:unit,base_subtotal_cents:baseSubtotal,subtotal_cents:subtotal,discount_cents:discountUnit*quantity,tax_rate_bps:price.tax_rate_bps,tax_cents:tax,total_cents:total,cost_cents:cost,margin_cents:subtotal-cost,items:[{description:service.name,quantity,unit_cents:unit,service_id:service.id,price_id:price.id,tax_rate_bps:price.tax_rate_bps,cost_cents:cost,discount_cents:discountUnit*quantity}]};
}

function history(db,user,serviceId,action,snapshot){db.prepare('INSERT INTO catalogue_history(id,service_id,action,snapshot_json,user_id,created_at) VALUES(?,?,?,?,?,?)').run(randomUUID(),serviceId||null,action,JSON.stringify(snapshot),user.id,Date.now());}
function catalogueAPI(context){
 const {db,user,method,data:d={},query=new URLSearchParams()}=context,audit=safeAudit(context);
 if(method==='GET'){
  if(!can(user,'services.view'))requirePermission(user,'services.edit');
  const withCosts=can(user,'finance.view');
  const prices=db.prepare('SELECT * FROM catalogue_prices ORDER BY effective_from DESC LIMIT 3000').all().map(row=>{if(withCosts)return row;const {labour_cost_cents,materials_cost_cents,...safe}=row;return safe;});
  return {services:db.prepare('SELECT * FROM service_catalogue ORDER BY category,name LIMIT 1000').all().map(s=>({...s,eligibility:parse(s.eligibility_json)})),prices,promotions:db.prepare('SELECT * FROM catalogue_promotions ORDER BY starts_at DESC LIMIT 1000').all(),publications:db.prepare('SELECT package_index,service_id,price_id,published_by,published_at FROM catalogue_publications ORDER BY package_index').all(),history:withCosts?db.prepare('SELECT * FROM catalogue_history ORDER BY created_at DESC LIMIT 100').all():[],public_pricing_mode:'Explicit publication only; effective-dated internal prices do not silently update the website.'};
 }
 if(method!=='POST')fail('Method not allowed.',405);
 if(d.action==='quote'){
  if(!can(user,'services.view'))requirePermission(user,'services.edit');
  const quote=quoteService(db,d);if(!can(user,'finance.view')){delete quote.cost_cents;delete quote.margin_cents;for(const line of quote.items)delete line.cost_cents;}return quote;
 }
 requirePermission(user,'services.edit');
 const now=Date.now();
 if(d.action==='save_service'){
  const source=d.service||d,id=source.id||randomUUID(),old=source.id?db.prepare('SELECT * FROM service_catalogue WHERE id=?').get(id):null;
  if(source.id&&!old)fail('Service not found.',404);
  const slug=text(source.slug,'service URL slug',80,true),name=text(source.name,'service name',150,true),description=text(source.description,'service description',2000),category=text(source.category||'general','service category',60,true),eligibility=validateEligibility(source.eligibility||{});
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))fail('Check service URL slug.');
  if(source.active!==undefined&&typeof source.active!=='boolean')fail('Check service status.');
  if(db.prepare('SELECT id FROM service_catalogue WHERE slug=? AND id!=?').get(slug,id))fail('Service URL slug is already used.',409);
  return transaction(db,()=>{db.prepare('INSERT INTO service_catalogue(id,slug,name,description,category,eligibility_json,active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET slug=excluded.slug,name=excluded.name,description=excluded.description,category=excluded.category,eligibility_json=excluded.eligibility_json,active=excluded.active,updated_at=excluded.updated_at').run(id,slug,name,description,category,JSON.stringify(eligibility),source.active===false?0:1,now,now);history(db,user,id,'service.saved',{before:old,after:{slug,name,description,category,eligibility,active:source.active!==false}});audit('catalogue.service_saved',id);return {ok:true,id};});
 }
 if(d.action==='save_price'){
  requirePermission(user,'finance.manage');
  const service=db.prepare('SELECT id FROM service_catalogue WHERE id=?').get(String(d.service_id||''));if(!service)fail('Service not found.',404);
  const fields=['labour_cents','materials_cents','labour_cost_cents','materials_cost_cents'];for(const field of fields)integer(d[field]??0,field);
  integer((d.labour_cents??0)+(d.materials_cents??0),'total service price');
  const rate=integer(d.tax_rate_bps??1300,'tax rate',0,3000),from=stamp(d.effective_from??now,'effective date'),to=stamp(d.effective_to,'price end date',true);if(to!==null&&to<=from)fail('Price end date must follow the effective date.');
  const latest=db.prepare('SELECT * FROM catalogue_prices WHERE service_id=? ORDER BY effective_from DESC LIMIT 1').get(service.id);
  if(latest&&from<=latest.effective_from)fail('A new price must start after the latest price version. Existing price history cannot be overwritten.',409);
  const id=randomUUID();
  return transaction(db,()=>{if(latest&&(latest.effective_to===null||latest.effective_to>from))db.prepare('UPDATE catalogue_prices SET effective_to=? WHERE id=?').run(from,latest.id);db.prepare('INSERT INTO catalogue_prices(id,service_id,labour_cents,materials_cents,labour_cost_cents,materials_cost_cents,tax_rate_bps,effective_from,effective_to,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,service.id,...fields.map(field=>d[field]??0),rate,from,to,now);history(db,user,service.id,'price.created',{previous:latest,price_id:id,...Object.fromEntries(fields.map(field=>[field,d[field]??0])),tax_rate_bps:rate,effective_from:from,effective_to:to});audit('catalogue.price_created',id);return {ok:true,id};});
 }
 if(d.action==='save_promotion'){
  const id=d.id||randomUUID(),old=d.id?db.prepare('SELECT * FROM catalogue_promotions WHERE id=?').get(d.id):null;if(d.id&&!old)fail('Promotion not found.',404);
  const code=text(d.code,'promotion code',40,true).toUpperCase();if(!/^[A-Z0-9_-]{3,40}$/.test(code))fail('Check promotion code.');
  if(!['percent','fixed'].includes(d.kind))fail('Check promotion discount type.');integer(d.amount,'discount',0,d.kind==='percent'?10000:MAX_CENTS);
  const start=stamp(d.starts_at,'promotion start'),end=stamp(d.ends_at,'promotion end');if(end<=start)fail('Promotion end must follow its start.');
  const serviceId=d.service_id||null;if(serviceId&&!db.prepare('SELECT id FROM service_catalogue WHERE id=?').get(serviceId))fail('Service not found.',404);
  if(d.active!==undefined&&typeof d.active!=='boolean')fail('Check promotion status.');if(db.prepare('SELECT id FROM catalogue_promotions WHERE code=? AND id!=?').get(code,id))fail('Promotion code already exists.',409);
  return transaction(db,()=>{db.prepare('INSERT INTO catalogue_promotions(id,code,service_id,kind,amount,starts_at,ends_at,active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET code=excluded.code,service_id=excluded.service_id,kind=excluded.kind,amount=excluded.amount,starts_at=excluded.starts_at,ends_at=excluded.ends_at,active=excluded.active,updated_at=excluded.updated_at').run(id,code,serviceId,d.kind,d.amount,start,end,d.active===false?0:1,now,now);history(db,user,serviceId,'promotion.saved',{before:old,after:{id,code,kind:d.kind,amount:d.amount,starts_at:start,ends_at:end,active:d.active!==false}});audit('catalogue.promotion_saved',id);return {ok:true,id};});
 }
 if(d.action==='publish'){
  requirePermission(user,'services.publish');
  if(!Array.isArray(d.package_mappings)||!d.package_mappings.length||d.package_mappings.length>3)fail('Choose between one and three website package mappings.');
  const seen=new Set(),packages=settings(db).packages.map(p=>({...p})),mappings=[];
  for(const mapping of d.package_mappings){integer(mapping.package_index,'website package',0,2);if(seen.has(mapping.package_index))fail('Each website package may be mapped only once.');seen.add(mapping.package_index);const service=db.prepare('SELECT * FROM service_catalogue WHERE id=? AND active=1').get(String(mapping.service_id||''));if(!service)fail('Choose an active service.');const price=currentPrice(db,service.id,now);if(!price)fail('No current price is available for publication.',409);packages[mapping.package_index].price=(price.labour_cents+price.materials_cents)/100;mappings.push({mapping,service,price});}
  return transaction(db,()=>{saveSetting(db,'packages',packages);for(const {mapping,service,price} of mappings)db.prepare('INSERT INTO catalogue_publications(package_index,service_id,price_id,snapshot_json,published_by,published_at) VALUES(?,?,?,?,?,?) ON CONFLICT(package_index) DO UPDATE SET service_id=excluded.service_id,price_id=excluded.price_id,snapshot_json=excluded.snapshot_json,published_by=excluded.published_by,published_at=excluded.published_at').run(mapping.package_index,service.id,price.id,JSON.stringify({name:packages[mapping.package_index].name,price_cents:price.labour_cents+price.materials_cents,tax_rate_bps:price.tax_rate_bps}),user.id,now);audit('catalogue.public_prices_published',String(mappings.length));return {ok:true,packages,published_at:now};});
 }
 fail('Unknown catalogue action.');
}

export function syncApartmentEventOperations(db,events){
 if(!existsTable(db,'event_campaigns'))return;
 const now=Date.now();for(const event of events)db.prepare('INSERT OR IGNORE INTO event_campaigns(id,slug,status,created_at,updated_at) VALUES(?,?,?,?,?)').run(randomUUID(),event.slug,event.open?'open':'draft',now,now);
}
const registrationFingerprint=(phoneNumber,unit,vehicle)=>createHash('sha256').update([phone(phoneNumber),normalized(unit),normalized(vehicle.year),normalized(vehicle.make),normalized(vehicle.model)].join('\0')).digest('hex');
const occupied=dbCampaign=>dbCampaign;
function campaignFor(db,key){const campaign=db.prepare('SELECT * FROM event_campaigns WHERE id=? OR slug=?').get(String(key||''),String(key||''));if(!campaign)fail('Apartment event not found.',404);return campaign;}
function eventForCampaign(db,campaign){const event=apartmentEvents(db).find(event=>event.slug===campaign.slug);if(!event)fail('Public event configuration is unavailable. Restore its landing page before accepting residents.',409);return event;}
function activeCount(db,id,exclude=''){return db.prepare("SELECT COUNT(*) AS count FROM event_registrations WHERE campaign_id=? AND id!=? AND status NOT IN ('waitlisted','cancelled')").get(id,exclude).count;}
function assertEventCapacity(db,campaign,event,exclude=''){if(event.capacity>0&&activeCount(db,campaign.id,exclude)>=event.capacity)fail('Event capacity is full. Keep this resident on the waitlist.',409);}
function assertAccepting(event,campaign){const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());if(!event.open||campaign.status!=='open'||today>event.deadline)fail('Requests for this event are currently closed.',409);}
export function registerEventRequest(db,event,request,{leadId=request.id,consentAt=Date.now()}={}){
 return transaction(db,()=>{
  syncApartmentEventOperations(db,[event]);const campaign=campaignFor(db,event.slug),lead=db.prepare('SELECT id,phone FROM leads WHERE id=?').get(leadId);
  if(!lead)fail('Save the resident request before registering it.',409);
  const prior=db.prepare('SELECT * FROM event_registrations WHERE lead_id=?').get(leadId);
  if(prior){if(prior.campaign_id!==campaign.id)fail('This request belongs to another event.',409);return {ok:true,id:prior.id,registration_id:prior.id,status:prior.status,waitlisted:prior.status==='waitlisted',existing:true,appointment_confirmed:false};}
  assertAccepting(event,campaign);
  const vehicle={year:String(request.year||''),make:String(request.make||''),model:String(request.model||'')},key=registrationFingerprint(request.phone,request.unit,vehicle);
  if(db.prepare("SELECT id FROM event_registrations WHERE campaign_id=? AND fingerprint=? AND status!='cancelled'").get(campaign.id,key))fail('A request already exists for this resident and vehicle. Contact us to make changes.',409);
  const full=event.capacity>0&&activeCount(db,campaign.id)>=event.capacity;if(full&&!campaign.waitlist_enabled)fail('Event capacity is full.',409);
  const id=randomUUID(),now=Date.now(),status=full?'waitlisted':'pending';
  db.prepare('INSERT INTO event_registrations(id,campaign_id,lead_id,unit,phone_normalized,vehicle_json,fingerprint,selection,preference,status,consent_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,campaign.id,leadId,text(request.unit,'unit',40,event.slug!=='collegeview-commons'),phone(request.phone),JSON.stringify(vehicle),key,text(request.choice||request.selection,'service selection',150,true),text(request.preference||'No preference','time preference',30,true),status,integer(consentAt,'resident consent date',1,8640000000000000),now,now);
  auditEvent(db,null,'event.registration_requested',id);
  return {ok:true,id,registration_id:id,status,waitlisted:full,existing:false,appointment_confirmed:false};
 });
}

function registrationFor(db,id){const row=db.prepare('SELECT * FROM event_registrations WHERE id=?').get(String(id||''));if(!row)fail('Resident registration not found.',404);return row;}
function updateEventSetting(db,event){const all=apartmentEvents(db),index=all.findIndex(e=>e.slug===event.slug);if(index<0)all.push(event);else all[index]=event;saveSetting(db,'apartmentEvents',all);}
function checkSlug(db,event,prior){
 const reserved=new Set(['admin','api','services','booknow','contact','about','privacy','terms','blog','reviews','faq','sitemap','health','accessibility','service-areas','robots']);
 if(reserved.has(event.slug)||db.prepare('SELECT id FROM managed_pages WHERE path=?').get('/'+event.slug))fail('That event URL conflicts with an existing website route.',409);
 if(!prior&&apartmentEvents(db).some(e=>e.slug===event.slug))fail('That event URL already exists.',409);
 if(prior&&prior.slug!==event.slug)fail('Keep the existing event URL. Create a new event to use another URL.',409);
}
function eventReport(db,user){
 const financial=can(user,'finance.view');
 return db.prepare('SELECT id,slug,status FROM event_campaigns ORDER BY created_at DESC').all().map(campaign=>{
  const counts=Object.fromEntries(db.prepare('SELECT status,COUNT(*) AS count FROM event_registrations WHERE campaign_id=? GROUP BY status').all(campaign.id).map(row=>[row.status,row.count]));
  const report={campaign_id:campaign.id,slug:campaign.slug,status:campaign.status,counts,total_registrations:Object.values(counts).reduce((sum,n)=>sum+n,0),converted_jobs:db.prepare('SELECT COUNT(*) AS count FROM event_registrations WHERE campaign_id=? AND work_order_id IS NOT NULL').get(campaign.id).count};
  if(financial){report.gross_invoice_cents=db.prepare("SELECT COALESCE(SUM(total_cents),0) AS total FROM invoices WHERE status NOT IN ('draft','void','deleted') AND work_order_id IN (SELECT work_order_id FROM event_registrations WHERE campaign_id=?)").get(campaign.id).total;report.recorded_payments_cents=db.prepare("SELECT COALESCE(SUM(amount_cents),0) AS total FROM payment_records WHERE status='received' AND invoice_id IN (SELECT id FROM invoices WHERE work_order_id IN (SELECT work_order_id FROM event_registrations WHERE campaign_id=?))").get(campaign.id).total;report.recorded_inventory_cost_cents=db.prepare('SELECT COALESCE(SUM(quantity*unit_cost_cents),0) AS total FROM inventory_usage WHERE work_order_id IN (SELECT work_order_id FROM event_registrations WHERE campaign_id=?)').get(campaign.id).total;}
  return report;
 });
}
function datePlus(date,days){return new Date(new Date(date+'T12:00:00Z').getTime()+days*DAY).toISOString().slice(0,10);}
function recurringDate(date,index,frequency,interval){if(frequency==='weekly')return datePlus(date,index*interval*7);const d=new Date(date+'T12:00:00Z'),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+index*interval);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return d.toISOString().slice(0,10);}
export function unallocatedInventoryQuantity(db,itemId,excludeCampaign=''){
 const item=db.prepare('SELECT quantity FROM inventory_items WHERE id=?').get(itemId);if(!item)fail('Inventory item not found.',404);
 const reserved=db.prepare("SELECT COALESCE(SUM(a.quantity-a.used_quantity),0) AS quantity FROM event_inventory_allocations a JOIN event_campaigns c ON c.id=a.campaign_id WHERE a.item_id=? AND a.campaign_id!=? AND c.status NOT IN ('completed','cancelled')").get(itemId,excludeCampaign).quantity;
 return Math.max(0,item.quantity-reserved);
}
function eventsAPI(context){
 const {db,user,method,data:d={},query=new URLSearchParams()}=context,audit=safeAudit(context);requirePermission(user,'events.view');
 if(method==='GET'){
  const page=integer(Number(query.get('page')||1),'page',1,100000),size=integer(Number(query.get('page_size')||50),'page size',1,200),campaignId=query.get('campaign_id')||'',status=query.get('status')||'',search=text(query.get('q')||'','resident search',100),filters=[],params=[];
  if(campaignId){filters.push('r.campaign_id=?');params.push(campaignFor(db,campaignId).id);}if(status){if(!['pending','waitlisted','accepted','checked_in','completed','no_show','cancelled'].includes(status))fail('Check resident status filter.');filters.push('r.status=?');params.push(status);}if(search){filters.push('(l.name LIKE ? OR r.unit LIKE ? OR l.phone LIKE ?)');params.push('%'+search+'%','%'+search+'%','%'+search+'%');}
  const where=filters.length?' WHERE '+filters.join(' AND '):'',total=db.prepare('SELECT COUNT(*) AS count FROM event_registrations r JOIN leads l ON l.id=r.lead_id'+where).get(...params).count;
  const campaigns=db.prepare('SELECT * FROM event_campaigns ORDER BY created_at DESC').all();
  return {events:apartmentEvents(db).map(event=>{const campaign=campaigns.find(c=>c.slug===event.slug);return {...event,...campaign,capacity:event.capacity,registered:campaign?activeCount(db,campaign.id):0,waitlisted:campaign?db.prepare("SELECT COUNT(*) AS count FROM event_registrations WHERE campaign_id=? AND status='waitlisted'").get(campaign.id).count:0};}),registrations:db.prepare('SELECT r.*,l.name,l.phone,l.email,l.notes FROM event_registrations r JOIN leads l ON l.id=r.lead_id'+where+' ORDER BY r.created_at,r.id LIMIT ? OFFSET ?').all(...params,size,(page-1)*size).map(row=>({...row,vehicle:parse(row.vehicle_json)})),pagination:{page,page_size:size,total,pages:Math.ceil(total/size)},properties:db.prepare('SELECT * FROM event_properties ORDER BY name LIMIT 1000').all(),templates:db.prepare('SELECT * FROM event_templates ORDER BY name LIMIT 200').all().map(row=>({...row,config:parse(row.config_json)})),staff:db.prepare('SELECT id,name FROM users WHERE active=1 ORDER BY name').all(),assignments:db.prepare('SELECT * FROM event_staff_assignments').all(),inventory_allocations:can(user,'inventory.view')?db.prepare('SELECT a.*,i.name,i.sku FROM event_inventory_allocations a JOIN inventory_items i ON i.id=a.item_id').all():[],report:eventReport(db,user),registration_notice:'Resident requests and waitlists do not confirm appointments. Confirmation requires an explicit schedule action.'};
 }
 if(method!=='POST')fail('Method not allowed.',405);
 const action=String(d.action||''),now=Date.now();
 if(action==='registration_status'&&d.status==='checked_in')requirePermission(user,'events.checkin');else if(action==='convert')requirePermission(user,'events.convert');else if(action==='assign')requirePermission(user,'events.assign');else requirePermission(user,'events.manage');
 if(action==='save_property'){
  const source=d.property||d,id=source.id||randomUUID();if(source.id&&!db.prepare('SELECT id FROM event_properties WHERE id=?').get(id))fail('Property not found.',404);
  const name=text(source.name,'property name',150,true),address=text(source.address,'property address',250),city=text(source.city,'property city',100),contactName=text(source.contact_name,'property contact',100),email=text(source.contact_email,'property contact email',254),contactPhone=text(source.contact_phone,'property contact phone',40);
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail('Check property contact email.');
  db.prepare('INSERT INTO event_properties(id,name,address,city,contact_name,contact_email,contact_phone,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,address=excluded.address,city=excluded.city,contact_name=excluded.contact_name,contact_email=excluded.contact_email,contact_phone=excluded.contact_phone,updated_at=excluded.updated_at').run(id,name,address,city,contactName,email,contactPhone,now,now);audit('event.property_saved',id);return {ok:true,id};
 }
 if(action==='save_template'){
  const id=d.id||randomUUID();if(d.id&&!db.prepare('SELECT id FROM event_templates WHERE id=?').get(id))fail('Event template not found.',404);
  const name=text(d.name,'event template name',150,true),config=d.config||{};if(!config||typeof config!=='object'||Array.isArray(config)||Object.keys(config).some(key=>!['capacity','waitlist_enabled','price','duration_minutes'].includes(key)))fail('Check event template configuration.');
  if(config.capacity!==undefined)integer(config.capacity,'template capacity',0,10000);if(config.waitlist_enabled!==undefined&&typeof config.waitlist_enabled!=='boolean')fail('Check template waitlist preference.');if(config.price!==undefined&&(!Number.isFinite(config.price)||config.price<0||config.price>10000))fail('Check template resident price.');if(config.duration_minutes!==undefined)integer(config.duration_minutes,'service duration',15,480);
  db.prepare('INSERT INTO event_templates(id,name,config_json,created_at,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,config_json=excluded.config_json,updated_at=excluded.updated_at').run(id,name,JSON.stringify(config),now,now);audit('event.template_saved',id);return {ok:true,id};
 }
 if(action==='save_event'){
  const old=d.id?campaignFor(db,d.id):null,template=d.template_id?db.prepare('SELECT * FROM event_templates WHERE id=?').get(d.template_id):null;
  if(d.template_id&&!template)fail('Event template not found.',404);if(d.property_id&&!db.prepare('SELECT id FROM event_properties WHERE id=?').get(d.property_id))fail('Property not found.',404);
  const defaults=template?parse(template.config_json):{},event=validateApartmentEvent({...defaults,...d.event});checkSlug(db,event,old);
  const status=d.status|| (event.open?'open':'draft');if(!['draft','open','closed','completed','cancelled'].includes(status))fail('Check event lifecycle status.');if(event.open!==(status==='open'))fail('Event public availability must match its lifecycle status.');
  const waitlist=d.waitlist_enabled??defaults.waitlist_enabled??!!old?.waitlist_enabled;if(typeof waitlist!=='boolean')fail('Check event waitlist preference.');
  const start=stamp(d.start_at,'event start',true),end=stamp(d.end_at,'event end',true);if((start===null)!==(end===null)||end!==null&&(end<=start||end-start>DAY))fail('Check event operating window.');
  if(old){if(event.capacity>0&&activeCount(db,old.id)>event.capacity)fail('Capacity cannot be reduced below current resident requests. Resolve registrations first.',409);if(['cancelled','completed'].includes(status)&&db.prepare("SELECT 1 FROM event_registrations WHERE campaign_id=? AND status IN ('pending','accepted','checked_in') LIMIT 1").get(old.id))fail('Resolve active resident registrations before closing this event permanently.',409);}
  const id=old?.id||randomUUID();return transaction(db,()=>{updateEventSetting(db,event);db.prepare('INSERT INTO event_campaigns(id,slug,property_id,template_id,status,waitlist_enabled,start_at,end_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET property_id=excluded.property_id,template_id=excluded.template_id,status=excluded.status,waitlist_enabled=excluded.waitlist_enabled,start_at=excluded.start_at,end_at=excluded.end_at,updated_at=excluded.updated_at').run(id,event.slug,d.property_id||old?.property_id||null,d.template_id||old?.template_id||null,status,waitlist?1:0,start,end,now,now);audit('event.saved',id);return {ok:true,id,slug:event.slug};});
 }
 if(action==='recur'){
  const source=campaignFor(db,d.campaign_id),event=eventForCampaign(db,source),frequency=d.frequency,interval=integer(d.interval_count??1,'recurrence interval',1,52),count=integer(d.occurrences,'recurring occurrences',1,26);
  if(!['weekly','monthly'].includes(frequency))fail('Choose weekly or monthly recurrence.');
  const seriesId=randomUUID(),gap=Math.round((new Date(event.serviceDate+'T12:00:00Z')-new Date(event.deadline+'T12:00:00Z'))/DAY),events=[];
  for(let index=1;index<=count;index++){const date=recurringDate(event.serviceDate,index,frequency,interval),next=validateApartmentEvent({...event,slug:(event.slug.slice(0,68)+'-'+date),serviceDate:date,deadline:datePlus(date,-gap),open:false});checkSlug(db,next,null);events.push(next);}
  return transaction(db,()=>{db.prepare('INSERT INTO event_series(id,source_slug,frequency,interval_count,occurrences,created_at) VALUES(?,?,?,?,?,?)').run(seriesId,source.slug,frequency,interval,count,now);for(const event of events){updateEventSetting(db,event);db.prepare('INSERT INTO event_campaigns(id,slug,property_id,template_id,series_id,status,waitlist_enabled,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)').run(randomUUID(),event.slug,source.property_id,source.template_id,seriesId,'draft',source.waitlist_enabled,now,now);}audit('event.recurrence_created',seriesId);return {ok:true,id:seriesId,events,notice:'Recurring event pages are created as closed drafts. Review dates and open each event explicitly.'};});
 }
 if(action==='registration_status'){
  const registration=registrationFor(db,d.id),campaign=campaignFor(db,registration.campaign_id),event=eventForCampaign(db,campaign),status=String(d.status||'');
  const transitions={pending:['accepted','cancelled'],waitlisted:['pending','accepted','cancelled'],accepted:['checked_in','no_show','cancelled'],checked_in:['completed','cancelled'],no_show:['accepted','cancelled'],completed:[],cancelled:[]};
  if(status===registration.status)return {ok:true,id:registration.id,status,existing:true};if(!transitions[registration.status]?.includes(status))fail('Invalid resident registration transition.',409);
  if(['pending','accepted'].includes(status)&&registration.status==='waitlisted')assertEventCapacity(db,campaign,event,registration.id);
  if(['checked_in','completed'].includes(status)&&!registration.work_order_id)fail('Convert the resident request to a job before check-in or completion.',409);
  const job=registration.work_order_id?db.prepare('SELECT * FROM work_orders WHERE id=?').get(registration.work_order_id):null;
  if(status==='completed'&&job?.status!=='completed')fail('Complete the work order before completing the resident registration.',409);
  if(status==='cancelled'&&job&&db.prepare("SELECT 1 FROM payment_records WHERE invoice_id IN (SELECT id FROM invoices WHERE work_order_id=?) AND status='received'").get(job.id))fail('Resolve the paid job before cancelling this registration.',409);
  return transaction(db,()=>{db.prepare('UPDATE event_registrations SET status=?,updated_at=? WHERE id=?').run(status,now,registration.id);if(status==='cancelled'&&job){db.prepare("UPDATE work_orders SET status='cancelled',updated_at=? WHERE id=?").run(now,job.id);if(job.booking_id)db.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(job.booking_id);}audit('event.registration_'+status,registration.id);return {ok:true,id:registration.id,status,appointment_confirmed:false};});
 }
 if(action==='assign'){
  requirePermission(user,'dispatch.manage');const campaign=campaignFor(db,d.campaign_id),member=db.prepare('SELECT id FROM users WHERE id=? AND active=1').get(String(d.user_id||''));if(!member)fail('Choose an active staff member.');const registration=d.registration_id?registrationFor(db,d.registration_id):null;if(registration&&registration.campaign_id!==campaign.id)fail('Registration belongs to another event.',409);
  return transaction(db,()=>{db.prepare('INSERT OR IGNORE INTO event_staff_assignments(campaign_id,user_id,created_at) VALUES(?,?,?)').run(campaign.id,member.id,now);if(registration){db.prepare('UPDATE event_registrations SET technician_id=?,updated_at=? WHERE id=?').run(member.id,now,registration.id);if(registration.work_order_id)db.prepare('INSERT OR IGNORE INTO job_assignments(id,work_order_id,user_id,created_at) VALUES(?,?,?,?)').run(randomUUID(),registration.work_order_id,member.id,now);}audit('event.technician_assigned',registration?.id||campaign.id);return {ok:true};});
 }
 if(action==='convert'){
  requirePermission(user,'leads.edit');const registration=registrationFor(db,d.id);if(['cancelled','waitlisted'].includes(registration.status))fail('Accept this resident request before converting it to a job.',409);
  if(registration.work_order_id)return {ok:true,id:registration.work_order_id,work_order_id:registration.work_order_id,customer_id:registration.customer_id,existing:true,appointment_confirmed:false};
  const lead=db.prepare('SELECT * FROM leads WHERE id=? AND deleted_at IS NULL').get(registration.lead_id);if(!lead)fail('Restore the service request before converting it.',409);
  const prior=db.prepare('SELECT * FROM work_orders WHERE lead_id=?').get(lead.id);
  if(prior)return transaction(db,()=>{db.prepare('UPDATE event_registrations SET customer_id=?,work_order_id=?,updated_at=? WHERE id=?').run(prior.customer_id,prior.id,now,registration.id);audit('event.existing_job_linked',registration.id);return {ok:true,id:prior.id,work_order_id:prior.id,customer_id:prior.customer_id,existing:true,appointment_confirmed:false};});
  const matches=db.prepare('SELECT * FROM customers').all().filter(c=>phone(c.phone)===phone(lead.phone)&&phone(lead.phone));const active=matches.find(c=>!c.deleted_at&&!c.archived_at);if(!active&&matches.length)fail('Restore the matching customer before converting this resident request.',409);
  const customerId=active?.id||randomUUID(),vehicle=parse(registration.vehicle_json),vehicleId=randomUUID(),jobId=randomUUID(),campaign=campaignFor(db,registration.campaign_id),event=eventForCampaign(db,campaign);
  if(!/^\d{4}$/.test(vehicle.year||'')||!vehicle.make||!vehicle.model)fail('Complete the resident vehicle details before creating a job.');
  return transaction(db,()=>{if(!active)db.prepare('INSERT INTO customers(id,name,email,phone,notes,created_at,updated_at,city) VALUES(?,?,?,?,?,?,?,?)').run(customerId,lead.name,lead.email||'',lead.phone,'Apartment resident request: '+event.name,now,now,event.name);let existingVehicle=db.prepare('SELECT id FROM vehicles WHERE customer_id=? AND year=? AND lower(make)=lower(?) AND lower(model)=lower(?)').get(customerId,vehicle.year,vehicle.make,vehicle.model);if(!existingVehicle){db.prepare('INSERT INTO vehicles(id,customer_id,year,make,model,notes,created_at) VALUES(?,?,?,?,?,?,?)').run(vehicleId,customerId,vehicle.year,vehicle.make,vehicle.model,'From resident registration '+registration.id,now);existingVehicle={id:vehicleId};}db.prepare('INSERT INTO work_orders(id,customer_id,vehicle_id,lead_id,title,status,description,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)').run(jobId,customerId,existingVehicle.id,lead.id,(registration.selection+' — '+lead.name).slice(0,150),'draft','Apartment event: '+event.name+' | Unit '+registration.unit+' | Preferred '+registration.preference,now,now);if(registration.technician_id)db.prepare('INSERT INTO job_assignments(id,work_order_id,user_id,created_at) VALUES(?,?,?,?)').run(randomUUID(),jobId,registration.technician_id,now);db.prepare('UPDATE event_registrations SET customer_id=?,work_order_id=?,updated_at=? WHERE id=?').run(customerId,jobId,now,registration.id);audit('event.job_created',registration.id);return {ok:true,id:jobId,work_order_id:jobId,customer_id:customerId,vehicle_id:existingVehicle.id,existing:false,appointment_confirmed:false};});
 }
 if(action==='schedule'){
  requirePermission(user,'bookings.manage');const registration=registrationFor(db,d.id);if(!['accepted','checked_in'].includes(registration.status)||!registration.work_order_id)fail('Accept and convert this resident request before scheduling it.',409);
  const campaign=campaignFor(db,registration.campaign_id),event=eventForCampaign(db,campaign);if(['cancelled','completed'].includes(campaign.status))fail('This event is closed permanently.',409);
  const start=stamp(d.start_at,'appointment start'),end=stamp(d.end_at,'appointment end');if(start<=0||end<=start||end-start>DAY)fail('Check appointment times.');
  const localDay=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(start));if(localDay!==event.serviceDate)fail('Choose a time on the apartment service date.');if(campaign.start_at!==null&&(start<campaign.start_at||end>campaign.end_at))fail('Appointment falls outside the event operating window.',409);
  const job=db.prepare('SELECT * FROM work_orders WHERE id=?').get(registration.work_order_id);if(['completed','cancelled'].includes(job.status))fail('Reopen the work order before scheduling.',409);
  const prefs=parse(db.prepare("SELECT value FROM settings WHERE key='business_preferences.scheduling'").get()?.value||'{}'),buffer=Number.isSafeInteger(prefs.booking_buffer_minutes)&&prefs.booking_buffer_minutes>=0&&prefs.booking_buffer_minutes<=120?prefs.booking_buffer_minutes*60000:0;
  return transaction(db,()=>{assertScheduleAllowed(db,{workOrderId:job.id,bookingId:job.booking_id||'',start,end});const bookingId=job.booking_id||randomUUID();db.prepare('INSERT INTO bookings(id,title,lead_id,start_at,end_at,kind,status,notes) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET start_at=excluded.start_at,end_at=excluded.end_at,status=excluded.status').run(bookingId,job.title,registration.lead_id,start,end,'job','confirmed','Apartment event '+event.slug);db.prepare("UPDATE work_orders SET booking_id=?,status='scheduled',updated_at=? WHERE id=?").run(bookingId,now,job.id);db.prepare('UPDATE event_registrations SET start_at=?,end_at=?,updated_at=? WHERE id=?').run(start,end,now,registration.id);audit('event.resident_scheduled',registration.id);return {ok:true,id:registration.id,booking_id:bookingId,work_order_id:job.id,appointment_confirmed:true};});
 }
 if(action==='allocate_inventory'){
  requirePermission(user,'inventory.manage');const campaign=campaignFor(db,d.campaign_id);if(['completed','cancelled'].includes(campaign.status))fail('Inventory cannot be allocated to a completed or cancelled event.',409);const quantity=integer(d.quantity,'allocated quantity',0,1000000),itemId=String(d.item_id||'');
  return transaction(db,()=>{const prior=db.prepare('SELECT * FROM event_inventory_allocations WHERE campaign_id=? AND item_id=?').get(campaign.id,itemId),used=prior?.used_quantity||0;if(quantity<used)fail('Allocation cannot be lower than stock already consumed.',409);if(quantity-used>unallocatedInventoryQuantity(db,itemId,campaign.id))fail('Allocation exceeds available unreserved stock.',409);db.prepare('INSERT INTO event_inventory_allocations(campaign_id,item_id,quantity,used_quantity,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(campaign_id,item_id) DO UPDATE SET quantity=excluded.quantity,updated_at=excluded.updated_at').run(campaign.id,itemId,quantity,used,now);audit('event.inventory_allocated',campaign.id);return {ok:true,quantity,remaining:quantity-used};});
 }
 if(action==='consume_inventory'){
  requirePermission(user,'inventory.manage');const registration=registrationFor(db,d.id),quantity=integer(d.quantity,'stock quantity',1,1000000),campaign=campaignFor(db,registration.campaign_id);if(!registration.work_order_id||['waitlisted','cancelled','completed'].includes(registration.status)||['completed','cancelled'].includes(campaign.status))fail('Choose an active resident job for stock usage.',409);
  return transaction(db,()=>{const allocation=db.prepare('SELECT * FROM event_inventory_allocations WHERE campaign_id=? AND item_id=?').get(campaign.id,d.item_id),item=db.prepare('SELECT * FROM inventory_items WHERE id=?').get(String(d.item_id||''));if(!allocation||!item||quantity>allocation.quantity-allocation.used_quantity||quantity>item.quantity)fail('Stock usage exceeds the available event allocation.',409);const usageId=randomUUID();db.prepare('INSERT INTO inventory_usage(id,work_order_id,item_id,quantity,unit_cost_cents,created_at) VALUES(?,?,?,?,?,?)').run(usageId,registration.work_order_id,item.id,quantity,item.unit_cost_cents,now);db.prepare('UPDATE inventory_items SET quantity=quantity-?,updated_at=? WHERE id=?').run(quantity,now,item.id);db.prepare('UPDATE event_inventory_allocations SET used_quantity=used_quantity+?,updated_at=? WHERE campaign_id=? AND item_id=?').run(quantity,now,campaign.id,item.id);db.prepare('INSERT INTO event_inventory_consumptions(id,registration_id,item_id,usage_id,quantity,created_at) VALUES(?,?,?,?,?,?)').run(randomUUID(),registration.id,item.id,usageId,quantity,now);audit('event.inventory_consumed',registration.id);return {ok:true,id:usageId};});
 }
 if(action==='communication_draft'){
  requirePermission(user,'communications.manage');const registration=registrationFor(db,d.id),lead=db.prepare('SELECT * FROM leads WHERE id=?').get(registration.lead_id),channel=d.channel||'email';if(!['email','sms'].includes(channel))fail('Choose an email or SMS draft.');if(!registration.consent_at||!(channel==='email'?lead.email:lead.phone))fail('Resident consent and a contact address are required for this draft.',409);
  const message=text(d.message,'resident message',5000,true),subject=text(d.subject||'Apartment service update','message subject',200,true),key=createHash('sha256').update(registration.id+'\0'+channel+'\0'+subject+'\0'+message).digest('hex');
  return transaction(db,()=>{const prior=db.prepare('SELECT outbox_id FROM event_message_drafts WHERE dedupe_key=?').get(key);if(prior)return {ok:true,id:prior.outbox_id,existing:true,status:'draft',sent:false};const id=randomUUID();db.prepare("INSERT INTO notification_outbox(id,customer_id,channel,template_key,payload_json,status,consent_recorded,created_at,updated_at) VALUES(?,?,?,?,?,'draft',0,?,?)").run(id,registration.customer_id,channel,'apartment_event_update',JSON.stringify({message,subject,event_id:registration.campaign_id,registration_id:registration.id,consent_source:'Resident request for coordination only; verify recipient and consent before any future delivery.'}),now,now);db.prepare('INSERT INTO event_message_drafts(id,campaign_id,registration_id,outbox_id,dedupe_key,created_at) VALUES(?,?,?,?,?,?)').run(randomUUID(),registration.campaign_id,registration.id,id,key,now);audit('event.communication_drafted',registration.id);return {ok:true,id,status:'draft',sent:false};});
 }
 fail('Unknown apartment event action.');
}

export function anonymizeEventResident(db,{customer_id,lead_ids=[]}={}){
 if(!existsTable(db,'event_registrations'))return {count:0};
 const clauses=[],params=[];if(customer_id){clauses.push('customer_id=?');params.push(customer_id);}const ids=[...new Set(lead_ids.filter(id=>typeof id==='string'))];if(ids.length){clauses.push('lead_id IN ('+ids.map(()=>'?').join(',')+')');params.push(...ids);}if(!clauses.length)return {count:0};
 const rows=db.prepare('SELECT id FROM event_registrations WHERE '+clauses.join(' OR ')).all(...params);const stmt=db.prepare("UPDATE event_registrations SET unit='',phone_normalized='',vehicle_json='{}',fingerprint=?,preference='No preference',updated_at=? WHERE id=?");for(const row of rows)stmt.run('anonymized-'+row.id,Date.now(),row.id);return {count:rows.length};
}
export function handleCommercialEventsAPI(context){if(context.route==='catalogue')return catalogueAPI(context);if(context.route==='event-operations')return eventsAPI(context);return undefined;}
