import {esc} from './content.mjs';

export const defaultApartmentEvents=[{
 slug:'collegeview-commons',name:'Collegeview Commons',
 serviceDate:'2026-11-07',deadline:'2026-11-06',price:39.99,
 open:true,capacity:0
}];
export function apartmentEvents(db){
 const row=db.prepare("SELECT value FROM settings WHERE key='apartmentEvents'").get();
 try{const parsed=JSON.parse(row?.value||'null');return Array.isArray(parsed)?parsed:defaultApartmentEvents;}catch{return defaultApartmentEvents;}
}
export const eventFor=(db,slug)=>apartmentEvents(db).find(e=>e.slug===slug);
export function eventOpen(db,e){
 if(!e.open)return false;
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 if(today>e.deadline)return false;
 if(e.capacity>0){
  const rows=db.prepare("SELECT details FROM leads WHERE service='Tire' AND status!='incomplete'").all();
  const count=rows.filter(r=>{try{return JSON.parse(r.details)['apartment-slug']===e.slug;}catch{return false;}}).length;
  if(count>=e.capacity)return false;
 }
 return true;
}
export function validateApartmentEvent(e){
 if(!e||typeof e!=='object'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.slug||'')||e.slug.length>80)throw Error('Check apartment URL slug.');
 if(typeof e.name!=='string'||e.name.trim().length<3||e.name.length>100)throw Error('Check apartment name.');
 for(const key of ['serviceDate','deadline']){
  if(typeof e[key]!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(e[key])||new Date(e[key]).toISOString().slice(0,10)!==e[key])throw Error('Check the event dates.');
 }
 if(e.deadline>e.serviceDate)throw Error('Deadline cannot be after the service day.');
 if(!Number.isFinite(e.price)||e.price<0||e.price>10000)throw Error('Check resident price.');
 if(typeof e.open!=='boolean'||!Number.isInteger(e.capacity)||e.capacity<0||e.capacity>10000)throw Error('Check booking availability and capacity.');
 return {slug:e.slug,name:e.name.trim(),serviceDate:e.serviceDate,deadline:e.deadline,price:e.price,open:e.open,capacity:e.capacity};
}
export function validateApartmentRequest(d){
 const clean=(key,max=100,required=true)=>{const v=String(d[key]||'').trim();if(v.length>max||(required&&v.length===0))throw Error('Check '+key.replaceAll('-',' ')+'.');return v;};
 const slug=clean('slug',80),name=clean('name'),phone=clean('phone',30),email=clean('email',254,false),unit=clean('unit',40),year=clean('year',4),make=clean('make'),model=clean('model');
 if(name.length<2||!/^(?:\+?1)?[\s().-]*\d{3}[\s().-]*\d{3}[\s().-]*\d{4}$/.test(phone))throw Error('Enter your full name and a valid phone number.');
 if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email address.');
 if(!/^\d{4}$/.test(year)||+year<1950||+year>new Date().getFullYear()+1)throw Error('Enter a valid vehicle year.');
 const choice=clean('selection',60);
 if(!['on-rim','off-rim','new-tires','unsure'].includes(choice))throw Error('Choose a tire service.');
 const preference=clean('preference',30);
 if(!['Morning','Afternoon','No preference'].includes(preference))throw Error('Choose an appointment preference.');
 if(d.consent!==true)throw Error('Please agree to the privacy notice.');
 if(d.website)throw Error('Unable to submit.');
 const tireSize=clean('tireSize',60,false),notes=clean('notes',1000,false);
 if(typeof d.id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(d.id))throw Error('Refresh the page and try again.');
 return {id:d.id,slug,name,phone,email,unit,year,make,model,choice,preference,tireSize,notes};
}
const dateLabel=v=>new Date(v+'T12:00:00Z').toLocaleDateString('en-CA',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric',year:'numeric'});
export function apartmentPage(e,open){
 const yearOptions=Array.from({length:new Date().getFullYear()-1948},(_,i)=>new Date().getFullYear()+1-i).map(y=>'<option value="'+y+'">'+y+'</option>').join('');
 const n=esc(e.name),price=Number(e.price).toFixed(2),date=dateLabel(e.serviceDate),deadline=dateLabel(e.deadline);
 return `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><meta name="theme-color" content="#ffffff"><title>${n} Tire Service Day | FxMyRide</title><meta name="description" content="Exclusive on-site tire service request for ${n} residents."><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/apartment-event.css"><script src="/vehicle-picker.js?v=20261030b" defer></script><script src="/apartment-event.js" defer></script></head><body>
 <main class="event-shell" data-slug="${esc(e.slug)}">
 <header class="event-header"><img src="/logo-black.svg" width="145" height="42" alt="FxMyRide"><span class="event-exclusive">Resident exclusive</span></header>
 <section class="welcome" aria-labelledby="welcome-title"><p class="eyebrow">${n}</p><h1 id="welcome-title">Your tire change, <span>right at your apartment.</span></h1><p class="intro">Get your winter tire changeover done right at your apartment. No tire shop visits, no unnecessary travel. Request your spot for our scheduled service day.</p><p class="location"><span aria-hidden="true">⌖</span> Exclusive on-site service at <strong>${n}</strong></p></section>
 <section class="event-highlights" aria-label="Resident offer and service dates"><div class="offer" aria-label="Resident tire service offer"><p class="offer-tag">Resident special</p><p class="offer-price">$${price}</p><p class="offer-detail"><strong>Changeover of 4 on-rim tires</strong></p><p class="offer-clarifier">Tires must already be mounted on rims. Off-rim service is available at a different price.</p></div><div class="dates" aria-label="Service schedule"><p><span>▣ &nbsp; Service date</span><strong>${esc(date)}</strong></p><p><span>◷ &nbsp; Book by</span><strong>${esc(deadline)}</strong></p></div></section>
 <p class="winter-tires"><strong>Need new winter tires?</strong> We sell them too. Ask for a quote below.</p>
 <section class="booking" id="booking"><h2>Reserve Your ${n} Tire Service</h2><p>Complete the details below and our team will contact you to confirm your appointment.</p>
 ${open?`<form id="apartment-request" novalidate><div class="trap" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
 <fieldset><legend>Resident information</legend><label>Full name <span>*</span><input name="name" autocomplete="name" maxlength="100" required></label><label>Phone number <span>*</span><input name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="30" required></label><label>Email address <small>(optional)</small><input name="email" type="email" autocomplete="email" maxlength="254"></label><label>Apartment / unit number <span>*</span><input name="unit" maxlength="40" autocomplete="off" required></label><p class="hint">Your unit number is used only to coordinate on-site service.</p></fieldset>
 <fieldset data-vehicle-picker><legend>Vehicle information</legend><p class="hint">Search suggestions or type your own make and model.</p><div class="field-grid"><label>Vehicle year <span>*</span><select name="year" data-vehicle-year required><option value="">Choose year</option>${yearOptions}</select></label><label>Vehicle make <span>*</span><input name="make" data-vehicle-make maxlength="100" placeholder="Search make" required></label></div><label>Vehicle model <span>*</span><input name="model" data-vehicle-model maxlength="100" placeholder="Search model" required></label></fieldset>
 <fieldset><legend>Choose your tire service</legend><label>Service needed <span>*</span><select name="selection" required><option value="">Select a service</option><option value="on-rim">On-rim tire changeover — $${price} (4 tires)</option><option value="off-rim">Off-rim tire changeover — request pricing</option><option value="new-tires">Purchase new winter tires + installation — request quote</option><option value="unsure">Not sure — please contact me</option></select></label><div id="size-wrap" hidden><label>Tire size <small>(optional)</small><input name="tireSize" maxlength="60" placeholder="e.g. 205/55R16"></label></div></fieldset>
 <fieldset><legend>Appointment preference</legend><label>Preferred time <span>*</span><select name="preference" required><option value="No preference">No preference</option><option value="Morning">Morning</option><option value="Afternoon">Afternoon</option></select></label><p class="hint">This is a preference, not a confirmed appointment time.</p><label>Additional notes <small>(optional)</small><textarea name="notes" rows="3" maxlength="1000" placeholder="Anything we should know?"></textarea></label></fieldset>
 <label class="consent"><input name="consent" type="checkbox" required><span>I agree that FxMyRide may use my information to process this service request and contact me about it. Read our <a href="/privacy" target="_blank" rel="noopener">privacy policy</a>.</span></label>
 <p id="request-error" class="error" role="alert" aria-live="polite"></p><button class="submit" type="submit">REQUEST MY RESIDENT APPOINTMENT</button><p class="hint center">No payment required to submit your request. Our team will contact you to confirm availability and service details.</p></form>`:`<div class="closed" role="status"><strong>Requests are currently closed.</strong><p>The deadline has passed or the event is no longer accepting requests. For questions, call <a href="tel:5489009430">548-900-9430</a>.</p></div>`}
 <div id="request-success" class="success" hidden tabindex="-1"><span class="success-mark" aria-hidden="true">✓</span><h2>Thank you! Your ${n} request has been received.</h2><p>We’ve received your tire service request. FxMyRide will contact you to confirm your appointment and any applicable pricing.</p><p>Questions? <a href="tel:5489009430">548-900-9430</a></p></div></section>
 <footer class="event-footer">FxMyRide · Resident service requests · <a href="/privacy">Privacy</a></footer>
 </main></body></html>`;
}
