import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicPaths,form} from '../src/pages.mjs';

const code=readFileSync(new URL('../public/site.js',import.meta.url),'utf8');
const html=form('Tire');

test('printed on-rim and off-rim QR links select tire changeover and the correct option',()=>{
 for(const kind of ['on-rim','off-rim']){
  const url=new URL('https://fxmyride.ca/booknow/tires?request=Seasonal%20'+kind+'%20swap');
  const request='Seasonal '+kind+' swap';
  assert.ok(publicPaths.includes(url.pathname));
  assert.equal(url.searchParams.get('request'),request);
  assert.ok(code.includes("'"+request+"':'Seasonal tire change'"),request+' QR mapping must remain intact');
  assert.ok(html.includes('<option value="'+request+'">'),request+' remains a tire option');
 }
 assert.match(html,/<option value="Seasonal tire change">Tire changeover or new tires<\/option>/);
 assert.match(html,/<select id="rims" name="rims" disabled>/);
 assert.match(code,/if\(tireOption&&\['Seasonal on-rim swap','Seasonal off-rim swap'/);
 assert.match(code,/tireOption\.value=request/);
 assert.match(code,/syncTireOption\(\);window\.refreshFxVehicleSearches/);
});
test('QR links for balancing and legacy requests still work without opening the changeover menu',()=>{
 assert.ok(code.includes("'Tire mounting and balancing':'Mounting and balancing'"));
 assert.ok(code.includes("'Wheel balancing':'Wheel balancing'"));
 assert.match(html,/<option value="Mounting and balancing">Mounting and balancing<\/option>/);
 assert.match(html,/<option value="Wheel balancing">Wheel balancing<\/option>/);
 assert.match(code,/const active=service\.value==='Tire'&&tireRequest\.value==='Seasonal tire change'/);
 assert.match(code,/tireOptionWrap\.hidden=!active/);
 assert.match(code,/if\(!active\)tireOption\.value=''/);
});
