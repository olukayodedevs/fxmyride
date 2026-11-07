import {randomBytes,scryptSync,timingSafeEqual,createHmac,createHash} from 'node:crypto';
export const digest=s=>createHash('sha256').update(s).digest('hex');
export function verifyPassword(password,stored){if(typeof password!=='string'||password.length>256||typeof stored!=='string')return false;const [salt,hash]=stored.split(':');if(!/^[a-f0-9]{32}$/.test(salt)||!/^[a-f0-9]{128}$/.test(hash))return false;try{return timingSafeEqual(scryptSync(password,salt,64),Buffer.from(hash,'hex'));}catch{return false;}}
export function sessionKey(token,secret){return createHmac('sha256',secret).update(token).digest('hex');}
function sessionHours(db){try{const hours=JSON.parse(db.prepare("SELECT value FROM settings WHERE key='business_preferences.security'").get()?.value||'{}').session_hours;return [1,4,8,12].includes(hours)?hours:12;}catch{return 12;}}
// Device details come from request metadata, never from untrusted location claims.
// We do not infer a city from an IP address or keep full IP addresses in sessions.
export function describeSessionDevice(userAgent='',ip=''){
 const ua=String(userAgent||'').slice(0,600).toLowerCase();
 const kind=/iphone|ipod|android.+mobile|windows phone/.test(ua)?'phone':/ipad|android/.test(ua)?'tablet':'computer';
 const device=/iphone/.test(ua)?'iPhone':/ipad/.test(ua)?'iPad':/android/.test(ua)?'Android device':/windows/.test(ua)?'Windows computer':/macintosh|mac os/.test(ua)?'Mac':/linux/.test(ua)?'Linux computer':'Unrecognized device';
 const browser=/edg\/|edgios\//.test(ua)?'Edge':/crios\/|chrome\//.test(ua)?'Chrome':/fxios\/|firefox\//.test(ua)?'Firefox':/safari\//.test(ua)?'Safari':'Browser';
 const address=String(ip||'').replace(/^::ffff:/,'');
 const local=/^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|::1$)/.test(address);
 return {device_name:device+' · '+browser,device_kind:kind,location_label:local?'Local network · city unavailable':'Location unavailable'};
}
export function createSession(db,secret,userId='owner',context={}){
 const now=Date.now();db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(now);
 const token=randomBytes(32).toString('hex'),expiry=now+sessionHours(db)*3600000;
 const columns=new Set(db.prepare('PRAGMA table_info(sessions)').all().map(c=>c.name));
 if(columns.has('created_at')){
  const id=randomBytes(16).toString('hex'),meta=describeSessionDevice(context.userAgent,context.ip);
  if(columns.has('device_name'))db.prepare('INSERT INTO sessions(token_hash,expires_at,user_id,id,created_at,device_name,device_kind,location_label) VALUES(?,?,?,?,?,?,?,?)').run(sessionKey(token,secret),expiry,userId,id,now,meta.device_name,meta.device_kind,meta.location_label);
  else db.prepare('INSERT INTO sessions(token_hash,expires_at,user_id,id,created_at) VALUES(?,?,?,?,?)').run(sessionKey(token,secret),expiry,userId,id,now);
 }else db.prepare('INSERT INTO sessions(token_hash,expires_at,user_id) VALUES(?,?,?)').run(sessionKey(token,secret),expiry,userId);
 return token;
}
export function tokenFrom(req){const value=(req.headers.cookie||'').split(';').find(x=>x.trim().startsWith('fx_session='));return value?value.trim().slice(11):'';}
export function authenticated(db,req,secret){return !!currentUser(db,req,secret);}
export function rateLimit(db,key,max,seconds){const now=Date.now();const existing=db.prepare('SELECT count,expires_at FROM limits WHERE key=?').get(key);if(!existing||existing.expires_at<=now)db.prepare('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=1,expires_at=excluded.expires_at').run(key,now+seconds*1000);else db.prepare('UPDATE limits SET count=count+1 WHERE key=?').run(key);db.prepare('DELETE FROM limits WHERE expires_at < ?').run(now);return !existing||existing.expires_at<=now||existing.count<max;}
export function sameOrigin(req,config){const origin=req.headers.origin;if(!origin)return false;if(config.production)return origin===config.url;try{const u=new URL(origin);if(u.protocol!=='http:')return false;const host=String(req.headers.host||'').toLowerCase();if(u.host.toLowerCase()!==host)return false;return ['localhost','127.0.0.1','[::1]'].includes(u.hostname)||/^192\.168\.(?:\d{1,3}\.)\d{1,3}$/.test(u.hostname)||/^10\.(?:\d{1,3}\.){3}$/.test(u.hostname)||/^172\.(?:1[6-9]|2\d|3[01])\.(?:\d{1,3}\.){2}$/.test(u.hostname);}catch{return false;}}
export async function readJson(req,maxBytes=65000){let text='';for await(const chunk of req){text+=chunk;if(Buffer.byteLength(text)>maxBytes)throw Object.assign(Error('Request is too large.'),{status:413});}try{return JSON.parse(text);}catch{throw Object.assign(Error('Invalid request format.'),{status:400});}}
function validateContact(d){
if(!d||typeof d!=='object'||Array.isArray(d))throw Error('Please complete the form.');
const name=String(d.name||'').trim(),phone=String(d.phone||'').trim(),digits=phone.replace(/\D/g,''),email=String(d.email||'').trim().toLowerCase(),city=String(d.city||'').trim();
if(name.length>100||(name.length>0&&name.length<2))throw Error('Enter a name of at least 2 characters, or leave it blank.');
if(phone.length>30||!(digits.length===10||(digits.length===11&&digits.startsWith('1'))))throw Error('Enter a valid 10-digit phone number.');
if(email&&(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))throw Error('Enter a valid email address, or leave it blank.');
if(city.length>100)throw Error('City or town is too long.');
const aliases={'Tire services':'Tire','Oil changes':'Oil Change','Battery assistance':'Battery'};
const service=aliases[d.service]||d.service;
if(!['Tire','Oil Change','Battery'].includes(service))throw Error('Choose a service.');
if(d.website)throw Error('Unable to submit.');
if(typeof d.id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(d.id))throw Error('Refresh the page and try again.');
return {id:d.id,name,phone,email,service,city};
}
// Incomplete enquiries may only be saved if a client explicitly opts in.
// The public two-step form no longer collects or submits abandoned enquiries.
export function validatePartialLead(d){if(d?.consent!==true)throw Error('Please agree before saving an unfinished enquiry.');return validateContact(d);}
export const validateDraftLead=validatePartialLead;
export function validateLead(d){
const contact=validateContact(d),service=contact.service;
const keys=['vehicle','details','booking-readiness',...(service==='Oil Change'?['package','engine','mileage']:service==='Tire'?['tire-service','tire-size','season','rims']:['battery-issue','where','battery-location'])];
const details={};for(const k of keys){const value=String(d[k]||'').trim();if(value.length>(k==='details'?2000:200))throw Error(k+' is too long.');if(value)details[k]=value;}
const choice=String(d['appointment-choice']||'no');if(!['yes','no'].includes(choice))throw Error('Invalid appointment selection.');
if(choice==='yes'){
const date=String(d['preferred-date']||'').trim(),time=String(d['preferred-time']||'').trim();
if(date){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Choose a valid date.');details['preferred-date']=date;}
if(time){if(!['Morning','Afternoon','Evening'].includes(time))throw Error('Choose a valid time.');details['preferred-time']=time;}
}
return {...contact,details};
}
export function validatePost(d){for(const [k,min,max]of [['title',3,150],['excerpt',10,300],['body',40,50000]])if(typeof d[k]!=='string'||d[k].trim().length<min||d[k].length>max)throw Error(`${k} must be between ${min} and ${max} characters.`);if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d.slug||'')||d.slug.length>100)throw Error('Use a short URL slug with lowercase letters, numbers and hyphens.');if(typeof d.published!=='boolean')throw Error('Invalid publish setting.');return {...d,title:d.title.trim(),excerpt:d.excerpt.trim(),body:d.body.trim()};}

export function hashPassword(p){if(typeof p!=='string'||p.length<12||p.length>256)throw Error('Use a password between 12 and 256 characters.');const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(p,salt,64).toString('hex');}
export function currentUser(db,req,secret){const token=tokenFrom(req);if(!/^[a-f0-9]{64}$/.test(token)||!secret)return null;const now=Date.now(),hasCreated=db.prepare('PRAGMA table_info(sessions)').all().some(c=>c.name==='created_at');return (hasCreated?db.prepare('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires_at>? AND s.created_at>? AND u.active=1').get(sessionKey(token,secret),now,now-sessionHours(db)*3600000):db.prepare('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1').get(sessionKey(token,secret),now))||null;}
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function newTotpSecret(){return [...randomBytes(20)].map(b=>alphabet[b%32]).join('');}
function decode32(s){let bits='';for(const c of s)bits+=alphabet.indexOf(c).toString(2).padStart(5,'0');return Buffer.from(bits.match(/.{8}/g).map(x=>parseInt(x,2)));}
export function totp(secret,counter=Math.floor(Date.now()/30000)){const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(counter));const h=createHmac('sha1',decode32(secret)).update(b).digest(),o=h.at(-1)&15;return String((h.readUInt32BE(o)&0x7fffffff)%1000000).padStart(6,'0');}
export function verifySecondFactor(db,user,code){const value=String(code||'').replace(/\s/g,''),fresh=db.prepare('SELECT totp_secret,last_totp,recovery_codes FROM users WHERE id=? AND active=1').get(user?.id);if(!fresh)return false;if(!fresh.totp_secret)return true;const counter=Math.floor(Date.now()/30000);for(const c of [counter-1,counter,counter+1])if(c>fresh.last_totp&&totp(fresh.totp_secret,c)===value)return db.prepare('UPDATE users SET last_totp=? WHERE id=? AND last_totp<?').run(c,user.id,c).changes===1;let recovery;try{recovery=JSON.parse(fresh.recovery_codes);}catch{return false;}if(!Array.isArray(recovery))return false;const hash=digest(value);if(recovery.includes(hash))return db.prepare('UPDATE users SET recovery_codes=? WHERE id=? AND recovery_codes=?').run(JSON.stringify(recovery.filter(x=>x!==hash)),user.id,fresh.recovery_codes).changes===1;return false;}
