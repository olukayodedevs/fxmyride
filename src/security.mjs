import {randomBytes,scryptSync,timingSafeEqual,createHmac,createHash} from 'node:crypto';
export const digest=s=>createHash('sha256').update(s).digest('hex');
export function verifyPassword(password,stored){if(typeof password!=='string'||password.length>256)return false;const [salt,hash]=stored.split(':');if(!salt||!hash)return false;try{return timingSafeEqual(scryptSync(password,salt,64),Buffer.from(hash,'hex'));}catch{return false;}}
export function sessionKey(token,secret){return createHmac('sha256',secret).update(token).digest('hex');}
export function createSession(db,secret,userId='owner'){db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());const token=randomBytes(32).toString('hex'),expiry=Date.now()+12*3600000;db.prepare('INSERT INTO sessions(token_hash,expires_at,user_id) VALUES(?,?,?)').run(sessionKey(token,secret),expiry,userId);return token;}
export function tokenFrom(req){const value=(req.headers.cookie||'').split(';').find(x=>x.trim().startsWith('fx_session='));return value?value.trim().slice(11):'';}
export function authenticated(db,req,secret){const token=tokenFrom(req);if(!/^[a-f0-9]{64}$/.test(token)||!secret)return false;const s=db.prepare('SELECT expires_at FROM sessions WHERE token_hash=?').get(sessionKey(token,secret));return !!s&&s.expires_at>Date.now();}
export function rateLimit(db,key,max,seconds){const now=Date.now();const existing=db.prepare('SELECT count,expires_at FROM limits WHERE key=?').get(key);if(!existing||existing.expires_at<=now)db.prepare('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=1,expires_at=excluded.expires_at').run(key,now+seconds*1000);else db.prepare('UPDATE limits SET count=count+1 WHERE key=?').run(key);db.prepare('DELETE FROM limits WHERE expires_at < ?').run(now);return !existing||existing.expires_at<=now||existing.count<max;}
export function sameOrigin(req,config){const origin=req.headers.origin;if(!origin)return false;if(config.production)return origin===config.url;try{const u=new URL(origin);return ['localhost','127.0.0.1','[::1]'].includes(u.hostname)&&u.port===String(config.port);}catch{return false;}}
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
if(d.consent!==true)throw Error('Please agree to the enquiry and callback consent.');
if(d.website)throw Error('Unable to submit.');
if(typeof d.id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(d.id))throw Error('Refresh the page and try again.');
return {id:d.id,name,phone,email,service,city};
}
export function validatePartialLead(d){return validateContact(d);}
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
export function currentUser(db,req,secret){const token=tokenFrom(req);if(!/^[a-f0-9]{64}$/.test(token)||!secret)return null;return db.prepare('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1').get(sessionKey(token,secret),Date.now())||null;}
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function newTotpSecret(){return [...randomBytes(20)].map(b=>alphabet[b%32]).join('');}
function decode32(s){let bits='';for(const c of s)bits+=alphabet.indexOf(c).toString(2).padStart(5,'0');return Buffer.from(bits.match(/.{8}/g).map(x=>parseInt(x,2)));}
export function totp(secret,counter=Math.floor(Date.now()/30000)){const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(counter));const h=createHmac('sha1',decode32(secret)).update(b).digest(),o=h.at(-1)&15;return String((h.readUInt32BE(o)&0x7fffffff)%1000000).padStart(6,'0');}
export function verifySecondFactor(db,user,code){const value=String(code||'').replace(/\s/g,'');if(!user.totp_secret)return true;const counter=Math.floor(Date.now()/30000);for(const c of [counter-1,counter,counter+1])if(c>user.last_totp&&totp(user.totp_secret,c)===value){db.prepare('UPDATE users SET last_totp=? WHERE id=?').run(c,user.id);return true;}let recovery=JSON.parse(user.recovery_codes);const hash=digest(value);if(recovery.includes(hash)){db.prepare('UPDATE users SET recovery_codes=? WHERE id=?').run(JSON.stringify(recovery.filter(x=>x!==hash)),user.id);return true;}return false;}