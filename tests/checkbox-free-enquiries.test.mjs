import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {form} from '../src/pages.mjs';
import {validateLead,validatePartialLead} from '../src/security.mjs';
import {apartmentPage,validateApartmentRequest} from '../src/apartment-events.mjs';

const id='11111111-1111-4111-8111-111111111111';

test('service forms do not require a privacy checkbox to continue',()=>{
 const html=form('Tire');
 assert.match(html,/id="continue"/);
 assert.doesNotMatch(html,/id="contact-consent"|type="checkbox"/);
 assert.match(html,/We use your details only to respond to your request/);
 const script=readFileSync(new URL('../public/site.js',import.meta.url),'utf8');
 assert.doesNotMatch(script,/\/api\/leads\/partial|contact-consent/);
});

test('a completed service request is accepted without checkbox consent',()=>{
 const lead={id,name:'Customer',phone:'519-555-0123',service:'Tire',city:'Kitchener'};
 assert.equal(validateLead(lead).phone,lead.phone);
 assert.throws(()=>validatePartialLead(lead),/agree before saving/);
 assert.equal(validatePartialLead({...lead,consent:true}).phone,lead.phone);
});

test('resident requests do not require a checkbox',()=>{
 const resident={id,slug:'test-building',name:'Resident',phone:'519-555-0123',selection:'on-rim',preference:'Morning',unit:'203'};
 assert.equal(validateApartmentRequest(resident).name,resident.name);
 const html=apartmentPage({slug:'test-building',name:'Test Building',serviceDate:'2026-11-11',deadline:'2026-11-10',price:39.99},true);
 assert.doesNotMatch(html,/name="consent"|type="checkbox"/);
 assert.match(html,/We use your details only to respond to your service request/);
 const script=readFileSync(new URL('../public/apartment-event.js',import.meta.url),'utf8');
 assert.doesNotMatch(script,/namedItem\('consent'\)/);
});

test('separate opt-in for publishing customer reviews stays in place',()=>{
 const script=readFileSync(new URL('../src/action-pages.mjs',import.meta.url),'utf8');
 assert.match(script,/type="checkbox" name="consent" required/);
});
