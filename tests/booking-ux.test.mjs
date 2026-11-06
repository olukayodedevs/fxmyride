import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {form,publicPaths} from '../src/pages.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('shared booking forms separate general tire services from changeover and purchase options',()=>{
 const markup=form('Tire'),first=markup.slice(markup.indexOf('<select id="tire-service"'),markup.indexOf('</select>',markup.indexOf('<select id="tire-service"'))+9);
 const second=markup.slice(markup.indexOf('<select id="rims"'),markup.indexOf('</select>',markup.indexOf('<select id="rims"'))+9);
 assert.match(first,/<option value="Seasonal tire change">Tire changeover or new tires<\/option>/);
 for(const service of ['Tire mounting','Wheel balancing','Mounting and balancing','Flat tire / tire concern','Other / not sure'])
  assert.ok(first.includes('<option value="'+service+'">'));
 assert.doesNotMatch(first,/Seasonal on-rim swap|Seasonal off-rim swap|New winter tires \+ installation/);
 assert.match(markup,/<div id="tire-option-wrap" hidden>/);
 assert.match(markup,/<label for="rims">Which tire option do you need\?<\/label>/);
 assert.deepEqual([...second.matchAll(/<option value="([^"]*)">/g)].map(x=>x[1]),[
  '','Seasonal on-rim swap','Seasonal off-rim swap','New winter tires + installation','Not sure — please contact me'
 ]);
 assert.doesNotMatch(markup,/\$39\.99/,'CVC-specific discounted price must not leak into public bookings');
 for(const route of ['/booknow','/booknow/tires','/booknow/oil-change','/booknow/battery'])assert.ok(publicPaths.includes(route));
});

test('all standalone booknow landing pages include an accessible home link around the logo',()=>{
 const source=read('src/pages.mjs');
 const flyer=source.slice(source.indexOf('function flyerBookingPage('),source.indexOf('export function publicPage('));
 assert.match(flyer,/<a href="\/" class="flyer-home-link" aria-label="FxMyRide — return to homepage"><img src="\/logo-black\.svg" alt="FxMyRide" width="170" height="44"><\/a>/);
 assert.match(read('public/style.css'),/\.flyer-header \.flyer-home-link:focus-visible/);
});
