import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicPaths} from '../src/pages.mjs';
import {form} from '../src/pages.mjs';

const code=readFileSync(new URL('../public/site.js',import.meta.url),'utf8');
const html=form('Tire');

test('both printed seasonal tire QR links retain their route and exact service choice',()=>{
 for(const kind of ['on-rim','off-rim']){
  const url=new URL('https://fxmyride.ca/booknow/tires?request=Seasonal%20'+kind+'%20swap');
  const request='Seasonal '+kind+' swap';
  assert.ok(publicPaths.includes(url.pathname));
  assert.equal(url.searchParams.get('request'),request);
  assert.ok(code.includes("'"+request+"':'"+request+"'"),request+' preselection must remain intact');
  assert.match(html,new RegExp('<option value="'+request+'">'));
 }
 assert.ok(code.includes("params.get('request')==='Seasonal off-rim swap'"));
 assert.ok(code.includes("rims.value='No — not on rims'"));
 assert.ok(code.includes("params.get('request')==='Seasonal on-rim swap'"));
 assert.ok(code.includes("rims.value='Yes — on rims'"));
});
test('older tire mounting and wheel balancing links remain supported',()=>{
 assert.ok(code.includes("'Tire mounting and balancing':'Mounting and balancing'"));
 assert.ok(code.includes("'Wheel balancing':'Wheel balancing'"));
 assert.match(html,/<option value="Mounting and balancing">Mounting and balancing<\/option>/);
 assert.match(html,/<option value="Wheel balancing">Wheel balancing<\/option>/);
 assert.match(html,/<option>No — not on rims<\/option>/);
});
