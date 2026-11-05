import test from 'node:test';
import assert from 'node:assert/strict';
import {apartmentPage,eventFor,eventOpen,validateApartmentEvent,validateApartmentRequest} from '../src/apartment-events.mjs';

const db={prepare(sql){return {get(){return undefined;},all(){return [];}};}};
const payload={id:'123e4567-e89b-42d3-a456-426614174000',slug:'collegeview-commons',name:'Jane Doe',phone:'548-900-9430',email:'',unit:'405',year:'2020',make:'Honda',model:'Civic',selection:'on-rim',preference:'Morning',consent:true,website:''};

test('apartment event defaults and resident page do not use generic booking',()=>{
 const event=eventFor(db,'collegeview-commons');
 assert.equal(event.price,39.99);
 assert.equal(eventOpen(db,event),true);
 const html=apartmentPage(event,true);
 assert.match(html,/Reserve Your Collegeview Commons Tire Service/);
 assert.match(html,/Off-rim tire changeover — request pricing/);
 assert.match(html,/No payment required/);
 assert.doesNotMatch(html,/id="lead-form"|mobile-bottom-nav|Request your callback/);
});
test('resident requests require consent but allow optional vehicle details',()=>{
 const valid=validateApartmentRequest(payload);
 assert.equal(valid.slug,'collegeview-commons');
 assert.equal(valid.unit,'405');
 const withoutVehicle=validateApartmentRequest({...payload,year:'',make:'',model:''});
 assert.deepEqual({year:withoutVehicle.year,make:withoutVehicle.make,model:withoutVehicle.model},{year:'',make:'',model:''});
 assert.throws(()=>validateApartmentRequest({...payload,consent:false}));
 assert.throws(()=>validateApartmentRequest({...payload,year:'invalid'}));
 assert.throws(()=>validateApartmentRequest({...payload,selection:'invalid'}));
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
test('apartment configuration validates dates and capacity',()=>{
 const e=eventFor(db,'collegeview-commons');
 assert.deepEqual(validateApartmentEvent(e),e);
 assert.throws(()=>validateApartmentEvent({...e,deadline:'2026-11-08'}));
 assert.throws(()=>validateApartmentEvent({...e,capacity:-1}));
});
