import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {form,publicPaths} from '../src/pages.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('every shared booking form offers four principal seasonal tire choices',()=>{
 const markup=form('Tire');
 const seasonal=markup.match(/<optgroup label="Tire change &amp; winter tires">([\s\S]*?)<\/optgroup>/);
 assert.ok(seasonal,'seasonal option group must exist');
 const options=[...seasonal[1].matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g)];
 assert.equal(options.length,4);
 assert.deepEqual(options.map(m=>m[1]),[
  'Seasonal on-rim swap',
  'Seasonal off-rim swap',
  'New winter tires + installation',
  'Not sure — please contact me'
 ]);
 assert.match(markup,/On-rim tire changeover — request pricing/);
 assert.match(markup,/Off-rim tire changeover — request pricing/);
 assert.match(markup,/Purchase new winter tires \+ installation — request quote/);
 assert.match(markup,/Not sure — please contact me/);
 assert.match(markup,/<select id="tire-service" name="tire-service" required disabled>/);
 assert.doesNotMatch(markup,/\$39\.99/,'CVC-specific discounted price must not leak into public bookings');
 for(const route of ['/booknow','/booknow/tires','/booknow/oil-change','/booknow/battery'])
  assert.ok(publicPaths.includes(route));
});

test('all standalone booknow landing pages include an accessible home link around the logo',()=>{
 const source=read('src/pages.mjs');
 const flyer=source.slice(source.indexOf('function flyerBookingPage('),source.indexOf('export function publicPage('));
 assert.match(flyer,/<a href="\/" class="flyer-home-link" aria-label="FxMyRide — return to homepage"><img src="\/logo-black\.svg" alt="FxMyRide" width="170" height="44"><\/a>/);
 assert.match(read('public/style.css'),/\.flyer-header \.flyer-home-link:focus-visible/);
});
