import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {apartmentPage,eventFor,eventOpen,validateApartmentEvent,validateApartmentRequest} from '../src/apartment-events.mjs';

const db={prepare(sql){return {get(){return undefined;},all(){return [];}};}};
const payload={id:'123e4567-e89b-42d3-a456-426614174000',slug:'collegeview-commons',name:'Jane Doe',phone:'548-900-9430',email:'',unit:'405',year:'2020',make:'Honda',model:'Civic',selection:'on-rim',preference:'Morning',consent:true,website:''};

test('apartment event defaults and resident page do not use generic booking',()=>{
 const event=eventFor(db,'collegeview-commons');
 assert.equal(event.price,39.99);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 // The public event closes at its configured deadline. This assertion should
 // remain valid after the November 6 event cutoff, rather than expiring daily.
 assert.equal(eventOpen(db,event),today<=event.deadline);
 const html=apartmentPage(event,true);
 assert.match(html,/Reserve Your Collegeview Commons Tire Service/);
 assert.match(html,/Off-rim tire changeover — request pricing/);
 assert.match(html,/No payment required/);
 assert.doesNotMatch(html,/id="lead-form"|mobile-bottom-nav|Request your callback/);
});
test('resident requests need no checkbox and allow optional vehicle details',()=>{
 const valid=validateApartmentRequest(payload);
 assert.equal(valid.slug,'collegeview-commons');
 assert.equal(valid.unit,'405');
 const withoutVehicle=validateApartmentRequest({...payload,year:'',make:'',model:''});
 assert.deepEqual({year:withoutVehicle.year,make:withoutVehicle.make,model:withoutVehicle.model},{year:'',make:'',model:''});
 assert.equal(validateApartmentRequest({...payload,consent:false}).name,payload.name);
 assert.throws(()=>validateApartmentRequest({...payload,year:'invalid'}));
 assert.throws(()=>validateApartmentRequest({...payload,selection:'invalid'}));
});
test('Collegeview unit number is optional, but contact remains required',()=>{
 const minimal=validateApartmentRequest({...payload,unit:'',email:'',year:'',make:'',model:''});
 assert.equal(minimal.unit,'');
 const html=apartmentPage(eventFor(db,'cvc'),true);
 assert.match(html,/Unit number <small>\(optional\)<\/small>/);
 assert.doesNotMatch(html,/<input name="unit" maxlength="40" autocomplete="off" required>/);
 assert.throws(()=>validateApartmentRequest({...payload,unit:'',slug:'another-apartment'}),/unit/i);
 assert.throws(()=>validateApartmentRequest({...payload,unit:'',phone:''}));
 assert.equal(validateApartmentRequest({...payload,unit:'',consent:false}).unit,'');
});
test('Collegeview short URL resolves while stored campaign slug remains unchanged',()=>{
 const viaShort=eventFor(db,'cvc'),viaLegacy=eventFor(db,'collegeview-commons');
 assert.deepEqual(viaShort,viaLegacy);
 const html=apartmentPage(viaShort,true);
 assert.match(html,/vehicle-details/);
 assert.match(html,/data-vehicle-step="make"/);
 assert.match(html,/data-vehicle-year>/);
});
test('CVC resident request is compact and offers Morning Afternoon Evening',()=>{
 const event=eventFor(db,'cvc'),html=apartmentPage(event,true);
 for(const time of ['Morning','Afternoon','Evening']){
  assert.match(html,new RegExp('type="radio" name="preference" value="'+time+'" required'));
  assert.equal(validateApartmentRequest({...payload,preference:time}).preference,time);
 }
 assert.throws(()=>validateApartmentRequest({...payload,preference:'Overnight'}));
 assert.match(html,/<div class="resident-grid">/);
 assert.match(html,/class="resident-name"/);
 assert.match(html,/class="resident-unit"/);
 assert.match(html,/class="resident-phone"/);
 assert.match(html,/class="resident-email"/);
 assert.doesNotMatch(html,/<select name="preference"/);
});
test('apartment make and model use reusable searchable vehicle controls',()=>{
 const html=apartmentPage(eventFor(db,'cvc'),true);
 assert.match(html,/<label for="cvc-make-select">Vehicle make<\/label>/);
 assert.match(html,/<label for="cvc-model-select">Vehicle model<\/label>/);
 assert.match(html,/<select id="cvc-make-select" name="make" data-vehicle-make>/);
 assert.match(html,/<select id="cvc-model-select" name="model" data-vehicle-model>/);
 assert.match(html,/data-vehicle-step="make"/);
 assert.match(html,/data-vehicle-step="model"/);
 assert.match(html,/aria-label="Enter another vehicle make"/);
 assert.match(html,/aria-label="Enter another vehicle model"/);
 assert.match(html,/vehicle-search\.js\?v=20261105-shared/);
 assert.match(html,/vehicle-search\.css\?v=20261105-shared/);
 const script=readFileSync(new URL('../public/vehicle-search.js',import.meta.url),'utf8');
 assert.match(script,/querySelectorAll\('\[data-vehicle-picker\]'\)/);
 assert.match(script,/type='search'/);
 assert.match(script,/aria-autocomplete','list'/);
 assert.match(script,/MutationObserver/);
 assert.match(script,/select\.dispatchEvent\(new Event\('change'/);
 assert.match(script,/item\.value==='Other'/);
 const css=readFileSync(new URL('../public/vehicle-search.css',import.meta.url),'utf8');
 assert.match(css,/\.fx-vehicle-option\.is-active/);
 assert.match(css,/\.fx-vehicle-combo\.is-enhanced>select\[data-vehicle-make\]/);
 const cvcScript=readFileSync(new URL('../public/apartment-event.js',import.meta.url),'utf8');
 assert.doesNotMatch(cvcScript,/root\.dataset\.slug==='collegeview-commons'/);
});
test('apartment configuration validates dates and capacity',()=>{
 const e=eventFor(db,'collegeview-commons');
 assert.deepEqual(validateApartmentEvent(e),e);
 assert.throws(()=>validateApartmentEvent({...e,deadline:'2026-11-08'}));
 assert.throws(()=>validateApartmentEvent({...e,capacity:-1}));
});
