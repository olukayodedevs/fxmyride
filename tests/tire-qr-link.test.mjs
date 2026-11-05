import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicPaths} from '../src/pages.mjs';

test('printed tire QR URL retains its booking route and off-rim preselection',()=>{
 const url=new URL('https://fxmyride.ca/booknow/tires?request=Seasonal%20off-rim%20swap');
 assert.ok(publicPaths.includes(url.pathname));
 assert.equal(url.searchParams.get('request'),'Seasonal off-rim swap');
 const code=readFileSync(new URL('../public/site.js',import.meta.url),'utf8');
 assert.ok(code.includes("'Seasonal off-rim swap':'Mounting and balancing'"));
 assert.ok(code.includes("params.get('request')==='Seasonal off-rim swap'"));
 assert.ok(code.includes("rims.value='No — not on rims'"));
 const html=readFileSync(new URL('../content/form.html',import.meta.url),'utf8');
 assert.match(html,/<option>Mounting and balancing<\/option>/);
 assert.match(html,/<option>No — not on rims<\/option>/);
});
