import {buildSquarePosLinks} from './square-pos.mjs';
import {actionPage} from './action-pages.mjs';
import {platformMethods} from './platform.mjs';
import {getInvoiceDocument,getCreditNoteDocument} from './financial-documents.mjs';
import {startBackupScheduler} from './data-protection.mjs';
import {acceptStaffInvitation,canAccessWorkOrder} from './governance.mjs';
import {registerEventRequest,syncApartmentEventOperations} from './commercial-events.mjs';
import {recordAdminNotification} from './admin-notifications.mjs';
import {submitVerifiedReview,resolveBlogRedirect,recordArticleView} from './growth.mjs';
import {verifyIntegrationWebhook} from './automation-platform.mjs';
import {apartmentPage,eventFor,eventOpen,validateApartmentRequest} from './apartment-events.mjs';
import {vehicleCatalog} from './vehicle-catalog.mjs';
import {createServer} from 'node:http';import {readFileSync,existsSync} from 'node:fs';import path from 'node:path';
import {config as defaults,checkConfig} from './config.mjs';import {openDatabase} from './db.mjs';import {publicPage,loginPage,adminPage,notFound,esc,publicPaths,articlePage} from './pages.mjs';import {verifyPassword,createSession,sessionKey,tokenFrom,rateLimit,sameOrigin,readJson,validateLead,validatePartialLead,digest,currentUser,verifySecondFactor} from './security.mjs';import {adminAPI} from './admin-api.mjs';import {invoicePdf} from './invoice-pdf.mjs';import {can} from './permissions.mjs';import {settings} from './settings.mjs';import {publicPost} from './content.mjs';
export function createApp({db=openDatabase(),config=defaults}={}){
const invoiceCacheDays=()=>{try{const raw=JSON.parse(db.prepare("SELECT value FROM settings WHERE key='business_preferences.documents'").get()?.value||'{}');return [1,7,30,90].includes(raw.invoice_pdf_cache_days)?raw.invoice_pdf_cache_days:30;}catch{return 30;}};
const pruneInvoiceCache=()=>{const now=Date.now(),cutoff=now-invoiceCacheDays()*86400000;return db.prepare('DELETE FROM invoice_pdf_cache WHERE expires_at<=? OR created_at<=?').run(now,cutoff);};
pruneInvoiceCache();
const pruneTimer=setInterval(pruneInvoiceCache,3600000);pruneTimer.unref();
if(config.passwordHash){const boot=db.prepare("SELECT value FROM settings WHERE key='bootstrapHash'").get();if(!boot||JSON.parse(boot.value)!==config.passwordHash){db.prepare("INSERT INTO users(id,username,name,password_hash,is_owner,created_at) VALUES('owner','owner','FxMyRide',?,1,?) ON CONFLICT(id) DO UPDATE SET password_hash=excluded.password_hash,active=1").run(config.passwordHash,Date.now());db.prepare("INSERT INTO settings VALUES('bootstrapHash',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(config.passwordHash));db.prepare("DELETE FROM sessions WHERE user_id='owner'").run();}}
const send=(res,status,data,type='application/json',extra={})=>{res.writeHead(status,{'Content-Type':type+(Buffer.isBuffer(data)?'':'; charset=utf-8'),'Cache-Control':'no-store',...extra});res.end(type==='application/json'?JSON.stringify(data):data);};
const cookie=(token,clear=false)=>`fx_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${clear?0:43200}${config.production?'; Secure':''}`;
const metric=event=>db.prepare('INSERT INTO metrics VALUES(?,?,1) ON CONFLICT(day,event) DO UPDATE SET count=count+1').run(new Date().toISOString().slice(0,10),event);
const externalActions=config.production&&process.env.EXTERNAL_ACTIONS_AUTHORIZED==='true';
const notify=async lead=>{if(!externalActions||!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)return;let state='failed';try{const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'fxmyride-'+lead.id},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[process.env.NOTIFICATION_EMAIL||settings(db).email],subject:'New FxMyRide callback: '+lead.service,text:`Name: ${lead.name}\nPhone: ${lead.phone}\nService: ${lead.service}\nCity: ${lead.city}\nEmail: ${lead.email||'(not provided)'}\nDetails: ${JSON.stringify(lead.details,null,2)}\nDashboard: ${config.url}/admin`}),signal:AbortSignal.timeout(8000)});state=r.ok?'sent':'failed';}catch{}try{db.prepare('UPDATE leads SET notification=? WHERE id=?').run(state,lead.id);}catch{}};
const server=createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https://cdn.simpleicons.org; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'");if(config.production)res.setHeader('Strict-Transport-Security','max-age=31536000');
try{const url=new URL(req.url,'http://local'),route=url.pathname;if(/^\/api\/integrations\/webhook\/[a-z]+$/.test(route)&&req.method==='POST'){
 let length=0;const chunks=[];for await(const chunk of req){length+=chunk.length;if(length>1048576)return send(res,413,{error:'Request is too large.'});chunks.push(chunk);}
 return send(res,200,verifyIntegrationWebhook(db,route.split('/').pop(),{rawBody:Buffer.concat(chunks),timestamp:req.headers['x-fx-timestamp'],signature:req.headers['x-fx-signature']},config));
}
const mutation=['POST','PATCH','DELETE','PUT'].includes(req.method);if(mutation&&!sameOrigin(req,config))return send(res,403,{error:'Submit from this website. Refresh and try again.'});let ip=req.socket.remoteAddress||'unknown';if(config.trustProxy&&config.trustedProxyIps.includes(ip)&&req.headers['x-forwarded-for'])ip=String(req.headers['x-forwarded-for']).split(',')[0].trim();
if(route==='/health'&&req.method==='GET'){db.prepare('SELECT 1').get();return send(res,200,{ok:true});}
if(route==='/api/vehicle-catalog'&&req.method==='GET'){try{return send(res,200,await vehicleCatalog(url.searchParams));}catch(e){return send(res,e.status||503,{error:e.status?e.message:'Vehicle suggestions are temporarily unavailable. You can enter your vehicle manually.'});}}

const assets={'/customer-create-flow.js':['customer-create-flow.js','application/javascript'],'/customer-create-flow.css':['customer-create-flow.css','text/css'],'/admin-login.css':['admin-login.css','text/css'],'/admin-notifications.js':['admin-notifications.js','application/javascript'],'/admin-notifications.css':['admin-notifications.css','text/css'],'/booking-workflow.js':['booking-workflow.js','application/javascript'],'/booking-workflow.css':['booking-workflow.css','text/css'],'/admin-sw.js':['admin-sw.js','application/javascript'],'/admin.webmanifest':['admin.webmanifest','application/manifest+json'],'/admin-batch3.js':['admin-batch3.js','application/javascript'],'/admin-batch3.css':['admin-batch3.css','text/css'],'/admin-batch2.js':['admin-batch2.js','application/javascript'],'/admin-batch2.css':['admin-batch2.css','text/css'],'/admin-batch1.js':['admin-batch1.js','application/javascript'],'/fx-global-search.css':['fx-global-search.css','text/css'],'/business-controls-ux.css':['business-controls-ux.css','text/css'],'/admin-command.css':['admin-command.css','text/css'],'/business-manager.js':['business-manager.js','application/javascript'],'/business-manager.css':['business-manager.css','text/css'],'/business-controls-experience.js':['business-controls-experience.js','application/javascript'],'/business-controls-experience.css':['business-controls-experience.css','text/css'],'/business-controls-widgets.js':['business-controls-widgets.js','application/javascript'],'/account-actions.js':['account-actions.js','application/javascript'],'/apartment-event.css':['apartment-event.css','text/css'],'/apartment-event.js':['apartment-event.js','application/javascript'],'/premium.css':['premium.css','text/css'],'/operations.css':['operations.css','text/css'],'/invoice.css':['invoice.css','text/css'],'/style.css':['style.css','text/css'],'/vehicle-picker.js':['vehicle-picker.js','application/javascript'],'/vehicle-search.js':['vehicle-search.js','application/javascript'],'/vehicle-search.css':['vehicle-search.css','text/css'],'/site.js':['site.js','application/javascript'],'/admin.js':['admin.js','application/javascript'],'/favicon.svg':['favicon.svg','image/svg+xml'],'/logo-black.svg':['logo-black.svg','image/svg+xml'],'/logo-black-caption.svg':['logo-black-caption.svg','image/svg+xml'],'/logo-white.svg':['logo-white.svg','image/svg+xml'],'/logo-white-caption.svg':['logo-white-caption.svg','image/svg+xml']};if(assets[route]&&req.method==='GET'){const [f,t]=assets[route];return send(res,200,readFileSync(new URL('../public/'+f,import.meta.url)),t,{'Cache-Control':['/admin.js','/admin-notifications.js','/admin-notifications.css','/admin-sw.js','/admin.webmanifest'].includes(route)?'no-store, max-age=0':'public, max-age=300'});}
if(/^\/uploads\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(route)&&req.method==='GET'){const f=path.join(config.dataDir,route.slice(1));if(existsSync(f))return send(res,200,readFileSync(f),route.endsWith('.jpg')?'image/jpeg':'image/'+route.split('.').pop(),{'Cache-Control':'public, max-age=31536000, immutable'});return send(res,404,'Not found','text/plain');}
if(req.method==='GET'&&/^\/(review|staff-invitation)\/[a-f0-9]{64}$/.test(route))return send(res,200,actionPage(route.startsWith('/review/')?'review':'invitation'),'text/html',{'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex,nofollow'});
if(route==='/robots.txt'&&req.method==='GET')return send(res,200,`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${config.url}/sitemap.xml\n`,'text/plain');
if(route==='/sitemap.xml'&&req.method==='GET'){const posts=db.prepare('SELECT * FROM posts').all().filter(p=>publicPost(p));return send(res,200,'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+publicPaths.map(p=>`<url><loc>${esc(config.url+p)}</loc></url>`).join('')+posts.map(p=>`<url><loc>${esc(config.url+'/blog/'+p.slug)}</loc><lastmod>${new Date(p.updated_at).toISOString()}</lastmod></url>`).join('')+'</urlset>','application/xml');}
if(route==='/api/login'&&req.method==='POST'){
 if(!config.passwordHash||!config.sessionSecret)return send(res,503,{error:'Run npm run setup first, then restart.'});
 const d=await readJson(req),identifier=String(d.username||'').trim().toLowerCase();
 if(identifier.length>254)return send(res,401,{error:'Check your username or email and password.'});
 if(!rateLimit(db,'login-ip:'+digest(ip),12,900)||!rateLimit(db,'login-user:'+digest(identifier),8,900))return send(res,429,{error:'Too many attempts. Wait 15 minutes.'});
 const u=db.prepare("SELECT * FROM users WHERE active=1 AND (username=? OR (email!='' AND lower(email)=?)) LIMIT 1").get(identifier,identifier);
 if(!u||!verifyPassword(d.password,u.password_hash)||!verifySecondFactor(db,u,d.code))return send(res,401,{error:'Check your username or email, password and authenticator code.'});
 const token=createSession(db,config.sessionSecret,u.id,{userAgent:req.headers['user-agent'],ip});
 return send(res,200,{ok:true},'application/json',{'Set-Cookie':cookie(token)});
}
if(route==='/api/staff-invitations/accept'&&req.method==='POST'){
 if(!rateLimit(db,'invite:'+digest(ip),8,900))return send(res,429,{error:'Too many attempts. Try again later.'});
 return send(res,200,acceptStaffInvitation(db,await readJson(req)));
}
if(route==='/api/reviews/submit'&&req.method==='POST'){
 if(!rateLimit(db,'review:'+digest(ip),6,3600))return send(res,429,{error:'Too many submissions. Try again later.'});
 const data=await readJson(req);return send(res,201,submitVerifiedReview(db,data.token,data,{networkHash:digest(ip)}));
}
if(route==='/api/logout'&&req.method==='POST'){db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sessionKey(tokenFrom(req),config.sessionSecret));return send(res,200,{ok:true},'application/json',{'Set-Cookie':cookie('',true)});}
if(route==='/api/leads/partial'&&req.method==='POST'){
let d;try{d=validatePartialLead(await readJson(req));}catch(e){return send(res,e.status||400,{error:e.message});}
if(!rateLimit(db,'draft:'+digest(ip),30,3600))return send(res,429,{error:'Too many requests. Please try again later.'});
const existing=db.prepare('SELECT id,status,phone FROM leads WHERE id=?').get(d.id);
if(existing){if(existing.phone!==d.phone)return send(res,409,{error:'This enquiry belongs to another phone number. Refresh and try again.'});if(existing.status==='incomplete')db.prepare('UPDATE leads SET name=?,email=?,service=?,city=?,details=? WHERE id=?').run(d.name,d.email,d.service,d.city,JSON.stringify(d.email?{email:d.email}:{}),d.id);}
else db.prepare("INSERT INTO leads(id,name,phone,email,service,city,status,created_at,details) VALUES(?,?,?,?,?,?,'incomplete',?,?)").run(d.id,d.name,d.phone,d.email,d.service,d.city,Date.now(),JSON.stringify(d.email?{email:d.email}:{}));
return send(res,200,{ok:true,reference:d.id});
}
if(route==='/api/leads'&&req.method==='POST'){
let d;try{d=validateLead(await readJson(req));}catch(e){return send(res,e.status||400,{error:e.message});}
if(!rateLimit(db,'lead:'+digest(ip),8,3600))return send(res,429,{error:'Too many requests. Please try again later or email us.'});
const existing=db.prepare('SELECT id,status,phone FROM leads WHERE id=?').get(d.id);
if(existing&&existing.phone!==d.phone)return send(res,409,{error:'Phone number changed. Refresh and try again.'});
if(existing&&existing.status!=='incomplete')return send(res,200,{ok:true,reference:d.id});
const notification=externalActions&&process.env.RESEND_API_KEY&&process.env.EMAIL_FROM?'pending':'not_configured';
if(existing){db.prepare("UPDATE leads SET name=?,phone=?,email=?,service=?,city=?,status='new',details=?,notification=? WHERE id=?").run(d.name,d.phone,d.email,d.service,d.city,JSON.stringify({...d.details,...(d.email?{email:d.email}:{})}),notification,d.id);}
else db.prepare('INSERT INTO leads(id,name,phone,email,service,city,created_at,notification,details) VALUES(?,?,?,?,?,?,?,?,?)').run(d.id,d.name,d.phone,d.email,d.service,d.city,Date.now(),notification,JSON.stringify({...d.details,...(d.email?{email:d.email}:{})}));
metric('callback_requests');
if(!(externalActions&&process.env.EMAIL_ALERTS_ENABLED==='true'&&process.env.RESEND_API_KEY&&process.env.EMAIL_FROM&&process.env.NOTIFICATION_EMAIL))void notify(d);
void recordAdminNotification(db,config,{kind:'request',...d,details:JSON.stringify(d.details||{})}).catch(()=>{});
return send(res,201,{ok:true,reference:d.id});
}
if(route==='/api/apartment-requests'&&req.method==='POST'){
 if(!rateLimit(db,'apartment:'+digest(ip),6,3600))return send(res,429,{error:'Too many requests. Please contact us if you need assistance.'});
 let d;try{d=validateApartmentRequest(await readJson(req));}catch(e){return send(res,400,{error:e.message});}
 const event=eventFor(db,d.slug);if(!event)return send(res,404,{error:'This event is unavailable.'});
 if(!eventOpen(db,event))return send(res,409,{error:'Requests for this event are currently closed.'});
 const existing=db.prepare('SELECT id,status FROM leads WHERE id=?').get(d.id);
 if(existing)return send(res,200,{ok:true,reference:d.id});
 const recent=db.prepare("SELECT details FROM leads WHERE service='Tire' AND phone=? AND created_at>?").all(d.phone,Date.now()-10*60*1000);
 if(recent.some(row=>{try{const details=JSON.parse(row.details);return details['apartment-slug']===event.slug&&details.unit===d.unit;}catch{return false;}}))return send(res,409,{error:'We recently received a request from this phone number for this resident service. Please contact us if you need to change it.'});
 const choices={'on-rim':'On-rim changeover (4 tires)','off-rim':'Off-rim changeover — quote required','new-tires':'New winter tires + installation — quote required','unsure':'Not sure — contact requested'};
 const details={'apartment':event.name,'apartment-slug':event.slug,'event-date':event.serviceDate,'resident-price':event.price,'unit':d.unit,'vehicle-year':d.year,'vehicle-make':d.make,'vehicle-model':d.model,'tire-service':choices[d.choice],'tire-size':d.tireSize,'preferred-time':d.preference,'notes':d.notes,'request-type':'Apartment event — not confirmed'};
 const notification=externalActions&&process.env.RESEND_API_KEY&&process.env.EMAIL_FROM?'pending':'not_configured';
 let registration;db.exec('SAVEPOINT resident_request');
 try{
 db.prepare("INSERT INTO leads(id,name,phone,email,service,city,created_at,notification,details) VALUES(?,?,?,?,?,?,?,?,?)").run(d.id,d.name,d.phone,d.email,'Tire',event.name,Date.now(),notification,JSON.stringify(details));
 registration=registerEventRequest(db,event,d,{leadId:d.id});db.exec('RELEASE resident_request');
 }catch(error){db.exec('ROLLBACK TO resident_request; RELEASE resident_request');throw error;}

 metric('apartment_requests');
if(!(externalActions&&process.env.EMAIL_ALERTS_ENABLED==='true'&&process.env.RESEND_API_KEY&&process.env.EMAIL_FROM&&process.env.NOTIFICATION_EMAIL))void notify({id:d.id,name:d.name,phone:d.phone,email:d.email,service:'Tire service day — '+event.name,city:event.name,details});
void recordAdminNotification(db,config,{kind:'request',id:d.id,name:d.name,phone:d.phone,email:d.email,service:'Tire service day — '+event.name,city:event.name,details:JSON.stringify(details)}).catch(()=>{});
 return send(res,201,{ok:true,reference:d.id,registration_id:registration.id,status:registration.status,appointment_confirmed:false});
}
if(route==='/api/event'&&req.method==='POST'){if(!rateLimit(db,'event:'+digest(ip),20,3600))return send(res,429,{error:'Rate limit.'});const d=await readJson(req);if(d.event==='phone_click')metric('phone_clicks');return send(res,200,{ok:true});}
if(route==='/square-pos-return'&&req.method==='GET'){
 return send(res,200,'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Square return · FxMyRide</title></head><body style="font:16px system-ui;max-width:34rem;margin:5rem auto;padding:1.25rem"><h1>Returned from Square</h1><p>Do not assume payment is complete from this return page. Verify the transaction in Square before recording a payment in FxMyRide.</p><p>For canceled or offline payments, check their final status in Square.</p><p><a href="/admin">Return to FxMyRide dashboard</a></p></body></html>','text/html',{'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex,nofollow','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none' "});
}
const user=currentUser(db,req,config.sessionSecret);
if(route==='/api/admin/square-pos'&&req.method==='GET'){
 if(!user)return send(res,401,{error:'Please sign in again.'});
 if(!can(user,'finance.view'))return send(res,403,{error:'You do not have access to invoices.'});
 const invoiceId=url.searchParams.get('invoice_id');
 if(!invoiceId||!/^[a-f0-9-]{36}$/i.test(invoiceId))return send(res,400,{error:'Choose a valid invoice.'});
 const invoice=db.prepare('SELECT id,work_order_id,total_cents,status,currency FROM invoices WHERE id=?').get(invoiceId);
 if(!invoice||invoice.status==='void')return send(res,404,{error:'Choose an active invoice.'});
 if(!canAccessWorkOrder(db,user,invoice.work_order_id))return send(res,403,{error:'Invoice is outside your assigned work.'});
 const paid=db.prepare("SELECT COALESCE(SUM(amount_cents),0) AS amount FROM payment_records WHERE invoice_id=? AND status='received'").get(invoice.id).amount;
 const outstanding=invoice.total_cents-paid;
 if(!Number.isSafeInteger(outstanding)||outstanding<=0||invoice.currency!=='CAD')return send(res,409,{error:'There is no eligible CAD balance to collect.'});
 if(process.env.SQUARE_POS_HANDOFF_ENABLED!=='true')return send(res,200,{available:false,reason:'Square handoff is off by default. Configure a Square POS application ID and registered HTTPS callback before enabling.'});
 if(!config.url.startsWith('https://'))return send(res,200,{available:false,reason:'Square handoff needs an HTTPS development or staging site. Your local Wi-Fi HTTP address cannot be the registered Square callback.'});
 const callbackUrl=process.env.SQUARE_POS_WEB_CALLBACK_URL||'';
 let links;
 try{if(new URL(callbackUrl).origin!==new URL(config.url).origin)throw Error('Square callback origin must match SITE_URL.');links=buildSquarePosLinks({clientId:process.env.SQUARE_POS_APP_ID||'',callbackUrl,amountCents:outstanding,invoiceId:invoice.id});}
 catch(error){return send(res,200,{available:false,reason:error.message});}
 return send(res,200,{available:true,amount_cents:outstanding,currency:'CAD',...links,warning:'Square app opens on this phone. Return does not verify payment; check Square before recording it.'});
}

if(route==='/api/admin/credit-note-pdf'&&req.method==='GET'){
 if(!user)return send(res,401,{error:'Please sign in again.'});
 if(!can(user,'finance.view')||!can(user,'documents.view'))return send(res,403,{error:'Permission denied.'});
 const id=url.searchParams.get('id');
 if(!id||!/^[a-f0-9-]{36}$/i.test(id))return send(res,400,{error:'Invalid credit note ID.'});
 const credit=db.prepare('SELECT i.work_order_id FROM financial_credit_notes c JOIN invoices i ON i.id=c.invoice_id WHERE c.id=?').get(id);
 if(!credit)return send(res,404,{error:'Credit note not found.'});
 if(!canAccessWorkOrder(db,user,credit.work_order_id))return send(res,403,{error:'This record is outside your assigned work.'});
 const download=url.searchParams.get('download')==='1';
 const document=getCreditNoteDocument(db,id,{userId:user.id,download});
 return send(res,200,document.pdf,'application/pdf',{'Content-Disposition':(download?'attachment':'inline')+'; filename="'+document.filename+'"'});
}
if(route==='/api/admin/invoice-pdf'&&req.method==='GET'){
 if(!user)return send(res,401,{error:'Please sign in again.'});
 if(!can(user,'finance.view'))return send(res,403,{error:'Permission denied.'});
 const id=url.searchParams.get('id');
 if(!id||!/^[a-f0-9-]{36}$/i.test(id))return send(res,400,{error:'Invalid invoice ID.'});
 const invoice=db.prepare('SELECT work_order_id FROM invoices WHERE id=?').get(id);
 if(invoice&&!canAccessWorkOrder(db,user,invoice.work_order_id))return send(res,403,{error:'This record is outside your assigned work.'});
 const download=url.searchParams.get('download')==='1';
 const document=getInvoiceDocument(db,id,{userId:user.id,download,brandCopy:url.searchParams.get('brand_copy')==='1',original:url.searchParams.get('original')==='1'});
 return send(res,200,document.pdf,'application/pdf',{'Content-Disposition':(download?'attachment':'inline')+'; filename="'+document.filename+'"'});
}
if(route.startsWith('/api/admin/')){if(!user)return send(res,401,{error:'Please sign in again.'});const name=route.slice(11);const methods={...platformMethods,'message-templates':['GET','POST'],operations:['GET','POST'],finance:['GET','POST'],crm:['GET','POST'],me:['GET'],leads:['GET','POST','PATCH'],metrics:['GET'],bookings:['GET','POST','PATCH'],posts:['GET','POST','PATCH'],revisions:['GET'],media:['GET','POST'],reviews:['GET','POST','PATCH'],settings:['GET','PATCH'],'business-preferences':['GET','POST'],'apartment-events':['GET','PATCH'],services:['GET','PATCH'],users:['GET','POST','PATCH'],account:['POST'],audit:['GET'],export:['GET']};if(!methods[name]?.includes(req.method))return send(res,405,{error:'Method not allowed.'});const d=mutation?await readJson(req,name==='media'?4300000:100000):{};const result=await adminAPI(db,user,name,req.method,d,url.searchParams,config);
if(name==='staff-invitations'&&result?.ok&&d.action==='create'&&d.delivery_mode==='email'){
 const secureOrigin=(()=>{try{return new URL(config.url).protocol==='https:';}catch{return false;}})();
 const deliverable=externalActions&&secureOrigin&&process.env.STAFF_INVITE_EMAIL_ENABLED==='true'&&process.env.RESEND_API_KEY&&process.env.EMAIL_FROM;
 if(!deliverable)result.delivery='not_configured';
 else{
  const recipient=db.prepare('SELECT email,expires_at FROM staff_invitations WHERE id=?').get(result.id);
  if(!recipient?.email)result.delivery='failed';
  else{
   try{
    const link=new URL('/staff-invitation/'+result.token,config.url).href;
    const response=await fetch('https://api.resend.com/emails',{
     method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'fxmyride-staff-invite-'+result.id},
     body:JSON.stringify({from:process.env.EMAIL_FROM,to:[recipient.email],subject:'FxMyRide staff invitation',
      text:'You have been invited to FxMyRide. Use this private one-time HTTPS invitation link before '+new Date(recipient.expires_at).toISOString()+':\n'+link+'\nDo not share it.'}),
     signal:AbortSignal.timeout(8000)
    });
    result.delivery=response.ok?'sent':'failed';
   }catch{result.delivery='failed';}
  }
 }
 db.prepare('INSERT INTO audit(user_id,action,target,created_at) VALUES(?,?,?,?)').run(user.id,'staff.invitation.email.'+result.delivery,result.id,Date.now());
}
if(name==='crm'&&result?.ok&&((d.action==='customer'&&!d.id)||(d.action==='create_customer_from_request'&&!result.existing))){
 const id=result.customer_id||result.id;
 const customer=db.prepare('SELECT id,name,phone,email,city,notes FROM customers WHERE id=?').get(id);
 if(customer)void recordAdminNotification(db,config,{kind:'customer',...customer,service:'New customer profile',details:customer.notes}).catch(()=>{});
}
if(name==='export'&&url.searchParams.get('type')==='csv'){const cols=['id','name','phone','email','service','city','status','notes','details','follow_up_at','created_at'];const cell=x=>'"'+String(x??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';return send(res,200,[cols.join(','),...(result.leads||[]).map(r=>cols.map(c=>cell(r[c])).join(','))].join('\r\n'),'text/csv',{'Content-Disposition':'attachment; filename="fxmyride-leads.csv"'});}return send(res,200,result,'application/json',name==='export'?{'Content-Disposition':'attachment; filename="fxmyride-export.json"'}:{});}
if(route.startsWith('/admin/preview/')&&req.method==='GET'){const p=db.prepare('SELECT * FROM posts WHERE id=?').get(route.slice(15));if(!user||!p||!(can(user,'posts.editAll')||can(user,'posts.publish')||(p.author_id===user.id&&(can(user,'posts.editOwn')||can(user,'posts.create')))))return send(res,403,'Not authorised','text/plain');return send(res,200,articlePage(p,settings(db),true),'text/html',{'X-Robots-Tag':'noindex, nofollow'});}
if(route==='/admin'&&req.method==='GET')return send(res,200,user?adminPage(settings(db)):loginPage('',settings(db)),'text/html',{'X-Robots-Tag':'noindex, nofollow'});
if(req.method==='GET'&&route==='/collegeview-commons'&&eventFor(db,'cvc'))return send(res,302,'','text/plain',{'Location':'/cvc','Cache-Control':'no-store'});
if(req.method==='GET'&&route.startsWith('/')&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(route.slice(1))){const event=eventFor(db,route.slice(1));if(event)return send(res,200,apartmentPage(event,eventOpen(db,event)),'text/html',{'X-Robots-Tag':'noindex,follow'});}
if(req.method==='GET'&&route.startsWith('/blog/')){const redirect=resolveBlogRedirect(db,route);if(redirect)return send(res,301,'','text/plain',{'Location':redirect});recordArticleView(db,route.slice(6));}
if(req.method==='GET'){const page=publicPage(route,db);return send(res,page?200:404,page||notFound(),'text/html');}return send(res,405,{error:'Method not allowed.'});
}catch(e){console.error('Request failed:',e.message);if(!res.headersSent)send(res,e.status||400,{error:e.status||e.message.match(/^(Enter|Use|Write|Check|Invalid|A new|That|This|Keep|Choose|Add|Replace|Complete|Your|Owner|No |You |Two|Authenticator|Unknown|Image|Article|Username)/)?e.message:'Unable to complete the request. Check the fields or server log.'});else res.end();}});server.requestTimeout=20000;server.headersTimeout=25000;const stopBackups=startBackupScheduler({db,config});server.on('close',()=>{clearInterval(pruneTimer);stopBackups();db.close();});return server;}
export {checkConfig};
